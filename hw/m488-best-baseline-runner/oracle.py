#!/usr/bin/env python3
"""Independent oracle for the M488 best-baseline rerun.

Uses NumPy integer arithmetic and a different algorithm from the trial kernels:
row-major int64 GEMM with wrap-to-int32, mergesort, and int64 convolution then mod p.
"""
from __future__ import annotations

import argparse
import hashlib
import struct
import sys

import numpy as np

MOD_P = 16777213


def read_input(path: str):
    data = open(path, "rb").read()
    if data[:8] != b"M488IN01":
        raise SystemExit("bad input magic")
    family, n = struct.unpack_from("<II", data, 8)
    offset = 16

    def take(count: int):
        nonlocal offset
        vals = np.frombuffer(data, dtype="<i4", count=count, offset=offset).copy()
        offset += 4 * count
        return vals

    if family == 0:
        return family, n, take(n), None
    if family == 1:
        return family, n, take(n * n), take(n * n)
    if family == 2:
        return family, n, take(n * n), None
    if family == 3:
        return family, n, take(n), take(n)
    if family == 4:
        a = take(n)
        return family, n, a, a.copy()
    raise SystemExit("unknown family")


def read_output(path: str):
    data = open(path, "rb").read()
    if data[:8] != b"M488OUT1":
        raise SystemExit("bad output magic")
    (length,) = struct.unpack_from("<I", data, 8)
    return np.frombuffer(data, dtype="<i4", count=length, offset=12).copy()


def wrap_int32(values: np.ndarray) -> np.ndarray:
    wrapped = np.bitwise_and(values.astype(np.int64), 0xFFFFFFFF)
    wrapped = np.where(wrapped >= 0x80000000, wrapped - 0x100000000, wrapped)
    return wrapped.astype(np.int32)


def oracle(family: int, n: int, a: np.ndarray, b: np.ndarray | None) -> np.ndarray:
    if family == 0:
        return np.sort(a, kind="mergesort").astype(np.int32)
    if family == 1:
        left = a.reshape(n, n).astype(np.int64)
        right = b.reshape(n, n).astype(np.int64)
        prod = left @ right
        return wrap_int32(prod).reshape(-1)
    if family == 2:
        mat = a.reshape(n, n).astype(np.int64)
        prod = mat.T @ mat
        return wrap_int32(prod).reshape(-1)
    if family in (3, 4):
        conv = np.convolve(a.astype(np.int64), b.astype(np.int64))
        return np.mod(conv, MOD_P).astype(np.int32)
    raise SystemExit("unknown family")


def sha256_int32(values: np.ndarray) -> str:
    packed = np.asarray(values, dtype="<i4").tobytes()
    return hashlib.sha256(packed).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    family, n, a, b = read_input(args.input)
    expected = oracle(family, n, a, b)
    got = read_output(args.output)
    matched = expected.shape == got.shape and np.array_equal(expected, got)
    print(f"oracleSha256={sha256_int32(expected)}")
    print(f"outputSha256={sha256_int32(got)}")
    print(f"matched={1 if matched else 0}")
    sys.exit(0 if matched else 2)


if __name__ == "__main__":
    main()
