# M686–M691 Optimization intelligence plane

The governing question: can Shiyan consistently find an economically better solution than the best free tool, prove it independently, and remember how to achieve that result next time?

This plane sits above existing free tuning tools. It is not another tuner. Workspace A chooses engines, splits budget, stops, and records every decision. Workbench B runs Optuna, LIBXSMM on small matrix kernels, the existing kernel search, and Virtual Silicon. A separate verifier process rechecks answers and full cost. Verified results may be stored as local priors with lineage.

M682 is absorbed here as a reference prior: start from the best free setup, then search only for improvements. That is not M671 adaptive stopping, not M672 cost-surface prediction, and not M674 cross-model transfer.

Virtual Silicon is `SIMULATION_ONLY`. It may propose candidates, its cost is charged, its output is never evidence, and the controller can give it zero budget.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled`, `autoBillingAllowed`, and `autoMergeAllowed` stay false.

## Decisive result

The pilot seed `965759568` is preserved and is not decision-grade.

The decisive run used the frozen code at commit `443201ce2888f5bbcbf4dbff671bd42613df4063`, seed `842164275`, drawn after that freeze. Overall label: `INCONCLUSIVE`. Win rate: `0`. Shiyan answer failures: `0`. Three LLM workloads were inconclusive because the A/A noise measurement failed. The four matrix workloads were ties or no-wins against the best free option at 100 jobs. `PLANE_WITH_EXPERIENCE` did not beat the best free option. Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`.

This is one machine. A separate verifier process is not an outside party.

## Reproduce

```bash
bash hw/m686-intelligence-plane/run-m691-v2.sh
```

CI runs `npx tsx scripts/check-m691-v2-benchmark.ts` and never runs the held-out benchmarks. The receipt check reads sealed commercial fields and does not recompute them.

This is one machine. A separate verifier process is not an outside party.

Read-only views: `/workspace/intelligence` and `/workbench/intelligence`.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
