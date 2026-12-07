// lg_config.cpp: the price table that every request thread reads.
// The table is built on first use, so that a process that never serves a
// price request never pays for building it.
//
// Usage: ./lg_config THREADS ROUNDS
// Each round starts THREADS request threads at once; every thread looks up
// all prices and adds them up. All sums must equal the expected total.
#include <cstdio>
#include <cstdlib>
#include <mutex>
#include <thread>
#include <vector>

namespace {

constexpr int kItems = 4096;

struct PriceTable {
    std::vector<long> price;
    explicit PriceTable(int n) : price(n) {
        for (int i = 0; i < n; ++i) price[i] = 100 + i % 97;
    }
};

PriceTable *table = nullptr;
bool table_ready = false;
std::mutex table_lock;

// Build the table once; afterwards return it without taking the lock.
const PriceTable &prices()
{
    if (!table_ready) {
        std::lock_guard<std::mutex> g(table_lock);
        if (!table_ready) {
            table = new PriceTable(kItems);
            table_ready = true;
        }
    }
    return *table;
}

long expected_total()
{
    long t = 0;
    for (int i = 0; i < kItems; ++i) t += 100 + i % 97;
    return t;
}

void reset()
{
    delete table;
    table = nullptr;
    table_ready = false;
}

} // namespace

int main(int argc, char **argv)
{
    int threads = argc > 1 ? std::atoi(argv[1]) : 8;
    int rounds = argc > 2 ? std::atoi(argv[2]) : 200;
    const long want = expected_total();
    long bad = 0;

    for (int r = 0; r < rounds; ++r) {
        std::vector<long> sums(threads);
        std::vector<std::thread> pool;
        for (int t = 0; t < threads; ++t)
            pool.emplace_back([&sums, t] {
                const PriceTable &p = prices();
                long s = 0;
                for (long v : p.price) s += v;
                sums[t] = s;
            });
        for (auto &th : pool) th.join();
        for (long s : sums)
            if (s != want) ++bad;
        reset();   // the next round builds the table again
    }
    std::printf("lg_config: %d rounds x %d threads, %ld wrong sums\n",
                rounds, threads, bad);
    return bad ? 1 : 0;
}
