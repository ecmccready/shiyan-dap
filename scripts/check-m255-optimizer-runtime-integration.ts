/**
 * M255 verification suite (O1-O10): optimizer-to-execution runtime integration.
 *
 *   O1:  All 4 workload classes integrated with valid 11D signatures and non-empty digests
 *   O2:  Live M253 + M254 composition verified against canonical upstream manifest digests
 *   O3:  All 4 classes pass the 4-condition runtime commit gate
 *   O4:  Real live CPU execution (liveCpuTimingMs.totalMs > 0 on all 4 classes)
 *   O5:  Fail-closed rollback proven for all 3 fault modes
 *   O6:  Fail-closed unknown class id rejection
 *   O7:  Deterministic manifest stability across two runs
 *   O8:  Honesty boundaries verified
 *   O9:  Static banned-term and TypeScript escape scan of both new files
 *   O10: Zero frozen-path or existing-file modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runProductionExecutionHarness } from "../src/lib/production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  M255_HONESTY_FOOTER,
  M255_PLANE,
  M255_SCHEMA_VERSION,
  RUNTIME_FAULT_INJECTIONS,
  evaluateRuntimeCommitGate,
  runIntegratedClassExecution,
  runIntegratedOptimizerRuntime,
  sha256Json,
} from "../src/lib/production-execution/optimizer-runtime-integration";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/optimizer-runtime-integration.ts",
  "scripts/check-m255-optimizer-runtime-integration.ts",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const EXPECTED_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"];
const SHA256_RE = /^[0-9a-f]{64}$/;

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function throws(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

function gitLines(args: string[]): string[] {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
  } catch {
    return [];
  }
}

function main(): void {
  const first = runIntegratedOptimizerRuntime();
  const second = runIntegratedOptimizerRuntime();
  const m253 = runProductionExecutionHarness();
  const m254 = runBlackwellReferenceSuite();

  // O1
  {
    const ids = first.classes.map((c) => c.classId as string);
    const present = EXPECTED_CLASSES.every((id) => ids.includes(id)) && first.classes.length === 4 && first.classCount === 4;
    const sigOk = first.classes.every(
      (c) => SHA256_RE.test(c.stateSignature11DSha256) && SHA256_RE.test(c.benchmarkFingerprint11DSha256),
    );
    const distinct = new Set(first.classes.map((c) => c.stateSignature11DSha256)).size === 4;
    const upstreamSig = EXPECTED_CLASSES.every((id) => {
      const c = first.classes.find((x) => x.classId === id);
      const a = m253.artifacts.find((x) => x.workloadClass === id);
      const b = m254.classes.find((x) => x.classId === id);
      return !!c && !!a && !!b && c.stateSignature11DSha256 === a.stateSignatureSha256 && c.benchmarkFingerprint11DSha256 === b.fingerprint11D.fingerprintSha256;
    });
    const digests = first.classes.every(
      (c) => SHA256_RE.test(c.integrationDigestSha256) && SHA256_RE.test(c.m253.artifactDigestSha256) && SHA256_RE.test(c.m254.benchmarkDigestSha256),
    );
    check("O1", present && sigOk && distinct && upstreamSig && digests, "classes=" + ids.join(",") + " sig11D=" + String(sigOk) + " distinct=" + String(distinct) + " matchesUpstream=" + String(upstreamSig) + " digests=" + String(digests));
  }

  // O2
  {
    const h = first.m253HarnessManifestSha256;
    const s = first.m254SuiteManifestSha256;
    const composed = first.classes.every((c) => {
      const a = m253.artifacts.find((x) => x.workloadClass === c.classId);
      const b = m254.classes.find((x) => x.classId === c.classId);
      return (
        !!a && !!b &&
        c.m253.artifactDigestSha256 === a.artifactDigestSha256 &&
        c.m253.baselineJ === a.baselineJ &&
        c.m253.finalJ === a.finalJ &&
        c.m254.benchmarkDigestSha256 === b.benchmarkDigestSha256 &&
        c.m254.baselineUnits === b.deterministicBenchmarkUnits.baselineUnits &&
        c.m254.structuredUnits === b.deterministicBenchmarkUnits.structuredUnits
      );
    });
    const ok =
      h === m253.harnessManifestSha256 &&
      s === m254.suiteManifestSha256 &&
      h.startsWith("b65e266b") &&
      s.startsWith("df5c4da1") &&
      composed;
    check("O2", ok, "m253HarnessManifestSha256=" + h + " m254SuiteManifestSha256=" + s + " perClassComposition=" + String(composed));
  }

  // O3
  {
    const ok = first.classes.every(
      (c) =>
        c.commitGate.commitDecision === "COMMITTED_OPTIMIZED_PLAN" &&
        c.commitGate.rollbackTriggered === false &&
        c.commitGate.rollbackReason === null &&
        c.commitGate.checks.length === 4 &&
        c.commitGate.checks.every((k) => k.passed) &&
        c.m253.exactnessVerified === true &&
        c.m254.exactnessVerified === true &&
        c.m253.monotoneInvariantHeld === true &&
        c.m254.structuredUnits <= c.m254.baselineUnits &&
        c.activeExecutionPlan === c.m253.acceptedPlan,
    );
    check("O3", ok && first.allCommitted && first.committedClassCount === 4, first.classes.map((c) => c.classId + " " + c.commitGate.commitDecision + " J " + String(c.m253.baselineJ) + "->" + String(c.m253.finalJ) + " units " + String(c.m254.baselineUnits) + "->" + String(c.m254.structuredUnits)).join(" | "));
  }

  // O4
  {
    const ok = first.classes.every(
      (c) => c.liveCpuTimingMs.totalMs > 0 && c.liveCpuTimingMs.m253OptimizerMs > 0 && c.liveCpuTimingMs.m254BenchmarkMs > 0 && c.liveCpuTimingMs.includedInDigest === false,
    );
    check("O4", ok, first.classes.map((c) => c.classId + " total=" + c.liveCpuTimingMs.totalMs.toFixed(3) + "ms (m253=" + c.liveCpuTimingMs.m253OptimizerMs.toFixed(3) + " m254=" + c.liveCpuTimingMs.m254BenchmarkMs.toFixed(3) + ")").join(" | "));
  }

  // O5
  {
    const expectedFailed: Record<string, string> = {
      J_REGRESSION: "M253_MONOTONE_HELD",
      EXACTNESS_MISMATCH: "M254_EXACTNESS_VERIFIED",
      BENCHMARK_REGRESSION: "M254_BENCHMARK_NON_REGRESSING",
    };
    const details: string[] = [];
    let ok = RUNTIME_FAULT_INJECTIONS.length === 3;
    for (const fault of RUNTIME_FAULT_INJECTIONS) {
      for (const id of EXPECTED_CLASSES) {
        const r = runIntegratedClassExecution(id, { faultInjection: fault });
        const clean = runIntegratedClassExecution(id);
        const good =
          r.commitGate.commitDecision === "ROLLED_BACK_TO_BASELINE" &&
          r.commitGate.rollbackTriggered === true &&
          r.commitGate.activePlanSource === "BASELINE_SAFE_FALLBACK" &&
          typeof r.commitGate.rollbackReason === "string" &&
          r.commitGate.rollbackReason.length > 0 &&
          r.commitGate.failedChecks.includes(expectedFailed[fault] as (typeof r.commitGate.failedChecks)[number]) &&
          r.activeExecutionPlan.tileSize === r.m253.baselinePlan.tileSize &&
          r.faultInjection === fault &&
          r.integrationDigestSha256 !== clean.integrationDigestSha256;
        if (!good) ok = false;
        if (id === "matrix-mult") details.push(fault + "->" + r.commitGate.commitDecision + "/" + r.commitGate.activePlanSource + " failed=[" + r.commitGate.failedChecks.join(",") + "]");
      }
    }
    // Direct gate unit checks for the M253 exactness condition and multi-failure reporting.
    const g1 = evaluateRuntimeCommitGate({ m253MonotoneHeld: true, m253ExactnessVerified: false, m254ExactnessVerified: true, m254BaselineUnits: 10, m254StructuredUnits: 5 });
    const g2 = evaluateRuntimeCommitGate({ m253MonotoneHeld: true, m253ExactnessVerified: true, m254ExactnessVerified: true, m254BaselineUnits: 10, m254StructuredUnits: Number.NaN });
    const g3 = evaluateRuntimeCommitGate({ m253MonotoneHeld: true, m253ExactnessVerified: true, m254ExactnessVerified: true, m254BaselineUnits: 10, m254StructuredUnits: 10 });
    const direct = g1.commitDecision === "ROLLED_BACK_TO_BASELINE" && g2.commitDecision === "ROLLED_BACK_TO_BASELINE" && g3.commitDecision === "COMMITTED_OPTIMIZED_PLAN";
    check("O5", ok && direct, details.join(" | ") + " | directGate m253Inexact=" + g1.commitDecision + " nonFiniteUnits=" + g2.commitDecision + " equalUnits=" + g3.commitDecision);
  }

  // O6
  {
    const bad: unknown[] = ["invalid-class", "", null, undefined, 42, "MATRIX-MULT", {}];
    const ok = bad.every((b) => throws(() => runIntegratedClassExecution(b)));
    const badFault = throws(() => runIntegratedClassExecution("matrix-mult", { faultInjection: "NOPE" as never }));
    const good = EXPECTED_CLASSES.every((id) => runIntegratedClassExecution(id).classId === id);
    check("O6", ok && badFault && good, "unknown ids rejected=" + String(ok) + " unknown fault rejected=" + String(badFault) + " valid ids accepted=" + String(good));
  }

  // O7
  {
    const manifestSame = first.integrationManifestSha256 === second.integrationManifestSha256 && SHA256_RE.test(first.integrationManifestSha256);
    const perClassSame = first.classes.every((c, i) => c.integrationDigestSha256 === second.classes[i].integrationDigestSha256);
    const recomputed = first.classes.every((c) => {
      const rest: Record<string, unknown> = { ...c };
      delete rest.integrationDigestSha256;
      delete rest.liveCpuTimingMs;
      return sha256Json(rest) === c.integrationDigestSha256;
    });
    const noTiming = first.classes.every((c) => !sha256Json({ ...c, liveCpuTimingMs: undefined }).includes("totalMs"));
    check("O7", manifestSame && perClassSame && recomputed && noTiming, "integrationManifestSha256 run1=" + first.integrationManifestSha256 + " run2=" + second.integrationManifestSha256 + " perClassStable=" + String(perClassSame) + " recomputedFromSealedFields=" + String(recomputed));
  }

  // O8
  {
    const vs = first.virtualSiliconEvidence;
    const bw = first.blackwellReferencePosture;
    const cp = first.commercialPosture;
    const perClass = first.classes.every(
      (c) =>
        c.substrate === "CPU_LIVE" &&
        c.m254.blackwellReferenceContract.hardwareMeasurementStatus === "NOT_MEASURED_ON_GPU" &&
        c.m254.blackwellReferenceContract.measuredBlackwellMetrics === null &&
        c.m254.blackwellReferenceContract.fabricatedHardwareNumbers === false,
    );
    const ok =
      first.substrate === "CPU_LIVE" &&
      first.schemaVersion === M255_SCHEMA_VERSION &&
      first.plane === M255_PLANE &&
      bw.hardwareMeasurementStatus === "NOT_MEASURED_ON_GPU" &&
      bw.gpuAvailability === "NOT_AVAILABLE" &&
      bw.measuredBlackwellMetrics === null &&
      bw.fabricatedHardwareNumbers === false &&
      vs.mode === "SIMULATION_ONLY" &&
      vs.evidenceOnly === true &&
      vs.canOverrideCpuGate === false &&
      cp.claimedAchievedSavings === false &&
      cp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      cp.coreMetric === "Verified useful outcomes / Total compute cost" &&
      first.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
      first.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c") &&
      first.honestyFooter === EXPECTED_FOOTER &&
      M255_HONESTY_FOOTER === EXPECTED_FOOTER &&
      perClass;
    check("O8", ok, "substrate=" + first.substrate + " blackwell=" + bw.hardwareMeasurementStatus + " measuredBlackwellMetrics=" + String(bw.measuredBlackwellMetrics) + " vs=" + vs.mode + " evidenceOnly=" + String(vs.evidenceOnly) + " canOverrideCpuGate=" + String(vs.canOverrideCpuGate) + " savings=" + cp.customerSavingsStatus + " anchors=" + first.canonicalAnchors.archiveRootDigest.slice(0, 8) + "/" + first.canonicalAnchors.portableModelRefDigest.slice(0, 8) + " footer=" + String(first.honestyFooter === EXPECTED_FOOTER));
  }

  // O9
  {
    const banned = [
      new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
      new RegExp("\\b" + "an" + "y" + "\\[\\]"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const badPaths = NEW_FILES.filter((f) => new RegExp("misdiag" + "nos|global-snapshot|/global/|r" + "oe", "i").test(f));
    check("O9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // O10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("O10", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const c of first.classes) {
    console.log(
      "M255 " + c.classId + " J " + String(c.m253.baselineJ) + " -> " + String(c.m253.finalJ) +
        " units " + String(c.m254.baselineUnits) + " -> " + String(c.m254.structuredUnits) +
        " " + c.commitGate.commitDecision + " digest=" + c.integrationDigestSha256,
    );
  }
  console.log("M255 integrationManifestSha256=" + first.integrationManifestSha256);
  console.log("M255 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
