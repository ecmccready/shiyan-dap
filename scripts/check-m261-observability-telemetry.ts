/**
 * M261 verification suite (P1-P10): Production Observability & Telemetry Plane.
 *
 *   P1:  Full 4-class snapshot: 4 records, all monotone/exactness passed, sealed records, NOMINAL
 *   P2:  5-term breakdowns sum to initialJ / finalJ and finalJ <= initialJ
 *   P3:  Single-class filter (classId "matrix_mult") returns exactly 1 record, deterministically
 *   P4:  Fail-closed drift probe flips to DRIFT_DETECTED on synthetic rejections/failures
 *   P5:  Real live CPU execution, excluded from observabilityManifestSha256, deterministic
 *   P6:  Route handler direct test: 200 no params, 200 filtered, 400 invalid classId
 *   P7:  Route file exports ONLY runtime, dynamic and GET (Next.js 16 rule)
 *   P8:  Honesty boundaries
 *   P9:  Static banned-term and TypeScript escape scan of the 3 new files
 *   P10: Zero frozen-path or existing-file modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hashOf } from "../src/lib/aethel-v1/sha256";
import {
  M261_DRIFT_ALERT_CODE,
  M261_HONESTY_FOOTER,
  M261_WORKLOAD_CLASS_IDS,
  buildProductionObservabilitySnapshot,
  evaluateDriftHealthProbe,
  verifyClassTelemetryRecord,
  verifyObservabilitySnapshot,
  type DriftHealthCounters,
} from "../src/lib/production-execution/observability-telemetry";
import { GET, dynamic, runtime } from "../src/app/api/v1/orchestrator/production-observability/route";
import { COST_TERMS, type CostBreakdown5Term } from "../src/lib/production-execution/recursive-cost-harness";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/observability-telemetry.ts",
  "src/app/api/v1/orchestrator/production-observability/route.ts",
  "scripts/check-m261-observability-telemetry.ts",
];
const ROUTE_FILE = NEW_FILES[1];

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
const ROUTE_URL = "http://localhost/api/v1/orchestrator/production-observability";
const TOL = 1e-6;

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function gitLines(args: readonly string[]): string[] {
  try {
    return execFileSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  } catch {
    return [];
  }
}

function sumFive(b: CostBreakdown5Term): number {
  return COST_TERMS.reduce((s, t) => s + b[t], 0);
}

async function main(): Promise<void> {
  const m1 = buildProductionObservabilitySnapshot();
  const m2 = buildProductionObservabilitySnapshot();

  // P1
  {
    const recs = m1.records;
    const ok =
      recs.length === 4 &&
      JSON.stringify(recs.map((r) => r.classId)) === JSON.stringify([...M261_WORKLOAD_CLASS_IDS]) &&
      recs.every(
        (r) =>
          r.monotoneGatePassed === true &&
          r.exactnessVerified === true &&
          /^[0-9a-f]{64}$/.test(r.telemetryRecordSha256) &&
          verifyClassTelemetryRecord(r) &&
          r.substrate === "CPU_LIVE",
      ) &&
      m1.health.overallHealthStatus === "NOMINAL" &&
      m1.health.alertCode === null &&
      m1.health.monotoneGateRejections === 0 &&
      m1.health.exactnessFailures === 0 &&
      m1.health.classesObserved === 4 &&
      m1.plane === "OBSERVABILITY_TELEMETRY_PLANE" &&
      /^[0-9a-f]{64}$/.test(m1.observabilityManifestSha256) &&
      verifyObservabilitySnapshot(m1);
    check(
      "P1",
      ok,
      "records=" + String(recs.length) + " health=" + m1.health.overallHealthStatus +
        " monoPass=" + String(m1.health.monotoneGatePasses) + " exactPass=" + String(m1.health.exactnessPasses) +
        " manifest=" + m1.observabilityManifestSha256.slice(0, 12),
    );
  }

  // P2
  {
    const details: string[] = [];
    const ok = m1.records.every((r) => {
      const si = sumFive(r.initialFiveTermBreakdown);
      const sf = sumFive(r.finalFiveTermBreakdown);
      const good =
        Math.abs(si - r.initialJ) <= TOL &&
        Math.abs(sf - r.finalJ) <= TOL &&
        Math.abs(r.initialFiveTermBreakdown.totalJ - r.initialJ) <= TOL &&
        Math.abs(r.finalFiveTermBreakdown.totalJ - r.finalJ) <= TOL &&
        r.finalJ <= r.initialJ &&
        Math.abs(r.deltaJ - (r.initialJ - r.finalJ)) <= TOL;
      details.push(r.classId + " " + String(r.initialJ) + "->" + String(r.finalJ) + " (-" + String(r.relativeReductionPct) + "%)");
      return good;
    });
    check("P2", ok, details.join("; "));
  }

  // P3
  {
    const s1 = buildProductionObservabilitySnapshot({ classId: "matrix_mult" });
    const s2 = buildProductionObservabilitySnapshot({ classId: "matrix_mult" });
    const s3 = buildProductionObservabilitySnapshot({ classId: "matrix-mult" });
    const full = m1.records.find((r) => r.classId === "matrix-mult");
    const ok =
      s1.records.length === 1 &&
      s1.records[0].classId === "matrix-mult" &&
      s1.filterClassId === "matrix-mult" &&
      s1.health.classesObserved === 1 &&
      s1.health.overallHealthStatus === "NOMINAL" &&
      s1.observabilityManifestSha256 === s2.observabilityManifestSha256 &&
      s1.observabilityManifestSha256 === s3.observabilityManifestSha256 &&
      full !== undefined &&
      full.telemetryRecordSha256 === s1.records[0].telemetryRecordSha256;
    check("P3", ok, "records=" + String(s1.records.length) + " class=" + String(s1.records[0]?.classId) + " manifest=" + s1.observabilityManifestSha256.slice(0, 12));
  }

  // P4
  {
    const base: DriftHealthCounters = { monotoneGatePasses: 16, monotoneGateRejections: 0, exactnessPasses: 16, exactnessFailures: 0, classesObserved: 4 };
    const nominal = evaluateDriftHealthProbe(base);
    const mono = evaluateDriftHealthProbe({ ...base, monotoneGateRejections: 1 });
    const exact = evaluateDriftHealthProbe({ ...base, exactnessFailures: 2 });
    const both = evaluateDriftHealthProbe({ ...base, monotoneGateRejections: 3, exactnessFailures: 1 });
    const malformed = evaluateDriftHealthProbe({ ...base, monotoneGateRejections: Number.NaN });
    const empty = evaluateDriftHealthProbe({ ...base, classesObserved: 0 });
    const drift = [mono, exact, both, malformed, empty];
    const ok =
      nominal.overallHealthStatus === "NOMINAL" &&
      nominal.alertCode === null &&
      drift.every((d) => d.overallHealthStatus === "DRIFT_DETECTED" && d.alertCode === M261_DRIFT_ALERT_CODE) &&
      m1.driftProbes.length === 3 &&
      m1.driftProbes[0].overallHealthStatus === "NOMINAL" &&
      m1.driftProbes.slice(1).every((p) => p.overallHealthStatus === "DRIFT_DETECTED");
    check("P4", ok, "nominal=" + nominal.overallHealthStatus + " monoRej=" + mono.overallHealthStatus + " exactFail=" + exact.overallHealthStatus + " malformed=" + malformed.overallHealthStatus + " alert=" + String(mono.alertCode));
  }

  // P5
  {
    const live = m1.liveCpuSummaryMs;
    const stripped: Record<string, unknown> = { ...m1, liveCpuSummaryMs: { ...live, totalMs: live.totalMs + 12345 } };
    delete stripped.observabilityManifestSha256;
    delete stripped.liveCpuSummaryMs;
    const altered = hashOf(stripped);
    const jsonHasLive = JSON.stringify(((): Record<string, unknown> => { const r: Record<string, unknown> = { ...m1 }; delete r.liveCpuSummaryMs; return r; })()).includes("totalMs");
    const ok =
      live.totalMs > 0 &&
      live.m253LiveMs > 0 &&
      live.substrate === "CPU_LIVE" &&
      live.includedInDigest === false &&
      altered === m1.observabilityManifestSha256 &&
      m1.observabilityManifestSha256 === m2.observabilityManifestSha256 &&
      verifyObservabilitySnapshot(m1) &&
      !jsonHasLive;
    check("P5", ok, "totalMs=" + live.totalMs.toFixed(3) + " m253LiveMs=" + live.m253LiveMs.toFixed(3) + " deterministic=" + String(m1.observabilityManifestSha256 === m2.observabilityManifestSha256) + " liveExcluded=" + String(altered === m1.observabilityManifestSha256));
  }

  // P6
  {
    const r0 = await GET(new Request(ROUTE_URL));
    const j0 = (await r0.json()) as { observabilityManifestSha256?: string; records?: unknown[] };
    const r1 = await GET(new Request(ROUTE_URL + "?classId=matrix_mult"));
    const j1 = (await r1.json()) as { observabilityManifestSha256?: string; records?: { classId: string }[] };
    const r2 = await GET(new Request(ROUTE_URL + "?classId=invalid_xyz"));
    const j2 = (await r2.json()) as { error?: string; allowedClassIds?: string[] };
    const expectedSingle = buildProductionObservabilitySnapshot({ classId: "matrix_mult" }).observabilityManifestSha256;
    const cc = [r0, r1, r2].map((r) => r.headers.get("cache-control") ?? "");
    const ok =
      r0.status === 200 &&
      cc[0].includes("no-store") &&
      j0.observabilityManifestSha256 === m1.observabilityManifestSha256 &&
      Array.isArray(j0.records) &&
      j0.records.length === 4 &&
      r1.status === 200 &&
      cc[1].includes("no-store") &&
      Array.isArray(j1.records) &&
      j1.records.length === 1 &&
      j1.records[0].classId === "matrix-mult" &&
      j1.observabilityManifestSha256 === expectedSingle &&
      r2.status === 400 &&
      cc[2].includes("no-store") &&
      j2.error === "INVALID_WORKLOAD_CLASS_ID" &&
      Array.isArray(j2.allowedClassIds) &&
      j2.allowedClassIds.length === 4;
    check("P6", ok, "noParams=" + String(r0.status) + " matrix_mult=" + String(r1.status) + "/" + String(j1.records?.length) + " invalid_xyz=" + String(r2.status) + " " + String(j2.error) + " cache=[" + cc.join(" | ") + "]");
  }

  // P7
  {
    const text = readFileSync(join(ROOT, ROUTE_FILE), "utf8");
    const names: string[] = [];
    const re = /^export\s+(?:async\s+)?(?:function|const|let|var|class|type|interface|enum)\s+([A-Za-z0-9_$]+)/gm;
    let m: RegExpExecArray | null = re.exec(text);
    while (m !== null) {
      names.push(m[1]);
      m = re.exec(text);
    }
    const reExport = /^export\s*\{|^export\s+default|^export\s+\*/m.test(text);
    const sorted = [...names].sort();
    const ok =
      !reExport &&
      JSON.stringify(sorted) === JSON.stringify(["GET", "dynamic", "runtime"]) &&
      runtime === "nodejs" &&
      dynamic === "force-dynamic";
    check("P7", ok, "exports=[" + sorted.join(", ") + "] reExportOrDefault=" + String(reExport) + " runtime=" + runtime + " dynamic=" + dynamic);
  }

  // P8
  {
    const single = buildProductionObservabilitySnapshot({ classId: "llm-inference-runtime" });
    const ok =
      m1.substrate === "CPU_LIVE" &&
      m1.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
      m1.virtualSiliconEvidence.evidenceOnly === true &&
      m1.virtualSiliconEvidence.canOverrideCpuGate === false &&
      m1.commercialPosture.substrate === "CPU_LIVE" &&
      m1.commercialPosture.claimedAchievedSavings === false &&
      m1.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      m1.commercialPosture.coreMetric === "Verified useful outcomes / Total compute cost" &&
      m1.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
      m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c") &&
      m1.honestyFooter === EXPECTED_FOOTER &&
      M261_HONESTY_FOOTER === EXPECTED_FOOTER &&
      single.honestyFooter === EXPECTED_FOOTER &&
      m1.records.every(
        (r) =>
          r.referenceEnvelope.framing === "SIMULATION_ONLY_REFERENCE_ENVELOPE" &&
          r.referenceEnvelope.hardwareMeasurementStatus === "NOT_MEASURED_ON_GPU" &&
          r.referenceEnvelope.gpuAvailability === "NOT_AVAILABLE" &&
          r.referenceEnvelope.fabricatedHardwareNumbers === false &&
          r.referenceEnvelope.measuredBlackwellMetrics === null &&
          r.referenceEnvelope.referenceExactnessVerified === true,
      );
    check("P8", ok, "CPU_LIVE, VS SIMULATION_ONLY evidence-only, M254 envelopes SIMULATION_ONLY/NOT_MEASURED_ON_GPU, no claimed savings, LOCKED (0 of 5), anchors pinned, footer verbatim, m253=" + m1.upstream.m253HarnessManifestSha256.slice(0, 12) + " m254=" + m1.upstream.m254SuiteManifestSha256.slice(0, 12));
  }

  // P9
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
    check("P9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // P10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("P10", unexpected.length === 0 && frozen.length === 0 && changed.length === 3, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const r of m1.records) {
    console.log(
      "M261 record " + r.classId + " initialJ=" + String(r.initialJ) + " finalJ=" + String(r.finalJ) +
        " deltaJ=" + String(r.deltaJ) + " relPct=" + String(r.relativeReductionPct) + " iters=" + String(r.iterationsExecuted) +
        " monotone=" + String(r.monotoneGatePassed) + " exact=" + String(r.exactnessVerified) +
        " envelope=" + r.referenceEnvelope.bottleneckDomain + " record=" + r.telemetryRecordSha256.slice(0, 12),
    );
  }
  console.log("M261 health " + JSON.stringify(m1.health));
  console.log("M261 driftProbes " + JSON.stringify(m1.driftProbes.map((p) => p.probe + "=" + p.overallHealthStatus)));
  console.log("M261 observabilityManifestSha256=" + m1.observabilityManifestSha256);
  console.log("M261 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
