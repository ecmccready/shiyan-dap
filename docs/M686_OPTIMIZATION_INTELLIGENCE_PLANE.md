# M686–M691 Optimization intelligence plane

The governing question: can Shiyan consistently find an economically better solution than the best free tool, prove it independently, and remember how to achieve that result next time?

This plane sits above existing free tuning tools. It is not another tuner. Workspace A chooses engines, splits budget, stops, and records every decision. Workbench B runs Optuna, LIBXSMM on small matrix kernels, the existing kernel search, and Virtual Silicon. A separate verifier process rechecks answers and full cost. Verified results may be stored as local priors with lineage.

M682 is absorbed here as a reference prior: start from the best free setup, then search only for improvements. That is not M671 adaptive stopping, not M672 cost-surface prediction, and not M674 cross-model transfer.

Virtual Silicon is `SIMULATION_ONLY`. It may propose candidates, its cost is charged, its output is never evidence, and the controller can give it zero budget.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled`, `autoBillingAllowed`, and `autoMergeAllowed` stay false.

## Reproduce

```bash
bash hw/m686-intelligence-plane/run-m691.sh
```

CI runs `npx tsx scripts/check-m686-intelligence-plane.ts` and never runs the held-out benchmarks.

This is one machine. A separate verifier process is not an outside party.

Read-only views: `/workspace/intelligence` and `/workbench/intelligence`.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
