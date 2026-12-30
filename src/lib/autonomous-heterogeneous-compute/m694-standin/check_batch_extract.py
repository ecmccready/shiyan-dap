#!/usr/bin/env python3
"""Deterministic command answer checker for M694 stand-in nightly LLM batch extraction.

Reads the JSON stdout produced by batch_extract.py from stdin and exits 0 only if:
- JSON parses cleanly,
- every expected record id is present in exact order, and
- every required ground-truth field substring appears in that record's generated reply.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path


def main() -> int:
    records_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("batch_records.json")
    expected_records = json.loads(records_path.read_text(encoding="utf8"))
    raw = sys.stdin.read().strip()
    if not raw:
        sys.stderr.write("Empty stdout\n")
        return 1
    try:
        payload = json.loads(raw)
    except Exception as exc:
        sys.stderr.write(f"Invalid JSON: {exc}\n")
        return 1

    results = payload.get("results")
    if not isinstance(results, list) or len(results) != len(expected_records):
        sys.stderr.write(f"Expected {len(expected_records)} results, got {type(results).__name__}\n")
        return 1

    for exp, got in zip(expected_records, results):
        if not isinstance(got, dict) or got.get("id") != exp["id"]:
            sys.stderr.write(f"Record id mismatch: expected {exp['id']}, got {got}\n")
            return 1
        reply = str(got.get("reply", "")).lower()
        for needle in exp["expectedSubstrings"]:
            if needle.lower() not in reply:
                sys.stderr.write(f"Missing expected field {needle!r} in {exp['id']} reply: {reply!r}\n")
                return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
