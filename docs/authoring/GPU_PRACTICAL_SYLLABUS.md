# GPU Programming with CUDA — practical track (authoring spec)

Topic id `gpu-cuda`, folders `topics/gpu-cuda/practical-N-<slug>/`, progress keys `gpu/practical-N`
(N from 1). Part of the site-wide plan in `PRACTICAL_TRACKS.md`; page rules in `PAGE_CONTRACT.md`
("Practical stage pages"). Started on the Founder's message of 2026-12-07.

## Why this track exists

The eight phases teach the GPU's model and measure it on Colab and a rented GPU, one idea per lab. A learner
finishes able to explain a coalesced load or a warp stall, but has not yet taken one kernel through a chain of
evidenced optimisations, hunted a GPU bug from a symptom, or shipped an operator others can install. The track
adds those, one portfolio piece per stage. Job postings for this track have not been read yet; read and cite
them (as `PARALLEL_PRACTICAL_SYLLABUS.md` does) before Practical 2.

## GPU policy

Founder's choice (decision card, 2026-12-07): 「先写，CPU 能验的先验」. The author has no NVIDIA GPU. What is
checked without one, locally and in `.github/workflows/gpu-practical.yml` (x86 and arm64 Linux):
- kernel logic on the CPU through `simt_cpu.h` (one `std::thread` per CUDA thread, `std::barrier` for
  `__syncthreads` and for warp shuffles; blocks run in sequence), plain and under ASan/UBSan;
- compilation with nvcc 13.4 (`nvidia/cuda:13.4.3-devel-ubuntu24.04`, amd64 and arm64) for `sm_75`, with the
  `ptxas -v` report and SASS counts from `cuobjdump`.
Every GPU time or result on a page is marked 未运行 / not run, with the output's format but no numbers. The
learner's GPU route is Colab's free T4, so it is not a money decision; profiling (ncu, nsys) still needs a
rented machine and stays optional.

The shim cannot see races between blocks or anything about the CUDA memory model; pages must say so.

## Stages

| Stage | Folder | Work delivered | Estimate |
| --- | --- | --- | --- |
| Practical 1 | `practical-1-reduction-log` | five reduction kernels, CPU check, bench, `LOG.md` | 2 weeks |
| Practical 2 | (planned) | GPU bug range: post-mortems for planted races and out-of-bounds accesses | 2 weeks |
| Practical 3 | (planned) | overlapped pipeline with streams, pinned memory and graphs, Nsight Systems evidence | 3 weeks |
| Practical 4 | (planned) | PyTorch custom operator: CUDA extension, tests, benchmark | 3 weeks |

### Practical 1 · A reduction optimisation log

- **Task**: sum 2^24 floats in five versions (atomic, interleaved, sequential, first-add + shuffles,
  grid-stride + float4), each with hypothesis, change, evidence, result and conclusion in `LOG.md`.
- **Evidence measured 2026-12-08**: ptxas registers 6 / 15 / 10 / 12 / 27, smem 0 / 1024 / 1024 / 1024 / 32 B;
  SASS lines 13 / 62 / 34 / 53 / 194; v4 has 5 `LDG.E.128`; v3 and v4 have 5 and 10 `SHFL.DOWN`.
- **Deliberate mistakes**: v3 without its second bound (plain test fails 5 of 7 lengths, passes 1000 and
  65539 by luck; ASan stops at `reduce.cuh:57`); v4 without the tail loop (fails exactly the 5 lengths that
  are not multiples of 4).
- **Bound**: 64 MiB at 320 GB/s, at least 209.7 µs (estimate).
- **Done when**: the six acceptance criteria on the page.

### Practicals 2 to 4

One paragraph each until they are built. For each, decide first what the CPU shim and nvcc can prove and
what needs a GPU, and write the page so the no-GPU route still counts as done.
