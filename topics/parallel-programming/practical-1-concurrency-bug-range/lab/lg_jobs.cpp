// lg_jobs.cpp: a job queue between one dispatcher thread and a pool of
// workers. Jobs are kept in a fixed array and handed out newest first.
//
// Usage: ./lg_jobs WORKERS JOBS
// Every job adds its number to a checksum; the run must end with the sum
// of 1..JOBS.
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <mutex>
#include <thread>
#include <vector>

namespace {

class JobQueue {
public:
    explicit JobQueue(size_t capacity) : slots_(capacity) {}

    void push(long job)
    {
        std::unique_lock<std::mutex> lk(m_);
        while (count_ == slots_.size()) space_.wait(lk);
        slots_[count_++] = job;
        ready_.notify_all();
    }

    // Returns false once the queue is closed and empty.
    bool pop(long &job)
    {
        std::unique_lock<std::mutex> lk(m_);
        if (count_ == 0 && !closed_) ready_.wait(lk);
        if (count_ == 0 && closed_) return false;
        job = slots_[--count_];
        space_.notify_one();
        return true;
    }

    void close()
    {
        std::lock_guard<std::mutex> lk(m_);
        closed_ = true;
        ready_.notify_all();
    }

private:
    std::mutex m_;
    std::condition_variable ready_, space_;
    std::vector<long> slots_;
    size_t count_ = 0;
    bool closed_ = false;
};

} // namespace

int main(int argc, char **argv)
{
    int workers = argc > 1 ? std::atoi(argv[1]) : 4;
    long jobs = argc > 2 ? std::atol(argv[2]) : 200000;

    JobQueue q(64);
    std::mutex sum_lock;
    long sum = 0;

    std::vector<std::thread> pool;
    for (int w = 0; w < workers; ++w)
        pool.emplace_back([&] {
            long job, local = 0;
            while (q.pop(job)) local += job;
            std::lock_guard<std::mutex> g(sum_lock);
            sum += local;
        });
    for (long j = 1; j <= jobs; ++j) q.push(j);
    q.close();
    for (auto &th : pool) th.join();

    long want = jobs * (jobs + 1) / 2;
    std::printf("lg_jobs: %d workers, %ld jobs, checksum %ld (want %ld)\n",
                workers, jobs, sum, want);
    return sum == want ? 0 : 1;
}
