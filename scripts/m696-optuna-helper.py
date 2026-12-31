#!/usr/bin/env python3
"""M696 Optuna ask/tell helper (optuna 4.6). JSON lines on stdin/stdout.
{"cmd":"init","seed":N} -> {"ok":true,"optuna":version}
{"cmd":"ask"} -> {"params":{...}}
{"cmd":"tell","value":F} -> {"ok":true}
"""
import json
import sys

import optuna

optuna.logging.set_verbosity(optuna.logging.WARNING)
study = None
trial = None

SPACE = {
    "synth": ["default", "noflatten", "dff", "noflatten_dff"],
    "placer": ["heap", "sa"],
    "router": ["router1", "router2"],
    "freq": [25, 50, 100, 150],
    "seedSlot": list(range(16)),
}

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    msg = json.loads(line)
    if msg["cmd"] == "init":
        study = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=int(msg["seed"])))
        print(json.dumps({"ok": True, "optuna": optuna.__version__}), flush=True)
    elif msg["cmd"] == "ask":
        trial = study.ask()
        params = {k: trial.suggest_categorical(k, v) for k, v in SPACE.items()}
        print(json.dumps({"params": params}), flush=True)
    elif msg["cmd"] == "tell":
        study.tell(trial, float(msg["value"]))
        print(json.dumps({"ok": True}), flush=True)
