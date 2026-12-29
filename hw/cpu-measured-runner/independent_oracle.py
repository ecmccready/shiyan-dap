#!/usr/bin/env python3
"""Independent output verifier for the measured CPU runner.

This process does not import or call the C trial binary. GEMM is checked with
NumPy's BLAS-backed matmul. Reductions and scans are checked with a separate
pairwise / sequential NumPy implementation. Tolerance is fixed in the protocol.
"""
from __future__ import annotations

import argparse
import hashlib
import struct
import sys

import numpy as np

GEMM_ATOL = 1e-9
GEMM_RTOL = 1e-12
REDUCE_ATOL = 1e-8
REDUCE_RTOL = 1e-12


def fill_matrix(n: int, seed: int, salt: int) -> np.ndarray:
    idx = np.arange(n * n, dtype=np.int64)
    vals = ((idx * (17 + salt) + (3 + seed) + salt * 11) % (97 + salt)) / float(97 + salt)
    return vals.astype(np.float64).reshape(n, n)


def fill_vector(n: int, seed: int) -> np.ndarray:
    idx = np.arange(n, dtype=np.int64)
    vals = ((idx * 13 + seed * 7 + 5) % 89) / 89.0
    return vals.astype(np.float64)


def read_f64(path: str) -> np.ndarray:
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) % 8 != 0:
        raise SystemExit("output length is not a multiple of 8")
    count = len(data) // 8
    return np.array(struct.unpack("<" + "d" * count, data), dtype=np.float64)


def sha256_f64(arr: np.ndarray) -> str:
    packed = np.asarray(arr, dtype="<f8").tobytes()
    return hashlib.sha256(packed).hexdigest()


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--workload", required=True)
    p.add_argument("--n", type=int, required=True)
    p.add_argument("--seed", type=int, required=True)
    p.add_argument("--repeats", type=int, default=1)
    p.add_argument("--output", required=True)
    args = p.parse_args()

    got = read_f64(args.output)
    family = args.workload

    if family in ("gemm", "repeat-gemm"):
        a = fill_matrix(args.n, args.seed, 0)
        b = fill_matrix(args.n, args.seed, 1)
        ref = a @ b
        if family == "repeat-gemm":
            acc = np.zeros_like(ref)
            for r in range(args.repeats):
                acc = acc + (a + (r * 1e-12)) @ b
            ref = acc
        flat = ref.reshape(-1)
        if got.size != flat.size:
            print("SIZE_MISMATCH", got.size, flat.size)
            return 2
        ok = np.allclose(got, flat, rtol=GEMM_RTOL, atol=GEMM_ATOL)
        max_abs = float(np.max(np.abs(got - flat))) if got.size else 0.0
        print(
            "oracleSha256="
            + sha256_f64(flat)
            + " outputSha256="
            + sha256_f64(got)
            + " maxAbsErr="
            + repr(max_abs)
            + " matched="
            + ("1" if ok else "0")
        )
        return 0 if ok else 3

    if family in ("loopback-reduce", "stream-scan"):
        v = fill_vector(args.n, args.seed)
        if family == "stream-scan":
            ref = np.cumsum(v)
        else:
            # Independent pairwise reduction, not a sequential C loop.
            ref = np.array([np.sum(v, dtype=np.float64)], dtype=np.float64)
        if got.size != ref.size:
            print("SIZE_MISMATCH", got.size, ref.size)
            return 2
        ok = np.allclose(got, ref, rtol=REDUCE_RTOL, atol=REDUCE_ATOL)
        max_abs = float(np.max(np.abs(got - ref))) if got.size else 0.0
        print(
            "oracleSha256="
            + sha256_f64(ref)
            + " outputSha256="
            + sha256_f64(got)
            + " maxAbsErr="
            + repr(max_abs)
            + " matched="
            + ("1" if ok else "0")
        )
        return 0 if ok else 3

    print("UNKNOWN_WORKLOAD")
    return 4


if __name__ == "__main__":
    sys.exit(main())
