// A small CPU stand-in for the parts of CUDA that reduce.cuh uses, so the kernels' logic
// (indices, bounds, barriers, shuffles) can be checked on a machine with no NVIDIA GPU.
// Each CUDA thread of a block is one std::thread; blocks run one after another.
// It checks logic only: it says nothing about speed, and it is not the CUDA memory model.
#pragma once
#include <barrier>
#include <cstdio>
#include <memory>
#include <mutex>
#include <thread>
#include <vector>

#define __global__
#define __device__
#define __shared__ static          // one copy for the block; blocks run one at a time

struct uint3_ { unsigned x = 0, y = 0, z = 0; };
struct float4 { float x, y, z, w; };

namespace simt {
inline thread_local uint3_ thread_idx, block_idx;
inline uint3_ block_dim, grid_dim;
inline std::barrier<>* block_barrier = nullptr;
inline std::vector<std::unique_ptr<std::barrier<>>> warp_barriers;
inline std::vector<float> shuffle_slots;      // one slot per thread of the block
inline std::mutex atomic_lock;
}  // namespace simt

#define threadIdx simt::thread_idx
#define blockIdx simt::block_idx
#define blockDim simt::block_dim
#define gridDim simt::grid_dim

inline void __syncthreads() { simt::block_barrier->arrive_and_wait(); }

// Every lane of the warp must call it (full mask), as in CUDA.
inline float __shfl_down_sync(unsigned mask, float v, int delta) {
    if (mask != 0xffffffffu) { std::fprintf(stderr, "simt: only the full mask is supported\n"); std::abort(); }
    unsigned t = threadIdx.x, warp = t / 32, lane = t % 32;
    auto& bar = *simt::warp_barriers[warp];
    simt::shuffle_slots[t] = v;
    bar.arrive_and_wait();
    float r = (lane + delta < 32) ? simt::shuffle_slots[t + delta] : v;
    bar.arrive_and_wait();                     // nobody overwrites a slot before all have read
    return r;
}

inline float atomicAdd(float* p, float v) {
    std::lock_guard<std::mutex> g(simt::atomic_lock);
    float old = *p; *p = old + v; return old;
}

namespace simt {
template <class... P, class... A>
void launch(void (*kernel)(P...), unsigned grid, unsigned block, A... args) {
    grid_dim = {grid, 1, 1};
    block_dim = {block, 1, 1};
    shuffle_slots.assign(block, 0.0f);
    for (unsigned b = 0; b < grid; ++b) {
        std::barrier<> bar(block);
        block_barrier = &bar;
        warp_barriers.clear();
        for (unsigned w = 0; w < (block + 31) / 32; ++w)
            warp_barriers.push_back(std::make_unique<std::barrier<>>(32));
        std::vector<std::thread> threads;
        for (unsigned t = 0; t < block; ++t)
            threads.emplace_back([=] { thread_idx = {t, 0, 0}; block_idx = {b, 0, 0}; kernel(args...); });
        for (auto& th : threads) th.join();
        block_barrier = nullptr;
    }
}
}  // namespace simt
