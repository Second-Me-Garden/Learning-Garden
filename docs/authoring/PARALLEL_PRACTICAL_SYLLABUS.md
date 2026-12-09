# Parallel Programming — practical track (authoring spec)

Topic id `parallel-programming`, folders `topics/parallel-programming/practical-N-<slug>/`, progress keys
`par/practical-N` (N from 1). Part of the site-wide plan in `PRACTICAL_TRACKS.md`; page rules in
`PAGE_CONTRACT.md` ("Practical stage pages"). Started on the Founder's message of 2026-12-07.

## Why this track exists

The eight phases teach the mechanisms and measure them on the lab Mac, one idea per lab. A learner finishes
able to explain a data race or a false-sharing slowdown when told where it is, but has not yet found one from
a symptom, written a concurrent library that others could use, or written a performance report. The track
adds those, one portfolio piece per stage.

## What employers ask for (read 2026-12-07)

| Requirement | How the postings put it | Named by |
| --- | --- | --- |
| Performance analysis | profile-driven optimisation; find bottlenecks and fix them in core libraries | Google, Meta |
| Concurrency libraries | thread pools, synchronisation, lock-free data structures, memory allocation | Meta |
| CPU and memory subsystems | CPU microarchitecture; computer architecture, CPU and memory subsystems | Google, Meta |
| Hand tuning | loop optimisation, vectorisation, parallelisation, hardware-specific tuning; x86 and ARM | Meta |
| Measurement | measure the impact of optimisations with statistical analysis; build profiling tools | Google |

Sources: Google, Performance Engineer (`https://jobs.anitab.org/companies/google-24698/jobs/90751929-performance-engineer`,
a job board's copy); Meta, Performance Engineer, Low-level Libraries
(`https://www.themuse.com/jobs/meta/performance-engineer-lowlevel-libraries-b54e92`, a job board's copy).
Postings expire; re-read before quoting, and never quote one on a page as current.

## Stages

| Stage | Folder | Work delivered | Requirement answered | Estimate |
| --- | --- | --- | --- | --- |
| Practical 1 | `practical-1-concurrency-bug-range` | four post-mortems and four fix commits | concurrency, measurement | 2 weeks |
| Practical 2 | (planned) | a work-stealing thread pool library: code, tests, benchmarks | concurrency libraries | 3 weeks |
| Practical 3 | (planned) | a bounded MPMC lock-free queue: code, stress tests, design note | lock-free structures | 3 weeks |
| Practical 4 | (planned) | a performance report with before and after numbers and scripts | performance analysis, hand tuning, measurement | 3 weeks |

### Practical 1 · The concurrency bug range

- **Task**: four small C++20 programs (`lab/`), one planted bug each, a ticket that names only the symptom.
  `lg_config`: broken double-checked locking (`bool table_ready` read outside the lock). `lg_bank`: two
  account locks taken in argument order. `lg_jobs`: `condition_variable::wait` under `if`, so a second
  consumer pops from an empty queue. `lg_meter`: per-thread 8-byte atomic counters packed into one cache
  line. The file names do not name the bugs; the walkthroughs do, behind a fold.
- **Tools**: TSan, ASan, gdb or lldb attached to a hung process, a scaling measurement and `nm -S`.
- **Done when**: the six acceptance criteria on the page; `scripts/parallel-labs/bug-range.sh` checks
  criteria 2 to 5 for the reference fixes in `lab/solutions/`.
- **Diagram**: the four symptoms, each with its first tool and its decisive evidence.

### Practicals 2 to 4

One paragraph each until they are built.

- **2 · A work-stealing thread pool.** `submit`, futures, `parallel_for`; per-worker deques with stealing;
  shutdown that drains; tests under TSan; a benchmark of fork-join `fib` and a parallel loop against OpenMP
  and against a single global queue. Done when the tests pass under TSan three times and the report explains
  the curve.
- **3 · A lock-free queue that holds up.** A bounded MPMC ring buffer with per-slot sequence numbers, written
  with explicit memory orders and a comment per order; a stress test that checks every item arrives exactly
  once and in per-producer order; comparison against a mutex queue at 1 to N threads. Design note says why
  each order is enough.
- **4 · A profile-driven optimisation.** A provided slow program (word frequencies over a text corpus);
  profile with `perf` on Linux or `sample` on the Mac; improve step by step (algorithm, layout, SIMD,
  threads), each step measured with repetitions and a spread. Report plus scripts that reproduce it.

## How the labs were run

| Item | Value (2026-12-07) |
| --- | --- |
| Author's machine | Linux x86_64 cloud sandbox, 4 vCPUs (Intel Xeon 2.30 GHz, no SMT), Ubuntu 24.04 |
| Compiler and debugger | g++ 13.3.0 (TSan and ASan from GCC; Ubuntu's clang 18 has no sanitizer runtimes), GNU gdb 15.1 |
| CI | `.github/workflows/parallel-practical.yml`: `ubuntu-24.04` (x86, 4 vCPUs = 2 cores with SMT), `ubuntu-24.04-arm`, `macos-15` and `macos-26` (virtual M1, 3 cores, Apple clang 21), each running `scripts/parallel-labs/bug-range.sh`; on macOS it also attaches lldb to the hung `lg_bank` |

The lesson phases of this topic were measured on the Founder's Mac; the practical track's outputs come from
the machines above and say so next to the first output block. macOS runner timings are too noisy to quote
(`VERIFICATION.md`); they only confirm direction.

## Verification list

| Page | Claim | Evidence | Checked |
| --- | --- | --- | --- |
| Practical 1 | the plain `lg_config` gives 0 wrong sums on x86; the TSan build reports 5 races (table_ready, vector header, price array, `table`) and exits 66 | sandbox run; `t1.log` quoted on the page | 2026-12-07 ✓ |
| Practical 1 | `lg_bank 4 100000` hangs at 0% CPU; gdb shows a two-thread cycle (holds 1 waits 5, holds 5 waits 1); TSan with 1 thread reports `lock-order-inversion`; TSan with 4 threads deadlocks before reporting | sandbox runs; gdb 15.1 | 2026-12-07 ✓ |
| Practical 1 | macOS TSan (Apple clang 21) prints no lock-order report even with `detect_deadlocks=1`; lldb shows the cycle with `from`/`to` addresses and `__psynch_mutexwait` | `parallel practical` runs on macos-15 and macos-26 | 2026-12-07 ✓ |
| Practical 1 | `lg_jobs` passes with 1 worker, segfaults with 2 and 4; ASan reports a READ 8 bytes before a 512-byte region at `lg_jobs.cpp:34` | sandbox run | 2026-12-07 ✓ |
| Practical 1 | `lg_meter`: `slots` is 0x200 bytes (8 per slot), 0x2000 after the fix; 4 threads 34.5 → 860.3 M/s in the sandbox, 50.1 → 353.7 on the x86 runner (SMT), 146.8 → 950.1 on the arm64 runner | sandbox; runs on `6a46c62` | 2026-12-07 ✓ |
| Practical 1 | every fixed program passes its criterion three times; every handed-out program is reported | `bug-range.sh` on all four runners | 2026-12-07 ✓ |
| Practical 1 | TSan cost 5–15x time and 5–10x memory | clang.llvm.org ThreadSanitizer page | 2026-12-07 ✓ |
