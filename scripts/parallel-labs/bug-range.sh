#!/usr/bin/env bash
# Checks the Parallel Programming Practical 1 range (the concurrency bug range):
# every program as handed out shows its symptom and is reported by its tool,
# and every program with its reference fix is clean three times in a row.
#
# Usage: scripts/parallel-labs/bug-range.sh [WORKDIR]
# Needs a C++20 compiler with ThreadSanitizer and AddressSanitizer: g++ on
# Linux, Apple clang on macOS. Set CXX to choose another compiler.
# Prints PASS or FAIL per check and exits non-zero if any check failed.
set -uo pipefail

here=$(cd "$(dirname "$0")/../.." && pwd)
lab="$here/topics/parallel-programming/practical-1-concurrency-bug-range/lab"
work=${1:-$(mktemp -d)}
CXX=${CXX:-c++}
flags="-std=c++20 -g -pthread"
fails=0

pass() { echo "PASS  $*"; }
fail() { echo "FAIL  $*"; fails=$((fails + 1)); }

# run_limited SECONDS CMD...: run CMD, kill it after SECONDS; exit status 124 on timeout.
# (macOS has no timeout(1), so this is done by hand.)
run_limited() {
  local secs=$1; shift
  "$@" & local pid=$!
  ( sleep "$secs"; kill -9 "$pid" 2>/dev/null ) & local guard=$!
  wait "$pid" 2>/dev/null; local rc=$?
  if kill -0 "$guard" 2>/dev/null; then kill "$guard" 2>/dev/null; wait "$guard" 2>/dev/null; return $rc; fi
  return 124
}

mkdir -p "$work/handed-out" "$work/fixed"
cp "$lab"/*.cpp "$work/handed-out/"
cp "$lab"/*.cpp "$work/fixed/"
( cd "$work/fixed" && for p in "$lab"/solutions/*.patch; do patch -p1 -s < "$p" || exit 1; done ) \
  || { echo "FAIL  a reference patch does not apply"; exit 1; }

build() { # DIR NAME VARIANT
  local d=$1 n=$2 v=$3 extra=""
  case $v in
    plain) extra="-O2" ;;
    tsan)  extra="-O1 -fsanitize=thread" ;;
    asan)  extra="-O1 -fsanitize=address -fno-omit-frame-pointer" ;;
  esac
  $CXX $flags $extra "$d/$n.cpp" -o "$d/$n.$v" 2> "$d/$n.$v.build.log" \
    || { cat "$d/$n.$v.build.log"; return 1; }
}

echo "== compiler: $($CXX --version | head -n 1)"
echo "== machine: $(uname -sm), $(getconf _NPROCESSORS_ONLN 2>/dev/null || sysctl -n hw.ncpu) CPUs"
for d in handed-out fixed; do
  for n in lg_config lg_bank lg_jobs lg_meter; do
    for v in plain tsan asan; do
      [ "$n" = lg_meter ] && [ "$v" != plain ] && continue
      build "$work/$d" "$n" "$v" || fail "build $d/$n ($v)"
    done
  done
done
H="$work/handed-out" F="$work/fixed"

echo "== ticket 1: lg_config"
run_limited 120 "$H/lg_config.tsan" 8 20 > "$H/config.tsan.log" 2>&1
grep -q "WARNING: ThreadSanitizer: data race" "$H/config.tsan.log" && grep -q "table_ready" "$H/config.tsan.log" \
  && pass "handed out: TSan reports a data race on table_ready" || fail "handed out: no TSan report"
for i in 1 2 3; do
  run_limited 120 "$F/lg_config.tsan" 8 200 > "$F/config.tsan.$i.log" 2>&1; rc=$?
  { [ $rc -eq 0 ] && ! grep -q "WARNING: ThreadSanitizer" "$F/config.tsan.$i.log"; } \
    && pass "fixed, run $i: exit 0, no TSan report" || { fail "fixed, run $i: exit $rc"; head -n 20 "$F/config.tsan.$i.log"; }
done

echo "== ticket 2: lg_bank"
run_limited 20 "$H/lg_bank.plain" 4 100000 > "$H/bank.plain.log" 2>&1; rc=$?
[ $rc -eq 124 ] && pass "handed out: 4 threads hang (killed after 20 s)" || fail "handed out: exit $rc, no hang"
# Deadlock detection is on by default in TSan on Linux; on macOS it has to be asked for.
TSAN_OPTIONS="${TSAN_OPTIONS:-} detect_deadlocks=1" run_limited 60 "$H/lg_bank.tsan" 1 1000 > "$H/bank.tsan.log" 2>&1
if grep -q "lock-order-inversion" "$H/bank.tsan.log"; then
  pass "handed out: TSan reports a lock-order inversion with 1 thread"
elif [ "$(uname -s)" = Darwin ]; then
  # Apple clang's TSan printed no lock-order report on the GitHub Macs (2026-12-07), even with
  # detect_deadlocks=1; the page's Mac route finds this bug with lldb instead.
  echo "NOTE  handed out: no lock-order report from TSan on macOS (expected there; lldb is the Mac route)"
else
  fail "handed out: no lock-order report"
fi
for i in 1 2 3; do
  run_limited 60 "$F/lg_bank.plain" 4 100000 > "$F/bank.plain.$i.log" 2>&1; rc=$?
  run_limited 120 "$F/lg_bank.tsan" 4 20000 > "$F/bank.tsan.$i.log" 2>&1; rt=$?
  { [ $rc -eq 0 ] && [ $rt -eq 0 ] && ! grep -q "WARNING: ThreadSanitizer" "$F/bank.tsan.$i.log"; } \
    && pass "fixed, run $i: $(cat "$F/bank.plain.$i.log"); TSan silent" || { fail "fixed, run $i: exit $rc / $rt"; head -n 20 "$F/bank.tsan.$i.log"; }
done

echo "== ticket 3: lg_jobs"
run_limited 60 "$H/lg_jobs.asan" 4 200000 > "$H/jobs.asan.log" 2>&1
grep -q "AddressSanitizer: heap-buffer-overflow" "$H/jobs.asan.log" \
  && pass "handed out: ASan reports a heap-buffer-overflow" || fail "handed out: no ASan report"
for i in 1 2 3; do
  run_limited 60 "$F/lg_jobs.asan" 4 200000 > "$F/jobs.asan.$i.log" 2>&1; ra=$?
  run_limited 120 "$F/lg_jobs.tsan" 4 20000 > "$F/jobs.tsan.$i.log" 2>&1; rt=$?
  { [ $ra -eq 0 ] && [ $rt -eq 0 ] && ! grep -q "Sanitizer" "$F/jobs.asan.$i.log" "$F/jobs.tsan.$i.log"; } \
    && pass "fixed, run $i: $(cat "$F/jobs.asan.$i.log"); ASan and TSan silent" || { fail "fixed, run $i: exit $ra / $rt"; head -n 20 "$F/jobs.asan.$i.log"; }
done

echo "== ticket 4: lg_meter (scaling; T = number of CPUs, at most 8)"
cpus=$(getconf _NPROCESSORS_ONLN 2>/dev/null || sysctl -n hw.ncpu); T=$(( cpus < 8 ? cpus : 8 ))
rate() { "$1" "$2" | awk '{for (i = 1; i <= NF; i++) if ($i == "M") print $(i - 1)}'; }
for d in handed-out fixed; do
  r1=$(rate "$work/$d/lg_meter.plain" 1); rT=$(rate "$work/$d/lg_meter.plain" "$T")
  echo "      $d: 1 thread $r1 M/s, $T threads $rT M/s"
  eval "r1_${d//-/_}=$r1 rT_${d//-/_}=$rT"
done
# Each thread does the same work, so perfect scaling gives T times the 1-thread rate. Machines
# with SMT (two hardware threads per core, as on GitHub's x86 runners) cannot reach that, so the
# fixed program is compared with the handed-out one instead: at least 3 times its rate at T
# threads, and faster than one thread alone.
awk -v a="$rT_handed_out" -v b="$r1_handed_out" 'BEGIN { exit !(a < b) }' \
  && pass "handed out: $T threads are slower together than 1 thread alone" || fail "handed out: no slowdown, no false sharing seen"
awk -v a="$rT_fixed" -v h="$rT_handed_out" -v b="$r1_fixed" 'BEGIN { exit !(a >= 3 * h && a > b) }' \
  && pass "fixed: $T threads are at least 3 times the handed-out rate and beat 1 thread" || fail "fixed: still scales badly"

echo "== $fails failed check(s); logs in $work"
exit $(( fails > 0 ))
