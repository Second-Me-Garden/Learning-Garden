"""Residual add + RMSNorm in one Triton kernel.

Same contract as SGLang's fused_add_rmsnorm: both tensors are updated in place.
    s        =  x + residual                       (in FP32)
    residual <- s, rounded to the input dtype
    x        <- s / sqrt(mean(s^2) + eps) * weight, rounded to the input dtype
The norm uses the FP32 sum, not the rounded residual, whatever the input dtype.
Set TRITON_INTERPRET=1 to run it on the CPU (correctness only, no timing).
"""
import torch
import triton
import triton.language as tl


@triton.jit
def _fused_add_rmsnorm_kernel(
    x_ptr, r_ptr, w_ptr,          # x and residual: [rows, n]; weight: [n]
    stride_x, stride_r,           # elements between the starts of two rows
    n, eps,
    BLOCK: tl.constexpr,          # power of two >= n; one program handles one row
):
    row = tl.program_id(0)
    cols = tl.arange(0, BLOCK)
    mask = cols < n               # BLOCK may be larger than n: never touch the extra lanes

    x = tl.load(x_ptr + row * stride_x + cols, mask=mask, other=0.0).to(tl.float32)
    r = tl.load(r_ptr + row * stride_r + cols, mask=mask, other=0.0).to(tl.float32)
    s = x + r                     # FP32
    # The new residual is stored in the input dtype, but the norm is computed from
    # the FP32 sum, as SGLang's RMSNorm.forward_native does.
    s_stored = s.to(r_ptr.dtype.element_ty)
    tl.store(r_ptr + row * stride_r + cols, s_stored, mask=mask)

    mean_sq = tl.sum(s * s, axis=0) / n           # divide by n, not by BLOCK
    inv_rms = 1.0 / tl.sqrt(mean_sq + eps)
    w = tl.load(w_ptr + cols, mask=mask, other=0.0).to(tl.float32)
    y = s * inv_rms * w
    tl.store(x_ptr + row * stride_x + cols, y.to(x_ptr.dtype.element_ty), mask=mask)


def fused_add_rmsnorm(x: torch.Tensor, residual: torch.Tensor, weight: torch.Tensor,
                      eps: float = 1e-6) -> None:
    """Update residual and x in place. x, residual: [..., n]; weight: [n]."""
    assert x.shape == residual.shape and x.shape[-1] == weight.shape[0]
    assert x.dtype == residual.dtype
    n = x.shape[-1]
    x2 = x.view(-1, n)
    r2 = residual.view(-1, n)
    assert x2.stride(-1) == 1 and r2.stride(-1) == 1, "the last dimension must be contiguous"
    block = triton.next_power_of_2(n)
    _fused_add_rmsnorm_kernel[(x2.shape[0],)](
        x2, r2, weight, x2.stride(0), r2.stride(0), n, eps, BLOCK=block)
