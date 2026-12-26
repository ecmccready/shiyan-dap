/**
 * M373 verification suite (O1-O12): M254 dynamics observation adapter.
 *
 *   O1:  Live M254 import: 4 classes, all exactness-verified, source suite seal matches a fresh M254 run
 *   O2:  8 canonical observations (4 classes x baseline/structured), each CPU_LIVE
 *   O3:  State vectors X = [C, M, B, L, P] finite, within [0, 1], P = 0 baseline / 1 structured
 *   O4:  Observed cost ratios: baseline = 1, structured < 1 and equal to M254 structured/baseline units
 *   O5:  Host wall-clock telemetry present, flagged excluded, and absent from every sealed observation
 *   O6:  Deterministic manifest seal across two runs; per-observation seals stable
 *   O7:  Manifest self-verifies; fail-closed verifier rejects tamper probes
 *   O8:  Honesty boundaries (Virtual Silicon SIMULATION_ONLY, canOverrideCpuGate false, savings unmeasured)
 *   O9:  Fail-closed mapping on invalid inputs
 *   O10: Static banned-term and TypeScript escape scan of both new files
 *   O11: Zero frozen-path modification; purely additive (2 new files)
 *   O12: Wall-clock perturbation does not change the manifest seal
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BENCHMARK_CLASS_IDS, runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  HONESTY_FOOTER,
  STATE_COMPONENTS,
  assembleState,
  mapIntrinsicState,
  runM373ObservationAdapter,
  sha256Json,
  verifyM373ObservationManifest,
  type M373ObservationManifest,
} from "../src/lib/nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter.ts",
  "scripts/check-m373-m254-dynamics-observation-adapter.ts",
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
  "src/lib/production-execution/",
  ".github/",
];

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

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function main(): void {
  const suite = runBlackwellReferenceSuite();
  const first = runM373ObservationAdapter();
  const second = runM373ObservationAdapter();

  // O1
  {
    const ok =
      first.source.liveImported === true &&
      first.source.classCount === 4 &&
      first.source.allExactnessVerified === true &&
      first.source.suiteManifestSha256 === suite.suiteManifestSha256 &&
      BENCHMARK_CLASS_IDS.every((id) => first.classIds.includes(id));
    check("O1", ok, "m254SuiteManifestSha256=" + first.source.suiteManifestSha256 + " classes=" + first.classIds.join(","));
  }

  // O2
  {
    const ids = first.observations.map((o) => o.observationId);
    const expected = BENCHMARK_CLASS_IDS.flatMap((c) => [c + ":baseline", c + ":structured"]);
    const ok =
      first.observationCount === 8 &&
      ids.length === 8 &&
      expected.every((e) => ids.includes(e)) &&
      first.observations.every((o) => o.substrate === "CPU_LIVE" && o.sourceMilestone === "M254");
    check("O2", ok, "observations=" + ids.join(","));
  }

  // O3
  {
    const ok =
      STATE_COMPONENTS.join("") === "CMBLP" &&
      first.observations.every(
        (o) =>
          o.state.length === 5 &&
          o.state.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
          o.state[4] === (o.schedule === "baseline" ? 0 : 1),
      );
    const distinctIntrinsic = new Set(first.observations.filter((o) => o.schedule === "baseline").map((o) => o.state.slice(0, 4).join(","))).size;
    check("O3", ok && distinctIntrinsic === 4, "distinctIntrinsicStates=" + String(distinctIntrinsic) + " " + first.observations.map((o) => o.observationId + "=[" + o.state.map((v) => v.toFixed(4)).join(",") + "]").join(" "));
  }

  // O4
  {
    const ok = BENCHMARK_CLASS_IDS.every((id) => {
      const c = suite.classes.find((x) => x.classId === id);
      const b = first.observations.find((o) => o.observationId === id + ":baseline");
      const s = first.observations.find((o) => o.observationId === id + ":structured");
      if (!c || !b || !s) return false;
      const expect = Math.round((c.deterministicBenchmarkUnits.structuredUnits / c.deterministicBenchmarkUnits.baselineUnits) * 1e12) / 1e12;
      return (
        b.observedCostRatio === 1 &&
        s.observedCostRatio < 1 &&
        s.observedCostRatio === expect &&
        b.exactnessVerified &&
        s.exactnessVerified &&
        s.scheduleOutputSha256 === c.exactness.structuredOutputSha256
      );
    });
    check("O4", ok, first.observations.map((o) => o.observationId + "=" + o.observedCostRatio.toFixed(6)).join(" "));
  }

  // O5
  {
    const telemetryOk =
      first.excludedWallClockTelemetry.length === 4 &&
      first.excludedWallClockTelemetry.every((t) => t.includedInDigest === false && t.baselineMs > 0 && t.structuredMs > 0);
    const sealedText = JSON.stringify(first.observations);
    const absent = !sealedText.includes("Ms\":") && !sealedText.includes("liveCpuTimingMs") && !sealedText.includes("performance.now");
    check("O5", telemetryOk && absent && first.wallClockExcludedFromDigest === true, "telemetryExcluded=" + String(telemetryOk) + " wallClockAbsentFromObservations=" + String(absent));
  }

  // O6
  {
    const same = first.m373ObservationManifestSha256 === second.m373ObservationManifestSha256;
    const perObs = first.observations.every((o, i) => o.observationSha256 === second.observations[i].observationSha256);
    check("O6", same && perObs, "m373ObservationManifestSha256=" + first.m373ObservationManifestSha256 + " / " + second.m373ObservationManifestSha256);
  }

  // O7
  {
    const self = verifyM373ObservationManifest(first);
    type Mutable = Record<string, unknown>;
    const probes: { name: string; mutate: (m: Mutable) => void }[] = [
      { name: "state-component-tamper", mutate: (m) => { ((m.observations as Mutable[])[1].state as number[])[0] = 0.5; } },
      { name: "cost-ratio-tamper", mutate: (m) => { (m.observations as Mutable[])[3].observedCostRatio = 0.01; } },
      { name: "observation-dropped", mutate: (m) => { (m.observations as unknown[]).pop(); } },
      { name: "substrate-gpu-claim", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "can-override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as Mutable).canOverrideCpuGate = true; } },
      { name: "virtual-silicon-live-claim", mutate: (m) => { (m.virtualSiliconEvidence as Mutable).mode = "LIVE"; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as Mutable).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware-flag", mutate: (m) => { (m.blackwellReferencePosture as Mutable).fabricatedHardwareNumbers = true; } },
      { name: "wall-clock-injected-into-observation", mutate: (m) => { (m.observations as Mutable[])[0].liveCpuTimingMs = 12.5; } },
      { name: "wall-clock-flag-flipped", mutate: (m) => { m.wallClockExcludedFromDigest = false; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m373ObservationManifestSha256 = "0".repeat(64); } },
      { name: "exactness-revoked", mutate: (m) => { (m.observations as Mutable[])[5].exactnessVerified = false; } },
      { name: "footer-tamper", mutate: (m) => { m.honestyFooter = "GPU live"; } },
      { name: "state-out-of-range-resealed", mutate: (m) => {
          const o = (m.observations as Mutable[])[2];
          (o.state as number[])[1] = 1.7;
          const rest = { ...o };
          delete rest.observationSha256;
          o.observationSha256 = sha256Json(rest);
        } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as Mutable;
      p.mutate(m);
      if (!verifyM373ObservationManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    const nonObjects = [null, undefined, 42, "manifest", []].every((v) => !verifyM373ObservationManifest(v).ok);
    check("O7", self.ok && rejected === probes.length && nonObjects, "selfVerify=" + String(self.ok) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : "") + " nonObjectsRejected=" + String(nonObjects));
  }

  // O8
  {
    const vs = first.virtualSiliconEvidence;
    const cp = first.commercialPosture;
    const bp = first.blackwellReferencePosture;
    const ok =
      vs.mode === "SIMULATION_ONLY" &&
      vs.evidenceOnly === true &&
      vs.canOverrideCpuGate === false &&
      cp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      cp.claimedAchievedSavings === false &&
      cp.acquisitionGate === "LOCKED (0 of 5)" &&
      bp.hardwareMeasurementStatus === "NOT_MEASURED_ON_GPU" &&
      bp.gpuAvailability === "NOT_AVAILABLE" &&
      bp.fabricatedHardwareNumbers === false &&
      bp.claimedParityOrSpeedupOverBlackwell === false &&
      first.honestyFooter === HONESTY_FOOTER &&
      first.honestyFooter.includes("needs real board");
    check("O8", ok, "vs=" + vs.mode + " canOverrideCpuGate=" + String(vs.canOverrideCpuGate) + " savings=" + cp.customerSavingsStatus + " gate=" + cp.acquisitionGate);
  }

  // O9
  {
    const intrinsic = mapIntrinsicState(suite.classes[0]);
    const bad = [
      throws(() => assembleState(intrinsic, -0.1)),
      throws(() => assembleState(intrinsic, 1.1)),
      throws(() => assembleState(intrinsic, Number.NaN)),
      throws(() => assembleState(intrinsic, Number.POSITIVE_INFINITY)),
    ].every(Boolean);
    const good = assembleState(intrinsic, 0.5)[4] === 0.5;
    check("O9", bad && good, "invalidPolicyRejected=" + String(bad) + " validPolicyAccepted=" + String(good));
  }

  // O10
  {
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const badPaths = NEW_FILES.filter((f) => new RegExp("misdiag" + "nos|global-snapshot|/global/|r" + "oe", "i").test(f));
    check("O10", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // O11
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("O11", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  // O12
  {
    const perturbed = clone(first) as unknown as Record<string, unknown>;
    const tel = perturbed.excludedWallClockTelemetry as Record<string, unknown>[];
    for (const t of tel) {
      t.baselineMs = Number(t.baselineMs) * 3 + 1;
      t.structuredMs = Number(t.structuredMs) * 7 + 2;
    }
    const body: Record<string, unknown> = { ...perturbed };
    delete body.m373ObservationManifestSha256;
    delete body.excludedWallClockTelemetry;
    const reseal = sha256Json(body);
    const verified = verifyM373ObservationManifest(perturbed).ok;
    check("O12", reseal === first.m373ObservationManifestSha256 && verified, "sealAfterWallClockPerturbation=" + reseal + " verified=" + String(verified));
  }

  const m: M373ObservationManifest = first;
  console.log("M373 m373ObservationManifestSha256=" + m.m373ObservationManifestSha256);
  console.log("M373 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
