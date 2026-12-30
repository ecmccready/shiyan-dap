/**
 * CI-safe check for M693 frozen protocol, pilot receipt, and decision-grade sealed receipt.
 * Never runs live benchmarks.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { M675_EXCLUSION_RULES } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M693_EXCLUDED_SEEDS,
  M693_PILOT_RECEIPT_REL_PATH,
  M693_PILOT_RUNNER_RECEIPT_REL_PATH,
  M693_PROTOCOL_REL_PATH,
  M693_PROTOCOL_SHA256,
  M693_RECEIPT_REL_PATH,
  M693_RUNNER_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m693-protocol";

const PRE_M693_MAIN_COMMIT = "71e64c2be44fe06127ce0a7953ff02b25d66e9c4";

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    console.log(`PASS [${name}]`);
  } else {
    failures += 1;
    console.error(`FAIL [${name}]${detail ? `: ${detail}` : ""}`);
  }
}

function tryGit(args: string[]): string | null {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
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
let protoFrozenAtMs = Number.NaN;
if (existsSync(protoPath)) {
  const proto = JSON.parse(readFileSync(protoPath, "utf8")) as {
    frozenBeforeHeldOutSeed?: boolean;
    frozenAtUtc?: string;
    protocolSha256?: string;
    excludedSeeds?: number[];
  };
  protoFrozenAtMs = typeof proto.frozenAtUtc === "string" ? Date.parse(proto.frozenAtUtc) : Number.NaN;
  check("protocol frozen before held-out seed", proto.frozenBeforeHeldOutSeed === true);
  check("protocol frozenAtUtc is valid ISO timestamp", Number.isFinite(protoFrozenAtMs));
  check("protocol sha256 matches code", proto.protocolSha256 === M693_PROTOCOL_SHA256);
  check(
    "excluded seeds include 965759568, 842164275, and pilot 179974009",
    Array.isArray(proto.excludedSeeds) &&
      proto.excludedSeeds.includes(965759568) &&
      proto.excludedSeeds.includes(842164275) &&
      proto.excludedSeeds.includes(179974009),
  );
}

// 3. Verify pilot receipts (seed 179974009, explicitly non-decision-grade)
const pilotPath = path.join(process.cwd(), M693_PILOT_RECEIPT_REL_PATH);
const pilotRunnerPath = path.join(process.cwd(), M693_PILOT_RUNNER_RECEIPT_REL_PATH);
check("pilot receipt exists", existsSync(pilotPath));
check("pilot runner-sealed receipt exists", existsSync(pilotRunnerPath));
if (existsSync(pilotPath) && existsSync(pilotRunnerPath)) {
  const pilot = JSON.parse(readFileSync(pilotPath, "utf8")) as {
    runKind?: string;
    decisionGrade?: boolean;
    seedDrawnAfterProtocolFreeze?: boolean;
    nonDecisionGradeReason?: string;
    heldOutSeed?: number;
    receiptSha256?: string;
  };
  const pilotRunner = JSON.parse(readFileSync(pilotRunnerPath, "utf8")) as { receiptSha256?: string };
  const { receiptSha256: pSeal, ...pBody } = pilot;
  const { receiptSha256: prSeal, ...prBody } = pilotRunner;
  check("pilot receipt sha256 seal valid", pSeal === sha256Canonical(pBody));
  check("pilot runner receipt sha256 seal valid", prSeal === sha256Canonical(prBody));
  check("pilot receipt copies match", pSeal === prSeal);
  check("pilot labeled non-decision-grade", pilot.decisionGrade === false && pilot.runKind === "PILOT");
  check("pilot seedDrawnAfterProtocolFreeze is false", pilot.seedDrawnAfterProtocolFreeze === false);
  check(
    "pilot nonDecisionGradeReason documented",
    typeof pilot.nonDecisionGradeReason === "string" && pilot.nonDecisionGradeReason.length > 0,
  );
  check("pilot seed is 179974009", pilot.heldOutSeed === 179974009);
}

// 4. Verify decision-grade sealed receipt if present
const receiptPath = path.join(process.cwd(), M693_RECEIPT_REL_PATH);
if (existsSync(receiptPath)) {
  const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
    protocolSha256?: string;
    codeCommit?: string;
    frozenCode?: string;
    freezeCommitTimeUtc?: string;
    heldOutSeed?: number;
    seedDrawnAtUtc?: string;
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

  // Enforce freeze commit integrity: frozenCode === codeCommit, real freeze commit (not main), and commit time < seedDrawnAtUtc
  const validSha = typeof receipt.codeCommit === "string" && /^[0-9a-f]{40}$/.test(receipt.codeCommit);
  check("receipt codeCommit is a 40-char git SHA", validSha);
  check("receipt frozenCode equals codeCommit", receipt.frozenCode === receipt.codeCommit);
  check(
    "receipt frozenCode is not pre-M693 main",
    receipt.codeCommit !== PRE_M693_MAIN_COMMIT,
    `got ${receipt.codeCommit}`,
  );

  const freezeTimeMs =
    typeof receipt.freezeCommitTimeUtc === "string" ? Date.parse(receipt.freezeCommitTimeUtc) : Number.NaN;
  const seedDrawnMs = typeof receipt.seedDrawnAtUtc === "string" ? Date.parse(receipt.seedDrawnAtUtc) : Number.NaN;
  check("receipt freezeCommitTimeUtc is valid ISO timestamp", Number.isFinite(freezeTimeMs));
  check("receipt seedDrawnAtUtc is valid ISO timestamp", Number.isFinite(seedDrawnMs));
  check(
    "freeze commit time strictly precedes seedDrawnAtUtc",
    Number.isFinite(freezeTimeMs) && Number.isFinite(seedDrawnMs) && freezeTimeMs < seedDrawnMs,
    `freeze=${receipt.freezeCommitTimeUtc} seedDrawn=${receipt.seedDrawnAtUtc}`,
  );
  check(
    "protocol frozenAtUtc strictly precedes seedDrawnAtUtc",
    Number.isFinite(protoFrozenAtMs) && Number.isFinite(seedDrawnMs) && protoFrozenAtMs < seedDrawnMs,
    `protoFrozen=${protoFrozenAtMs} seedDrawn=${receipt.seedDrawnAtUtc}`,
  );

  // When full git history is present (local / full clone), verify against git objects directly
  if (validSha && receipt.codeCommit && tryGit(["cat-file", "-e", `${receipt.codeCommit}^{commit}`]) !== null) {
    const gitCommitTimeRaw = tryGit(["show", "-s", "--format=%cI", receipt.codeCommit]);
    const gitCommitTimeMs = gitCommitTimeRaw ? Date.parse(gitCommitTimeRaw) : Number.NaN;
    check(
      "git freeze commit timestamp matches receipt freezeCommitTimeUtc",
      Number.isFinite(gitCommitTimeMs) && gitCommitTimeMs === freezeTimeMs,
      `git=${gitCommitTimeRaw} receipt=${receipt.freezeCommitTimeUtc}`,
    );
    check(
      "git freeze commit timestamp strictly precedes seedDrawnAtUtc",
      Number.isFinite(gitCommitTimeMs) && Number.isFinite(seedDrawnMs) && gitCommitTimeMs < seedDrawnMs,
      `git=${gitCommitTimeRaw} seedDrawn=${receipt.seedDrawnAtUtc}`,
    );
    check(
      "git freeze commit contains M693 protocol and selector",
      tryGit(["cat-file", "-e", `${receipt.codeCommit}:${M693_PROTOCOL_REL_PATH}`]) !== null &&
        tryGit(["cat-file", "-e", `${receipt.codeCommit}:src/lib/optimization-intelligence-plane/m693-selector.ts`]) !==
          null,
    );
    const mainSha = tryGit(["rev-parse", "--verify", "main"]) ?? tryGit(["rev-parse", "--verify", "origin/main"]);
    if (mainSha) {
      check("git freeze commit differs from main", receipt.codeCommit !== mainSha, `main=${mainSha}`);
    }
  }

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
    check("runner receipt matches canonical receipt", rSeal === receiptSha256);
  }
} else {
  console.log("SKIP [M693 decision-grade receipt not sealed yet]");
}

const ci = readFileSync(path.join(process.cwd(), ".github/workflows/ci.yml"), "utf8");
check("CI wires M693 benchmark check", ci.includes("scripts/check-m693-benchmark.ts"));
check("CI does not run M693 held-out", !ci.includes("run-m693-heldout.ts"));

if (failures > 0) {
  console.error(`M693 benchmark check FAILED with ${failures} failure(s).`);
  process.exit(1);
}
console.log("M693 benchmark check PASSED.");
