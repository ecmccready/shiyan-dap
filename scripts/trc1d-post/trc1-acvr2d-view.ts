/**
 * Amendment D page data, generated from the committed fixtures (no measurement); check:trc1-acvr2d regenerates and
 * compares it. #115's result is read from #115's own committed fixture, unchanged. Run: npm run trc1-acvr2d:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationD } from "../../src/lib/capability/engine/trc1d/workspace/gates-d";
import type { EvaluationC } from "../../src/lib/capability/engine/trc1c/workspace/gates-c";
import { AMENDMENT_GATES_ACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import { D_NAME, D_PATHS, D3_RULE, DIRECTORY_MAPPING_D, DISTINCTIONS_D, ENTERPRISE_RULE_D, EVIDENCE_BOUNDARY_D, FRAME_D, MECHANISM_RULE_D, NEW_GATES_D, PRIOR_RESULTS_D, SHORTFALL_ANALYSIS_D, THRESHOLDS_D } from "../../src/lib/capability/engine/trc1d/protocol-d";

export const D_VIEW_PATH = "src/components/capability/trc1-acvr2d-data.ts";
/** Post-run notes (disclosures), fixed before the page was generated. */
export const NOTES_D: readonly string[] = [
  "Quiet box: #114's and #115's detached full check suites (fullsuite.sh process groups 64230 and 107994) were paused with SIGSTOP during the smoke and the sealed drive and resumed with SIGCONT right after each; exact times are in the PR body.",
  "The design is informed by recorded held-out data of #113, #114 and #115 (analysis in the run notes); fresh 3267-3272 seeds sealed before the first run are the test.",
  "S3 / DP1 is POWER, not a mechanism; #115's A4 used N = 88 and the carried A4 here also uses N = 88. DP1 is reported and does not enter the verdict.",
  "The enterprise track is a repo Workbench task (acceptance re-verification of committed evidence journals with a simulated growth schedule); it is not a customer or production workload and carries no revenue or customer claim.",
];
const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
type P1 = { readonly policyId: string; readonly policyBody: { tau: number }; readonly tauSelection: { tau: number; argminTau: number }; readonly ledger: { kind: string; item: string; priced: number }[] };

export function dView(fx: string, p1j: string, prej: string, prior: string) {
  const f = JSON.parse(fx) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationD };
  const p1 = JSON.parse(p1j) as P1;
  const pre = JSON.parse(prej) as { sealedAt: string; smokeDisclosure: string };
  const c = (JSON.parse(prior) as { evaluation: EvaluationC }).evaluation;
  const e = f.evaluation;
  const createItems = p1.ledger.filter((x) => x.kind === "CREATE");
  const group = (pred: (s: string) => boolean) => createItems.filter((x) => pred(x.item)).reduce((s, x) => s + x.priced, 0);
  return {
    name: D_NAME, frame: FRAME_D, verdict: e.verdict, carriedVerdict: e.carriedVerdict, gates: e.gates, extraGates: e.extraGatesD, carriedGateTexts: AMENDMENT_GATES_ACVR2.slice(0, 10), newGateTexts: NEW_GATES_D, distinctions: DISTINCTIONS_D,
    preregistrationHash: f.preregistrationHash, sealCommit: f.seal_commit, p1Commit: f.p1_commit, sealedAt: pre.sealedAt, smokeDisclosure: pre.smokeDisclosure,
    prior: { text: PRIOR_RESULTS_D, verdict115: c.verdict, gates115: c.gates, vsDev115: c.comparisons.vsDev, vsStrongest115: c.comparisons.vsStrongest, accuracy115: c.accuracyC },
    shortfallAnalysis: SHORTFALL_ANALYSIS_D, mechanisms: MECHANISM_RULE_D, refinementRule: D3_RULE, thresholds: THRESHOLDS_D,
    closure: e.closure.map((r) => ({ row: r.row, shortfall: r.shortfall, hypothesis: r.hypothesis, change: r.change, metric: r.metric, gate: r.gate, gates: r.gates, status: r.status })),
    accuracyD: e.accuracyC, dp1: e.dp1, p5: e.p5Summary,
    enterprise: { rule: ENTERPRISE_RULE_D, packets: e.enterprise.packets, C: e.enterprise.C, dC: e.enterprise.dC, relative: e.enterprise.relative, ci: e.enterprise.ci, ciAboveZero: e.enterprise.ciAboveZero, marginMet: e.enterprise.marginMet, identical: e.enterprise.identical, reproduced: e.enterprise.reproduced, reuseHits: e.enterprise.reuseHits, fallbacks: e.enterprise.fallbacks, cold: e.enterprise.cold, tamper: e.enterprise.tamper.map((t) => ({ name: t.name, pass: t.pass })), gates: e.enterprise.gates },
    n: e.n, baseline: e.baseline, breakEven: e.breakEven, curve: e.curveSummary, comparisons: e.comparisons, depth: e.depth, accuracy: e.accuracy, decisions: e.decisions,
    learning: { create: e.learning.create, loads: e.learning.loads, byKind: e.learning.byKind, createEntries: createItems.length, parts: { calibration: group((s) => s.startsWith("cost-model")), keyPasses: group((s) => s === "key pass"), inducedSweep: group((s) => s.startsWith("induced sweep")), selection: group((s) => s.startsWith("selection")), retention: group((s) => s.startsWith("development retention")) } },
    unitLoads: e.unitLoads, deferredChecks: e.deferredChecks, perFamily: e.perFamily,
    policy: { id: p1.policyId, tau: p1.policyBody.tau, argminTau: p1.tauSelection.argminTau, servesEnd: e.policy.servesEnd, relearns: e.policy.relearns, relearnAvoided: e.policy.relearnAvoided, probesPassed: e.policy.probes.filter((p) => p.pass).length, probesTotal: e.policy.probes.length },
    noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, reproduction: { compared: e.reproduction.compared, mismatchCount: e.reproduction.mismatchCount }, correctness: e.correctness,
    originalStyle: e.originalStyle, directoryMapping: DIRECTORY_MAPPING_D, evidenceBoundary: EVIDENCE_BOUNDARY_D, notes: NOTES_D,
  };
}
export const dViewFile = (fx: string, p1: string, pre: string, prior: string) =>
  `/* Generated by scripts/trc1d-post/trc1-acvr2d-view.ts from fixtures/capability/trc1-acvr2d/. Do not edit. */\nexport const D_VIEW = ${JSON.stringify(dView(fx, p1, pre, prior), null, 1)} as const;\n`;
export const dViewInputs = () => [read(D_PATHS.result), read(D_PATHS.p1), read(D_PATHS.prereg), read("fixtures/capability/trc1-acvr2c/result.json")] as const;

if (process.argv[1]?.endsWith("trc1-acvr2d-view.ts")) {
  const [fx, p1, pre, prior] = dViewInputs();
  writeFileSync(join(root, D_VIEW_PATH), dViewFile(fx, p1, pre, prior));
  console.log(`wrote ${D_VIEW_PATH}`);
}
