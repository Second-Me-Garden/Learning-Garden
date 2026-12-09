// lg_bank.cpp: wallet transfers between accounts.
// Each account has its own lock, so transfers between different pairs of
// accounts run in parallel.
//
// Usage: ./lg_bank THREADS TRANSFERS_PER_THREAD
// Prints the total balance at the end; money is neither made nor lost,
// so it must equal ACCOUNTS * 1000.
#include <cstdio>
#include <cstdlib>
#include <mutex>
#include <random>
#include <thread>
#include <vector>

namespace {

constexpr int kAccounts = 8;

struct Account {
    std::mutex lock;
    long balance = 1000;
};

Account accounts[kAccounts];

// Move amount from one account to another if the source can pay.
bool transfer(Account &from, Account &to, long amount)
{
    std::lock_guard<std::mutex> a(from.lock);
    std::lock_guard<std::mutex> b(to.lock);
    if (from.balance < amount) return false;
    from.balance -= amount;
    to.balance += amount;
    return true;
}

} // namespace

int main(int argc, char **argv)
{
    int threads = argc > 1 ? std::atoi(argv[1]) : 4;
    int per_thread = argc > 2 ? std::atoi(argv[2]) : 100000;

    std::vector<std::thread> pool;
    for (int t = 0; t < threads; ++t)
        pool.emplace_back([t, per_thread] {
            std::mt19937 rng(1234 + t);
            std::uniform_int_distribution<int> pick(0, kAccounts - 1);
            for (int i = 0; i < per_thread; ++i) {
                int a = pick(rng), b = pick(rng);
                if (a == b) continue;
                transfer(accounts[a], accounts[b], 1 + i % 50);
            }
        });
    for (auto &th : pool) th.join();

    long total = 0;
    for (auto &acc : accounts) total += acc.balance;
    std::printf("lg_bank: %d threads x %d transfers, total %ld (want %d)\n",
                threads, per_thread, total, kAccounts * 1000);
    return total == kAccounts * 1000 ? 0 : 1;
}
