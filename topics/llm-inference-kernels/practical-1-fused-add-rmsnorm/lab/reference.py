"""The unfused PyTorch version, written the way SGLang's RMSNorm.forward_native does it."""
import torch


def add_rmsnorm_reference(x, residual, weight, eps=1e-6):
    """Return (y, new_residual); the inputs are not modified."""
    orig_dtype = x.dtype
    s = x.to(torch.float32) + residual.to(torch.float32)
    new_residual = s.to(orig_dtype)          # returned, but the norm below uses the FP32 s
    variance = s.pow(2).mean(dim=-1, keepdim=True)
    y = s * torch.rsqrt(variance + eps)
    y = (y * weight.to(torch.float32)).to(orig_dtype)
    return y, new_residual
