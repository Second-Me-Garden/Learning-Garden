# Practical tracks across the site (authoring plan)

On 2026-12-07 the Founder asked for practical, job-market projects in every course where they fit, with
Claude owning the overall structure, and for very detailed explanations of the process:
「如果可以，给可以添加实战经验的课程添加实战经验的project。整体你来整合。需要保证学生能有很详细的过程解释」.
This file is the plan that ties the five tracks together. Page rules are in `PAGE_CONTRACT.md` ("Practical
stage pages"); each track has its own syllabus with stages, labs and a verification list.

## The shape every track shares

- **Where it lives**: inside its topic, after the last lesson, as `topics/<topic>/practical-N-<slug>/`.
  The overview lists it under `h2#practical`; the hub card links it in one line; the last lesson's forward
  link points at Practical 1. No track gets a hub card of its own (kernel decision 4, 2026-11-21, applied to
  all tracks).
- **What a stage is**: a task, numbered acceptance criteria someone else can check, and one piece of work
  that can go on a CV: post-mortems, a tested repository, a performance report, a patch.
- **How it teaches**: background only as far as the task needs, a warm-up with real output, then the task
  with folded hints and a folded step-by-step walkthrough that writes out the whole process (why, command,
  real output, how to check, common mistake). Learners try first; nobody is left without the full process.
- **Honesty**: every output on a page comes from a real run, dated, with the machine named. What could not be
  run is marked 未运行 / not run.
- **Public actions are the learner's choice**: posting a patch, opening an upstream pull request or a public
  issue has a local route that counts as done (kernel decision 1, applied to all tracks). Nothing is sent on a
  learner's behalf.

## Where the labs run

| Track | Learner's machine | Author's runs | CI |
| --- | --- | --- | --- |
| Kernel | Mac + arm64 QEMU guest | Linux sandbox (cross-built arm64, QEMU TCG) | `kernel-labs.yml` |
| Parallel | Mac (Apple clang, lldb) or Linux (g++, gdb) | Linux x86 sandbox | `parallel-practical.yml`: x86 and arm64 Linux, macos-15 and macos-26 |
| ROS 2 | the `ros2-lab` container on the Mac; Docker Desktop for the image | `ros:jazzy-ros-base` container in the Linux sandbox | `ros2-practical.yml`: setup-ros + colcon, and the Docker image, on x86 and arm64 Linux |
| GPU (CUDA) | Colab / rented NVIDIA GPU; nvcc in the CUDA container on the Mac | kernel logic through the CPU SIMT shim (`simt_cpu.h`), `nvcc` in the CUDA container; no GPU, GPU output 未运行 | `gpu-practical.yml`: CPU shim (plain, ASan) and nvcc for sm_75, x86 and arm64 Linux |
| LLM inference | rented NVIDIA GPU, or `python:3.12` container on the Mac for the interpreter | Triton kernels under the CPU interpreter, reference checks; GPU output 未运行 | `llm-practical.yml`: x86 and arm64 Linux, `TRITON_INTERPRET=1` |

Founder's choice for the two GPU tracks (decision card, 2026-12-07): 「先写，CPU 能验的先验」. Verify on CPU
whatever can be verified there; mark GPU-only output not run; he may fill it in later on Colab.

## The tracks

Job requirements were read on 2026-12-07 (postings and sources in each syllabus). Each row below is one
stage; a stage is built and merged one PR at a time, and the overview marks the rest 筹备中 / Planned.

### Kernel Engineering (8 stages, `KERNEL_PRACTICAL_SYLLABUS.md`)

Upstream workflow · debugging range · fix a real bug · driver from nothing · performance investigation ·
CI, bisection and backports · the Apple side (on hold, decision 2) · portfolio and interviews. Practicals 1
and 2 are built (PR #20); they get the step-by-step walkthroughs this plan adds.

### Parallel Programming (4 stages, `PARALLEL_PRACTICAL_SYLLABUS.md`)

1. The concurrency bug range: four programs, four symptoms (race, deadlock, condition-variable misuse, false
   sharing); four post-mortems. **Built.**
2. A work-stealing thread pool: a library with tests and benchmarks against OpenMP.
3. A lock-free queue that holds up: bounded MPMC queue, stress and correctness tests, design note.
4. A profile-driven optimisation: a slow program made fast step by step, with a report and scripts.

### ROS 2 (4 stages, `ROS2_PRACTICAL_SYLLABUS.md`)

1. A package you could ship: a C++ node with parameters, launch file, unit and launch tests, a Dockerfile and
   a green CI on GitHub Actions.
2. A simulated robot on a mission: URDF, Gazebo Harmonic headless, Nav2 and SLAM, a scripted mission, a bag
   and a report.
3. The field-issue range: recorded scenarios with planted faults (QoS mismatch, executor deadlock, TF timing,
   a slow callback); post-mortems.
4. Latency and real-time: measure end-to-end latency across executors and middlewares, report with numbers.

### GPU Programming with CUDA (4 stages, syllabus `GPU_PRACTICAL_SYLLABUS.md`; Practical 1 built)

1. A kernel optimisation log: a reduction taken through five versions, with CPU-checked correctness and
   compile evidence (ptxas, SASS); GPU timing on Colab's free T4.
2. The GPU bug range: planted races and out-of-bounds accesses for `compute-sanitizer`.
3. An overlapped pipeline: streams, pinned memory and CUDA graphs, measured with Nsight Systems.
4. A PyTorch custom operator: CUDA extension with tests against the reference and a benchmark.

### LLM Inference Kernels (4 stages, syllabus `LLM_PRACTICAL_SYLLABUS.md`; Practical 1 built)

1. A fused kernel in Triton: residual-add + RMSNorm, tested against PyTorch (CPU interpreter) and
   benchmarked on a GPU.
2. A paged-attention decode kernel in Triton against a reference, with the KV layout of Phase 1.
3. A serving benchmark: SGLang throughput and latency curves, radix-cache hits, a written analysis.
4. An upstream contribution to SGLang or FlashInfer (local route counts as done).

## Order of work

1. This plan, the shared page rules, the hub and overview integration, and Parallel Practical 1 (one PR,
   stacked on PR #20 because it reuses the practical page machinery that PR adds).
2. ROS 2 Practical 1.
3. The step-by-step walkthroughs for kernel Practicals 1 and 2 (on PR #20's branch).
4. The first stages of the GPU and LLM tracks, CPU-verified.
5. The remaining stages, one PR per stage, after the Founder has seen the first ones.
