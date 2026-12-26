/**
 * M395 verification suite (V1-V12): Workspace A multiscale strategy selector (SIMULATION_ONLY).
 *
 *   V1:  Live M254 / M374 / M375 / M376 source seals recomputed and matched
 *   V2:  Calibration uses CPU_LIVE endpoints + TRAIN interior probes only (24 probes, timed)
 *   V3:  Strategy catalog spans CELL / CLUSTER / GLOBAL tradeoffs; 16 strategies scored
 *   V4:  Value identities hold: value = total baseline units / predicted strategy cost
 *   V5:  Rankings consistent with predicted values; selection = nonlinear top-k; selection seal recomputes
 *   V6:  Nonlinear vs linear rank-order flips, Kendall tau-b and top choice reported honestly
 *   V7:  Workspace A executes no strategy kernel; predictions SIMULATION_ONLY
 *   V8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM374CouplingEstimator } from "../src/lib/nonlinear-compute-dynamics/m374-cpu-live-coupling-estimator";
import { runM375CounterfactualRanker } from "../src/lib/nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker";
import { runM376ResidualVerifier } from "../src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";
import {
  HONESTY_FOOTER,
  SELECTION_COUNT,
  STRATEGY_CATALOG,
  runM395WorkspaceASelector,
  sha256Json,
  verifyM395SelectorManifest,
} from "../src/lib/nonlinear-foundry/m395-workspace-a-strategy-selector";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-foundry/m395-workspace-a-strategy-selector.ts",
  "scripts/check-m395-workspace-a-strategy-selector.ts",
];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/",
  "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json",
  "package-lock.json", "db/migrations", "next.config.ts", "src/lib/customer-execution/", "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx", "src/lib/production-execution/", ".github/", "src/lib/nonlinear-compute-dynamics/",
];

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}
function gitLines(args: string[]): string[] {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trimEnd()).filter((l) => l.length > 0);
  } catch {
    return [];
  }
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function main(): void {
  const first = runM395WorkspaceASelector();
  const second = runM395WorkspaceASelector();
  type M = Record<string, unknown>;

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === runBlackwellReferenceSuite().suiteManifestSha256 &&
      s.m374CouplingManifestSha256 === runM374CouplingEstimator().m374CouplingManifestSha256 &&
      s.m375RankerManifestSha256 === runM375CounterfactualRanker().m375RankerManifestSha256 &&
      s.m376VerifierManifestSha256 === runM376ResidualVerifier().m376VerifierManifestSha256;
    check("V1", ok, "m254=" + s.m254SuiteManifestSha256.slice(0, 12) + " m376=" + s.m376VerifierManifestSha256.slice(0, 12));
  }

  // V2
  {
    const t = first.excludedWallClockTelemetry;
    check("V2", first.calibration.calibrationProbeCount === 24 && t.length === 24 && t.every((x) => x.executionMs > 0), "calibrationProbes=" + String(first.calibration.calibrationProbeCount) + " liveTimed=" + String(t.filter((x) => x.executionMs > 0).length));
  }

  // V3
  {
    const tiles = new Set(STRATEGY_CATALOG.map((s) => s.matrixTile));
    const mem = new Set(STRATEGY_CATALOG.map((s) => s.memoryBlockedFraction));
    const chunks = new Set(STRATEGY_CATALOG.map((s) => s.interconnectChunks));
    const segs = new Set(STRATEGY_CATALOG.map((s) => s.llmSegment));
    const ok = first.strategyCount === 16 && tiles.size >= 6 && mem.size >= 5 && chunks.size >= 5 && segs.size >= 6;
    check("V3", ok, "strategies=" + String(first.strategyCount) + " distinct tiles=" + String(tiles.size) + " memoryFractions=" + String(mem.size) + " chunks=" + String(chunks.size) + " segments=" + String(segs.size));
  }

  // V4
  {
    const total = first.totalBaselineUnits;
    const ok = first.strategies.every((s) => Math.abs(s.nonlinearPredictedValue - total / s.nonlinearPredictedCostUnits) < 1e-6 * (total / s.nonlinearPredictedCostUnits) && Math.abs(s.linearPredictedValue - total / s.linearPredictedCostUnits) < 1e-6 * (total / s.linearPredictedCostUnits));
    check("V4", ok, "value identities hold=" + String(ok) + " totalBaselineUnits=" + String(total));
  }

  // V5
  {
    const sel = first.workspaceASelection;
    const ok = sel.selectedStrategyIds.length === SELECTION_COUNT && sel.selectedStrategyIds.every((id, i) => id === first.rankings.nonlinear[i]) && verifyM395SelectorManifest(first).ok;
    check("V5", ok, "selected=[" + sel.selectedStrategyIds.join(", ") + "] linearTopK=[" + sel.linearTopKStrategyIds.join(", ") + "] selectionDiffersFromLinearTopK=" + String(sel.selectionDiffersFromLinearTopK) + " selectionSealSha256=" + sel.selectionSealSha256);
  }

  // V6
  {
    const rc = first.rankComparison;
    const floored = first.strategies.filter((s) => s.linearPredictionFlooredClasses.length > 0).map((s) => s.strategyId + ":" + s.linearPredictionFlooredClasses.join("+"));
    check("V6", rc.rankOrderFlips === rc.flips.length && rc.nonlinearProducesRankFlipsVsLinear === (rc.rankOrderFlips > 0),
      "pairs=" + String(rc.pairCount) + " rankOrderFlips=" + String(rc.rankOrderFlips) + " kendallTauLinearVsNonlinear=" + String(rc.kendallTauLinearVsNonlinear) + " linearTop=" + rc.linearTopStrategyId + " nonlinearTop=" + rc.nonlinearTopStrategyId + " topChoiceDiffers=" + String(rc.topChoiceDiffers) + " linearFlooredStrategies=" + String(floored.length) + "[" + floored.join(",") + "] flips=[" + rc.flips.map((f) => f.linearOrder + " vs " + f.nonlinearOrder).join("; ") + "]");
  }

  // V7
  check("V7", first.workspaceASelection.strategyKernelsExecutedByWorkspaceA === false && first.predictionMode === "SIMULATION_ONLY" && first.contentionModel.mode === "SIMULATION_ONLY", "strategyKernelsExecutedByWorkspaceA=" + String(first.workspaceASelection.strategyKernelsExecutedByWorkspaceA) + " predictionMode=" + first.predictionMode);

  // V8
  {
    const same = first.m395SelectorManifestSha256 === second.m395SelectorManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    check("V8", same && !text.includes("executionMs"), "m395SelectorManifestSha256=" + first.m395SelectorManifestSha256 + " / " + second.m395SelectorManifestSha256 + " wallClockAbsent=" + String(!text.includes("executionMs")));
  }

  // V9
  {
    const self = verifyM395SelectorManifest(first);
    const reseal = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "value-tamper", mutate: (m) => { const s = (m.strategies as M[])[3]; s.nonlinearPredictedValue = 99; reseal(s); } },
      { name: "ranking-swap", mutate: (m) => { const r = (m.rankings as M).nonlinear as string[]; [r[4], r[5]] = [r[5], r[4]]; } },
      { name: "flip-count-tamper", mutate: (m) => { (m.rankComparison as M).rankOrderFlips = 0; } },
      { name: "flip-dropped", mutate: (m) => { ((m.rankComparison as M).flips as unknown[]).pop(); } },
      { name: "tau-tamper", mutate: (m) => { (m.rankComparison as M).kendallTauLinearVsNonlinear = 1; } },
      { name: "selection-tamper", mutate: (m) => { ((m.workspaceASelection as M).selectedStrategyIds as string[])[0] = "S02-cluster-fanout"; } },
      { name: "selection-seal-tamper", mutate: (m) => { (m.workspaceASelection as M).selectionSealSha256 = "d".repeat(64); } },
      { name: "workspace-a-executed", mutate: (m) => { (m.workspaceASelection as M).strategyKernelsExecutedByWorkspaceA = true; } },
      { name: "record-seal-tamper", mutate: (m) => { (m.strategies as M[])[1].recordSha256 = "1".repeat(64); } },
      { name: "strategy-dropped", mutate: (m) => { (m.strategies as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "winner-authorized", mutate: (m) => { (m.virtualSiliconEvidence as M).finalWinnerAuthorized = true; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m395SelectorManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM395SelectorManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === HONESTY_FOOTER;
    check("V10", ok, "substrate=" + first.substrate + " predictionMode=" + first.predictionMode + " savings=" + first.commercialPosture.customerSavingsStatus);
  }

  // V11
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
    check("V11", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // V12
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("V12", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  console.log("M395 m395SelectorManifestSha256=" + first.m395SelectorManifestSha256);
  console.log("M395 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
