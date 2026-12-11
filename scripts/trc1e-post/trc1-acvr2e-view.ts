/**
 * Amendment E page data, generated from the committed fixtures (no measurement); check:trc1-acvr2e regenerates and
 * compares it. #116's result is read from #116's own committed fixture, unchanged. Run: npm run trc1-acvr2e:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationE } from "../../src/lib/capability/engine/trc1e/workspace/gates-e";
import type { EvaluationD } from "../../src/lib/capability/engine/trc1d/workspace/gates-d";
import { AMENDMENT_GATES_ACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import { E_NAME, E_PATHS, E3_RULE, DIRECTORY_MAPPING_E, DISTINCTIONS_E, ENTERPRISE_RULE_E, EVIDENCE_BOUNDARY_E, EXPECTED_PASS_E, FRAME_E, MECHANISM_RULE_E, NEW_GATES_E, PRIOR_RESULTS_E, SHORTFALL_ANALYSIS_E, THRESHOLDS_E } from "../../src/lib/capability/engine/trc1e/protocol-e";

export const E_VIEW_PATH = "src/components/capability/trc1-acvr2e-data.ts";
/** Post-run notes (disclosures), fixed before the page was generated. */
export const NOTES_E: readonly string[] = [
  "Quiet box: #114's, #115's and #116's detached full check suites (fullsuite.sh process groups 64230, 107994 and 131606) were paused with SIGSTOP during the smoke and the sealed drive and resumed with SIGCONT right after each; exact times are in the PR body.",
  "The design is informed by recorded held-out data of #113-#116 (analysis in the run notes, written before the code); fresh 3274-3279 seeds sealed before the first run are the test.",
  "S3 / DP1 / EP1 / EP2 are POWER, not mechanisms; the carried A4, A6 and A9 use N = 88 (42 unseen), identical to #115 and #116. DP1, EP1 and EP2 are reported and do not enter the verdict.",
  "E2 keeps the lower priced of two runs for each fixed-depth sweep point (the reference of A9's regret); the primary arm E and arms A-D are measured once, and learning pays for both development sweep runs.",
  "The enterprise track is a repo Workbench task (acceptance re-verification of committed evidence journals with a simulated growth schedule); it is not a customer or production workload and carries no revenue or customer claim.",
];
const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
type P1 = { readonly policyId: string; readonly policyBody: { tau: number }; readonly tauSelection: { tau: number; argminTau: number }; readonly ledger: { kind: string; item: string; priced: number }[] };

export function eView(fx: string, p1j: string, prej: string, prior: string) {
  const f = JSON.parse(fx) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationE };
  const p1 = JSON.parse(p1j) as P1;
  const pre = JSON.parse(prej) as { sealedAt: string; smokeDisclosure: string };
  const d = (JSON.parse(prior) as { evaluation: EvaluationD }).evaluation;
  const e = f.evaluation;
  const createItems = p1.ledger.filter((x) => x.kind === "CREATE");
  const group = (pred: (s: string) => boolean) => createItems.filter((x) => pred(x.item)).reduce((s, x) => s + x.priced, 0);
  return {
    name: E_NAME, frame: FRAME_E, verdict: e.verdict, carriedVerdict: e.carriedVerdict, gates: e.gates, extraGates: e.extraGatesE, carriedGateTexts: AMENDMENT_GATES_ACVR2.slice(0, 10), newGateTexts: NEW_GATES_E, distinctions: DISTINCTIONS_E,
    preregistrationHash: f.preregistrationHash, sealCommit: f.seal_commit, p1Commit: f.p1_commit, sealedAt: pre.sealedAt, smokeDisclosure: pre.smokeDisclosure,
    prior: { text: PRIOR_RESULTS_E, verdict116: d.verdict, gates116: d.gates, unseen116: d.comparisons.unseen, depth116: d.depth, accuracy116: d.accuracyC },
    shortfallAnalysis: SHORTFALL_ANALYSIS_E, mechanisms: MECHANISM_RULE_E, refinementRule: E3_RULE, expectedPass: EXPECTED_PASS_E, thresholds: THRESHOLDS_E,
    closure: e.closure.map((r) => ({ row: r.row, shortfall: r.shortfall, hypothesis: r.hypothesis, change: r.change, metric: r.metric, gate: r.gate, gates: r.gates, status: r.status })),
    accuracyE: e.accuracyC, dp1: e.dp1, power: e.power, p5: e.p5Summary,
    enterprise: { rule: ENTERPRISE_RULE_E, packets: e.enterprise.packets, C: e.enterprise.C, dC: e.enterprise.dC, relative: e.enterprise.relative, ci: e.enterprise.ci, ciAboveZero: e.enterprise.ciAboveZero, marginMet: e.enterprise.marginMet, identical: e.enterprise.identical, reproduced: e.enterprise.reproduced, reuseHits: e.enterprise.reuseHits, fallbacks: e.enterprise.fallbacks, cold: e.enterprise.cold, tamper: e.enterprise.tamper.map((t) => ({ name: t.name, pass: t.pass })), gates: e.enterprise.gates },
    n: e.n, baseline: e.baseline, breakEven: e.breakEven, curve: e.curveSummary, comparisons: e.comparisons, depth: e.depth, accuracy: e.accuracy, decisions: e.decisions,
    learning: { create: e.learning.create, loads: e.learning.loads, byKind: e.learning.byKind, createEntries: createItems.length, parts: { calibration: group((s) => s.startsWith("cost-model")), keyPasses: group((s) => s === "key pass"), inducedSweep: group((s) => s.startsWith("induced sweep")), selection: group((s) => s.startsWith("selection")), retention: group((s) => s.startsWith("development retention")) } },
    unitLoads: e.unitLoads, deferredChecks: e.deferredChecks, perFamily: e.perFamily,
    policy: { id: p1.policyId, tau: p1.policyBody.tau, argminTau: p1.tauSelection.argminTau, servesEnd: e.policy.servesEnd, relearns: e.policy.relearns, relearnAvoided: e.policy.relearnAvoided, probesPassed: e.policy.probes.filter((p) => p.pass).length, probesTotal: e.policy.probes.length },
    noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, reproduction: { compared: e.reproduction.compared, mismatchCount: e.reproduction.mismatchCount }, correctness: e.correctness,
    originalStyle: e.originalStyle, directoryMapping: DIRECTORY_MAPPING_E, evidenceBoundary: EVIDENCE_BOUNDARY_E, notes: NOTES_E,
  };
}
export const eViewFile = (fx: string, p1: string, pre: string, prior: string) =>
  `/* Generated by scripts/trc1e-post/trc1-acvr2e-view.ts from fixtures/capability/trc1-acvr2e/. Do not edit. */\nexport const E_VIEW = ${JSON.stringify(eView(fx, p1, pre, prior), null, 1)} as const;\n`;
export const eViewInputs = () => [read(E_PATHS.result), read(E_PATHS.p1), read(E_PATHS.prereg), read("fixtures/capability/trc1-acvr2d/result.json")] as const;

if (process.argv[1]?.endsWith("trc1-acvr2e-view.ts")) {
  const [fx, p1, pre, prior] = eViewInputs();
  writeFileSync(join(root, E_VIEW_PATH), eViewFile(fx, p1, pre, prior));
  console.log(`wrote ${E_VIEW_PATH}`);
}
