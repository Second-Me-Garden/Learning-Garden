// Times every version of reduce.cuh on an NVIDIA GPU and checks each result against a
// double-precision sum on the host. Build for the T4 (Colab):  nvcc -O3 -arch=sm_75 bench.cu -o bench
#include "reduce.cuh"
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <random>
#include <vector>

#define CHECK(call) do { cudaError_t e = (call); if (e != cudaSuccess) { \
    std::fprintf(stderr, "%s:%d %s\n", __FILE__, __LINE__, cudaGetErrorString(e)); std::exit(1); } } while (0)

using Kernel = void (*)(const float*, float*, int);
struct Version { const char* name; Kernel k; int per_block; };

int main(int argc, char** argv) {
    int n = argc > 1 ? std::atoi(argv[1]) : (1 << 24);      // 16 Mi floats = 64 MiB
    double peak_gbps = argc > 2 ? std::atof(argv[2]) : 320.0; // T4 data sheet; pass another for another card
    cudaDeviceProp prop;
    CHECK(cudaGetDeviceProperties(&prop, 0));
    std::printf("%s, %d SMs, n = %d (%.1f MiB)\n", prop.name, prop.multiProcessorCount, n, n * 4.0 / (1 << 20));

    std::vector<float> h(n);
    std::mt19937 rng(42);
    std::uniform_real_distribution<float> u(-1.0f, 1.0f);
    double exact = 0.0, abs_sum = 0.0;
    for (int i = 0; i < n; ++i) { h[i] = u(rng); exact += h[i]; abs_sum += std::fabs(h[i]); }

    float *x, *out;
    CHECK(cudaMalloc(&x, n * sizeof(float)));
    CHECK(cudaMalloc(&out, sizeof(float)));
    CHECK(cudaMemcpy(x, h.data(), n * sizeof(float), cudaMemcpyHostToDevice));

    // v4 uses a fixed grid: enough blocks to fill every SM several times over
    int v4_grid = prop.multiProcessorCount * 8;
    const Version versions[] = {
        {"v0_atomic", reduce_v0_atomic, BLOCK},
        {"v1_interleaved", reduce_v1_interleaved, BLOCK},
        {"v2_sequential", reduce_v2_sequential, BLOCK},
        {"v3_shuffle", reduce_v3_shuffle, 2 * BLOCK},
        {"v4_gridstride", reduce_v4_gridstride, 0},
    };
    cudaEvent_t start, stop;
    CHECK(cudaEventCreate(&start));
    CHECK(cudaEventCreate(&stop));
    std::printf("%-15s %10s %10s %8s %10s\n", "version", "time us", "GB/s", "of peak", "rel err");
    for (const Version& v : versions) {
        int grid = v.per_block ? (n + v.per_block - 1) / v.per_block : v4_grid;
        float best_ms = 1e30f, result = 0.0f;
        for (int rep = 0; rep < 20; ++rep) {           // the first run also warms up; keep the best
            CHECK(cudaMemset(out, 0, sizeof(float)));
            CHECK(cudaEventRecord(start));
            v.k<<<grid, BLOCK>>>(x, out, n);
            CHECK(cudaEventRecord(stop));
            CHECK(cudaEventSynchronize(stop));
            CHECK(cudaGetLastError());
            float ms;
            CHECK(cudaEventElapsedTime(&ms, start, stop));
            if (ms < best_ms) best_ms = ms;
            CHECK(cudaMemcpy(&result, out, sizeof(float), cudaMemcpyDeviceToHost));
        }
        double gbps = n * 4.0 / (best_ms * 1e-3) / 1e9;
        double rel = std::fabs(result - exact) / abs_sum;
        std::printf("%-15s %10.1f %10.1f %7.0f%% %10.1e%s\n", v.name, best_ms * 1e3, gbps,
                    100.0 * gbps / peak_gbps, rel, rel > 1e-6 ? "  WRONG" : "");
    }
    CHECK(cudaFree(x));
    CHECK(cudaFree(out));
    return 0;
}
