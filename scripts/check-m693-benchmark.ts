/**
 * CI-safe check for M693 frozen protocol and sealed receipt.
 * Never runs live benchmarks.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { M675_EXCLUSION_RULES } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M693_EXCLUDED_SEEDS,
  M693_PROTOCOL_REL_PATH,
  M693_PROTOCOL_SHA256,
  M693_RECEIPT_REL_PATH,
  M693_RUNNER_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m693-protocol";

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    console.log(`PASS [${name}]`);
  } else {
    failures += 1;
    console.error(`FAIL [${name}]${detail ? `: ${detail}` : ""}`);
  }
}

// 1. Verify M675 exclusion thresholds were NOT loosened
check("M675 maxExternalCpuPct unchanged", M675_EXCLUSION_RULES.maxExternalCpuPct === 150.0);
check("M675 meanExternalCpuPct unchanged", M675_EXCLUSION_RULES.meanExternalCpuPct === 80.0);
check("M675 maxStealPct unchanged", M675_EXCLUSION_RULES.maxStealPct === 10.0);
check("M675 maxPsiCpuSomePct unchanged", M675_EXCLUSION_RULES.maxPsiCpuSomePct === 25.0);

// 2. Verify frozen protocol file
const protoPath = path.join(process.cwd(), M693_PROTOCOL_REL_PATH);
check("M693 frozen protocol file exists", existsSync(protoPath));
if (existsSync(protoPath)) {
  const proto = JSON.parse(readFileSync(protoPath, "utf8")) as {
    frozenBeforeHeldOutSeed?: boolean;
    protocolSha256?: string;
    excludedSeeds?: number[];
  };
  check("protocol frozen before held-out seed", proto.frozenBeforeHeldOutSeed === true);
  check("protocol sha256 matches code", proto.protocolSha256 === M693_PROTOCOL_SHA256);
  check(
    "excluded seeds include 965759568 and 842164275",
    Array.isArray(proto.excludedSeeds) &&
      proto.excludedSeeds.includes(965759568) &&
      proto.excludedSeeds.includes(842164275),
  );
}

// 3. Verify sealed receipt if present
const receiptPath = path.join(process.cwd(), M693_RECEIPT_REL_PATH);
if (existsSync(receiptPath)) {
  const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
    protocolSha256?: string;
    heldOutSeed?: number;
    seedDrawnAfterProtocolFreeze?: boolean;
    evidenceLabel?: string;
    customerSavingsStatus?: string;
    billingWritesEnabled?: boolean;
    receiptSha256?: string;
    workloads?: Array<{ commercial?: { reason?: string; payableValue?: number } }>;
  };
  const { receiptSha256, ...body } = receipt;
  check("receipt sha256 seal valid", receiptSha256 === sha256Canonical(body));
  check("receipt protocolSha256 matches frozen protocol", receipt.protocolSha256 === M693_PROTOCOL_SHA256);
  check("receipt seed drawn after protocol freeze", receipt.seedDrawnAfterProtocolFreeze === true);
  check(
    "receipt seed is fresh (not excluded)",
    typeof receipt.heldOutSeed === "number" && !(M693_EXCLUDED_SEEDS as readonly number[]).includes(receipt.heldOutSeed),
  );
  check("receipt evidence label is CPU_LIVE", receipt.evidenceLabel === "CPU_LIVE");
  check("customer savings remain unmeasured", receipt.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");
  check("billing writes disabled", receipt.billingWritesEnabled === false);
  check(
    "commercial fields present on all workloads",
    Array.isArray(receipt.workloads) &&
      receipt.workloads.length === 7 &&
      receipt.workloads.every((w) => typeof w.commercial?.reason === "string" && typeof w.commercial?.payableValue === "number"),
  );

  const runnerPath = path.join(process.cwd(), M693_RUNNER_RECEIPT_REL_PATH);
  check("runner-sealed receipt preserved", existsSync(runnerPath));
  if (existsSync(runnerPath)) {
    const runner = JSON.parse(readFileSync(runnerPath, "utf8")) as { receiptSha256?: string };
    const { receiptSha256: rSeal, ...rBody } = runner;
    check("runner receipt seal valid", rSeal === sha256Canonical(rBody));
  }
} else {
  console.log("SKIP [M693 receipt not sealed yet]");
}

const ci = readFileSync(path.join(process.cwd(), ".github/workflows/ci.yml"), "utf8");
check("CI wires M693 benchmark check", ci.includes("scripts/check-m693-benchmark.ts"));
check("CI does not run M693 held-out", !ci.includes("run-m693-heldout.ts"));

if (failures > 0) {
  console.error(`M693 benchmark check FAILED with ${failures} failure(s).`);
  process.exit(1);
}
console.log("M693 benchmark check PASSED.");
