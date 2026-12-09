import os

os.environ.setdefault("TRITON_INTERPRET", "1")   # CPU unless told otherwise

import pytest
import torch

from fused_add_rmsnorm import fused_add_rmsnorm
from reference import add_rmsnorm_reference

INTERPRETED = os.environ.get("TRITON_INTERPRET") == "1"
DEVICE = "cpu" if INTERPRETED else "cuda"
# Output tolerance per dtype: a few units in the last place of that dtype.
TOL = {torch.float32: 1e-5, torch.float16: 2e-3, torch.bfloat16: 1.6e-2}


def run_both(rows, n, dtype, seed=0, scale=1.0):
    g = torch.Generator().manual_seed(seed)
    x = (torch.randn(rows, n, generator=g) * scale).to(dtype).to(DEVICE)
    r = (torch.randn(rows, n, generator=g) * scale).to(dtype).to(DEVICE)
    w = torch.randn(n, generator=g).to(dtype).to(DEVICE)
    y_ref, r_ref = add_rmsnorm_reference(x, r, w)
    x_k, r_k = x.clone(), r.clone()
    fused_add_rmsnorm(x_k, r_k, w)
    return x_k, r_k, y_ref, r_ref


@pytest.mark.parametrize("dtype", [torch.float32, torch.float16, torch.bfloat16], ids=["fp32", "fp16", "bf16"])
@pytest.mark.parametrize("rows,n", [(1, 1024), (7, 1024), (3, 1000), (2, 4096), (5, 17)])
def test_matches_reference(rows, n, dtype):
    y, r, y_ref, r_ref = run_both(rows, n, dtype)
    if dtype == torch.bfloat16 and INTERPRETED:
        # Triton 3.9.0's CPU interpreter rounds FP32 -> BF16 towards zero, PyTorch to
        # nearest even, so the stored residual may differ by one BF16 step (2**-7 relative).
        torch.testing.assert_close(r, r_ref, rtol=2**-7, atol=0)
    else:
        # The residual is an add and one rounding in both versions: it must be bit-exact.
        assert torch.equal(r, r_ref)
    torch.testing.assert_close(y, y_ref, rtol=TOL[dtype], atol=TOL[dtype])


def test_zero_row_gives_zero_not_nan():
    x = torch.zeros(1, 64, device=DEVICE)
    r = torch.zeros(1, 64, device=DEVICE)
    w = torch.ones(64, device=DEVICE)
    fused_add_rmsnorm(x, r, w)
    assert torch.equal(x, torch.zeros_like(x))


def test_large_values_do_not_overflow_in_fp16():
    # 300^2 * 1024 would overflow FP16 (max 65504) if the sum of squares were kept in FP16.
    y, r, y_ref, r_ref = run_both(2, 1024, torch.float16, scale=300.0)
    assert torch.isfinite(y).all()
    torch.testing.assert_close(y, y_ref, rtol=TOL[torch.float16], atol=TOL[torch.float16])


def test_rows_are_independent():
    # Changing one row must not change another: catches a wrong row stride.
    x = torch.randn(4, 256, device=DEVICE)
    r = torch.randn(4, 256, device=DEVICE)
    w = torch.randn(256, device=DEVICE)
    a_x, a_r = x.clone(), r.clone()
    fused_add_rmsnorm(a_x, a_r, w)
    x[2] += 1.0
    b_x, b_r = x.clone(), r.clone()
    fused_add_rmsnorm(b_x, b_r, w)
    for i in (0, 1, 3):
        assert torch.equal(a_x[i], b_x[i])
