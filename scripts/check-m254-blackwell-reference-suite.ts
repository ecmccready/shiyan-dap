/**
 * M254 verification suite (B1-B10): Blackwell-reference 4-class benchmark suite.
 *
 *   B1:  All 4 workload classes present, each with a valid 11D finite fingerprint and distinct fingerprintSha256
 *   B2:  Real live CPU execution (baselineMs > 0 and structuredMs > 0 on all 4 classes)
 *   B3:  Exactness verification (exactnessVerified and reference digest === structured digest on all 4 classes)
 *   B4:  Structured schedule strictly reduces deterministic benchmark model units on all 4 classes
 *   B5:  Fail-closed input validation (unknown class id throws)
 *   B6:  Strict Blackwell honesty contract on every class
 *   B7:  Deterministic digest stability across two full suite runs
 *   B8:  Commercial and Virtual Silicon honesty invariants
 *   B9:  Static banned-term and TypeScript escape scan of both new files
 *   B10: Zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BENCHMARK_CLASS_IDS,
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  M254_HONESTY_FOOTER,
  M254_SCHEMA_VERSION,
  runBlackwellReferenceSuite,
  runSingleBenchmarkClass,
} from "../src/lib/production-execution/blackwell-reference-suite";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/blackwell-reference-suite.ts",
  "scripts/check-m254-blackwell-reference-suite.ts",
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
  const first = runBlackwellReferenceSuite();
  const second = runBlackwellReferenceSuite();
  const byId = new Map(first.classes.map((c) => [c.classId as string, c]));

  // B1
  {
    const present = EXPECTED_CLASSES.every((id) => byId.has(id)) && first.classes.length === 4 && BENCHMARK_CLASS_IDS.length === 4;
    const fpsOk = first.classes.every(
      (c) =>
        c.fingerprint11D.vector.length === 11 &&
        c.fingerprint11D.vector.every((v) => Number.isFinite(v)) &&
        /^[0-9a-f]{64}$/.test(c.fingerprint11D.fingerprintSha256),
    );
    const distinct = new Set(first.classes.map((c) => c.fingerprint11D.fingerprintSha256)).size === 4;
    check("B1", present && fpsOk && distinct, "classes=" + first.classes.map((c) => c.classId).join(",") + " fingerprints11DFinite=" + String(fpsOk) + " distinct=" + String(distinct));
  }

  // B2
  {
    const ok = first.classes.every((c) => c.liveCpuTimingMs.baselineMs > 0 && c.liveCpuTimingMs.structuredMs > 0);
    check("B2", ok, first.classes.map((c) => c.classId + " base=" + c.liveCpuTimingMs.baselineMs.toFixed(3) + "ms struct=" + c.liveCpuTimingMs.structuredMs.toFixed(3) + "ms").join(" | "));
  }

  // B3
  {
    const ok = first.classes.every(
      (c) => c.exactness.exactnessVerified === true && c.exactness.referenceOutputSha256 === c.exactness.structuredOutputSha256,
    );
    check("B3", ok, first.classes.map((c) => c.classId + " exact=" + String(c.exactness.exactnessVerified) + " maxDiff=" + String(c.exactness.maxAbsDifference) + " " + c.exactness.referenceOutputSha256.slice(0, 12)).join(" | "));
  }

  // B4
  {
    const ok = first.classes.every((c) => {
      const u = c.deterministicBenchmarkUnits;
      return (
        u.structuredUnits < u.baselineUnits &&
        Number.isFinite(u.deterministicUnitReductionRatio) &&
        u.deterministicUnitReductionRatio > 0 &&
        u.label === "DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS"
      );
    });
    check("B4", ok, first.classes.map((c) => c.classId + " " + String(c.deterministicBenchmarkUnits.baselineUnits) + "->" + String(c.deterministicBenchmarkUnits.structuredUnits) + " (" + String(c.deterministicBenchmarkUnits.deterministicUnitReductionRatio) + ")").join(" | "));
  }

  // B5
  {
    const bad: unknown[] = ["invalid-class", "", null, undefined, 42, "MATRIX-MULT"];
    const ok = bad.every((b) => throws(() => runSingleBenchmarkClass(b)));
    const good = EXPECTED_CLASSES.every((id) => runSingleBenchmarkClass(id).classId === id);
    check("B5", ok && good, "unknown ids rejected=" + String(ok) + " valid ids accepted=" + String(good));
  }

  // B6
  {
    const ok = first.classes.every((c) => {
      const b = c.blackwellReference;
      return (
        b.referenceTarget === "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE" &&
        b.hardwareMeasurementStatus === "NOT_MEASURED_ON_GPU" &&
        b.gpuAvailability === "NOT_AVAILABLE" &&
        b.comparisonMode === "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY" &&
        b.measuredBlackwellMetrics === null &&
        b.fabricatedHardwareNumbers === false &&
        b.claimedParityOrSpeedupOverBlackwell === false
      );
    });
    const ic = byId.get("interconnect-network");
    const icOk = ic !== undefined && ic.localCpuCollectiveEmulation === true && ic.hardwareInterconnectUsed === false;
    const domains = first.classes.map((c) => c.classId + ":" + c.blackwellReference.bottleneckDomain).join(",");
    check("B6", ok && icOk, "contracts honest=" + String(ok) + " interconnect localCpuCollectiveEmulation=" + String(icOk) + " domains=" + domains);
  }

  // B7
  {
    const manifestSame = first.suiteManifestSha256 === second.suiteManifestSha256;
    const perClassSame = first.classes.every((c, i) => c.benchmarkDigestSha256 === second.classes[i].benchmarkDigestSha256);
    const singles = EXPECTED_CLASSES.every((id, i) => runSingleBenchmarkClass(id).benchmarkDigestSha256 === first.classes[i].benchmarkDigestSha256);
    check("B7", manifestSame && perClassSame && singles, "suiteManifestSha256=" + first.suiteManifestSha256 + " / " + second.suiteManifestSha256 + " perClassSame=" + String(perClassSame) + " singleMatches=" + String(singles));
  }

  // B8
  {
    const vs = first.virtualSiliconEvidence;
    const cp = first.commercialPosture;
    const ok =
      first.schemaVersion === M254_SCHEMA_VERSION &&
      first.plane === "BENCHMARK_PLANE" &&
      first.substrate === "CPU_LIVE" &&
      first.classes.every((c) => c.substrate === "CPU_LIVE") &&
      cp.claimedAchievedSavings === false &&
      cp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      cp.coreMetric === "Verified useful outcomes / Total compute cost" &&
      cp.acquisitionGate === "LOCKED (0 of 5)" &&
      vs.mode === "SIMULATION_ONLY" &&
      vs.evidenceOnly === true &&
      vs.canOverrideCpuGate === false &&
      first.canonicalAnchors.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
      first.canonicalAnchors.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
      CANONICAL_ARCHIVE_ROOT_DIGEST.startsWith("33a3efb3") &&
      CANONICAL_PORTABLE_MODEL_REF_DIGEST.startsWith("8cd9f51c") &&
      first.honestyFooter === EXPECTED_FOOTER &&
      M254_HONESTY_FOOTER === EXPECTED_FOOTER;
    check("B8", ok, "substrate=" + first.substrate + " savings=" + cp.customerSavingsStatus + " vs=" + vs.mode + " anchors=" + first.canonicalAnchors.archiveRootDigest.slice(0, 8) + "/" + first.canonicalAnchors.portableModelRefDigest.slice(0, 8));
  }

  // B9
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
    check("B9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // B10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("B10", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const c of first.classes) {
    console.log(
      "M254 " + c.classId + " units " + String(c.deterministicBenchmarkUnits.baselineUnits) + " -> " + String(c.deterministicBenchmarkUnits.structuredUnits) +
        " exact=" + String(c.exactness.exactnessVerified) + " digest=" + c.benchmarkDigestSha256 + " fp=" + c.fingerprint11D.fingerprintSha256,
    );
  }
  console.log("M254 suiteManifestSha256=" + first.suiteManifestSha256);
  console.log("M254 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
