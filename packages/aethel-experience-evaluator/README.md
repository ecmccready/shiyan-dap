# Aethel Experience Evaluator (M490)

Standalone, zero-runtime-dependency CPU_LIVE evaluator for **pre-seed technical diligence**.

This package measures Cold Start (Arm A, zero experience) versus Persisted Experience (Arm B, reloaded across a fresh child-process cold-restart) on live CPU kernels, with bit-exact independent-oracle parity, full cost accounting, and honest non-win / OOD baseline retention.

It is **technical diligence evidence**. It is **not** a claim of customer-proven production savings. Customer production workloads remain `UNMEASURED_UNTIL_CUSTOMER_RUN`.

Honesty boundary:

- Live substrate: `CPU_LIVE` only
- GPU/TPU `NOT_AVAILABLE` · Virtual Silicon `SIMULATION_ONLY` · 4D-SCP `STUB_ONLY` · Physical chip `NOT_ESTABLISHED`
- `billingWritesEnabled: false`
- `autoBillingAllowed: false`
- Acquisition gate `LOCKED (0 of 5)`
- Physical board remains `needs real board`

## Quickstart completely outside this repository

Requires only Node.js 18+.

```bash
# From a checkout, pack the standalone tarball:
cd packages/aethel-experience-evaluator
npm pack

# Unpack into an isolated directory with no access to the repository tree:
mkdir -p /tmp/aethel-eval && tar -xzf aethel-experience-evaluator-1.0.0.tgz -C /tmp/aethel-eval
cd /tmp/aethel-eval/package

# Inspect the pack (zero runtime dependencies):
node ./src/cli.mjs pack-info

# Run a caller-supplied workload JSON and write a sealed receipt:
node ./src/cli.mjs run --input ./examples/sample-workload.json --receipt /tmp/receipt.json

# Verify the receipt with the standalone CLI:
node ./src/cli.mjs verify /tmp/receipt.json

# Independently recompute the SHA-256 seal with node:crypto only:
node ./examples/verify-receipt.mjs /tmp/receipt.json
```

The packed tree imports only Node.js built-ins (`node:crypto`, `node:fs`, `node:child_process`, `node:os`, `node:path`, `node:url`, `node:perf_hooks`). It does not import the `shiyan-dap` repository or the repository `node_modules`.

## Input workload JSON

Schema: `workload.schema.json` (`m490-portable-workload-v1`).

Each workload is either:

1. A **raw data payload** supplied by the caller, or
2. A **bounded parameterized spec** (`familyId`, `size`, `seed`).

Supported families and size bounds:

| familyId | size meaning | min | max | raw payload |
| --- | --- | --- | --- | --- |
| `int-sort` | vector length | 64 | 8192 | `{ "kind": "vector", "data": [int32, ...] }` |
| `int-matmul` | square order n | 16 | 224 | `{ "kind": "matrix-pair", "n": n, "a": [...], "b": [...] }` |
| `int-gram` | square order n | 16 | 224 | `{ "kind": "matrix", "n": n, "a": [...] }` |
| `modp-convolution` | coefficient count | 32 | 1024 | `{ "kind": "poly-pair", "a": [...], "b": [...] }` |
| `modp-poly-square` | coefficient count | 32 | 1024 | `{ "kind": "poly", "a": [...] }` |

Roles:

- `EXPERIENCE_WIN_CANDIDATE` — accumulate verified experience, then compare Arm A vs Arm B
- `HONEST_NON_WIN_CANDIDATE` — OOD / non-win probe; baseline is retained fail-closed

Malformed, unknown-family, out-of-bounds, or oversized JSON fails closed (`INVALID_WORKLOAD_INTAKE_FAIL_CLOSED`).

OOD non-win example:

```json
{
  "schemaVersion": "m490-portable-workload-v1",
  "measuredRepeats": 3,
  "workloads": [
    {
      "workloadId": "ood-matmul",
      "familyId": "int-matmul",
      "size": 40,
      "seed": 49099,
      "role": "HONEST_NON_WIN_CANDIDATE"
    }
  ]
}
```

## Full cost accounting and non-win interpretation

Every arm reports:

- `executionCpuMs`
- `inputGenerationCpuMs`
- `fingerprintCpuMs`
- `experienceReloadCpuMs`
- `lookupCpuMs`
- `selectionCpuMs`
- `verificationCpuMs`
- `coordinationCpuMs`
- `totalFullCostCpuMs` (sum of the terms above)

A win (`EXPERIENCE_ADVANTAGE_VERIFIED`) requires bit-exact oracle parity **and** strictly lower Arm B full cost than Arm A **and** a different selected strategy. Otherwise the baseline is retained (`BASELINE_RETAINED_FAIL_CLOSED`). OOD / non-win probes are expected to retain the baseline. A retained baseline is an honest result, not a hidden failure.

These CPU_LIVE timings are diligence measurements on the evaluating machine. They are not customer production savings.

## Independent receipt verification

CLI:

```bash
node ./src/cli.mjs verify ./receipt.json
```

The verifier rejects tampered seals, fabricated savings / overclaims, parity mismatches, uncounted overhead, unknown strategies, and dishonest honesty fields.

Standalone `node:crypto` recipe (does not trust this CLI):

```js
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

const receipt = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { receiptSha256, ...body } = receipt;
const digest = createHash("sha256").update(canonicalJson(body), "utf8").digest("hex");
if (digest !== receiptSha256) {
  console.error("REJECTED_RECEIPT_SEAL_MISMATCH");
  process.exit(1);
}
console.log("seal ok " + digest);
```

Receipt schema: `receipt.schema.json`.

## Programmatic Node.js SDK

```js
import {
  evaluateWorkloads,
  verifyReceipt,
  computeCanonicalReceiptSha256,
} from "./src/index.mjs";

const receipt = evaluateWorkloads(JSON.parse(await fs.promises.readFile("./my-workload.json", "utf8")));
const verdict = verifyReceipt(receipt);
const seal = computeCanonicalReceiptSha256(receipt);
```

## HTTP API integration

The repository also exposes a remote evaluation surface. This HTTP path uses the M489 parameterized intake (family/size/seed). Raw caller payloads are evaluated with this standalone package.

```bash
curl -sS https://shiyan-dap.vercel.app/api/v1/orchestrator/experience-evaluation

curl -sS -X POST https://shiyan-dap.vercel.app/api/v1/orchestrator/experience-evaluation \
  -H 'content-type: application/json' \
  -d '{"action":"evaluate","presetId":"custom-win-probe","measuredRepeats":3}'
```

TypeScript:

```ts
const inspect = await fetch("/api/v1/orchestrator/experience-evaluation");
const catalog = await inspect.json();

const evaluated = await fetch("/api/v1/orchestrator/experience-evaluation", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    action: "evaluate",
    measuredRepeats: 3,
    workloads: [
      {
        workloadId: "remote-conv",
        familyId: "modp-convolution",
        size: 768,
        seed: 48934,
        role: "EXPERIENCE_WIN_CANDIDATE",
      },
      {
        workloadId: "remote-ood",
        familyId: "int-matmul",
        size: 36,
        seed: 48922,
        role: "HONEST_NON_WIN_CANDIDATE",
      },
    ],
  }),
});
const body = await evaluated.json();
```

HTTP evaluation uses `STATELESS_FRESH_EVALUATOR_BOUNDARY`. The standalone CLI uses `FRESH_PROCESS_COLD_RESTART`.

## Honesty boundary

This artifact is credible pre-seed technical diligence evidence for the accumulated-experience mechanism on `CPU_LIVE`. Customer production savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. No customer-proven savings are claimed. `billingWritesEnabled: false`. `autoBillingAllowed: false`.
