/** Generate docs/M717_MATRIX_WIN.md entirely from receipts (no hand-typed numbers). */
import { readFileSync, writeFileSync } from "node:fs";
const R = "src/lib/optimization-intelligence-plane/receipts/";
const j = (f: string) => JSON.parse(readFileSync(R + f, "utf8"));
const exp = j("m717-experience-receipt.json");
const dev = j("m717-dev-comparison.json");
const re = j("m717-dev-gate-reevaluation.json");
const proto = j("m717-protocol.json");
const hp = j("m717-sealed-heldout.json");
const hr = j("m717-sealed-heldout-repeat.json");
const L: string[] = [];
const man = exp.prebuiltManifest;
L.push("# M717 — Billed Prebuilt Specialist Artifacts + Decide-Before-Compile", "");
L.push("Evidence: CPU_LIVE on this host. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board. Not a customer result.", "");
L.push("## Calibration");
L.push("- m711-engine.ts sha256 " + dev.calibrationReuse.engineSha256 + " (byte-identical). M711 A/A reused: " + dev.calibrationReuse.falseWins + "/" + dev.calibrationReuse.totalChecks + " = " + dev.calibrationReuse.falseWinRatePct + "%, CP95 " + dev.calibrationReuse.clopperPearsonUpper95Pct + "%, SHIYAN " + dev.calibrationReuse.shiyanFalseWins + "/" + dev.calibrationReuse.shiyanChecks + ". Measurement path unchanged, A/A not rerun.", "");
L.push("## Prebuilt artifacts (training seeds " + exp.trainingSeeds.join(", ") + ")");
L.push("| class | variant | build ms | amortized ms/workload |", "|---|---|---|---|");
for (const c of ["small_gemm", "medium_gemm", "fused"]) { const e = man.byClass[c]; L.push("| " + c + " | " + e.variantId + " | " + e.buildMs + " | " + e.amortizedBuildMs + " |"); }
L.push("", "Total build " + man.totalBuildMs + " ms. Amortization denominator: " + man.amortizationWorkloadsPerClass + " workloads per class. " + man.billingJustification, "");
L.push("Like-for-like: the free baselines (LIBXSMM/OpenBLAS/DEFAULTS) are also prebuilt libraries compiled once per host, so charging Shiyan a per-run cold compile while the baselines pay none was not like-for-like. The full-build-cost sensitivity below charges 100% of the class build to each held-out workload anyway.", "");
L.push("## Dev gate (attempt 1, seeds " + JSON.stringify(dev.seedPairs) + ")");
L.push("| strategy | pair1 v2.1@100 | pair2 v2.1@100 | total v2.1@100 | gemm | fused | econ100 ms | worst % |", "|---|---|---|---|---|---|---|---|");
for (const s of Object.keys(dev.overall)) {
  L.push("| " + s + " | " + dev.byPair[0].byStrategy[s].v21N100Wins + "/8 | " + dev.byPair[1].byStrategy[s].v21N100Wins + "/8 | " + dev.overall[s].v21N100Wins + "/16 | " + dev.gemmOnlyOverall[s].v21N100Wins + "/8 | " + dev.fusedOnlyOverall[s].v21N100Wins + "/8 | " + dev.overall[s].totalPairedEcon100Ms + " | " + dev.overall[s].worstPerJobDeltaPct + " |");
}
L.push("", "Recorded gate checks: " + JSON.stringify(dev.gateChecks) + " -> recorded freezeGatePassed=" + dev.freezeGatePassed + ".");
L.push("", "Disclosure: " + re.defect);
L.push("", "Re-evaluated gate checks: " + JSON.stringify(re.gateChecks) + " -> freezeGatePassed=" + re.freezeGatePassed + ". Re-evaluation receipt sha " + re.receiptSha256 + ".", "");
L.push("## Freeze and held-out");
L.push("Protocol sha " + proto.receiptSha256 + ". Primary seed " + hp.seed + ", repeat seed " + hr.seed + ".", "");
for (const [name, h] of [["Primary", hp], ["Repeat", hr]] as const) {
  L.push("### " + name + " held-out " + h.seed, "");
  L.push("| workload | regime | best free | action | per-job % | amortized Z100 [CI] guard | win | full-build Z100 [CI] | full-build win |", "|---|---|---|---|---|---|---|---|---|");
  for (const r of h.results) {
    const f = r.fullBuildSensitivity;
    L.push("| " + r.workloadId + " | " + r.regime + " | " + r.bestFreeArm + " | " + r.action + " | " + r.perJobDeltaPct + " | " + r.v21Z100Ms + " [" + r.v21Ci100.join(", ") + "] " + r.v21Guard100Ms + " | " + r.v21Win100 + " | " + f.v21Z100Ms + " [" + f.v21Ci100.join(", ") + "] | " + f.v21Win100 + " |");
  }
  const s = h.summary;
  L.push("", "Pre-registered billing: " + s.v21N100Wins + "/4 v2.1@100 (gemm " + s.gemmV21N100Wins + "/2, fused " + s.fusedV21N100Wins + "/2), " + s.v21N1000Wins + "/4 @1k, worst " + s.worstPerJobDeltaPct + "%, Z100 " + s.totalPairedZ100Ms + " ms. Full-build sensitivity: " + s.fullBuildSensitivity.v21N100Wins + "/4 @100, " + s.fullBuildSensitivity.v21N1000Wins + "/4 @1k, Z100 " + s.fullBuildSensitivity.totalPairedZ100Ms + " ms.", "");
}
writeFileSync("docs/M717_MATRIX_WIN.md", L.join("\n") + "\n");
console.log(L.join("\n"));
