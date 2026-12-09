// lg_meter.cpp: per-thread request counters for the metrics endpoint.
// Each worker thread counts into its own slot, so no lock is needed; the
// endpoint adds the slots up.
//
// Usage: ./lg_meter THREADS [INCREMENTS_PER_THREAD]
// Prints the wall time and the throughput in million increments per second.
#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

namespace {

constexpr int kMaxThreads = 64;

struct Slot {
    std::atomic<uint64_t> requests{0};
};

Slot slots[kMaxThreads];

} // namespace

int main(int argc, char **argv)
{
    int threads = argc > 1 ? std::atoi(argv[1]) : 4;
    long per_thread = argc > 2 ? std::atol(argv[2]) : 50000000;
    if (threads < 1 || threads > kMaxThreads) return 2;

    auto t0 = std::chrono::steady_clock::now();
    std::vector<std::thread> pool;
    for (int t = 0; t < threads; ++t)
        pool.emplace_back([t, per_thread] {
            for (long i = 0; i < per_thread; ++i)
                slots[t].requests.fetch_add(1, std::memory_order_relaxed);
        });
    for (auto &th : pool) th.join();
    double s = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();

    uint64_t total = 0;
    for (int t = 0; t < threads; ++t) total += slots[t].requests.load();
    std::printf("lg_meter: %2d threads  %.3f s  %7.1f M incr/s  total %llu\n",
                threads, s, total / s / 1e6, (unsigned long long)total);
    return total == (uint64_t)threads * per_thread ? 0 : 1;
}
