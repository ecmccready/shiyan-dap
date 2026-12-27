# Portable evaluator integration (M490)

This note is the outside-the-repository integration guide for the standalone package in `packages/aethel-experience-evaluator/`.

The evaluator is framed as **pre-seed technical diligence evidence**. It is not a claim of customer-proven production savings. Unrun customer production workloads remain `UNMEASURED_UNTIL_CUSTOMER_RUN`.

## Out-of-repo quickstart

```bash
cd packages/aethel-experience-evaluator
npm pack
mkdir -p /tmp/aethel-eval && tar -xzf aethel-experience-evaluator-1.0.0.tgz -C /tmp/aethel-eval
cd /tmp/aethel-eval/package
node ./src/cli.mjs pack-info
node ./src/cli.mjs run --input ./examples/sample-workload.json --receipt /tmp/receipt.json
node ./src/cli.mjs verify /tmp/receipt.json
node ./examples/verify-receipt.mjs /tmp/receipt.json
```

See `packages/aethel-experience-evaluator/README.md` for the workload schema, cost accounting, independent `node:crypto` seal recipe, SDK usage, and HTTP examples against `/api/v1/orchestrator/experience-evaluation`.

Honesty: `CPU_LIVE` is the sole live substrate. `billingWritesEnabled: false`. `autoBillingAllowed: false`.
