/** Generate docs/M718_MATRIX_WIN.md from sealed receipts. No hand-typed numbers. */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const rec = (rel: string) => JSON.parse(readFileSync(path.join(root, rel), "utf8"));
const R = "src/lib/optimization-intelligence-plane/receipts/";
const a1 = rec(R + "m718-m717-replication-seed1.json");
const a2 = rec(R + "m718-m717-replication-seed2.json");
const pre = rec(R + "m718-m717-replication-preregistration.json");
const exp = rec(R + "m718-experience-receipt.json");
const d1 = rec(R + "m718-dev-comparison.json");
const d2 = rec(R + "m718-dev-comparison-attempt-2.json");
const proto = rec(R + "m718-protocol.json");
const h = rec(R + "m718-sealed-heldout.json");
const hr = rec(R + "m718-sealed-heldout-repeat.json");

function rows(receipt: { seed: number; results: Array<Record<string, unknown> & { workloadId: string; regime: string; action: string; perJobDeltaPct: number; v21Z100Ms: number; v21Ci100: number[]; v21Guard100Ms: number; v21Win100: boolean; fullBuildSensitivity: { v21Z100Ms: number; v21Ci100: number[]; v21Win100: boolean } }> }): string {
  const lines = ["| workload | regime | action | per-job Δ% | primary Z100 [CI] guard win | full-build Z100 [CI] win |", "|---|---|---|---|---|---|"];
  for (const r of receipt.results) {
    lines.push("| " + r.workloadId + " | " + r.regime + " | " + r.action + " | " + r.perJobDeltaPct + " | " + r.v21Z100Ms + " [" + r.v21Ci100.join(", ") + "] " + r.v21Guard100Ms + " " + r.v21Win100 + " | " + r.fullBuildSensitivity.v21Z100Ms + " [" + r.fullBuildSensitivity.v21Ci100.join(", ") + "] " + r.fullBuildSensitivity.v21Win100 + " |");
  }
  return lines.join("\n");
}

function devTable(d: { strategies: string[]; byPair: Array<{ pairIndex: number; seeds: number[]; byStrategy: Record<string, { v21N100Wins: number; totalPairedEcon100Ms: number; worstPerJobDeltaPct: number; fullBuildV21N100Wins?: number }>; gemmOnlyByStrategy: Record<string, { v21N100Wins: number }>; fusedOnlyByStrategy: Record<string, { v21N100Wins: number }> }> }): string {
  const lines = ["| pair | strategy | v2.1 N=100 | gemm | fused | econ100 ms | worst % | full-build wins |", "|---|---|---|---|---|---|---|---|"];
  for (const p of d.byPair) {
    for (const s of d.strategies) {
      const o = p.byStrategy[s];
      const g = p.gemmOnlyByStrategy[s];
      const f = p.fusedOnlyByStrategy[s];
      lines.push("| " + (p.pairIndex + 1) + " (" + p.seeds.join("/") + ") | " + s + " | " + o.v21N100Wins + "/8 | " + g.v21N100Wins + "/4 | " + f.v21N100Wins + "/4 | " + o.totalPairedEcon100Ms + " | " + o.worstPerJobDeltaPct + " | " + (o.fullBuildV21N100Wins ?? "—") + " |");
    }
  }
  return lines.join("\n");
}

const md = [
  "# M718 — Confirmatory replication of frozen M717, then medium-gemm cheap probe",
  "",
  "Labels: CPU_LIVE on this host, not a customer result. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board.",
  "",
  "## Part A — confirmatory replication of frozen M717 (ac04175b)",
  "",
  "Pre-registration sha256: " + pre.receiptSha256 + ". Success criterion: >=3/4 v2.1 N=100 under pre-registered billing on BOTH fresh seeds.",
  "",
  "### Seed " + a1.seed + " — primary " + a1.summary.v21N100Wins + "/4, full-build " + a1.summary.fullBuildSensitivity.v21N100Wins + "/4",
  "",
  rows(a1),
  "",
  "### Seed " + a2.seed + " — primary " + a2.summary.v21N100Wins + "/4, full-build " + a2.summary.fullBuildSensitivity.v21N100Wins + "/4",
  "",
  rows(a2),
  "",
  "Part A verdict: FAIL. Frozen M717 did not replicate its sealed 3/4 + 3/4.",
  "",
  "## Part B",
  "",
  "Engine m711-engine.ts remains byte-identical (SHA-256 3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9). Calibration reused.",
  "",
  "Prebuilt total buildMs " + exp.prebuiltManifest.totalBuildMs + " vs M717 " + exp.prebuiltManifest.m717ReferenceTotalBuildMs + " (reduction " + exp.prebuiltManifest.buildCostReductionPct + "%). Amortization denominator " + exp.prebuiltManifest.amortizationWorkloadsPerClass + ".",
  "",
  "LOSO folds " + exp.losoValidation.folds + ": M718 clear-no-advantage skips " + exp.losoValidation.m718ClearNoAdvantagePolicy.predictedSkips + ", cheap probes " + exp.losoValidation.m718ClearNoAdvantagePolicy.cheapProbesRun + ", medium-gemm cheap probes " + exp.losoValidation.m718ClearNoAdvantagePolicy.mediumGemmCheapProbesRun + ".",
  "",
  "### Dev attempt 1 (gate " + d1.freezeGatePassed + ")",
  "",
  devTable(d1),
  "",
  "Gate checks: " + JSON.stringify(d1.gateChecks),
  "",
  "### Dev attempt 2 (gate " + d2.freezeGatePassed + ")",
  "",
  devTable(d2),
  "",
  "Gate checks: " + JSON.stringify(d2.gateChecks),
  "",
  "Frozen protocol sha256: " + proto.receiptSha256 + ".",
  "",
  "### Held-out primary seed " + h.seed + " — primary " + h.summary.v21N100Wins + "/4, full-build " + h.summary.fullBuildSensitivity.v21N100Wins + "/4",
  "",
  rows(h),
  "",
  "### Held-out repeat seed " + hr.seed + " — primary " + hr.summary.v21N100Wins + "/4, full-build " + hr.summary.fullBuildSensitivity.v21N100Wins + "/4",
  "",
  rows(hr),
  "",
].join("\n");
writeFileSync(path.join(root, "docs/M718_MATRIX_WIN.md"), md);
console.log("wrote docs/M718_MATRIX_WIN.md");
