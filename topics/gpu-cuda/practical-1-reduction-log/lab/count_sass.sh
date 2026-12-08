#!/bin/sh
# Count the key SASS instructions of each kernel in a CUDA binary: global loads (LDG),
# barriers (BAR), warp shuffles (SHFL) and reductions/atomics to memory (RED, ATOM).
# Usage: sh count_sass.sh bench    (static counts: an instruction inside a loop counts once)
cuobjdump -sass "$1" | awk '
  /Function :/ { f = $3; sub(/^_Z[0-9]+/, "", f); sub(/PKfPfi$/, "", f) }
  /\*\/ / { for (i = 1; i <= NF; i++) if ($i ~ /^(LDG|BAR|SHFL|RED|ATOM)/) { c[f " " $i]++; break } }
  END { for (k in c) print k, c[k] }' | sort
