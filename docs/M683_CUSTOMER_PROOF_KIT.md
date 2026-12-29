# M683 Customer Proof Kit

Bring your own program. Test it on your own CPU machine. See the proof. Keep whichever version is better.

This kit compares the command you use today with one or more candidate commands or settings. It checks the answers with your own checker, counts the full cost of searching and testing, and writes a sealed proof file. Nothing is uploaded.

Customer savings status: `UNMEASURED_UNTIL_CUSTOMER_RUN`.

## What you need

- Linux, or WSL Ubuntu on Windows.
- Node.js and this repository.
- `taskset` (from `util-linux`). If it is missing: `sudo apt-get install util-linux`.
- Your current command, your candidate commands, and a checker that knows the right answer.

WSL Ubuntu should work because it provides Linux `/proc` and `taskset`. Shiyan has not tested WSL itself. The demonstration runs were on a Linux machine, not WSL.

Check the machine first:

```
cd ~/src/shiyan-dap
npx --yes tsx@4 scripts/run-m683-customer-proof.ts --check-host
```

If the machine is not supported, the kit says so and does not measure.

## 1. Write a config file

Save this as `my-proof.json` in the repository folder. Commands are lists of arguments, never one shell string.

```json
{
  "title": "My program",
  "current": { "id": "current", "label": "Current version", "argv": ["python3", "my_program.py"] },
  "candidates": [
    { "id": "candidate-1", "label": "Candidate settings", "argv": ["python3", "my_program.py", "--faster"] }
  ],
  "answerCheck": { "type": "command", "argv": ["python3", "my_checker.py"] },
  "repeats": { "searchPairs": 3, "confirmationPairs": 8 },
  "timeBudgetMinutes": 30
}
```

Answer check choices:

- `"command"`: your checker receives the program output and exits 0 only when the answer is right. Use this when you can.
- `"stdout_contains"`: the output must contain text you list, in `"substrings"`.
- `"exit_zero"`: only checks that the program exited without an error. This is weak answer checking, and the proof says so.

## 2. Run the proof

```
npx --yes tsx@4 scripts/run-m683-customer-proof.ts --config my-proof.json --out my-proof.sealed.json
```

The kit first checks that your current version passes the answer check. Then it searches: it tries each candidate and chooses one only if the search looked better and no answer check failed. Then it judges that candidate on fresh confirmation runs. Search results never decide the verdict.

## 3. Read the result

The verdict is one of:

- **BETTER**: the candidate was faster beyond measurement noise on confirmation runs, and every answer check passed.
- **NO_CLEAR_DIFFERENCE**: keep your current version. This is a normal result.
- **WORSE**: keep your current version.
- **INCONCLUSIVE**: keep your current version. The runs could not support a clear verdict.

A candidate that fails any answer check is never recommended.

The proof reports speed, CPU time, peak memory, and full cost separately. Full cost includes the answer precheck, every search attempt, failed attempts, disturbed attempts, and reruns within that run. It does not include the time your answer checker takes. If a candidate is recommended, the proof estimates how many future runs are needed before the search pays for itself.

## 4. Recheck the seal

```
npx --yes tsx@4 scripts/run-m683-customer-proof.ts --verify my-proof.sealed.json
```

The SHA-256 seal detects later edits to the file. It does not prove who ran it.

## 5. View it in the Workbench

Open `/workbench/proof` and choose the proof file under "Open your proof file" at the top of the page. The file is read in your browser only. You see the verdict first, then the before/after table, the answer check, the full cost, and what is not proven. If there is no improvement, there is no purchase prompt. If the candidate is better and the seal matches, the next step links to Acceptance.

## Privacy

By default the proof stores no program output, no environment values, and no full command arguments. Commands are stored as the executable name, the number of arguments, and a SHA-256 of the argument list. To include arguments, set `"privacy": { "includeCommandArguments": true }`. Absolute paths stay shortened unless you also set `"includeLocalPaths": true`.

## Kit demonstrations

These runs demonstrate the kit only. They are not in the public results registry and are not counted as measured wins.
They are not Shiyan optimization wins, not customer results, and not evidence of an advantage over free tuning tools.
In demonstration 1, both versions were written by hand: the candidate replaces plain Python lists and dicts with
`collections.Counter`. That starting version is an ordinary implementation, not a strong, expert-tuned baseline.
Shiyan did not generate the rewrite.

The protocol was frozen before the first runs. Both first runs ended **INCONCLUSIVE** because of a kit defect:
the protocol set 3 search pairs, while M675 needs at least 5 clean pairs to give a verdict, and the kit sent a
candidate to confirmation only when its search verdict was BETTER. No candidate reached confirmation.

After seeing those results, we changed the search rule, departing from the frozen protocol. Search now also sends a
candidate to confirmation when there are fewer clean pairs than M675's minimum and the whole search interval is below
minus the noise floor, provided no answer check failed. M675 confirmation itself, using fresh pairs, still decides the
verdict. Each demonstration was then run once more with the same config. This departs from the protocol's rule of one
run per demonstration. The protocol document is kept as frozen, and all four sealed proofs are retained.

| Demonstration | Run | Verdict | Recommendation | Median paired change in wall time | Recorded cost (core-ms) | Seal |
|---|---|---|---|---|---:|---|
| 1. Python word statistics | First | INCONCLUSIVE | Keep current | No confirmation runs | 43,756 | `fd1ee2b1d2c0e7077451b5aea1ad9248988a169556afaf9e68e2517f9d85d335` |
| 1. Python word statistics | Second | BETTER | Consider candidate | −56.2% (interval −61.2% to −48.9%; 8 clean pairs) | 97,617 | `a981e1a751d390632c271d0a6416367338e7e299188d79f0c98327a9b45818d8` |
| 2. Node.js record aggregation | First | INCONCLUSIVE | Keep current | No confirmation runs | 23,023 | `412460802181a34d84e70294e14b744ba0388fea17b357be35d701450e00a0d0` |
| 2. Node.js record aggregation | Second | NO_CLEAR_DIFFERENCE | Keep current | −3.0% (interval −12.1% to +2.6%; 8 clean pairs) | 75,986 | `ac9a0b0f1c6475d4422644fb8bf98f946eec5f82eb623e8ee2e731597c412acb` |

No answer check failed in these runs. Files are in `src/lib/autonomous-heterogeneous-compute/receipts/`:
`m683-demo-1-word-stats-proof.prefix-kit.json` and `m683-demo-2-records-proof.prefix-kit.json` are the first runs;
the same names without `.prefix-kit` are the second runs. The protocol and configs are in
`src/lib/autonomous-heterogeneous-compute/m683-demo/`.

Each sealed cost covers only its own run. Across both runs, the recorded cost was about 141,373 core-ms for
demonstration 1 and 99,008 core-ms for demonstration 2. The second proof of demonstration 1 estimates 38 future runs
to repay that run's recorded cost; that estimate leaves out the first run and the checker's time.

## Limits

- M675's measurement core was validated on small samples: 0 false wins in 10 identical-setup comparisons, and 1 of 6 clean runs was wrongly flagged as disturbed. One proof is a small sample.
- The time your answer checker takes is not included in full cost.
- Each proof's full cost covers only that run. If you run the kit again, the earlier run is separate and is not added to the new proof.
- WSL has not been tested. All demonstration runs were on Linux.
- A proof covers one program, its inputs, and one machine.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
