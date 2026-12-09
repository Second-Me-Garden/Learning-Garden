"""Time the fused kernel against the unfused PyTorch reference on a CUDA GPU.

Effective bandwidth counts the bytes the fused kernel must move per call:
read x, residual and weight, write residual and y.
"""
import sys

import torch

if not torch.cuda.is_available():
    sys.exit("bench.py needs a CUDA GPU (Ampere or newer for Triton); "
             "the CPU interpreter checks correctness only and says nothing about speed.")

import triton.testing

from fused_add_rmsnorm import fused_add_rmsnorm
from reference import add_rmsnorm_reference

HIDDEN = 1024                       # Qwen3-0.6B, as in Phase 5
DTYPE = torch.bfloat16
PEAK_GBPS = 300.0                   # NVIDIA L4 product page; change for another card


def main():
    print(torch.cuda.get_device_name(), "torch", torch.__version__)
    print(f"{'tokens':>7} {'fused us':>9} {'eager us':>9} {'speedup':>8} {'fused GB/s':>11} {'of peak':>8}")
    for tokens in (1, 8, 64, 256, 1024, 4096, 16384):
        x = torch.randn(tokens, HIDDEN, device="cuda", dtype=DTYPE)
        r = torch.randn_like(x)
        w = torch.randn(HIDDEN, device="cuda", dtype=DTYPE)
        t_fused = triton.testing.do_bench(lambda: fused_add_rmsnorm(x, r, w))
        t_eager = triton.testing.do_bench(lambda: add_rmsnorm_reference(x, r, w))
        nbytes = (4 * tokens * HIDDEN + HIDDEN) * x.element_size()
        gbps = nbytes / (t_fused * 1e-3) / 1e9
        print(f"{tokens:>7} {t_fused * 1e3:>9.1f} {t_eager * 1e3:>9.1f} {t_eager / t_fused:>7.2f}x"
              f" {gbps:>11.1f} {gbps / PEAK_GBPS:>7.0%}")


if __name__ == "__main__":
    main()
