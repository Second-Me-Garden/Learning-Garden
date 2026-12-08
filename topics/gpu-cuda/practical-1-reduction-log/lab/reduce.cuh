// Five versions of a float sum, from slowest to fastest, kept side by side so that each
// step of the optimisation log can be compared with the one before it.
// Every kernel adds its partial result into *out with atomicAdd; *out must be 0 before the call.
#pragma once

constexpr int BLOCK = 256;   // threads per block; a power of two, a multiple of 32

// v0: every thread adds its element straight into *out. Correct, and serialised on one address.
__global__ void reduce_v0_atomic(const float* x, float* out, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) atomicAdd(out, x[i]);
}

// v1: tree in shared memory, interleaved addressing. The active threads are 0, 2, 4, ... then
// 0, 4, 8, ..., so every warp stays busy-but-mostly-idle (divergence) until the very end.
__global__ void reduce_v1_interleaved(const float* x, float* out, int n) {
    __shared__ float s[BLOCK];
    int t = threadIdx.x;
    int i = blockIdx.x * blockDim.x + t;
    s[t] = (i < n) ? x[i] : 0.0f;
    __syncthreads();
    for (int stride = 1; stride < int(blockDim.x); stride *= 2) {
        if (t % (2 * stride) == 0) s[t] += s[t + stride];
        __syncthreads();
    }
    if (t == 0) atomicAdd(out, s[0]);
}

// v2: sequential addressing. The active threads are 0..k-1, so whole warps drop out together.
__global__ void reduce_v2_sequential(const float* x, float* out, int n) {
    __shared__ float s[BLOCK];
    int t = threadIdx.x;
    int i = blockIdx.x * blockDim.x + t;
    s[t] = (i < n) ? x[i] : 0.0f;
    __syncthreads();
    for (int k = blockDim.x / 2; k > 0; k >>= 1) {
        if (t < k) s[t] += s[t + k];
        __syncthreads();
    }
    if (t == 0) atomicAdd(out, s[0]);
}

__device__ inline float warp_sum(float v) {
    for (int d = 16; d > 0; d >>= 1) v += __shfl_down_sync(0xffffffffu, v, d);
    return v;   // lane 0 holds the sum of the warp
}

// v3: each thread adds two elements while loading (half the blocks), the tree stops at 32
// values, and one warp finishes with shuffles: no shared memory, no __syncthreads for the last 5 levels.
__global__ void reduce_v3_shuffle(const float* x, float* out, int n) {
    __shared__ float s[BLOCK];
    int t = threadIdx.x;
    int i = blockIdx.x * (2 * blockDim.x) + t;
    int b = blockDim.x;
    float v = 0.0f;
    if (i < n) v = x[i];
    if (i + b < n) v += x[i + b];             // the second element has its own bound
    s[t] = v;
    __syncthreads();
    for (int k = blockDim.x / 2; k >= 32; k >>= 1) {
        if (t < k) s[t] += s[t + k];
        __syncthreads();
    }
    if (t < 32) {
        v = warp_sum(s[t]);
        if (t == 0) atomicAdd(out, v);
    }
}

// v4: a fixed grid that strides over the whole array with 16-byte loads (float4), a running sum
// in a register, then shuffles within each warp and once more across the block's warps.
// x must be 16-byte aligned (cudaMalloc guarantees 256).
__global__ void reduce_v4_gridstride(const float* x, float* out, int n) {
    __shared__ float warp_sums[BLOCK / 32];
    int t = threadIdx.x;
    int gid = blockIdx.x * blockDim.x + t;
    int threads = gridDim.x * blockDim.x;
    const float4* x4 = reinterpret_cast<const float4*>(x);
    int n4 = n / 4;
    float v = 0.0f;
    for (int j = gid; j < n4; j += threads) {
        float4 q = x4[j];
        v += (q.x + q.y) + (q.z + q.w);
    }
    for (int j = 4 * n4 + gid; j < n; j += threads) v += x[j];   // the last n % 4 elements
    v = warp_sum(v);
    int lane = t % 32, warp = t / 32;
    if (lane == 0) warp_sums[warp] = v;
    __syncthreads();
    if (warp == 0) {
        v = (lane < BLOCK / 32) ? warp_sums[lane] : 0.0f;
        v = warp_sum(v);
        if (lane == 0) atomicAdd(out, v);
    }
}
