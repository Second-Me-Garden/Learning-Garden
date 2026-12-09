# LLM Inference Kernels — practical track (authoring spec)

Topic id `llm-inference-kernels`, folders `topics/llm-inference-kernels/practical-N-<slug>/`, progress keys
`llm/practical-N` (N from 1). Part of the site-wide plan in `PRACTICAL_TRACKS.md`; page rules in
`PAGE_CONTRACT.md` ("Practical stage pages"). Started on the Founder's message of 2026-12-07.

## Why this track exists

The nine phases read SGLang v0.5.22 and its kernel libraries and measure them on a rented L4. A learner
finishes able to explain why a fusion or a KV layout matters, but has not yet written a kernel that someone
else can run, test and question. The track adds that, one portfolio piece per stage. Job postings for this
track have not been read yet; read and cite them (as `PARALLEL_PRACTICAL_SYLLABUS.md` does) before Practical 2.

## GPU policy

Founder's choice (decision card, 2026-12-07): 「先写，CPU 能验的先验」. Correctness runs on the CPU under
`TRITON_INTERPRET=1`, locally and in `.github/workflows/llm-practical.yml` (x86 and arm64 Linux,
`python:3.12`). Every GPU figure on a page is marked 未运行 / not run. Renting a GPU is a money decision for
the learner, never a lab step, so every stage has a route that counts as done without one.

Interpreter facts measured on Triton 3.9.0 (2026-12-07), stated on the page where they matter:
- FP32 → BF16 conversion rounds towards zero (PyTorch rounds to nearest even), even with
  `fp_downcast_rounding="rtne"`; bit-exact BF16 checks must be relaxed under the interpreter.
- BF16 is stored as `uint16` (`interpreter.py`, "bfloat16 types are stored as uint16"), so arithmetic done
  directly in BF16 is meaningless there (NaN from `sqrt`). Only conversions to and from FP32 are trustworthy.
- Triton ships Linux x86_64 and aarch64 wheels only; learners on the Mac work in a `python:3.12` container.

## Stages

| Stage | Folder | Work delivered | Estimate |
| --- | --- | --- | --- |
| Practical 1 | `practical-1-fused-add-rmsnorm` | Triton kernel, reference, 18 tests, bench script, design note | 2 weeks |
| Practical 2 | (planned) | paged-attention decode kernel in Triton against a reference | 3 weeks |
| Practical 3 | (planned) | SGLang serving benchmark with a written analysis | 2 weeks |
| Practical 4 | (planned) | upstream contribution to SGLang or FlashInfer (local route counts as done) | 3 weeks |

### Practical 1 · A fused kernel you can defend

- **Task**: `fused_add_rmsnorm(x, residual, weight, eps)` in Triton, in place, same contract as SGLang's
  `RMSNorm.forward_native` (v0.5.22): the residual is stored rounded, the norm uses the FP32 sum.
- **Tests**: FP32/FP16/BF16 × five shapes (two not powers of two), zero row, FP16 large values, row independence.
- **Deliberate mistakes**: divide by `BLOCK` (caught by FP32/FP16 at n = 1000; BF16 at n = 1000 passes, a
  1.2% error under a 1.6% tolerance); sum of squares from the stored FP16/BF16 value (caught by the FP16
  large-value test; BF16 failures are an interpreter artefact, explained on the page).
- **Byte count**: 8 KiB per token fused, 10 KiB two kernels; 33.6 MB and ≥ 112 µs for 4096 tokens at the
  L4's 300 GB/s (estimate). `bench.py` refuses to run without CUDA; its GPU table is not run.
- **Done when**: the six acceptance criteria on the page.

### Practicals 2 to 4

One paragraph each until they are built.

- **2 · Paged-attention decode.** One query token per sequence against a paged KV cache with Phase 1's
  `indptr`/`indices` contract; reference in PyTorch; tests for ragged lengths and page boundaries under the
  interpreter; a byte count for the decode step.
- **3 · A serving benchmark.** SGLang's bench scripts on a rented GPU (or the local route: the analysis plan
  and the predictions only); throughput–latency curves, radix-cache hit rates, an analysis that explains them.
- **4 · An upstream contribution.** A small test, fix or docs change prepared against a pinned commit;
  finishing locally counts as done; posting is the learner's own choice after the page says what becomes public.
