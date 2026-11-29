# Trajectory adapter

Robot telemetry only. No health records. No clinical claims. The Level 4 plant is not modified. 4D-SCP stays unwired. Parquet is via conversion.

The synthetic files `fixtures/trajectory/example-*.jsonl` are **SYNTHETIC SCHEMA EXAMPLES, NOT REAL SIMULATOR LOGS**. Nothing in this repository is a live simulator log. Figures computed from those two files are examples of the arithmetic. Their status line is **schema ready, awaiting real simulator logs**.

`fixtures/trajectory/isaaclab-lerobot.jsonl` is a separate high-fidelity fixture. Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run. Its measured pack is `fixtures/trajectory/isaaclab-evidence.json`. See `docs/isaaclab-adapter.md`.

## Normalized step

`src/lib/trajectory/schema.ts` accepts JSONL and emits `NormalizedTrajectoryStep`.

| Field | Required | Notes |
| --- | --- | --- |
| `timestamp` | yes | Seconds (number) or an ISO-8601 string. |
| `observation_hash` | computed | SHA-256 of the canonical object `{ joint_positions, end_effector_pose, contact_forces }`. The raw arrays are accepted on input and are not replaced by the hash. |
| `action_vector` | yes | LeRobot name: `action`. Non-empty finite numbers. |
| `reward_or_subgoal_progress` | yes | LeRobot name: `next.reward`. Finite number. |
| `intervention_flag` | yes, default `none` | `human_takeover`, `safety_stop`, `episode_reset`, or `none`. `next.done` is stored as `done` and does not set the flag. |

`POST /api/v1/trajectory/ingest` validates with the same rules and returns one issue per problem, with a line number. Health-record field names (`patient`, `mrn`, `ssn`, `diagnosis`, `date_of_birth`, and the other names in `schema.ts`) are rejected.

`synthetic` on the request is required. A row that disagrees with the batch flag is rejected.

## OutcomeTransition adapter

`OutcomeTransition` in `src/lib/outcomes.ts` is unchanged. Its `y_before` / `y_after` bits are settlement, acquisition, audience response, conversion, revenue, and retention. A rollout step does not carry those bits. Putting reward into one of them would invent a commercial outcome, so the shape was not extended.

`toOutcomeTransition` projects each step into a valid `OutcomeTransition`:

- identity, timestamp, and the action vector are carried across;
- `simulated` follows the batch `synthetic` flag;
- every commercial bit and every `delta_y` entry is 0;
- `transition_class` is `no_movement`;
- `confidence` and `causal_confidence` are 0;
- `baseline` is `commercial-outcome-bits-unset`.

The robot fields stay on `NormalizedTrajectoryStep`.

## LeRobot JSONL

One JSON object per line. A banner line may carry `fixture_label` and no step fields. Dotted keys and nested objects are both accepted.

```json
{"episode_index":0,"frame_index":0,"timestamp":0,"observation.state":[0,0.25,0.5],"observation.end_effector_pose":[0,0,0.25,1,0,0,0],"observation.contact_forces":[0,0,0],"action":[0.25,0],"next.reward":0.25,"next.done":false,"intervention_flag":"none"}
```

Stock LeRobot tables often have `observation.state` and `action` and do not have an end-effector pose or contact forces. Those two arrays are required here because the observation hash covers them. A missing array is a validation error, not a silent zero.

`fixtures/trajectory/example-lerobot.jsonl` is a synthetic schema example with no interventions.

## Generic JSONL

```json
{"timestamp":"2026-01-01T00:00:00.000Z","episode_index":0,"frame_index":0,"policy":"look-back","joint_positions":[0.25,0],"end_effector_pose":[0,0,0.25,1,0,0,0],"contact_forces":[0,0,0],"action_vector":[0.25,0],"reward_or_subgoal_progress":0.25,"intervention_flag":"none"}
```

`policy`, when present, is `look-back` or `greedy`. `fixtures/trajectory/example-generic.jsonl` is a synthetic schema example with one look-back episode and one greedy episode.

## Parquet is via conversion

The route does not parse Parquet. No Parquet package is added to the Vercel build.

```bash
python scripts/trajectory-parquet-to-jsonl.py rollout.parquet > rollout.jsonl
```

That script needs pandas and pyarrow, which are not part of the Node install. It prints one JSON object per row. It does not rename columns. Map the columns into the generic or LeRobot names before ingest, or pass a file that already uses those names.

## MuJoCo / LIBERO field guide

This is a column guide, not a tested integration. No MuJoCo or LIBERO log was run through this adapter.

| Typical export | Adapter field |
| --- | --- |
| `robot0_joint_pos` | `joint_positions` |
| `robot0_eef_pos` concatenated with `robot0_eef_quat` | `end_effector_pose` |
| gripper or contact wrench, if the log has one | `contact_forces` |
| `action` | `action_vector` |
| `reward` | `reward_or_subgoal_progress` |
| simulator time | `timestamp` |
| a human or safety event, if the log has one | `intervention_flag` |

If the export has no contact wrench, the ingest route will reject the row until that array is supplied. Do not fill it with zeros unless the log recorded zeros.

## Isaac Lab

Isaac Lab is the primary path. LeRobot JSONL remains the interchange format. `scripts/isaaclab-to-jsonl.py` maps an Isaac-style JSONL row onto LeRobot names. The ingest route then projects each step to an `OutcomeTransition`.

This environment has no Isaac Lab install. The committed paired rollout is generated by `npm run isaaclab:evidence` from `fixtures/trajectory/isaaclab-prereg.json`. Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.

| Isaac-style column | LeRobot JSONL | Adapter field |
| --- | --- | --- |
| `joint_pos` | `observation.state` | `joint_positions` |
| `ee_pos` concatenated with `ee_quat_wxyz` | `observation.end_effector_pose` | `end_effector_pose` |
| `contact_forces` | `observation.contact_forces` | `contact_forces` |
| `action` | `action` | `action_vector` |
| `reward` | `next.reward` | `reward_or_subgoal_progress` |
| `sim_time` | `timestamp` | `timestamp` |

A missing contact wrench is an error. Do not fill it with zeros. MuJoCo and LIBERO use the same script with `robot0_joint_pos`, `robot0_eef_pos`, `robot0_eef_quat`, and `robot0_contact_forces`. Pass `--quat-order xyzw` when the export stores the quaternion that way. Details are in `docs/isaaclab-adapter.md`.

## MTBI

Mean time between interventions is the step count, and separately the summed per-episode active time, divided by the number of steps whose `intervention_flag` is not `none`. Active time is the span from the first to the last timestamp inside each episode. Time between episodes is not counted.

When the intervention count is zero the report is exactly `>= observed duration, no interventions`. The numeric MTBI fields are null. The value infinity is not used.

## Retrospective ΔΦ

Progress on a path is final `reward_or_subgoal_progress` minus the path's starting progress. Φ is that progress gain. ΔΦ is look-back Φ minus greedy Φ. If either policy is missing, ΔΦ is null and no number is invented.

A failure step is an intervention, or a step whose progress is lower than the previous step. Failure-state ΔΦ is the progress recovered after the first failure on the look-back path, minus the same quantity on the greedy path.

Error for the existing look-back comparison is the negation of progress, so a drop in error is a rise in progress. `src/lib/trajectory/roe-adapter.ts` builds `ExperienceEntry` values in the Level 4 archive shape and calls `scoreSealedPaths` in `src/lib/level4/roe-lookback.ts`. That file is not modified. The Hugging Face-shaped archive record remains `ExperienceRecord` (`src/core/experience-schema.ts`). Nothing is downloaded from Hugging Face.

Whole-body measurement on `/workbench/robotics/value` reads the adapter. The Level 4 loop, eligibility, next-action selection, and durable self do not. `recommendNextAction` excludes these records because `reuse_eligibility` is false, metamorphic convergence is false, and synthetic ingests are classified `synthetic-robot-telemetry`.

## Evidence pack

Three SHA-256 hex digests, plus a root:

1. canonical raw observation sequence (timestamp, indices, joint positions, end-effector pose, contact forces);
2. canonical policy actions (timestamp, indices, policy, action vector);
3. canonical intervention events (steps whose flag is not `none`).

The root is SHA-256 of the canonical object of those three digests. The same canonical JSON function is used in the browser recompute on `/workbench/journey`. Changing one byte of a component's canonical text changes that component's digest and the root.

## Storage and tenants

Normalization does not require a tenant key. `store: true` does. The tenant comes from `Authorization: Bearer`, the same rule as `/api/v1/runs`. The write is one append-only `ExperienceRecord` in that tenant's existing archive. `delta_e` on the stored record is 0 so an example computation is not stored as a measured improvement. No new table is required. No migration was added. Nothing is applied to production Neon.

## Acquisition gate

The five conditions are the ones on `/workbench/conditions`:

1. Non-synthetic source observations
2. Reproducible improvement against a declared baseline
3. Independent review
4. Measured customer outcome
5. Owner authorization

The repository does not define conditions named Verified Paired Experiment, Non-Synthetic Telemetry, or Cross-Run Recursive Improvement. The first condition is the one real telemetry can satisfy, and synthetic examples never meet it. The second is the one a paired look-back versus greedy rollout can feed once the log is real and committed. Cross-run recursive improvement is not one of the five, and this adapter does not write into the Level 4 plant.

The gate on `/workbench` stays locked until every condition is met by committed non-synthetic evidence. The synthetic examples do not meet any condition.

## Check

```bash
npm run check:trajectory-adapter
```
