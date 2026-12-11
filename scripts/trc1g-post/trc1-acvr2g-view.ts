/**
 * Amendment G page data, generated from the committed fixtures (no measurement); check:trc1-acvr2g regenerates and
 * compares it. #118's result is read from #118's own committed fixture, unchanged. Run: npm run trc1-acvr2g:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationG } from "../../src/lib/capability/engine/trc1g/workspace/gates-g";
import type { EvaluationF } from "../../src/lib/capability/engine/trc1f/workspace/gates-f";
import { AMENDMENT_GATES_ACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import { G_NAME, G_PATHS, G1_RULE, G2_RULE, G3_RULE, G4_RULE, EW4_RULE, REPLICATION_RULE_G, VERDICT_RULE_G, DIRECTORY_MAPPING_G, DISTINCTIONS_G, ENTERPRISE_RULE_G, EVIDENCE_BOUNDARY_G, EXPECTED_PASS_G, FRAME_G, MECHANISM_RULE_G, NEW_GATES_G, PRIOR_RESULTS_G, SHORTFALL_ANALYSIS_G, THRESHOLDS_G } from "../../src/lib/capability/engine/trc1g/protocol-g";

export const G_VIEW_PATH = "src/components/capability/trc1-acvr2g-data.ts";
/** Honest context (owner direction pt155u before the seal; text written after the run, every number below is read from the fixtures). */
export const ASSESSMENT_G: readonly string[] = [
  "Amendment G is the 7th sealed attempt at the carried ACVR-2 verdict: TRC-1 (#112) and Amendments A-F (#113-#118) were all NOT MET. The preregistered joint probability of passing every carried gate was about 0.12, so a single run is weak evidence either way.",
  "The 440-workload REPLICATION block (S1 + S2 + S3 + R1-R3, fixed before the seal) is the stronger statistical evidence; the 88-workload carried verdict stays primary and is never replaced by it.",
  "Most of the saving comes from G1, an engine fix inside the primary arm (memoized residual close, same output values). The comparator is the unchanged development-selected baseline B; whether a baseline could adopt the same memoization was not tested.",
  "Markov-family workloads remain the weak spot: their per-family saving stays near zero or slightly negative.",
  "A3 (break-even volume) is fragile: in earlier runs restart LOAD lumps re-crossed the cumulative curve; it is measured on one sequence and never extrapolated.",
  "NC2 compares medians at N = 88 and was preregistered as roughly a coin flip (expected pass about 0.4); G4 only keeps the frozen prediction when E3 is uncertain and never weakens it.",
];
/** Post-run notes (disclosures), fixed before the page was generated. */
export const NOTES_G: readonly string[] = [
  "Quiet box: the still-running detached full check suites of #115, #116, #117 and #118 (fullsuite.sh process groups 107994, 131606, 171277 and 227863; #114's 64230 had finished) were paused with SIGSTOP during the smoke and the sealed drive and resumed with SIGCONT right after each; exact times are in the PR body.",
  "Base: #118 was merged into main (c3a7ebac) before Amendment G started, and the ancestor check passed; G branches from that merge commit.",
  "The design is informed by recorded data of #113-#118 (analysis in the run notes, written before the code); fresh 3290-3298 seeds sealed before the first run are the test. No gate, threshold or margin was changed after a result.",
  "EW2 is unchanged (24 packets, the code allows variable N but the count is kept for comparability); EW4 adds 48 unseen packets from the final unit journals of #115-#118 as a reported gate, outside the verdict. Policy journals cannot be verified by the plain verifier and are excluded from EW4.",
  "G1's interning pass is timed and charged under keys, like the front-end interning; it is excluded from the prediction actual in the same way.",
  "REPLICATION (R1-R3, 264 workloads in one P6 restart) is extra statistical power fixed before the seal; R3/R4/R6/R9/RNC2 pool 440 workloads and are reported next to the unchanged 88-workload carried verdict, never substituted for it. Learning is charged once.",
  "The enterprise track is a repo Workbench task (acceptance re-verification of committed evidence journals with a simulated growth schedule); it is not a customer or production workload and carries no revenue or customer claim.",
];
const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
type P1 = { readonly policyId: string; readonly policyBody: { tau: number }; readonly tauSelection: { tau: number; argminTau: number }; readonly firstTauSelection: { tau: number }; readonly remeasured: readonly { workload: string; arm: string; reason: string }[]; readonly voiTests: readonly { workload: string; arm: string; reason: string; tauIfLower: number; changes: boolean }[]; readonly ledger: { kind: string; item: string; priced: number }[] };

export function gView(fx: string, p1j: string, prej: string, prior: string) {
  const f = JSON.parse(fx) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationG };
  const p1 = JSON.parse(p1j) as P1;
  const pre = JSON.parse(prej) as { sealedAt: string; smokeDisclosure: string };
  const d = (JSON.parse(prior) as { evaluation: EvaluationF }).evaluation;
  const e = f.evaluation;
  const createItems = p1.ledger.filter((x) => x.kind === "CREATE");
  const group = (pred: (s: string) => boolean) => createItems.filter((x) => pred(x.item)).reduce((s, x) => s + x.priced, 0);
  const rep = e.replication;
  return {
    name: G_NAME, frame: FRAME_G, verdict: e.verdict, carriedVerdict: e.carriedVerdict, gates: e.gates, extraGates: e.extraGatesE, ew4: e.ew4, carriedGateTexts: AMENDMENT_GATES_ACVR2.slice(0, 10), newGateTexts: NEW_GATES_G, distinctions: DISTINCTIONS_G,
    preregistrationHash: f.preregistrationHash, sealCommit: f.seal_commit, p1Commit: f.p1_commit, sealedAt: pre.sealedAt, smokeDisclosure: pre.smokeDisclosure,
    prior: { text: PRIOR_RESULTS_G, verdict118: d.verdict, gates118: d.gates, vsDev118: d.comparisons.vsDev, afterLearning118: d.comparisons.afterLearning, accuracy118: d.accuracyC, enterprise118: { relative: d.enterprise.relative, ci: d.enterprise.ci }, breakEven118: d.breakEven, replicationVerdict118: d.replicationVerdict },
    shortfallAnalysis: SHORTFALL_ANALYSIS_G, mechanisms: MECHANISM_RULE_G, g1Rule: G1_RULE, g2Rule: G2_RULE, g3Rule: G3_RULE, g4Rule: G4_RULE, ew4Rule: EW4_RULE, replicationRule: REPLICATION_RULE_G, verdictRule: VERDICT_RULE_G, expectedPass: EXPECTED_PASS_G, thresholds: THRESHOLDS_G,
    assessment: ASSESSMENT_G,
    closure: e.closure.map((r) => ({ row: r.row, shortfall: r.shortfall, hypothesis: r.hypothesis, change: r.change, metric: r.metric, gate: r.gate, gates: r.gates, status: r.status })),
    replication: rep === null ? null : { verdict: e.replicationVerdict, gates: e.replicationGates, n: rep.n, breakEven: rep.breakEven, comparisons: rep.comparisons, depth: rep.depth, accuracy: rep.accuracy, noise: rep.noise, learning: rep.learning, baseline: rep.baseline },
    p6: e.p6Summary, accuracyE: e.accuracyC, dp1: e.dp1, power: e.power, p5: e.p5Summary,
    g3: { firstTau: p1.firstTauSelection.tau, finalTau: p1.tauSelection.tau, candidates: p1.voiTests.length, flipping: p1.voiTests.filter((t) => t.changes).length, remeasured: p1.remeasured.length },
    g1: e.g1Summary, g4: e.g4Summary,
    enterpriseUnseen: e.enterpriseUnseen.summary === null ? null : { rule: EW4_RULE, gate: e.ew4, packets: e.enterpriseUnseen.summary.packets, C: e.enterpriseUnseen.summary.C, dC: e.enterpriseUnseen.summary.dC, relative: e.enterpriseUnseen.summary.relative, ci: e.enterpriseUnseen.summary.ci, ciAboveZero: e.enterpriseUnseen.summary.ciAboveZero, marginMet: e.enterpriseUnseen.summary.marginMet, identical: e.enterpriseUnseen.summary.identical, tamperOk: e.enterpriseUnseen.tamperOk ?? false, perJournal: e.enterpriseUnseen.perJournal },
    enterprise: { rule: ENTERPRISE_RULE_G, packets: e.enterprise.packets, C: e.enterprise.C, dC: e.enterprise.dC, relative: e.enterprise.relative, ci: e.enterprise.ci, ciAboveZero: e.enterprise.ciAboveZero, marginMet: e.enterprise.marginMet, identical: e.enterprise.identical, reproduced: e.enterprise.reproduced, reuseHits: e.enterprise.reuseHits, fallbacks: e.enterprise.fallbacks, cold: e.enterprise.cold, tamper: e.enterprise.tamper.map((t) => ({ name: t.name, pass: t.pass })), gates: e.enterprise.gates },
    n: e.n, baseline: e.baseline, breakEven: e.breakEven, curve: e.curveSummary, comparisons: e.comparisons, depth: e.depth, accuracy: e.accuracy, decisions: e.decisions,
    learning: { create: e.learning.create, loads: e.learning.loads, byKind: e.learning.byKind, createEntries: createItems.length, parts: { calibration: group((s) => s.startsWith("cost-model")), keyPasses: group((s) => s === "key pass"), firstMeasurement: group((s) => s.includes("(first measurement)")), remeasurement: group((s) => s.includes("G3 value-of-information re-measurement")), selection: group((s) => s.startsWith("selection")), retention: group((s) => s.startsWith("development retention")) } },
    unitLoads: e.unitLoads, deferredChecks: e.deferredChecks, perFamily: e.perFamily,
    policy: { id: p1.policyId, tau: p1.policyBody.tau, argminTau: p1.tauSelection.argminTau, servesEnd: e.policy.servesEnd, relearns: e.policy.relearns, relearnAvoided: e.policy.relearnAvoided, probesPassed: e.policy.probes.filter((p) => p.pass).length, probesTotal: e.policy.probes.length },
    noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, reproduction: { compared: e.reproduction.compared, mismatchCount: e.reproduction.mismatchCount }, correctness: e.correctness,
    originalStyle: e.originalStyle, directoryMapping: DIRECTORY_MAPPING_G, evidenceBoundary: EVIDENCE_BOUNDARY_G, notes: NOTES_G,
  };
}
export const gViewFile = (fx: string, p1: string, pre: string, prior: string) =>
  `/* Generated by scripts/trc1g-post/trc1-acvr2g-view.ts from fixtures/capability/trc1-acvr2g/. Do not edit. */\nexport const G_VIEW = ${JSON.stringify(gView(fx, p1, pre, prior), null, 1)} as const;\n`;
export const gViewInputs = () => [read(G_PATHS.result), read(G_PATHS.p1), read(G_PATHS.prereg), read("fixtures/capability/trc1-acvr2f/result.json")] as const;

if (process.argv[1]?.endsWith("trc1-acvr2g-view.ts")) {
  const [fx, p1, pre, prior] = gViewInputs();
  writeFileSync(join(root, G_VIEW_PATH), gViewFile(fx, p1, pre, prior));
  console.log(`wrote ${G_VIEW_PATH}`);
}
