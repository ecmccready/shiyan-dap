#!/usr/bin/env python3
"""Convert a Parquet rollout to JSONL for POST /api/v1/trajectory/ingest.

Parquet is via conversion. The Next.js route does not parse Parquet, and this
repository does not add a Parquet library to the Vercel build.

Requires pandas and pyarrow, which are not installed by the Node build:

  python scripts/trajectory-parquet-to-jsonl.py rollout.parquet > rollout.jsonl

The script writes one JSON object per row. It does not claim to have been run
against a MuJoCo, LIBERO, or Isaac Lab file. Column names that are absent are
omitted; the ingest route then reports the missing robot fields.
"""

from __future__ import annotations

import json
import sys


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python scripts/trajectory-parquet-to-jsonl.py ROLLOUT.parquet", file=sys.stderr)
        return 2
    try:
        import pandas as pd
    except ImportError:
        print("pandas and pyarrow are required for this conversion and are not part of the Node build.", file=sys.stderr)
        return 2
    frame = pd.read_parquet(sys.argv[1])
    for record in frame.to_dict(orient="records"):
        clean = {}
        for key, value in record.items():
            if hasattr(value, "tolist"):
                value = value.tolist()
            elif hasattr(value, "item"):
                try:
                    value = value.item()
                except Exception:
                    value = str(value)
            clean[str(key)] = value
        print(json.dumps(clean, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
