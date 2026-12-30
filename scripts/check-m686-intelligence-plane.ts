/**
 * M686–M691 intelligence plane check. Offline. Never runs held-out benchmarks.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { computePayableValue } from "../src/lib/optimization-intelligence-plane/m690-commercial";
import { rejectUnverifiedReuse, rememberVerifiedPrior } from "../src/lib/optimization-intelligence-plane/m689-experience";
import { runVirtualSiliconEngine, runLibxsmmEngine } from "../src/lib/optimization-intelligence-plane/m687-engines";
import { M691_PROTOCOL_BODY, M691_PROTOCOL_SHA256, M691_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m691-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { buildPlaneView } from "../src/lib/optimization-intelligence-plane/m690-view";
import { PLANE_BOUNDARY } from "../src/lib/optimization-intelligence-plane/m686-protocol";

const ROOT = process.cwd();
let failures = 0;
function check(name: string, cond: boolean, detail = ""): void {
  if (cond) console.log("PASS [" + name + "]");
  else {
    failures += 1;
    console.error("FAIL [" + name + "]" + (detail ? ": " + detail : ""));
  }
}

check("billing writes stay false", PLANE_BOUNDARY.billingWritesEnabled === false && PLANE_BOUNDARY.autoBillingAllowed === false && PLANE_BOUNDARY.autoMergeAllowed === false);
check("customer savings unmeasured", PLANE_BOUNDARY.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");
check("virtual silicon simulation only", PLANE_BOUNDARY.virtualSiliconStatus === "SIMULATION_ONLY");

const tie = computePayableValue({
  verified: true, answerCheckPassed: true, inconclusive: false, choseExistingFreeToolResult: true,
  shiyanFullCost: 90, bestFreeFullCost: 100, noiseThresholdPct: 3,
});
check("choosing a free tool result pays zero", tie.payableValue === 0 && tie.reason === "TIE_FREE_TOOL_RESULT");
const fail = computePayableValue({
  verified: true, answerCheckPassed: false, inconclusive: false, choseExistingFreeToolResult: false,
  shiyanFullCost: 50, bestFreeFullCost: 100, noiseThresholdPct: 3,
});
check("failed answer check pays zero", fail.payableValue === 0);
const noise = computePayableValue({
  verified: true, answerCheckPassed: true, inconclusive: false, choseExistingFreeToolResult: false,
  shiyanFullCost: 98, bestFreeFullCost: 100, noiseThresholdPct: 3,
});
check("saving inside noise pays zero", noise.payableValue === 0);
const win = computePayableValue({
  verified: true, answerCheckPassed: true, inconclusive: false, choseExistingFreeToolResult: false,
  shiyanFullCost: 90, bestFreeFullCost: 100, noiseThresholdPct: 3,
});
check("verified saving beyond noise is payable in the read-only calculation", win.payable === true && win.payableValue === 10);
check("commercial rule never enables billing writes", win.billingWritesEnabled === false);

check("unverified prior cannot be reused as a win", rejectUnverifiedReuse({ verified: false, answerPassed: true }) === true);
check("failed prior cannot be reused as a win", rejectUnverifiedReuse({ verified: true, answerPassed: false, failed: true }) === true);
check("verified prior may be reused", rejectUnverifiedReuse({ verified: true, answerPassed: true }) === false);
let unverifiedRejected = false;
try {
  rememberVerifiedPrior({
    workload: { family: "small_matrix_kernel", workloadId: "x", kernelFamily: "batched_gemm", m: 4, n: 4, k: 4, batchCount: 1, inputSeed: 1 },
    candidate: { candidateId: "c", family: "small_matrix_kernel", engineId: "DEFAULTS", payload: {}, simulationOnly: false },
    receiptHash: "abc",
    medianWallMs: 1,
    lineage: [],
    verifierPassed: false,
  });
} catch {
  unverifiedRejected = true;
}
check("unverified prior is refused", unverifiedRejected);

const vs = runVirtualSiliconEngine({
  workload: {
    family: "cpu_llm_inference",
    workloadId: "check-llm",
    modelId: "smol135-q4",
    trafficPattern: "short_qa",
    prompt: "x",
    maxTokens: 8,
    requiredSubstrings: ["x"],
  },
  seed: 1,
  budget: 1,
  history: [],
});
check("virtual silicon is simulation only and not evidence", vs.simulationOnly === true && vs.evidenceEligible === false && vs.status === "SIMULATION_ONLY");
const vsZero = runVirtualSiliconEngine({
  workload: {
    family: "cpu_llm_inference",
    workloadId: "check-llm",
    modelId: "smol135-q4",
    trafficPattern: "short_qa",
    prompt: "x",
    maxTokens: 8,
    requiredSubstrings: ["x"],
  },
  seed: 1,
  budget: 0,
  history: [],
});
check("controller can give virtual silicon zero budget", vsZero.chargedCostMs === 0 && vsZero.candidates.length === 0);

const libxsmmLlm = runLibxsmmEngine({
  workload: {
    family: "cpu_llm_inference",
    workloadId: "check-llm",
    modelId: "smol135-q4",
    trafficPattern: "short_qa",
    prompt: "x",
    maxTokens: 8,
    requiredSubstrings: ["x"],
  },
  seed: 1,
  budget: 2,
  history: [],
});
check("LIBXSMM reports NOT_APPLICABLE on LLM workloads", libxsmmLlm.status === "NOT_APPLICABLE");

check("protocol hash matches canonical body", M691_PROTOCOL_SHA256 === sha256Canonical(M691_PROTOCOL_BODY));
const protocolPath = path.join(ROOT, "src/lib/optimization-intelligence-plane/receipts/m691-heldout-protocol.json");
check("frozen protocol file exists", existsSync(protocolPath));
if (existsSync(protocolPath)) {
  const frozen = JSON.parse(readFileSync(protocolPath, "utf8")) as { protocolSha256?: string; heldOutSeed?: number | null };
  check("frozen protocol hash matches code", frozen.protocolSha256 === M691_PROTOCOL_SHA256);
}

const view = buildPlaneView(ROOT);
check("view labels virtual silicon simulation only", view.virtualSiliconLabel === "SIMULATION_ONLY");
check("view shows three stages", view.stages.length === 3);
const ui = readFileSync(path.join(ROOT, "src/components/m690/IntelligencePlaneView.tsx"), "utf8");
check("UI labels Virtual Silicon SIMULATION_ONLY", ui.includes("SIMULATION_ONLY"));
check("workspace intelligence page exists", existsSync(path.join(ROOT, "src/app/workspace/intelligence/page.tsx")));
check("workbench intelligence page exists", existsSync(path.join(ROOT, "src/app/workbench/intelligence/page.tsx")));
check("M685 first customer path files remain", existsSync(path.join(ROOT, "src/components/m685/FirstCustomerAccess.tsx")));

const receiptPath = path.join(ROOT, M691_RECEIPT_REL_PATH);
if (existsSync(receiptPath)) {
  const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as { receiptSha256?: string; protocolSha256?: string; heldOutSeed?: number };
  const { receiptSha256, ...body } = receipt;
  check("receipt seal matches", receiptSha256 === sha256Canonical(body));
  check("receipt protocol hash matches freeze", receipt.protocolSha256 === M691_PROTOCOL_SHA256);
  check("held-out seed is present after the run", typeof receipt.heldOutSeed === "number");
} else {
  console.log("SKIP [held-out receipt not sealed yet]");
}

const ci = readFileSync(path.join(ROOT, ".github/workflows/ci.yml"), "utf8");
check("CI wires the intelligence plane check", ci.includes("scripts/check-m686-intelligence-plane.ts"));
check("CI does not run the held-out benchmark", !ci.includes("run-m691-heldout-plane.ts"));

try {
  execFileSync("python3", ["-c", "import optuna"], { stdio: "ignore" });
  console.log("PASS [optuna import available on this host]");
} catch {
  console.log("SKIP [optuna not installed in this check environment]");
}

if (failures > 0) {
  console.error("M686 intelligence plane check FAILED with " + failures + " failure(s).");
  process.exit(1);
}
console.log("M686 intelligence plane check PASSED.");
