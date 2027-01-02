/** Writes docs/M720_MATRIX_WIN.md entirely from M720 receipts (no hand-typed numbers). */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const R = "src/lib/optimization-intelligence-plane/receipts/";
const rd = (f: string) => JSON.parse(readFileSync(path.join(process.cwd(), R + f), "utf8"));
const exp = rd("m720-experience-receipt.json");
const dev = rd("m720-dev-comparison.json");
const runs: [string, string][] = [
  ["Primary held-out", "m720-sealed-heldout.json"],
  ["Repeat held-out", "m720-sealed-heldout-repeat.json"],
  ["Replication seed 1", "m720-replication-seed1.json"],
  ["Replication seed 2", "m720-replication-seed2.json"],
];

const L: string[] = [];
L.push("# M720: Full-Build-Cost Frontier Test (CPU_LIVE)");
L.push("");
L.push("CPU_LIVE on this host, not a customer result. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board.");
L.push("");
L.push("Primary verdict = FULL-BUILD billing (each workload charged its full artifact build cost). Amortized billing (build/100 per class) reported alongside.");
L.push("");
L.push("## Prebuilt artifacts (training seeds 72000101..72000108, M718 admission rule)");
L.push("");
L.push("| class | variant | profile | build ms |");
L.push("|---|---|---|---|");
for (const c of ["small_gemm", "medium_gemm", "fused"] as const) {
  const e = exp.prebuiltManifest.byClass[c];
  L.push("| " + c + " | " + e.variantId + " | " + e.compileProfile + " | " + e.buildMs + " |");
}
L.push("");
L.push("Total build ms: " + exp.prebuiltManifest.totalBuildMs + " vs M718 " + exp.prebuiltManifest.m718ReferenceTotalBuildMs + " (reduction " + exp.prebuiltManifest.buildReductionVsM718Ms + " ms, " + exp.prebuiltManifest.buildReductionVsM718Pct + "%).");
L.push("");
L.push("## GEMM fallback LOSO (training seeds)");
L.push("");
L.push("| regime | n | positive advantage | M718 deployed | M718 false fallback | M718 false deploy | M720 deployed | M720 false fallback | M720 false deploy |");
L.push("|---|---|---|---|---|---|---|---|---|");
for (const s of exp.gemmFallbackLoso) {
  L.push("| " + [s.regime, s.totalSamples, s.positiveAdvantageCount, s.m718DeployedCount, s.m718FalseFallbackCount, s.m718FalseDeployCount, s.m720DeployedCount, s.m720FalseFallbackCount, s.m720FalseDeployCount].join(" | ") + " |");
}
L.push("");
L.push("## Dev freeze gate, attempt 1 (full-build primary)");
L.push("");
L.push("freezeGatePassed: " + dev.freezeGatePassed);
L.push("");
L.push("| pair | seeds | strategy | full-build wins/8 | amortized wins/8 | gemm full wins | fused full wins | full econ ms | amortized econ ms | worst % |");
L.push("|---|---|---|---|---|---|---|---|---|---|");
for (const p of dev.pairSummaries) {
  for (const [s, v] of Object.entries(p.byStrategy) as [string, Record<string, number>][]) {
    L.push("| " + p.pairIndex + " | " + p.seeds.join("/") + " | " + s + " | " + v.fullWins + " | " + v.amortWins + " | " + v.gemmFullWins + " | " + v.fusedFullWins + " | " + v.fullEcon + " | " + v.amortEcon + " | " + v.worstPct + " |");
  }
}
L.push("");
L.push("Gate checks: " + JSON.stringify(dev.gateChecks));
L.push("");
L.push("Full-build paired econ by strategy (16 workloads): " + JSON.stringify(dev.computedFromRows.fullBuildPairedEcon100ByStrategy));
L.push("");
L.push("## Sealed runs");
for (const [label, f] of runs) {
  const j = rd(f);
  L.push("");
  L.push("### " + label + " (seed " + j.seed + ")");
  L.push("");
  L.push("| workload | regime | action | per-job delta % | full Z [CI] guard | full win | amort Z [CI] | amort win |");
  L.push("|---|---|---|---|---|---|---|---|");
  for (const w of j.results) {
    const a = w.amortizedSensitivity;
    L.push("| " + w.workloadId + " | " + w.regime + " | " + w.action + " | " + w.perJobDeltaPct + " | " + w.v21Z100Ms + " [" + w.v21Ci100.join(", ") + "] " + w.v21Guard100Ms + " | " + w.v21Win100 + " | " + a.v21Z100Ms + " [" + a.v21Ci100.join(", ") + "] | " + a.v21Win100 + " |");
  }
  L.push("");
  L.push("Summary: full-build " + j.summary.v21Wins100 + "/4, amortized " + j.summary.amortizedV21Wins100 + "/4, gemm full " + j.summary.gemmV21Wins100 + "/2, fused full " + j.summary.fusedV21Wins100 + "/2, worst " + j.summary.worstPerJobDeltaPct + "%, full econ " + j.summary.totalFullBuildPairedEcon100Ms + " ms, " + j.summary.verdict + ".");
}
L.push("");
writeFileSync("docs/M720_MATRIX_WIN.md", L.join("\n"));
console.log("wrote docs/M720_MATRIX_WIN.md");
