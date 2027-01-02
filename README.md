# Aethel Node, powered by Shiyan

**Bring a workload. We test it. You see the proof. You keep whichever version is better.**

**Aethel Node, powered by Shiyan** is an orchestration platform for businesses that want verifiable improvements to the systems they already run. Our first commercial product optimizes computing costs for the jobs businesses already run, on the hardware they already own. It brings your current setup, our optimization methods, and the free tools you choose into one process: test your workload, verify the answers, account for the full cost, and give your team a record they can inspect before deciding what to change.

The same platform is designed to grow from compute into hardware, physical systems, and governed decision support. We are moving from a bootstrapped build toward preseed, and we welcome angels and other investors who want to examine the working product, the evidence, and the limits of both.

> **Explore at the frontier. Prove at the edge. Commercialize what works. Preserve the evidence.**

[Start a pilot](https://shiyan-dap.vercel.app/launch) · [Open the Workbench](https://shiyan-dap.vercel.app/workbench) · [See the evidence](https://shiyan-dap.vercel.app/workbench#proven-results) · [Verified evidence](#verified-evidence) · [For investors](#where-we-are-and-what-a-preseed-round-would-fund)

## Operating principles

1. **No artificial wins.** A free tool wins? Record it. Shiyan wins? Prove it independently.
2. **No artificial boundaries.** Research can extend from software into geometry, hardware and physical systems.
3. **No ungoverned autonomy.** More intelligence must mean more accountability, not less.
4. **No research without a path to value.** Every frontier initiative needs a measurable hypothesis and a route to a customer, partner or defensible technical asset.

## One system, several Workbenches

Aethel Node coordinates the platform. Shiyan is designed as the shared engine for every Workbench. Compute is the first vertical; the other Workbenches are at earlier stages.

```mermaid
flowchart TD
    A["Aethel Node — Workspace A<br/>Global orchestration, intelligence, memory, prediction and governance"]
    S["Shiyan — shared algorithm and evidence engine<br/>Measure → predict → test → verify → learn → optimize"]
    A --- S
    S --- B["Workbench B<br/>Compute / algorithms"]
    S --- C["Workbench C<br/>Geometry / hardware"]
    S --- D["Workbench D<br/>Physical AI / robotics"]
    S --- E["Workbench E<br/>Telemetry / governance / Medicare intelligence"]
```

| Component | Role | Status today |
| --- | --- | --- |
| **Aethel Node — Workspace A** | Global orchestration, intelligence, memory, prediction and governance. | Coordinates the Compute workflow from intake through proof and acceptance. Its planning and governance functions connect to Workbench B. Learning from past runs has not yet paid for itself in our tests. |
| **Shiyan — shared algorithm and evidence engine** | Measure → predict → test → verify → learn → optimize. | In use for Compute tests measured live on CPU, with sealed records of successful and unsuccessful results. In a later repeated and replicated test on our own compute benchmark, it beat the best free tools; see [Verified evidence](#verified-evidence). |
| **Workbench B: Compute / algorithms** | The first commercial vertical. | **Live on CPU.** The Workbench proof flow is in the main codebase. An internal stand-in demonstration used 32.7% less compute per job than the default setup; the winning settings came from free, hand-tuned llama.cpp settings. It is not a customer result. Two earlier decision-grade rounds on held-out workloads found 0 wins out of 7 against the best free option. |
| **Workbench C: Geometry / hardware** | Exploring chip architectures and geometry designed around specific workloads. | **Research and simulation only.** No physical chip or board has been tested. The physical board still needs a real board. |
| **Workbench D: Physical AI / robotics** | Applying the same optimization and verification to robotics policies and physical systems. | **Early research.** Existing experiments use synthetic data and fixtures. There is no field result, and the engine does not control real robots. |
| **Workbench E: Telemetry / governance / Medicare intelligence** | Cross-platform traceability, plus a separate healthcare direction. | **Early research.** Telemetry and governance records exist for Compute runs. Medicare intelligence is a demonstration on synthetic data. A unified Workbench E for customers is planned. |

**Telemetry and governance — make every decision traceable: what changed, why, what it cost, whether it worked and whether it was safe.** Compute runs can already produce audit records of decisions and costs. Extending that same traceability, including safety review, across every Workbench is ongoing work.

**Medicare intelligence — a dedicated healthcare workbench for evidence-based operational intelligence and support for clinical decision-making, with clinical validation, privacy and human oversight as hard requirements.** The current demonstration checks synthetic Medicare payment data for patterns that a person then reviews ([Medicare demonstration notes](docs/medicare-case.md)). We make no clinical claims. No clinical validation has been done, and the demonstration uses no protected health information or records of real individuals.

These shouldn't become five disconnected products. They should be applications of the same underlying intelligence and evidence architecture.

**Make workbenches composable. Each new vertical should inherit the same evidence, measurement, governance and economic accounting instead of requiring an entirely separate platform.** Some shared building blocks exist today, including proof records, a Workbench registry, and telemetry contracts. Making every Workbench inherit all of them automatically is a goal, not a finished capability.

## More than a free tuner: one platform for the whole decision

A free tuner searches for settings. Your business also needs to know whether a change keeps answers correct, whether it saves money after the cost of finding it, and where the winning setup came from. Aethel Node brings those steps together for engineering, finance, and operations teams.

| Part of the stack | What it gives your business |
| --- | --- |
| **Orchestration** | One coordinated flow from your current baseline through candidate testing, correctness checks, confirmation, and your decision. |
| **Architecture** | Optimization and execution connected to evidence retention. Sealed proof records capture the measurements and costs, disclose the source of the winning setup, and retain unsuccessful results as well as improvements. |
| **Workbenches** | Workspace A and Workbench B connect workload intake, live testing on the CPU, proof review, and acceptance, so your team can see the basis for every recommendation. |
| **Progressive research** | New optimization methods are tested against existing tools on workloads held out from development. We publish what held up and what did not, and proven methods can become additional candidates in customer pilots. |

Free tools are welcome inside this flow. If you want them, a pilot can include Optuna, hand-tuned llama.cpp settings, OpenBLAS, LIBXSMM, or your own expert setup as candidates alongside Shiyan's. Free tools are optional and are declared for each proof; if none was tested, the proof says so. If a free tool supplies the winning setup, the Workbench tells you, and you can still adopt that setup.

## How a pilot works

1. **Bring a workload.** Choose a recurring CPU job and provide a way to check that its answers are correct.
2. **Measure your current setup.** We establish the baseline before anything changes.
3. **Compare alternatives.** Test the candidates agreed for your pilot, including free tools if you choose them.
4. **Review the proof.** The Workbench shows your current setup against the proven alternative, a separate free-tool comparison, and the cost of searching and verifying.
5. **Choose what happens next.** **Keep your setup**, **adopt the change** (available only when a sealed proof shows it is better and no answer check failed), or **schedule rechecks**. Today, scheduling a recheck downloads a monthly or quarterly reminder; rechecks are not yet an automated subscription.

If nothing beats the setup you use today, you keep yours.

## Fair pricing: you pay for your own workload

**Our commitment: each customer pays only for the optimization of its own workload.** You will not be charged for another customer's search or optimization. We do not pool optimization costs across customers, and no customer subsidizes another's work. This is our commercial policy for every customer agreement.

Our proposed pricing for a pilot is:

- **A fixed engagement fee** for the agreed work on your workload. The amount is agreed in writing and covers that work whatever the verdict.
- **An optional success fee**, only if you opt in and agree the rate in writing. It is a share of verified savings against your current setup, after subtracting the full cost of searching and verifying, including any free-tool checks. The Workbench pricing calculation sets this fee to **$0** unless the savings are verified and those costs have been paid back. If a free tool supplied the winning setup, that is disclosed; a success fee can still apply to the verified savings against your current setup.

These terms become binding only through a written agreement. Nothing is billed automatically.

## How we plan to grow

- **Keep B2B as the commercial foundation. Sell measurable outcomes, not a promise of exponential intelligence.** The first commercial offer is a pilot or license for Compute optimization, judged on the customer's own workload.
- **Make agent-led acquisition a distribution channel: agents should be able to discover the platform, submit workloads, inspect evidence, compare results and initiate a qualified pilot.** Today the codebase has authenticated APIs for submitting and running workloads and reading proof records, a Model Context Protocol interface for part of Workbench B, and prototype intake checks for agent-submitted workloads. These are separate pieces. Agents cannot yet complete the whole journey from discovering the platform to starting a qualified pilot without a person; that end-to-end channel is planned, with a person responsible for accepting each pilot.
- **Make the algorithm the competitive frontier. Extend the repeatable win against free tools beyond our own benchmark.** Shiyan has now shown a repeated win on our held-out compute benchmark, with the full cost counted ([Verified evidence](#verified-evidence)). The next milestone is to show the same on customer workloads and more workload families.
- **Treat exponential growth as a hypothesis to engineer toward, not a forecast to market prematurely.** We will grow into additional Workbenches only as each one proves useful and there is demand for it.

## What we have measured so far

### An internal demonstration: 32.7% lower compute cost per job

We ran the Workbench proof flow on an internal stand-in job: a nightly batch extraction using a small AI model with the default settings of llama.cpp. Measured live on CPU, the proven alternative used **32.7% less compute per job**, from 36,064 to 24,265 core-milliseconds (here, elapsed time multiplied by the number of processor cores reserved). Running time fell from **6.0 seconds to 4.0 seconds**, with **0 wrong answers** ([demonstration record](https://github.com/ecmccready/shiyan-dap/pull/707)).

Searching and confirming cost about **1.43 million core-milliseconds** once, which pays back after **122 runs**. Projected over a year of nightly runs, net compute savings are about **21.8%** after that one-time cost. Over the first quarter, the savings would not yet have paid it back, so the calculated success fee for that period is **$0**.

The winning settings were **free, hand-tuned llama.cpp settings**, and the proof discloses this. This was an internal demonstration on a shared virtual machine with a four-record batch. **It is not a customer result.** Real customer savings have not been measured yet; the projections above are compute costs and do not deduct engagement fees. The recorded proof cost also excludes the time spent running the answer checker.

### Earlier comparisons with free tools

In two earlier rounds of tests on previously unseen workloads, measured live on CPU, Shiyan recorded **no win against the best free option**:

- The first round was **inconclusive, with 0 wins out of 7** and no answer failures. The four small math workloads were ties or no-wins and cost more than the best free option once learning, searching, and checking were counted. The three small AI model workloads were inconclusive because the timing noise check failed ([first round](https://github.com/ecmccready/shiyan-dap/pull/704)).
- The second of those rounds was **a measured no-win, with 0 wins out of 7**. All seven workloads passed the timing noise check, and there were no answer failures ([second round](https://github.com/ecmccready/shiyan-dap/pull/706)).

Earlier tests told a similar story:

- **Less memory in one small test.** Running one small AI model on one server, Shiyan used about 27% less memory than the default settings, at about the same speed. A free setup tuned by hand reached about 22% less, so most of that saving was already available without Shiyan.
- **No speed win against strong existing tools yet.** Rerun against well-established math and sorting libraries, none of 12 earlier wins held up.
- **An earlier tuning test was inconclusive, with no win.** 8 of 12 test cases could not be timed reliably because the test machine was busy. On the 4 reliable cases, Shiyan won 0 against the defaults and 0 against the best free alternative, and its chosen setup failed 1 quality check ([pull request #690](https://github.com/ecmccready/shiyan-dap/pull/690)).

Those earlier rounds did not show Shiyan beating free tools. The later, narrower result on our compute benchmark does not establish that Shiyan beats free tools in general or on a customer's workload; see [Verified evidence](#verified-evidence). What a business gets from Aethel Node is a verified, fully costed decision on its own workload, whichever setup turns out to be best.

Learning from past runs has not yet paid for itself in our tests. We have not measured any graphics processor (GPU), and no physical chip or board has been tested.

## Commercial launch trajectory

| Stage | What we are offering or building |
| --- | --- |
| **Now: Compute Optimization Platform pilots** | The first commercial product, available through a paid pilot or license. Customers bring their own CPU workloads to the Workbench proof flow and receive a verified comparison against their current setup, with free tools included if they want them. |
| **Next: first customer proof and recurring rechecks** | Complete the first proof on a real customer workload, extend the platform to more workload families, make workload declaration and acceptance easier, and introduce subscriptions for recurring rechecks as workloads change. |
| **Next: algorithm and agent distribution** | Continue developing Shiyan to extend its benchmark win against free tools to customer workloads and more workload families, and connect the existing agent interfaces into a governed path from workload submission to a qualified pilot. |
| **Later: Virtual Silicon Foundry** | Today this is research, in simulation only. It explores chip architectures designed around specific workloads, competing topologies, multiscale computational geometry, and learned metric optimization. It has not improved results so far; one earlier test found that the virtual chip did not reduce real runs ([pull request #681](https://github.com/ecmccready/shiyan-dap/pull/681)). |
| **Later: additional Workbenches** | Bring Physical AI and robotics beyond synthetic experiments, and extend telemetry and governance into a unified Workbench. Develop Medicare intelligence only with clinical validation, privacy protection, and human oversight in place before any clinical use. |
| **Later still: Reusable Design Network** | Planned, and dependent on demand. The intent is to let verified architectures become reusable, adaptable, and potentially licensable designs. |

Physical board work still needs a real board. Longer term, we also aim to make more of the optimization process autonomous.

This is a launch plan, not a statement of existing contracts or revenue. The business starts with paid optimization engagements and aims to grow into recurring subscriptions, with virtual silicon and design licensing as later sources of revenue.

## Where we are and what a preseed round would fund

We are at the bootstrap-to-preseed stage. The Compute product can run and preserve a complete proof, demonstrated internally on live CPU. The results published here establish neither customer revenue nor customer savings. Shiyan has demonstrated a repeated win against the best free tools on our own held-out compute benchmark ([Verified evidence](#verified-evidence)), but not yet on a customer workload, and the hardware work has not reached a physical board.

We invite prospective investors to inspect the codebase and the sealed results, including the unsuccessful ones. A proposed preseed round would fund four priorities, each with a milestone that can be checked:

1. **First real customer proof.** Run the Compute proof flow on a real customer's recurring workload, with verified correctness and full cost accounting.
2. **Extend the repeatable proprietary win.** Extend the [verified benchmark result](#verified-evidence), where Shiyan repeatedly beat free tools under a test plan frozen before the held-out data was drawn, to independent customer workloads and more workload families.
3. **A real board.** Test the hardware and geometry research on physical hardware, including power and timing. Until then, the physical board still needs a real board.
4. **Distribution and shared Workbenches.** Build the governed agent-led path to qualified pilots, and make the shared evidence, measurement, governance, and cost accounting reusable by further Workbenches.

## Start here

Bring one recurring CPU job and a way to check its answers. We will agree the scope and fixed fee with you, run the proof, and you decide whether to keep the result.

- **Plan a trial:** the [commercial launch page](https://shiyan-dap.vercel.app/launch), or contact the [founder](https://github.com/ecmccready).
- **Try it:** the [Workbench](https://shiyan-dap.vercel.app/workbench), including [what we've proven](https://shiyan-dap.vercel.app/workbench#proven-results).
- **Open questions:** [research tracks](docs/research-tracks.md). **Engineering detail:** [technical reference](docs/technical-reference.md).

The source is available for inspection and non-commercial evaluation. Commercial use needs a paid pilot or license; see [Licensing](#licensing) and [LICENSE](LICENSE).

---

<details>
<summary>Engineering trajectory (for engineers and checks)</summary>

## Trajectory

Software: Level 4 plant + M1–M5 4D state-compression engine remain the production core. Commercial surfaces (compute-proof, offer, journey, pilot) convert after measured proof. Payment follows verified improvement.

Chip / board path: 4D-SCP (including the v0.1.30 hybrid and the v0.1.31 Versa bitstream) stays unwired and synthetic-only until a paid pilot or commercial license is in place. Physical board runs and power measurement remain "needs real board". The virtual-chip evidence ledger (fixtures/virtual-chip/ledger.json) is the reproducible baseline for any future hardware engagement. Not yet physically validated.

Boundaries unchanged: no PHI, no clinical claims, Level 4 plant untouched, 4D-SCP not imported by any production route.

</details>

<!-- m722-verified-evidence:start -->
## Verified evidence

> **In four sealed held-out tests of one frozen system, including a pre-registered replication, Shiyan beat the best free tools on at least 3 of 4 compute workloads every time, with full kernel build cost charged to every run and no regressions. Measured live on our CPU, not yet a customer result.**

M722: 13/16 workloads won under full-build billing across 4 sealed seeds.

| Test | Seed | Full-build wins | Amortized wins | Paired per-job saving (deployed wins) | Verdict | Receipt |
| --- | --- | --- | --- | --- | --- | --- |
| Held-out | 72257380 | 3/4 | 3/4 | 18.28–22.04% | `PASS_3_OF_4_FULL_BUILD` | [m722-sealed-heldout.json](src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout.json) |
| Repeat | 72238329 | 3/4 | 4/4 | 16.88–20.86% | `PASS_3_OF_4_FULL_BUILD` | [m722-sealed-heldout-repeat.json](src/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout-repeat.json) |
| Pre-registered replication 1 | 72256714 | 4/4 | 4/4 | 14.19–23.77% | `PASS_3_OF_4_FULL_BUILD` | [m722-replication-seed1.json](src/lib/optimization-intelligence-plane/receipts/m722-replication-seed1.json) |
| Pre-registered replication 2 | 72212039 | 3/4 | 4/4 | 14.53–20.15% | `PASS_3_OF_4_FULL_BUILD` | [m722-replication-seed2.json](src/lib/optimization-intelligence-plane/receipts/m722-replication-seed2.json) |

Wins are counted at 100 jobs per workload. The primary verdict uses full-build billing, which charges the full kernel build to every run. The secondary amortized view spreads each build across 100 workloads per class.

Paired per-job execution saving across 13 deployed full-build wins: 14.19–23.77% of the free arm's execution time in the same interleaved measurement (1.77–2.76 ms per job). By workload: small gemm 16.49–22.04% (4 wins); medium gemm 14.19% (1 win); small fused 18.88–23.77% (4 wins); medium fused 14.53–18.77% (4 wins). These percentages exclude one-time build and search costs, which are included in the verdicts ([m722-paired-savings-derived.json](src/lib/optimization-intelligence-plane/receipts/m722-paired-savings-derived.json)).

Correction: per-job percentages in earlier reports used a non-paired comparison and overstated savings; the verdicts, which use paired measurements, are unaffected.

### Method in brief

- The system was frozen in commit [`9ade2b98`](https://github.com/ecmccready/shiyan-dap/commit/9ade2b98919ba7918618a39e75f99575b40dc528) ([m722-protocol.json](src/lib/optimization-intelligence-plane/receipts/m722-protocol.json)) before any held-out seed was drawn. The repeat test followed the sealed held-out test, and the confirmatory replication on 2 further fresh seeds was pre-registered in commit [`75ba621f`](https://github.com/ecmccready/shiyan-dap/commit/75ba621f1392f152d057a127a8129a79b8144451) ([m722-replication-preregistration.json](src/lib/optimization-intelligence-plane/receipts/m722-replication-preregistration.json)).
- Protocol v2.1 uses an exact Wilcoxon test with the Hodges-Lehmann estimate, one-sided alpha 0.02, and a noise guard with a minimum of 3%. Each seed passes with at least 3 of 4 full-build wins and no per-job regression above 5%.
- A/A calibration (identical arms compared with each other) recorded 0/48 false wins on attempt 3 ([m722-v21-aa-calibration.json](src/lib/optimization-intelligence-plane/receipts/m722-v21-aa-calibration.json)). Calibration attempts 1 and 2 did not pass and remain disclosed: [attempt 1 failed](src/lib/optimization-intelligence-plane/receipts/m722-v21-aa-calibration-attempt-1-failed.json) (a result-tallying bug and a file-write bias between arms) and [attempt 2 inconclusive](src/lib/optimization-intelligence-plane/receipts/m722-v21-aa-calibration-attempt-2-inconclusive.json) (9/48 checks retained too few clean timing blocks).
- Earlier rounds M713–M721 remain in the record, including their losses and failed replications: [M713](src/lib/optimization-intelligence-plane/receipts/m713-sealed-heldout.json), [M714](src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json), [M715](src/lib/optimization-intelligence-plane/receipts/m715-sealed-heldout.json), [M716](src/lib/optimization-intelligence-plane/receipts/m716-sealed-heldout-repeat.json), [M717](src/lib/optimization-intelligence-plane/receipts/m717-sealed-heldout.json), [M718](src/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout.json), [M719](src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed1.json), [M720](src/lib/optimization-intelligence-plane/receipts/m720-replication-seed2.json), [M721](src/lib/optimization-intelligence-plane/receipts/m721-replication-seed2.json). The failed replication of M717 is also preserved ([m718-m717-replication-seed2.json](src/lib/optimization-intelligence-plane/receipts/m718-m717-replication-seed2.json)).

### Limits

- In the paired per-job measurement, the fallback workload on seed 72257380 (medium gemm) was 0.111 ms (0.53%) slower per job than the free arm [paired saving interval -2.15% to 2.62%]. It was a missed win, and its full-build cost includes the build charged to that run.
- Medium matrix multiplication (medium gemm) missed under full-build billing on 3/4 seeds; these were all of the misses.
- These are our benchmark workloads on our own host (CPU_LIVE). This is not a customer result.
- Virtual Silicon: SIMULATION_ONLY. ECP5: 0/5. Physical board: needs real board.
- Symmetric post-decision evaluation harness time was applied identically to both arms and reported separately; Shiyan's search, probe, load, verification and build overhead was billed in full.

Generated from the sealed receipts by `npx tsx scripts/generate-m722-readme-evidence.ts`. Verify without writing: `npx tsx scripts/generate-m722-readme-evidence.ts --check`.
<!-- m722-verified-evidence:end -->

<details>
<summary>Licensing and technical records (for engineers and checks)</summary>

## Licensing

The source code in this repository is Source-Available for Inspection and Non-Commercial Evaluation.

Prospective enterprise customers, hardware partners, and investors are welcome to inspect the codebase, run the local verification scripts (scripts/check-scp-all.ts), and evaluate the architecture.

Commercial Use & Pilots:

Production deployment, commercial integration, and IP licensing of the Aethel Node engine, 4D State Compression (M1–M5), and 4D-SCP RTL/models require a paid pilot agreement or commercial license. To initiate a 30-day Proof-to-Pilot or request an enterprise evaluation license, contact https://github.com/ecmccready or visit /workbench/pilot.

Full license text: [`LICENSE`](LICENSE).

---


### Quickstart

```bash
npm ci
npm run lint
NODE_OPTIONS=--max-old-space-size=8192 npm run typecheck
NODE_OPTIONS=--max-old-space-size=8192 npm run build
```

Key protocol checks:
- `npx tsx scripts/check-m679-results-protocol.ts`
- `npx tsx scripts/check-m680-product-surface.ts`
- `npx tsx scripts/check-m681-launch-convergence.ts`

### Measured Computational Advantage (M655–M659)

This sequence executes candidate strategies and records five-term costs from the host. It does not derive those costs from multipliers. Earlier M645–M654 published gains remain labelled modelled.

- **Measured CPU execution (M655).** Each candidate and the frozen strong baseline run a distinct implementation on the same inputs in a fresh process. The GEMM baseline is OpenBLAS `0.3.26` `dgemm`, float64, one thread. Reference Netlib BLAS is not treated as the best available CPU baseline. Compute is process CPU time (ms). Memory is peak RSS (KiB). Network is `127.0.0.1` loopback transfer, labelled `LOOPBACK_IPC_NOT_CLUSTER_NETWORK`. Coordination is wait time at accept/recv/waitpid. Overhead is residual wall time plus parent spawn. Warm-up, `9` measured trials, medians, and bootstrap 95% confidence intervals are used. The pre-set noise rule is unchanged: a difference inside the `3%` floor, the MAD band, or overlapping intervals is `NOT_PROMOTED`. A second interleaved confirmation run must agree; disagreement is `INCONCLUSIVE`.
- **Unseen workloads and Material Z memory ablation (M656).** Policy and memory are hashed first. Only then is the held-out seed drawn with `crypto.randomInt`, and the receipt records that order. This run drew seed `528677024`. Tuning and held-out input identities are disjoint. Outputs are checked by an independent NumPy oracle. Three arms share device, inputs, candidate set, search budget `K=3`, verification, and statistics: OpenBLAS or the strong scan/reduce baseline; Shiyan cold start; Shiyan with measured Material Z memory. Existing M583/M595 snapshots were not linked. Memory is populated only from earlier measured tuning runs and charged for build, store, lookup, and the shared search budget.
- **NVIDIA GPU runner (M657).** `bash hw/nvidia-gpu-runner/run.sh` detects a real device or exits `NOT_AVAILABLE`. On a real card the runner executes three arms: cuBLAS baseline, cold-start search over `naive_sgemm` / `tiled_t8` / `tiled_t16` / `tiled_t32`, and the same catalog ranked by GPU-measured memory. On this development host no GPU was present, so all three GPU arms remain `NOT_AVAILABLE`. The importer refuses labelled fixtures as real evidence. Hashing shows integrity, not that the hardware was genuine. An owner-run receipt is not independent validation.
- **API, Studio, and checks (M658–M659).** `GET /api/v1/orchestrator/heterogeneous-compute?section=measuredAdvantage` and `/heterogeneous-compute` read the committed sealed receipt. Request handlers do not run benchmarks.

Measured CPU receipt host: Intel Xeon, 4 CPUs, Linux, OpenBLAS `0.3.26` one thread, `2026-12-29T12:57:11.420Z`. Receipt `4bf75a10…`. API payload `70b606f7…` (supersedes `a0070b9c…` after M665 label correction). No held-out arm beat its baseline under the pre-set noise and repeatability rules. Material Z memory **did not help** after its own cost was charged: memory N=1 total cost was higher than cold start on every held-out workload. Non-wins are retained.

| Held-out workload | Baseline median [95% CI] | Cold execution median [95% CI] | Memory execution median [95% CI] | Cold verdict | Memory verdict |
| --- | --- | --- | --- | --- | --- |
| `heldout-gemm-n375-seed528677024` | `openblas_dgemm` `43.17` [`42.42`, `48.16`] | `openblas_dgemm` `41.88` [`41.01`, `42.47`] | `openblas_dgemm` `43.28` [`42.39`, `46.85`] | `NOT_PROMOTED` | `NOT_PROMOTED` |
| `heldout-repeat-gemm-n144-r5-seed528677024` | `openblas_dgemm` `28.97` [`27.99`, `31.20`] | `openblas_dgemm` `28.27` [`27.93`, `31.42`] | `openblas_dgemm` `31.38` [`28.40`, `31.92`] | `NOT_PROMOTED` | `NOT_PROMOTED` |
| `heldout-loopback-n1677024-seed528677024` | `single_process_sum` `45.55` [`44.40`, `45.68`] | `single_process_sum` `48.52` [`47.29`, `54.12`] | `single_process_sum` `44.01` [`43.50`, `44.53`] | `NOT_PROMOTED` | `NOT_PROMOTED` |
| `heldout-scan-n3477024-seed528677024` | `sequential_scan` `135.98` [`134.17`, `140.44`] | `sequential_scan` `138.64` [`137.60`, `150.03`] | `sequential_scan` `140.85` [`134.98`, `142.46`] | `NOT_PROMOTED` | `NOT_PROMOTED` |

N=1 total cost charges search. Cold GEMM N=1 total was `412.50`. Memory N=1 totals were about `14689` because tuning/build cost is charged in full.

Reproduce: `npx tsx scripts/run-m655-measured-cpu.ts` writes a new receipt; checks verify seals and verdict rules rather than requiring bit-identical timings. GPU command: `bash hw/nvidia-gpu-runner/run.sh`. Minimum GPU requirements: Linux, NVIDIA GPU, `nvidia-smi`, CUDA toolkit with `nvcc` and cuBLAS, Python 3 with NumPy.

### Evidence Label Correction & Measured C Kernel Search (M665–M669)

**Measured results first (separate from modelled M641 and M645–M654 figures):**

- **Evidence label correction (M665).** Relabeled modelled figures at source: M641 amortization (`-19.5%` / `N*=2` / `+29.1%`) is now `substrate: "MODELED"`, `evidenceClass: "MODELED"`, `liveHardwareMeasured: false`, `claimStatus: "UNPROVEN"` (never unqualified `PROMOTED`); M645/M646/M650/M651 canonical manifests carry `evidenceClass: "MODELED"`, `liveHardwareMeasured: false`; M646 and M650 live host timing probes now use fixed pre-execution priors independent of measured actuals. Resealed roots preserve superseded history (`M642`: `f6f3b162… → d0481330…`, `M643`: `c937a387… → e62f6e35…`, `M647`: `47445c6b… → 45eecb2b…`, `M652`: `1faec97d… → 397285cd…`, `M648`: `a0070b9c… → 70b606f7…`).
- **Composable C kernel generator (M666).** Emits new C micro-kernels from a `122,880`-genome composable space (register blocking, K-unroll, loop order, B-packing, vector width, FMA, prefetch, pointer restrict, epilogue fusion) for batched small fixed-size GEMM and fused GEMM+bias+ReLU, compiles with `gcc 14.2.0`, detects host ISA (AVX-512F/FMA), and checks every kernel against an independent NumPy float64 oracle including edge cases.
- **Measured search & strongest baselines (M667–M668).** Policy hash `656287a3…` was frozen **before** drawing held-out seed `186972103`. Each workload compared evolutionary search (`12` evals) and equal-budget random search (`12` evals) against **LIBXSMM 1.17 JIT**, **OpenBLAS 0.3.29**, and fixed-size **plain C `-O3 -march=native`** on pinned core 0 (`taskset -c 0`, `1` thread, `3` warmup + `15` interleaved trials, primary + confirmation run, A/A noise check). Receipt `a6b099b6…`. **Outcome: `0/4 PROMOTED` (`NO_PROMOTED_ADVANTAGE_OVER_STRONGEST_BASELINE`)** — LIBXSMM 1.17 JIT was the strongest baseline on all `4` held-out shapes; evolutionary search beat equal-budget random search on `2/4` shapes (`18x12x20` and `16x16x21`, where it also beat OpenBLAS and plain C and matched LIBXSMM within `+0.98%`, inside the `3%` noise floor → `NOT_PROMOTED`); A/A false positives `0/4`; full-cost break-even `NEVER` on all `4` workloads.
- **In-place API, Studio & convergence (M669).** Surfaced in existing `GET /api/v1/orchestrator/heterogeneous-compute?section=measuredKernelSearch` (`payloadSha256` `70b606f7…`) and `/heterogeneous-compute` with zero new routes or nav tabs. SHA-256 hashes prove receipt integrity after sealing, not independent external validation.

| Held-out workload | Strongest baseline [95% CI] | Evolutionary [95% CI] | Random ctrl [95% CI] | Verdict (Evo vs Base) | Evo vs Rand | Full cost / Break-even |
| --- | --- | --- | --- | --- | --- | --- |
| `heldout-batched-gemm-7x7x5-seed186972103` | `libxsmm_jit` `0.629ms` [`0.613`, `0.643`] | `1.052ms` [`1.008`, `1.118`] | `1.016ms` [`0.960`, `1.129`] | `NOT_PROMOTED` (`-67.16%`) | `NOT_PROMOTED` | `4696.8ms` / `NEVER` |
| `heldout-batched-gemm-18x12x20-seed186972103` | `libxsmm_jit` `0.953ms` [`0.942`, `0.964`] | `1.388ms` [`1.382`, `1.428`] | `2.110ms` [`2.096`, `2.129`] | `NOT_PROMOTED` (`-45.65%`) | `PROMOTED` (`+34.24%`) | `6850.8ms` / `NEVER` |
| `heldout-fused-gemm-relu-5x5x9-seed186972103` | `libxsmm_jit` `0.645ms` [`0.637`, `0.686`] | `0.962ms` [`0.933`, `0.991`] | `0.755ms` [`0.748`, `0.774`] | `NOT_PROMOTED` (`-49.21%`) | `NOT_PROMOTED` | `4385.7ms` / `NEVER` |
| `heldout-fused-gemm-relu-16x16x21-seed186972103` | `libxsmm_jit` `1.345ms` [`1.325`, `1.375`] | `1.332ms` [`1.327`, `1.382`] | `1.880ms` [`1.861`, `1.892`] | `NOT_PROMOTED` (`+0.98%`, <3% floor) | `PROMOTED` (`+29.16%`) | `7350.4ms` / `NEVER` |

Evolutionary search beat equal-budget random search on `2/4` workloads (`+34.24%` on `18x12x20`, `+29.16%` on `16x16x21`) and lost to random on the other `2/4` (`-3.55%` on `7x7x5`, `-27.40%` on `5x5x9`).

**Discrepancy disclosure (`7x7x5`):** On `heldout-batched-gemm-7x7x5-seed186972103`, the evolutionary winner's search median was `0.629ms` vs held-out primary `1.052ms` (random `0.642ms` vs `1.016ms`). That slowdown did not reproduce in the immediate confirmation run (`evo 0.673ms`, `rand 0.637ms`, `libxsmm 0.616ms`) or in three separate non-held-out repeats (`libxsmm 0.591–0.613ms`, `evo 0.649–0.682ms`, `rand 0.615–0.637ms`). The cause is **not established**: transient host contention is one possibility, though during the interleaved primary sweep `libxsmm_jit` (`0.629ms`) and the A/A arm stayed near normal while the generated kernels slowed to `~1.0ms`. The anomaly inflated the primary loss margin (`-67.16%` primary vs `-9.31%` confirmation); `libxsmm_jit` was still faster than both search arms in the confirmation run and in all three repeats. The sealed M668 receipt and its verdicts are unchanged.

Rerun command (not run in CI): `npx tsx scripts/run-m668-heldout-kernel-search.ts`.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled: false`, `autoBillingAllowed: false`, `autoMergeAllowed: false`.

### CPU LLM-inference advantage (M660–M664)

> **Correction:** The historic M661 `PROMOTED` result vs Optuna is **withdrawn**. Non-held-out runs on an 8-CPU Linux Xeon host (note: the M660 receipt host had 4 CPUs, so this is not a same-machine reproduction) showed that multi-threaded CPU execution (`threads=4`) produces nondeterministic float reductions at near-tie logits even at `--temp 0 --seed 1`; combined with positional word-match `min()`/stability gating applied only to `kv != "f16"` (while `f16` passed even at `0.25` agreement), this rejected Optuna's lowest-cost candidate (`t4_b32_ub16_q8_mmap_q4`, `921.25`) that passed for expert and Shiyan. Furthermore, `compositeCost = wallMs + peakRssMiB` mixes milliseconds and MiB: held-out wall medians (`590–611 ms`) overlap across all arms and generation speed shows no gain over defaults, so apparent ~10% gains vs defaults are **memory-only** (`283,000` vs `386,528 KiB`), not speed. The sealed receipt (`fcfd9199…`) is retained unchanged as the historical record.

This sequence asks whether Shiyan can find a cheaper llama.cpp CPU setup than a documented expert procedure or Optuna after search cost is counted, and whether Material Z memory makes later related jobs cheaper. No advantage is an acceptable result. llama.cpp is pinned at tag `b13735` commit `fd36a77cf9f29abaabf0ab43dbd0667110077e15`. Models are Apache-2.0 GGUF files fetched with SHA-256 pins. Weights and binaries are not committed.

- **Protocol, quality, and noise floor (M660).** Quality rules were frozen before the scored run. Comparison stays inside the same weight quantization. A KV-cache type other than f16 must keep token agreement `0.80` on every trial against the same-quant f16 reference, and generations must be stable. The noise floor is `max(3%, A/A spread)` and is set before arm comparison. Held-out prompts and job orders are drawn only after policy and quality hashes.
- **Tuning advantage (M661).** Equal real-run budgets compare a documented expert procedure, random search, Optuna, Shiyan with virtual-chip guidance off, and Shiyan with virtual-chip guidance on. Defaults are reported and are not the main baseline. Virtual-chip scores are `SIMULATION_ONLY` proposals and never enter measurements or Material Z memory.
- **Learning curve (M662).** Ordered related jobs run with no memory, Material Z memory, scrambled Material Z memory, and Optuna warm-started on the same past results. Lookup and update costs are charged. Compounding requires growing savings, beating the scrambled control and the warm-started tuner, and transfer to an unseen model. Machine transfer is untested on this single host. A flat curve is no compounding. Misses are charged as budget `K+1`.
- **API, Studio, and checks (M663–M664).** `GET /api/v1/orchestrator/heterogeneous-compute?section=llmInferenceAdvantage` and `/heterogeneous-compute` read the committed sealed receipt. Request handlers do not run benchmarks. CI checks seals and invariants and does not depend on winning.

Measured host: Intel Xeon, 4 CPUs, Linux, `2026-12-29T13:43:28Z`. Energy counters were unavailable. Receipt `fcfd9199…`. API payload `70b606f7…`. Held-out seed `933243411` after freeze. Held-out prompt: `List three prime numbers greater than 10.` Noise floor `3%`. A/A medians `960.90` [`953.29`, `969.84`] and `973.51` [`961.24`, `998.82`].

| Arm | Selected setup | Held-out cost median [95% CI] | Tok/s | Peak RSS KiB | Search ms | N=1 total | Vs expert |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Defaults, report only | `llama_defaults_q4` | `967.48` [`961.47`, `993.04`] | `234.2` | `386528` | `0` | `967.5` | report only |
| Expert tuned | `t4_b32_ub16_q8_mmap_q4` | `905.58` [`869.35`, `913.70`] | `214.4` | `301960` | `20293` | `21198.3` | baseline |
| Random search | `t2_b64_ub16_q8_nommap_q8` | `927.31` [`909.75`, `966.60`] | `212.9` | `333776` | `21718` | `22645.7` | `NOT_PROMOTED` |
| Optuna | `t4_b32_ub32_f16_mmap_q4` | `974.34` [`951.69`, `1005.14`] | `227.2` | `386340` | `20470` | `21444.2` | `NOT_PROMOTED` |
| Shiyan, chip off | `t4_b64_ub32_q8_nommap_q4` | `871.49` [`863.59`, `903.94`] | `224.5` | `283000` | `21026` | `21897.2` | `NOT_PROMOTED` |
| Shiyan, chip on | `t4_b32_ub16_q8_mmap_q4` | `892.44` [`869.92`, `912.80`] | `235.7` | `301924` | `18762` | `19654.2` | `NOT_PROMOTED` |

Shiyan did **not** beat the expert setup: both Shiyan arms were `NOT_PROMOTED` against expert on held-out execution cost because the intervals overlap the `3%` floor. The historic receipt marked both Shiyan arms `PROMOTED` against Optuna on held-out execution cost, **which is withdrawn above due to the unstable quality check**; and neither beat expert or Optuna on N=1 total cost for both arms together. The virtual chip did **not** reduce real runs and is not recommended. Test 2 mean runs to target, with misses charged as `K+1`: no memory `2.87`, Material Z `3.67`, scrambled `3.93`, Optuna warm-start `3.33`. Material Z did not compound. Transfer to unseen Qwen2.5-0.5B lowered search cost on that one job (`2788.06` → `2488.35`) and is not compounding. Non-wins are retained. `1258` real runs.

Reproduce: `bash hw/llama-cpu-inference-runner/run.sh`. Checks verify seals and rules rather than requiring bit-identical timings.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled: false`, `autoBillingAllowed: false`, `autoMergeAllowed: false`.

---


Full milestone archive: [`docs/technical-reference.md`](docs/technical-reference.md).

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

</details>
