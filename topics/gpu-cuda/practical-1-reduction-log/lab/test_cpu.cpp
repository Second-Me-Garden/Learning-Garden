// Checks every version of reduce.cuh against a double-precision sum, on the CPU, through simt_cpu.h.
// Build: g++ -std=c++20 -O1 -pthread test_cpu.cpp -o test_cpu
#include "simt_cpu.h"
#include "reduce.cuh"
#include <cmath>
#include <cstdlib>
#include <random>

using Kernel = void (*)(const float*, float*, int);
struct Version { const char* name; Kernel k; int per_block; bool fixed_grid; };

static const Version versions[] = {
    {"v0_atomic", reduce_v0_atomic, BLOCK, false},
    {"v1_interleaved", reduce_v1_interleaved, BLOCK, false},
    {"v2_sequential", reduce_v2_sequential, BLOCK, false},
    {"v3_shuffle", reduce_v3_shuffle, 2 * BLOCK, false},
    {"v4_gridstride", reduce_v4_gridstride, 0, true},
};

int main() {
    const int sizes[] = {1, 31, 256, 257, 1000, 4099, 65536 + 3};
    std::mt19937 rng(42);
    std::uniform_real_distribution<float> u(-1.0f, 1.0f);
    int failures = 0;
    for (int n : sizes) {
        // over-allocate so a 16-byte-aligned float4 view is always valid
        std::vector<float4> storage(n / 4 + 1);
        float* x = reinterpret_cast<float*>(storage.data());
        double exact = 0.0, abs_sum = 0.0;
        for (int i = 0; i < n; ++i) { x[i] = u(rng); exact += x[i]; abs_sum += std::fabs(x[i]); }
        for (const Version& v : versions) {
            float out = 0.0f;
            unsigned grid = v.fixed_grid ? 8u : unsigned((n + v.per_block - 1) / v.per_block);
            simt::launch(v.k, grid, unsigned(BLOCK), static_cast<const float*>(x), &out, n);
            // float sums in a different order differ by rounding: allow 1e-6 of the sum of |x|
            double err = std::fabs(out - exact), tol = 1e-6 * abs_sum + 1e-6;
            bool ok = err <= tol;
            failures += !ok;
            std::printf("%-15s n=%-6d grid=%-4u got=%12.6f exact=%12.6f err=%.2e %s\n",
                        v.name, n, grid, out, exact, err, ok ? "ok" : "FAIL");
        }
    }
    std::printf("%s: %d failure(s)\n", failures ? "FAILED" : "PASSED", failures);
    return failures ? 1 : 0;
}
