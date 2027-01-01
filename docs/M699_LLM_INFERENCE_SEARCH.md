# M699 CPU LLM inference structural search

**CPU_LIVE. Internal benchmark, not a customer result. Not a customer savings claim.**
**Primary: MEASURED_NO_WIN (0/2). Strict, including OPTUNA_LEVER_PARITY: INCONCLUSIVE (0/2).**

ECP5 board readiness stays 0/5. Physical board: needs real board.

Costs below cover 100 jobs. Delta is `(Shiyan total / best free total − 1)`; a positive delta means `M699_REUSE` costs more. The confirmation CI is the paired 95% bootstrap interval for per-job core-ms only and excludes one-time costs. Negative means Shiyan executes a job more cheaply.

## Freeze and seed

- Protocol freeze commit: `686d633ae027d1d8ea9ab6f78af90b6ca07d3bb0`, committed 2026-12-31 21:53:13 PST.
- Effective freeze commit recorded by the runner: `297c5fe76da5b6fdbb7c44dc112c26bd8abf2db6`, committed 2026-12-31 21:53:54 PST (`2027-01-01T05:53:54.000Z`). `297c5fe` merges `origin/main` (which includes merged M698, PR #713) onto the M699 freeze `686d633`. The merge changed no M699 file: protocol, engine, levers, runner, harness, and training receipt are identical to `686d633`.
- Held-out seed: `201386984`, drawn strictly after that commit at 2026-12-31 21:54:00 PST (`2027-01-01T05:54:00.059Z`). One seed only. The run completed without a crash, so there was no rerun.
- Protocol SHA-256: `018d27091696d00c8c3e0f7d27d3ff0f983348b79e4a20fe8511559e188ef4f2`.
- Sealed receipt: `src/lib/optimization-intelligence-plane/receipts/m699-heldout-receipt.json`, SHA-256 `7f23e46e34248c964a0bdca930f7220008bc88104655c01ef482c14e5ad7e84b`.

## Workload set, declared before the freeze

Predeclared subset: SmolLM2-360M Q4_K_M and Qwen2.5-0.5B Q4_K_M, the two LLM workloads where M695 lost. SmolLM2-135M was excluded before the freeze because development-seed checks showed the base model failing the answer gate on some generated prompts in both llama-cli and llama-server. With two workloads, the unchanged 0.7 win-rate rule requires 2/2.

## Why M695 lost on the LLM workloads

On M695 seed 188711338, REUSE was cheaper per job than the compared free candidate on all three LLM workloads (confirmation BETTER: SmolLM2-135M −41.1%, SmolLM2-360M −8.2%, Qwen −28.0%). The 100-job losses on SmolLM2-360M (+10.7%) and Qwen (+14.5%) were not a worse selected config. They came from one-time cost, dominated by paired confirmation: verification was 46,866 core-ms on SmolLM2-360M and 82,044 core-ms on Qwen, against search of 8,176 and 3,637 and an amortized experience charge of 2,377. SmolLM2-135M was 10.1% cheaper but the bootstrap intervals were not disjoint, so it was not a win. Every M695 LLM job also started llama-cli, which loads the model for that job.

## What M699 built

- Persistent `llama-server` with continuous batching (`hw/m686-intelligence-plane/llm_server_trial.py`): `/v1/chat/completions`, temperature 0, seed 1, `cache_prompt=false`, and the same required-substring answer gate applied to every response in the batch.
- Structural levers: threads in {1, 2, 4, 6}, slots np in {1, 2, 4, 8}, KV type q8_0 or f16 with flash attention on, per-slot context fitted or model default. 64 survivors of 80 enumerated.
- REUSE reads the pre-freeze training receipt (seed 69900101) and measures one predicted config. FLAT uses 12-token proxies and promotes two. TRANSFER excludes the target model.
- Experience charge, primary amortized rule: 17,827.1 core-ms per workload (host profile 113.5 plus LLM training 35,540.7, split across the two workloads).

## Arm fairness for server mode

Every arm, free and Shiyan, ran in the same persistent llama-server continuous-batching mode. No arm was a reload-per-job llama-cli baseline. Server startup and model load are measured and billed as a one-time cost for every arm.

- DEFAULTS: documented llama-server defaults, t = trial cores (6), np = 1, b = 2048, ub = 512, KV f16, flash-attn auto.
- EXPERT_SETUP and LIBXSMM_OR_OPENBLAS: the same defaults with continuous batching and np = trial cores (6). On LLM workloads the historical LIBXSMM_OR_OPENBLAS arm has no matrix library to run, so it uses this expert server config.
- OPTUNA, RANDOM_SEARCH, FREE_PORTFOLIO: search the persistent-server baseline space, threads in {1, 2, 4, 6}, np in {1, 2, 4, 6}, KV f16 or q8_0.
- OPTUNA_LEVER_PARITY: Optuna over the identical pruned M699 lever space, including np = 8 and the fitted context.

A/A calibration is unchanged from M693 and still uses the pinned llama-cli A/A candidate. It measures host noise, not the server path.

## Held-out result, seed 201386984

Primary amortized rule, M699_REUSE versus the best free arm at 100 jobs:

| Workload | Best free arm | Best free total | REUSE total | Delta | Confirmation | Confirmation CI | Label |
|---|---|---:|---:|---:|---|---|---|
| SmolLM2-360M | LIBXSMM_OR_OPENBLAS | 140,847.3 | 390,661.1 | +177.4% | BETTER | −12.35% [−16.91, −10.71] | MEASURED_NO_WIN |
| Qwen 0.5B | LIBXSMM_OR_OPENBLAS | 162,162.4 | 537,998.7 | +231.8% | BETTER | −17.84% [−20.71, −16.01] | MEASURED_NO_WIN |

Strict set, primary amortized rule:

| Workload | Best free arm | Best free total | REUSE total | Delta | Confirmation | Label |
|---|---|---:|---:|---:|---|---|
| SmolLM2-360M | OPTUNA_LEVER_PARITY | 137,134.7 | 420,324.6 | +206.5% | INCONCLUSIVE, 1 clean pair | INCONCLUSIVE |
| Qwen 0.5B | LIBXSMM_OR_OPENBLAS | 162,162.4 | 537,998.7 | +231.8% | BETTER, −17.84% [−20.71, −16.01] | MEASURED_NO_WIN |

Secondary cost rules, REUSE, primary free set:

| Workload | FULLY_CHARGED_LIVE | FULLY_CHARGED_INCLUDING_HISTORICAL |
|---|---:|---:|
| SmolLM2-360M | +190.0% | +1016.5% |
| Qwen 0.5B | +242.8% | +960.6% |

Strict set, secondary rules: SmolLM2-360M +219.5% and +1068.3% (INCONCLUSIVE); Qwen +242.8% and +960.6%.

A/A passed on both workloads: SmolLM2-360M noise floor 3%, 8/10 clean pairs; Qwen noise floor 3%, 8/9 clean pairs. All search records passed the answer gate.

## Time breakdown, primary amortized rule, core-ms

| Workload | REUSE search | REUSE startup | Experience | Confirmation | REUSE one-time | Fresh per-job REUSE | Fresh per-job compared free |
|---|---:|---:|---:|---:|---:|---:|---:|
| SmolLM2-360M | 8,265.3 | 398.9 | 17,827.1 | 266,258.4 | 292,749.7 | 979.1 | 1,112.8 |
| Qwen 0.5B | 9,223.0 | 710.0 | 17,827.1 | 402,424.4 | 430,184.5 | 1,078.1 | 1,312.2 |

REUSE selected `m699_srv_t1_np8_q8_0_faon_c256` on both workloads. Per job it was cheaper, and confirmation said BETTER where it had enough clean pairs. The 100-job total lost because paired confirmation is billed to Shiyan and, in server mode, each confirmation trial runs a whole batch of concurrent jobs and restarts the server. That confirmation cost alone (266k and 402k core-ms) is larger than the best free arm's entire 100-job total.

The strict SmolLM2-360M confirmation kept only 1 clean pair, below the required 5, so that comparison is INCONCLUSIVE. The FLAT strict comparison on SmolLM2-360M is FAILED_ANSWER_CHECK with 0 clean pairs. Those labels are reported as sealed; they were not rerun.

## Development evidence, dev seeds only

Dry run on development seed 69900998, not decision-grade, after the fairness change that put every free arm in server mode: primary MEASURED_NO_WIN 0/2, strict MEASURED_NO_WIN 0/2. SmolLM2-360M REUSE 409,145.5 vs RANDOM_SEARCH 150,079.6 (+172.6% cost). Qwen REUSE 259,502.4 vs DEFAULTS 115,767.4 (+124.2%). Confirmation was BETTER per job on both. The check script passed 27/27 on that dry-run receipt. This was known before the freeze, and the protocol was not changed afterward to chase a win.

## Seed history

| Seed | Role |
|---|---|
| 69900101, 69900102 | Training seeds. Experience was built from 69900101. |
| 69900103, 69900998, 69900999 | Development seeds. The complete dry run used 69900998. |
| 201386984 | The only held-out decision seed. |

Excluded from the draw: 965759568, 842164275, 179974009, 121214465, 188711338, 835147231, 910718528, 262400540, 262437587, 459839259, 199315609, 69700998, 69800998, 69800999, 69500101, 69500102, 69700101, 69900101, 69900102, 69900103, 69900998, 69900999. The frozen exclusion list does not name M697 dev seed 69700999 or M698 training seed 69800101. The drawn seed is neither of those.

## Reproduce

The held-out runner draws its own seed and refuses a dirty tree or a HEAD equal to main. Do not rerun it for a new decision seed. To verify the sealed receipt:

```bash
npx tsx scripts/check-m699-benchmark.ts
```

Development dry run:

```bash
PATH="/tmp/m695-py/bin:$PATH" npx tsx scripts/run-m699-heldout.ts --dry-run-seed 69900998
npx tsx scripts/check-m699-benchmark.ts --receipt /tmp/m699-dryrun-69900998-receipt.json --allow-dry-run
```

## Limits

- Two workloads, one seed, one host, a shared VM.
- Server mode changes the job boundary: a trial serves np concurrent copies of the same prompt, and per-job cost is the batch divided by np. The answer gate is applied to every response, and prompt caching is off.
- Confirmation cost in this mode is a batch-sized cost billed as Shiyan verification, which dominates the 100-job total.
- The strict SmolLM2-360M result is INCONCLUSIVE because only one confirmation pair stayed clean.
- Recommendation only, not applied: a later slice could declare, before its own freeze, whether confirmation of a batched server trial should bill per-job cost rather than the whole batch. That would be a new declared accounting choice, not a change to this sealed result.
