#!/usr/bin/env python3
"""Independent matrix oracle. Recomputes the reference tensor and checks a candidate output."""
from __future__ import annotations

import argparse
import math
import struct
import sys


def splitmix64(state: int) -> tuple[int, int]:
    state = (state + 0x9E3779B97F4A7C15) & 0xFFFFFFFFFFFFFFFF
    z = state
    z = ((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9) & 0xFFFFFFFFFFFFFFFF
    z = ((z ^ (z >> 27)) * 0x94D049BB133111EB) & 0xFFFFFFFFFFFFFFFF
    return state, z ^ (z >> 31)


def next_unit(state: int) -> tuple[int, float]:
    state, z = splitmix64(state)
    return state, ((z >> 11) * (1.0 / 9007199254740992.0)) * 2.0 - 1.0


def reference(family: str, m: int, n: int, k: int, batch: int, seed: int) -> list[float]:
    state = seed if seed else 1
    a = []
    for _ in range(batch * m * k):
        state, v = next_unit(state)
        a.append(v)
    b = []
    for _ in range(batch * k * n):
        state, v = next_unit(state)
        b.append(v)
    bias = []
    for _ in range(n):
        state, v = next_unit(state)
        bias.append(v)
    fused = family == "fused_gemm_bias_relu"
    out: list[float] = []
    for bi in range(batch):
        for i in range(m):
            for j in range(n):
                acc = 0.0
                for kk in range(k):
                    acc += a[bi * m * k + i * k + kk] * b[bi * k * n + kk * n + j]
                if fused:
                    acc = acc + bias[j]
                    acc = acc if acc > 0.0 else 0.0
                out.append(acc)
    return out


def read_f64(path: str) -> list[float]:
    data = open(path, "rb").read()
    if len(data) % 8 != 0:
        raise SystemExit("bad output size")
    n = len(data) // 8
    return list(struct.unpack("<" + "d" * n, data))


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--family", required=True)
    p.add_argument("--m", type=int, required=True)
    p.add_argument("--n", type=int, required=True)
    p.add_argument("--k", type=int, required=True)
    p.add_argument("--batch", type=int, required=True)
    p.add_argument("--seed", type=int, required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--tol", type=float, default=1e-8)
    args = p.parse_args()
    got = read_f64(args.out)
    ref = reference(args.family, args.m, args.n, args.k, args.batch, args.seed)
    if len(got) != len(ref):
        print("FAIL length", len(got), len(ref))
        return 1
    max_abs = 0.0
    for g, r in zip(got, ref):
        if not math.isfinite(g):
            print("FAIL nonfinite")
            return 1
        max_abs = max(max_abs, abs(g - r))
    if max_abs > args.tol:
        print(f"FAIL maxAbs {max_abs}")
        return 1
    print(f"PASS maxAbs {max_abs}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
