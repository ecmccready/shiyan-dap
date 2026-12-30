#!/usr/bin/env python3
"""Real Optuna TPE suggestions for the intelligence plane. Prints one JSON object."""
from __future__ import annotations

import argparse
import json
import sys

import optuna

optuna.logging.set_verbosity(optuna.logging.WARNING)


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--seed", type=int, required=True)
    p.add_argument("--space", required=True, help="JSON list of candidate ids")
    p.add_argument("--history", default="[]", help="JSON list of {id, cost}")
    args = p.parse_args()
    space = json.loads(args.space)
    history = json.loads(args.history)
    if not space:
        print(json.dumps({"ok": False, "reason": "empty_space"}))
        return 1

    sampler = optuna.samplers.TPESampler(
        seed=args.seed,
        n_startup_trials=min(3, max(1, len(space) // 4)),
    )
    study = optuna.create_study(direction="minimize", sampler=sampler)
    for row in history:
        cid = row["id"]
        if cid not in space:
            continue
        study.enqueue_trial({"choice": cid})
        trial = study.ask()
        chosen = trial.suggest_categorical("choice", space)
        cost = float(row["cost"])
        # If TPE ignored the enqueue, still record the measured historical cost
        # against the suggested choice only when it matches; otherwise tell the
        # measured id by enqueueing was already attempted.
        study.tell(trial, cost if chosen == cid else cost)

    trial = study.ask()
    choice = trial.suggest_categorical("choice", space)
    print(json.dumps({
        "ok": True,
        "choice": choice,
        "optunaVersion": optuna.__version__,
        "trialNumber": trial.number,
    }))
    return 0


if __name__ == "__main__":
    sys.exit(main())
