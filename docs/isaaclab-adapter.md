# Isaac Lab adapter

Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.

Isaac Lab is the primary robotics path. LeRobot JSONL is the interchange format. The ingest route accepts that JSONL and projects each step onto the existing `OutcomeTransition` model. Commercial outcome bits stay unset. The Level 4 plant is not modified. 4D-SCP stays unwired.

No Isaac Lab, MuJoCo, or LIBERO process was executed in this repository. The measured rollout is the deterministic fixture below.

## Convert a rollout

```bash
python3 scripts/isaaclab-to-jsonl.py rollout.jsonl > rollout.lerobot.jsonl
```

Isaac-style columns, one JSON object per line:

| Column | Meaning |
| --- | --- |
| `sim_time` | Simulator time in seconds |
| `joint_pos` | Joint positions |
| `ee_pos` | End-effector position, length 3 |
| `ee_quat_wxyz` | End-effector quaternion, w then xyz |
| `contact_forces` | Contact-sensor net force. Required. Do not invent zeros. |
| `action` | Applied action |
| `reward` | Step reward or subgoal progress |
| `done` | Episode finished |
| `intervention_flag` | `human_takeover`, `safety_stop`, `episode_reset`, or `none` |
| `policy` | `look-back` or `greedy`, when the row is part of a paired run |

The script writes LeRobot names: `observation.state`, `observation.end_effector_pose`, `observation.contact_forces`, `action`, `next.reward`, `next.done`, `timestamp`.

POST the LeRobot JSONL to `/api/v1/trajectory/ingest` with `format: "lerobot"` and `synthetic: true` for this fixture. A live log would set `synthetic` from the log, not from this fixture.

## MuJoCo / LIBERO

Same script, different column names. This is a mapping, not a tested simulator run.

| Export column | Isaac-style column |
| --- | --- |
| `robot0_joint_pos` | `joint_pos` |
| `robot0_eef_pos` | `ee_pos` |
| `robot0_eef_quat` | quaternion. LIBERO and MuJoCo exports are often xyzw. Pass `--quat-order xyzw`. |
| `robot0_contact_forces` | `contact_forces` |
| `action` | `action` |
| `reward` | `reward` |
| `timestamp` | `sim_time` |

```bash
python3 scripts/isaaclab-to-jsonl.py --quat-order xyzw libero.jsonl > libero.lerobot.jsonl
```

If the export has no contact wrench, the script exits with an error. Do not fill the array with zeros unless the log recorded zeros.

Parquet is via conversion. `scripts/trajectory-parquet-to-jsonl.py` prints JSONL without renaming columns. Map those columns, then run the Isaac script or POST generic JSONL.

## Fixture experiment

`fixtures/trajectory/isaaclab-prereg.json` locks the seed, the disturbance profile, the plant, and the success rule before the measured pack is computed. Held-out seeds 9 and 13 are not used.

`npm run isaaclab:evidence` regenerates:

- `fixtures/trajectory/isaaclab-isaac-style.jsonl`
- `fixtures/trajectory/isaaclab-lerobot.jsonl`
- `fixtures/trajectory/isaaclab-evidence.json`
- `fixtures/trajectory/isaaclab-evidence.sha256`

The regeneration is byte-identical. The evidence pack holds the fixture hashes, the prereg hash, per-arm MTBI and intervention counts, retrospective ΔΦ, and the verdict.

The retention rule is labeled **computational domain → physical domain**. It cites `fixtures/scp/v0130-prereg.json` rule `hybrid_success.wall_PASS`. Look-back is retained only when correctness holds and the end-to-end metric (MTBI, with zero interventions ranked above any positive count) beats the greedy baseline. Cumulative reward is the proxy. It is recorded and cannot retain or reject the candidate. The pages recompute the pack from the committed log. An independent verification step re-parses the log against the trajectory schema and recomputes the hashes.

## Depth-4 follow-up

`fixtures/trajectory/isaaclab-followup-prereg.json` names mean look-back depth 4 before the measurement. The depth-8 prereg is not overwritten. Confirmation seed 34 was not used in the diagnosis. Seeds 9 and 13 are not used. The disturbance amplitudes and schedule are the same family. `npm run isaaclab:followup` regenerates the logs, `fixtures/trajectory/isaaclab-followup-evidence.json`, and its SHA-256 sidecar. The diagnosis is `docs/isaaclab-lookback-diagnosis.md`. The acquisition gate stays locked.

## Torque-aware damping

`fixtures/trajectory/isaaclab-controller-prereg.json` names candidate `torque-aware-damping-critical` before the measurement. The depth-8 and depth-4 preregs are not overwritten. Confirmation seed 55 was not used to choose the gains. Seeds 9, 13, 21, and 34 were not tuning seeds. Seed 34 is not reused. The impulse and chirp schedule are unchanged. The declared torque limit stays 25 Nm. The legacy PD remains the default simulator law, so the earlier packs still regenerate. `npm run isaaclab:controller` regenerates the logs, `fixtures/trajectory/isaaclab-controller-evidence.json`, and its SHA-256 sidecar. The result is `docs/isaaclab-controller-result.md`. The acquisition gate stays locked.

## Acquisition gate

The fixture does not unlock the gate. It is synthetic, so it does not meet Non-synthetic source observations. Reproducible improvement against a declared baseline requires a real committed log, so the paired fixture run leaves that condition unmet. Independent review, measured customer outcome, and owner authorization are not supplied by the rollout.

## Check

```bash
npm run check:isaaclab-robotics
```
