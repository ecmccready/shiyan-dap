/**
 * Amendment F page data, generated from the committed fixtures (no measurement); check:trc1-acvr2f regenerates and
 * compares it. #117's result is read from #117's own committed fixture, unchanged. Run: npm run trc1-acvr2f:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationF } from "../../src/lib/capability/engine/trc1f/workspace/gates-f";
import type { EvaluationE } from "../../src/lib/capability/engine/trc1e/workspace/gates-e";
import { AMENDMENT_GATES_ACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import { F_NAME, F_PATHS, E3_FROZEN_RULE_F, F2_RULE, REPLICATION_RULE_F, VERDICT_RULE_F, DIRECTORY_MAPPING_F, DISTINCTIONS_F, ENTERPRISE_RULE_F, EVIDENCE_BOUNDARY_F, EXPECTED_PASS_F, FRAME_F, MECHANISM_RULE_F, NEW_GATES_F, PRIOR_RESULTS_F, SHORTFALL_ANALYSIS_F, THRESHOLDS_F } from "../../src/lib/capability/engine/trc1f/protocol-f";

export const F_VIEW_PATH = "src/components/capability/trc1-acvr2f-data.ts";
/** Honest assessment (owner direction before the seal), shown on the page and in the PR body. */
export const ASSESSMENT_F: readonly string[] = [
  "Amendment E (#117) advanced prediction and decision quality: NC2 (refined prediction beats frozen) and A9 (stopping regret within 10%) closed. Its economic verdict stayed NOT MET once learning was charged in full (A3 break-even, A4 margin, A6 unseen).",
  "Amendment F's goal is prediction that pays for itself through cheaper, more reliable execution: F2 spends learning only where a second measurement can change the stopping decision, and E3 is frozen exactly as sealed in #117 so this run is an independent test of it.",
  "The primary saving is real in the after-learning and pooled 176-workload views of #117; the remaining risk sits in secondary gates near the noise floor (break-even crossing, the 5% margin with learning charged, the unseen subset), which is why the replication block reports extra statistical power next to the unchanged 88-workload verdict.",
];
/** Post-run notes (disclosures), fixed before the page was generated. */
export const NOTES_F: readonly string[] = [
  "Quiet box: #114's, #115's, #116's and #117's detached full check suites (fullsuite.sh process groups 64230, 107994, 131606 and 171277) were paused with SIGSTOP during the smoke and the sealed drive and resumed with SIGCONT right after each; exact times are in the PR body.",
  "The design is informed by recorded held-out data of #113-#117 (analysis in the run notes, written before the code); fresh 3281-3289 seeds sealed before the first run are the test.",
  "E3 is frozen exactly as sealed in #117 (originally chosen from 14 candidates); no refinement rule was re-selected, so NC2 here is an independent test of it.",
  "REPLICATION (R1-R3, 264 workloads in one P6 restart) is extra statistical power fixed before the seal; R3/R4/R6/R9/RNC2 pool 440 workloads and are reported next to the unchanged 88-workload carried verdict, never substituted for it. Learning is charged once; the extra sequences add only their measured LOAD and COORDINATION.",
  "Held-out reference sweeps (A9's regret reference) keep #117's measurement: two runs, the lower priced kept, outside the primary arm's cost. Development re-measurements (F2) are charged to learning.",
  "The enterprise track is a repo Workbench task (acceptance re-verification of committed evidence journals with a simulated growth schedule); it is not a customer or production workload and carries no revenue or customer claim.",
];
const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
type P1 = { readonly policyId: string; readonly policyBody: { tau: number }; readonly tauSelection: { tau: number; argminTau: number }; readonly firstTauSelection: { tau: number }; readonly remeasured: readonly { workload: string; arm: string; reason: string }[]; readonly ledger: { kind: string; item: string; priced: number }[] };

export function fView(fx: string, p1j: string, prej: string, prior: string) {
  const f = JSON.parse(fx) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationF };
  const p1 = JSON.parse(p1j) as P1;
  const pre = JSON.parse(prej) as { sealedAt: string; smokeDisclosure: string };
  const d = (JSON.parse(prior) as { evaluation: EvaluationE }).evaluation;
  const e = f.evaluation;
  const createItems = p1.ledger.filter((x) => x.kind === "CREATE");
  const group = (pred: (s: string) => boolean) => createItems.filter((x) => pred(x.item)).reduce((s, x) => s + x.priced, 0);
  const rep = e.replication;
  return {
    name: F_NAME, frame: FRAME_F, verdict: e.verdict, carriedVerdict: e.carriedVerdict, gates: e.gates, extraGates: e.extraGatesE, carriedGateTexts: AMENDMENT_GATES_ACVR2.slice(0, 10), newGateTexts: NEW_GATES_F, distinctions: DISTINCTIONS_F,
    preregistrationHash: f.preregistrationHash, sealCommit: f.seal_commit, p1Commit: f.p1_commit, sealedAt: pre.sealedAt, smokeDisclosure: pre.smokeDisclosure,
    prior: { text: PRIOR_RESULTS_F, verdict117: d.verdict, gates117: d.gates, vsDev117: d.comparisons.vsDev, unseen117: d.comparisons.unseen, breakEven117: d.breakEven },
    shortfallAnalysis: SHORTFALL_ANALYSIS_F, mechanisms: MECHANISM_RULE_F, f2Rule: F2_RULE, refinementRule: E3_FROZEN_RULE_F, replicationRule: REPLICATION_RULE_F, verdictRule: VERDICT_RULE_F, expectedPass: EXPECTED_PASS_F, thresholds: THRESHOLDS_F,
    assessment: ASSESSMENT_F,
    closure: e.closure.map((r) => ({ row: r.row, shortfall: r.shortfall, hypothesis: r.hypothesis, change: r.change, metric: r.metric, gate: r.gate, gates: r.gates, status: r.status })),
    replication: rep === null ? null : { verdict: e.replicationVerdict, gates: e.replicationGates, n: rep.n, breakEven: rep.breakEven, comparisons: rep.comparisons, depth: rep.depth, accuracy: rep.accuracy, noise: rep.noise, learning: rep.learning, baseline: rep.baseline },
    p6: e.p6Summary, accuracyE: e.accuracyC, dp1: e.dp1, power: e.power, p5: e.p5Summary,
    f2: { firstTau: p1.firstTauSelection.tau, finalTau: p1.tauSelection.tau, remeasured: p1.remeasured.length, spikes: p1.remeasured.filter((r) => r.reason === "spike").length, boundary: p1.remeasured.filter((r) => r.reason !== "spike").length },
    enterprise: { rule: ENTERPRISE_RULE_F, packets: e.enterprise.packets, C: e.enterprise.C, dC: e.enterprise.dC, relative: e.enterprise.relative, ci: e.enterprise.ci, ciAboveZero: e.enterprise.ciAboveZero, marginMet: e.enterprise.marginMet, identical: e.enterprise.identical, reproduced: e.enterprise.reproduced, reuseHits: e.enterprise.reuseHits, fallbacks: e.enterprise.fallbacks, cold: e.enterprise.cold, tamper: e.enterprise.tamper.map((t) => ({ name: t.name, pass: t.pass })), gates: e.enterprise.gates },
    n: e.n, baseline: e.baseline, breakEven: e.breakEven, curve: e.curveSummary, comparisons: e.comparisons, depth: e.depth, accuracy: e.accuracy, decisions: e.decisions,
    learning: { create: e.learning.create, loads: e.learning.loads, byKind: e.learning.byKind, createEntries: createItems.length, parts: { calibration: group((s) => s.startsWith("cost-model")), keyPasses: group((s) => s === "key pass"), firstMeasurement: group((s) => s.includes("F2 first measurement")), remeasurement: group((s) => s.includes("F2 re-measurement")), selection: group((s) => s.startsWith("selection")), retention: group((s) => s.startsWith("development retention")) } },
    unitLoads: e.unitLoads, deferredChecks: e.deferredChecks, perFamily: e.perFamily,
    policy: { id: p1.policyId, tau: p1.policyBody.tau, argminTau: p1.tauSelection.argminTau, servesEnd: e.policy.servesEnd, relearns: e.policy.relearns, relearnAvoided: e.policy.relearnAvoided, probesPassed: e.policy.probes.filter((p) => p.pass).length, probesTotal: e.policy.probes.length },
    noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, reproduction: { compared: e.reproduction.compared, mismatchCount: e.reproduction.mismatchCount }, correctness: e.correctness,
    originalStyle: e.originalStyle, directoryMapping: DIRECTORY_MAPPING_F, evidenceBoundary: EVIDENCE_BOUNDARY_F, notes: NOTES_F,
  };
}
export const fViewFile = (fx: string, p1: string, pre: string, prior: string) =>
  `/* Generated by scripts/trc1f-post/trc1-acvr2f-view.ts from fixtures/capability/trc1-acvr2f/. Do not edit. */\nexport const F_VIEW = ${JSON.stringify(fView(fx, p1, pre, prior), null, 1)} as const;\n`;
export const fViewInputs = () => [read(F_PATHS.result), read(F_PATHS.p1), read(F_PATHS.prereg), read("fixtures/capability/trc1-acvr2e/result.json")] as const;

if (process.argv[1]?.endsWith("trc1-acvr2f-view.ts")) {
  const [fx, p1, pre, prior] = fViewInputs();
  writeFileSync(join(root, F_VIEW_PATH), fViewFile(fx, p1, pre, prior));
  console.log(`wrote ${F_VIEW_PATH}`);
}
