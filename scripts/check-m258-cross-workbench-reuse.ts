/**
 * M258 verification suite (X1-X10): Cross-Workbench Artifact Reuse and Network-Effect Engine.
 *
 *   X1:  Canonical evaluation executes all 6 cross-workbench queries (4 exact, 1 nearest-11D, 1 cold-start)
 *   X2:  Every accepted transfer is target-exact and non-regressive (warmStartJ <= targetBaselineJ)
 *   X3:  11D distance invariants (identity 0, symmetry, non-negative finite)
 *   X4:  Out-of-distribution query cleanly falls back to COLD_START_FALLBACK
 *   X5:  Fail-closed rejection for all 3 fault modes
 *   X6:  Real live CPU execution, excluded from reuseManifestSha256
 *   X7:  Deterministic repeatability across two independent runs
 *   X8:  Honesty boundaries
 *   X9:  Static banned-term and TypeScript escape scan of both new files
 *   X10: Zero frozen-path or existing-file modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CANONICAL_WORKLOAD_SEEDS,
  WORKLOAD_CLASSES,
  WORKLOAD_STATE_DIMENSIONS,
  normalizeWorkloadState11D,
  type NormalizedWorkloadState11D,
  type WorkloadState11D,
} from "../src/lib/production-execution/recursive-cost-harness";
import {
  M258_DEFAULT_MAX_L2_DISTANCE,
  M258_HONESTY_FOOTER,
  WORKBENCH_NODES,
  computeNormalized11DDistance,
  findReusableArtifactCandidate,
  runCrossWorkbenchReuseEvaluation,
  verifyAndApplyReusedPlan,
  type ReuseFaultInjection,
} from "../src/lib/production-execution/cross-workbench-reuse";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/cross-workbench-reuse.ts",
  "scripts/check-m258-cross-workbench-reuse.ts",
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

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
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

function perturb(state: WorkloadState11D, dim: (typeof WORKLOAD_STATE_DIMENSIONS)[number], factor: number): WorkloadState11D {
  return { ...state, [dim]: state[dim] * factor };
}

function main(): void {
  const first = runCrossWorkbenchReuseEvaluation();
  const m = first.manifest;
  const qs = m.queries;

  // X1
  {
    const requestersOk = qs.every(
      (q) => q.requester === "workspace-a-customer-runner" || q.requester === "workbench-b-telemetry-gov",
    );
    const matchOk = qs.every((q) => q.matchType === q.expectedMatchType);
    const publishersOk = qs
      .filter((q) => q.matchType !== "COLD_START_FALLBACK")
      .every((q) => q.publisher === "workbench-b-compute-silicon");
    const exactClasses = new Set(qs.filter((q) => q.matchType === "EXACT_SIGNATURE_HIT").map((q) => q.workloadClass));
    const ne = m.networkEffect;
    const ok =
      qs.length === 6 &&
      ne.totalQueries === 6 &&
      ne.exactHits === 4 &&
      ne.nearestHits === 1 &&
      ne.coldFallbacks === 1 &&
      ne.reverifiedAccepted === 5 &&
      ne.reverifiedRejected === 0 &&
      exactClasses.size === 4 &&
      WORKLOAD_CLASSES.every((c) => exactClasses.has(c)) &&
      matchOk &&
      requestersOk &&
      publishersOk &&
      m.published.length === 4 &&
      m.published.every((p) => p.publisher === "workbench-b-compute-silicon") &&
      WORKBENCH_NODES.length === 3;
    check(
      "X1",
      ok,
      "queries=" + String(qs.length) + " exact=" + String(ne.exactHits) + " nearest=" + String(ne.nearestHits) +
        " cold=" + String(ne.coldFallbacks) + " accepted=" + String(ne.reverifiedAccepted) +
        " rejected=" + String(ne.reverifiedRejected) + " rate=" + String(ne.reuseAcceptanceRate) +
        " | " + qs.map((q) => q.queryId + ":" + q.requester + "->" + q.matchType + "/" + q.reuseDecision + " d=" + String(q.l2Distance)).join(" ; "),
    );
  }

  // X2
  {
    const accepted = qs.filter((q) => q.reuseDecision === "ACCEPTED_REVERIFIED_WARM_START");
    const ok =
      accepted.length === 5 &&
      accepted.every(
        (q) =>
          q.targetExactnessVerified === true &&
          q.warmStartJ !== null &&
          q.warmStartJ <= q.targetBaselineJ &&
          q.appliedPlanSource === "TRANSFERRED_VERIFIED_ARTIFACT" &&
          q.rejectionReason === null &&
          q.appliedJ === q.warmStartJ,
      );
    check(
      "X2",
      ok,
      accepted
        .map((q) => q.queryId + " J " + String(q.targetBaselineJ) + " -> " + String(q.warmStartJ) + " exact=" + String(q.targetExactnessVerified))
        .join(" ; "),
    );
  }

  // X3
  {
    const norms: NormalizedWorkloadState11D[] = [];
    for (const c of WORKLOAD_CLASSES) norms.push(normalizeWorkloadState11D(CANONICAL_WORKLOAD_SEEDS[c]));
    norms.push(normalizeWorkloadState11D(perturb(CANONICAL_WORKLOAD_SEEDS["matrix-mult"], "matrixDimScale", 1.1)));
    norms.push(normalizeWorkloadState11D(perturb(CANONICAL_WORKLOAD_SEEDS["llm-inference-runtime"], "sequenceBatchDepth", 3)));
    let identity = true;
    let symmetry = true;
    let nonNegFinite = true;
    let triangle = true;
    for (const x of norms) {
      if (computeNormalized11DDistance(x, x) !== 0) identity = false;
      for (const y of norms) {
        const dxy = computeNormalized11DDistance(x, y);
        const dyx = computeNormalized11DDistance(y, x);
        if (dxy !== dyx) symmetry = false;
        if (!Number.isFinite(dxy) || dxy < 0) nonNegFinite = false;
        for (const z of norms) {
          if (computeNormalized11DDistance(x, z) > dxy + computeNormalized11DDistance(y, z) + 1e-9) triangle = false;
        }
      }
    }
    const distinctPositive = computeNormalized11DDistance(norms[0], norms[1]) > 0;
    const ok = identity && symmetry && nonNegFinite && triangle && distinctPositive;
    check(
      "X3",
      ok,
      "identity=" + String(identity) + " symmetry=" + String(symmetry) + " nonNegFinite=" + String(nonNegFinite) +
        " triangle=" + String(triangle) + " distinctPositive=" + String(distinctPositive) + " vectors=" + String(norms.length),
    );
  }

  // X4
  {
    const ood = qs.find((q) => q.queryId === "Q6-far-ood-matrix-mult");
    const direct = findReusableArtifactCandidate(
      perturb(CANONICAL_WORKLOAD_SEEDS["matrix-mult"], "matrixDimScale", 1),
      first.published,
    );
    const thresholdProbe = qs.find((q) => q.queryId === "Q5-nearby-11d-matrix-mult");
    const ok =
      ood !== undefined &&
      ood.matchType === "COLD_START_FALLBACK" &&
      ood.reuseDecision === "COLD_START_FALLBACK" &&
      ood.appliedPlanSource === "COLD_BASELINE_FALLBACK" &&
      ood.sourceArtifactDigestSha256 === null &&
      ood.publisher === null &&
      ood.l2Distance !== null &&
      ood.l2Distance > m.maxL2Distance &&
      ood.appliedJ === ood.targetBaselineJ &&
      ood.targetExactnessVerified === true &&
      direct.matchType === "EXACT_SIGNATURE_HIT" &&
      thresholdProbe !== undefined &&
      thresholdProbe.l2Distance !== null &&
      thresholdProbe.l2Distance > 0 &&
      thresholdProbe.l2Distance <= M258_DEFAULT_MAX_L2_DISTANCE &&
      thresholdProbe.targetStateSignatureSha256 !== thresholdProbe.sourceStateSignatureSha256 &&
      m.maxL2Distance === 0.35;
    check(
      "X4",
      ok,
      ood
        ? "ood d=" + String(ood.l2Distance) + " > max=" + String(m.maxL2Distance) + " match=" + ood.matchType + " decision=" + ood.reuseDecision +
          " source=" + String(ood.sourceArtifactDigestSha256) + " | nearby d=" + String(thresholdProbe?.l2Distance)
        : "missing OOD query",
    );
  }

  // X5
  {
    const src = first.published.find((p) => p.artifact.workloadClass === "matrix-mult");
    const target = CANONICAL_WORKLOAD_SEEDS["matrix-mult"];
    const modes: readonly { mode: ReuseFaultInjection; reason: string }[] = [
      { mode: "UNVERIFIED_SOURCE", reason: "SOURCE_ARTIFACT_UNVERIFIED" },
      { mode: "EXACTNESS_FAILURE", reason: "TARGET_EXACTNESS_FAILURE" },
      { mode: "REGRESSIVE_WARM_START", reason: "WARM_START_REGRESSION" },
    ];
    const details: string[] = [];
    let ok = src !== undefined;
    if (src) {
      const clean = verifyAndApplyReusedPlan(target, src);
      ok = ok && clean.reuseDecision === "ACCEPTED_REVERIFIED_WARM_START";
      details.push("clean=" + clean.reuseDecision);
      for (const { mode, reason } of modes) {
        const r = verifyAndApplyReusedPlan(target, src, { faultInjection: mode });
        const good =
          r.reuseDecision === "REJECTED_FALLBACK_TO_COLD_START" &&
          r.appliedPlanSource === "COLD_BASELINE_FALLBACK" &&
          r.rejectionReason === reason &&
          r.appliedJ === r.targetBaselineJ &&
          r.faultInjection === mode;
        ok = ok && good;
        details.push(mode + "->" + r.reuseDecision + "/" + String(r.rejectionReason));
      }
      // Tampered source artifact (mutated acceptedPlan without re-seal) must also be rejected.
      const tampered = JSON.parse(JSON.stringify(src.artifact)) as typeof src.artifact & { acceptedPlan: { tileSize: number } };
      tampered.acceptedPlan.tileSize = tampered.acceptedPlan.tileSize === 32 ? 31 : tampered.acceptedPlan.tileSize + 1;
      const t = verifyAndApplyReusedPlan(target, tampered);
      ok = ok && t.reuseDecision === "REJECTED_FALLBACK_TO_COLD_START" && t.rejectionReason === "SOURCE_ARTIFACT_SEAL_MISMATCH";
      details.push("tamperedSource->" + t.reuseDecision + "/" + String(t.rejectionReason));
      // Unverified source flag on the artifact itself.
      const unverified = { ...src.artifact, exactnessVerified: false };
      const u = verifyAndApplyReusedPlan(target, unverified);
      ok = ok && u.reuseDecision === "REJECTED_FALLBACK_TO_COLD_START" && u.rejectionReason === "SOURCE_ARTIFACT_UNVERIFIED";
      details.push("unverifiedFlag->" + u.reuseDecision + "/" + String(u.rejectionReason));
      // Cross-class transfer is rejected.
      const crossClass = verifyAndApplyReusedPlan(CANONICAL_WORKLOAD_SEEDS["memory-hierarchy"], src);
      ok = ok && crossClass.reuseDecision === "REJECTED_FALLBACK_TO_COLD_START";
      details.push("crossClass->" + crossClass.reuseDecision + "/" + String(crossClass.rejectionReason));
    }
    check("X5", ok, details.join(" ; "));
  }

  // X6
  {
    const live = m.liveCpuSummaryMs;
    const hashedKeys = Object.keys(m).filter((k) => k !== "reuseManifestSha256" && k !== "liveCpuSummaryMs");
    const serialized = JSON.stringify(Object.fromEntries(hashedKeys.map((k) => [k, (m as unknown as Record<string, unknown>)[k]])));
    const ok =
      live.totalMs > 0 &&
      live.cpuEvaluations > 0 &&
      live.substrate === "CPU_LIVE" &&
      !serialized.includes("liveCpuSummaryMs") &&
      !serialized.includes("totalMs") &&
      !serialized.includes("Ms\"");
    check("X6", ok, "totalMs=" + String(live.totalMs) + " cpuEvaluations=" + String(live.cpuEvaluations) + " hashedHasLiveTiming=" + String(serialized.includes("totalMs")));
  }

  // X7
  {
    const second = runCrossWorkbenchReuseEvaluation();
    const ok = second.manifest.reuseManifestSha256 === m.reuseManifestSha256;
    check("X7", ok, "reuseManifestSha256=" + m.reuseManifestSha256 + " / " + second.manifest.reuseManifestSha256);
  }

  // X8
  {
    const cp = m.commercialPosture;
    const vs = m.virtualSiliconEvidence;
    const ok =
      m.plane === "ARTIFACT_REGISTRY_PLANE" &&
      m.substrate === "CPU_LIVE" &&
      vs.mode === "SIMULATION_ONLY" &&
      vs.evidenceOnly === true &&
      vs.canOverrideCpuGate === false &&
      cp.claimedAchievedSavings === false &&
      cp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      cp.coreMetric === "Verified useful outcomes / Total compute cost" &&
      cp.acquisitionGate === "LOCKED (0 of 5)" &&
      m.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
      m.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c") &&
      m.honestyFooter === EXPECTED_FOOTER &&
      M258_HONESTY_FOOTER === EXPECTED_FOOTER &&
      m.failClosedPolicy.blindlyTrustsTransferredArtifact === false;
    check("X8", ok, "substrate=" + m.substrate + " vs=" + vs.mode + " savings=" + cp.customerSavingsStatus + " gate=" + cp.acquisitionGate + " anchors=" + m.canonicalAnchors.archiveRootDigest.slice(0, 8) + "/" + m.canonicalAnchors.portableModelRefDigest.slice(0, 8));
  }

  // X9
  {
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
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
    check("X9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // X10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("X10", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const p of m.published) {
    console.log("M258 published " + p.workloadClass + " by " + p.publisher + " sig=" + p.stateSignatureSha256 + " artifact=" + p.artifactDigestSha256);
  }
  console.log("M258 networkEffect=" + JSON.stringify(m.networkEffect));
  console.log("M258 m253HarnessManifestSha256=" + m.upstream.m253HarnessManifestSha256);
  console.log("M258 reuseManifestSha256=" + m.reuseManifestSha256);
  console.log("M258 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
