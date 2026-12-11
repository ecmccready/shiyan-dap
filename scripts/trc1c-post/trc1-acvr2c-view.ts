/**
 * Amendment C page data, generated from the committed fixtures (no measurement); check:trc1-acvr2c regenerates and
 * compares it. #114's result is read from #114's own committed fixture, unchanged. Run: npm run trc1-acvr2c:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationC } from "../../src/lib/capability/engine/trc1c/workspace/gates-c";
import type { EvaluationB } from "../../src/lib/capability/engine/trc1b/workspace/gates-b";
import { AMENDMENT_GATES_ACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import { C_NAME, C_PATHS, DIRECTORY_MAPPING_C, DISTINCTIONS_C, ENTERPRISE_RULE_C, EVIDENCE_BOUNDARY_C, FRAME_C, MECHANISM_RULE_C, NEW_GATES_C, PRIOR_RESULTS_C, SHORTFALL_ANALYSIS_C, THRESHOLDS_C, C3_RULE } from "../../src/lib/capability/engine/trc1c/protocol-c";

export const C_VIEW_PATH = "src/components/capability/trc1-acvr2c-data.ts";
/** Post-run notes (disclosures), fixed before the page was generated. */
export const NOTES_C: readonly string[] = [
  "Quiet box: #114's detached full check suite (fullsuite.sh, pid 64230 and descendants) was paused with SIGSTOP at 19:12:16 PST before the smoke and resumed with SIGCONT right after the sealed drive; see the PR body for exact times.",
  "The design is informed by #114's recorded held-out data (FINDINGS in the run notes); fresh 3260-3265 seeds sealed before the first run are the test.",
  "The enterprise track is a repo Workbench task (acceptance re-verification of committed evidence journals with a simulated growth schedule); it is not a customer or production workload and carries no revenue or customer claim.",
];
const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
type P1 = { readonly policyId: string; readonly policyBody: { tau: number }; readonly tauSelection: { tau: number; argminTau: number }; readonly ledger: { kind: string; item: string; priced: number }[] };

export function cView(fx: string, p1j: string, prej: string, prior: string) {
  const f = JSON.parse(fx) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationC };
  const p1 = JSON.parse(p1j) as P1;
  const pre = JSON.parse(prej) as { sealedAt: string; smokeDisclosure: string };
  const b = (JSON.parse(prior) as { evaluation: EvaluationB }).evaluation;
  const e = f.evaluation;
  const createItems = p1.ledger.filter((x) => x.kind === "CREATE");
  const group = (pred: (s: string) => boolean) => createItems.filter((x) => pred(x.item)).reduce((s, x) => s + x.priced, 0);
  return {
    name: C_NAME, frame: FRAME_C, verdict: e.verdict, carriedVerdict: e.carriedVerdict, gates: e.gates, carriedGateTexts: AMENDMENT_GATES_ACVR2.slice(0, 10), newGateTexts: NEW_GATES_C, distinctions: DISTINCTIONS_C,
    preregistrationHash: f.preregistrationHash, sealCommit: f.seal_commit, p1Commit: f.p1_commit, sealedAt: pre.sealedAt, smokeDisclosure: pre.smokeDisclosure,
    prior: { text: PRIOR_RESULTS_C, verdict114: b.verdict, gates114: b.gates, unseen114: b.comparisons.unseen, vsStrongest114: b.comparisons.vsStrongest, breakEven114: b.breakEven, accuracy114: b.accuracy },
    shortfallAnalysis: SHORTFALL_ANALYSIS_C, mechanisms: MECHANISM_RULE_C, refinementRule: C3_RULE, thresholds: THRESHOLDS_C,
    closure: e.closure.map((c) => ({ row: c.row, shortfall: c.shortfall, hypothesis: c.hypothesis, change: c.change, metric: c.metric, gate: c.gate, gates: c.gates, status: c.status })),
    accuracyC: e.accuracyC,
    enterprise: { rule: ENTERPRISE_RULE_C, packets: e.enterprise.packets, C: e.enterprise.C, dC: e.enterprise.dC, relative: e.enterprise.relative, ci: e.enterprise.ci, ciAboveZero: e.enterprise.ciAboveZero, marginMet: e.enterprise.marginMet, identical: e.enterprise.identical, reproduced: e.enterprise.reproduced, reuseHits: e.enterprise.reuseHits, fallbacks: e.enterprise.fallbacks, cold: e.enterprise.cold, tamper: e.enterprise.tamper.map((t) => ({ name: t.name, pass: t.pass })), gates: e.enterprise.gates },
    n: e.n, baseline: e.baseline, breakEven: e.breakEven, curve: e.curveSummary, comparisons: e.comparisons, depth: e.depth, accuracy: e.accuracy, decisions: e.decisions,
    learning: { create: e.learning.create, loads: e.learning.loads, byKind: e.learning.byKind, createEntries: createItems.length, parts: { calibration: group((s) => s.startsWith("cost-model")), keyPasses: group((s) => s === "key pass"), inducedSweep: group((s) => s.startsWith("induced sweep")), selection: group((s) => s.startsWith("selection")), retention: group((s) => s.startsWith("development retention")) } },
    unitLoads: e.unitLoads, deferredChecks: e.deferredChecks, perFamily: e.perFamily,
    policy: { id: p1.policyId, tau: p1.policyBody.tau, argminTau: p1.tauSelection.argminTau, servesEnd: e.policy.servesEnd, relearns: e.policy.relearns, relearnAvoided: e.policy.relearnAvoided, probesPassed: e.policy.probes.filter((p) => p.pass).length, probesTotal: e.policy.probes.length },
    noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, reproduction: { compared: e.reproduction.compared, mismatchCount: e.reproduction.mismatchCount }, correctness: e.correctness,
    originalStyle: e.originalStyle, directoryMapping: DIRECTORY_MAPPING_C, evidenceBoundary: EVIDENCE_BOUNDARY_C, notes: NOTES_C,
  };
}
export const cViewFile = (fx: string, p1: string, pre: string, prior: string) =>
  `/* Generated by scripts/trc1c-post/trc1-acvr2c-view.ts from fixtures/capability/trc1-acvr2c/. Do not edit. */\nexport const C_VIEW = ${JSON.stringify(cView(fx, p1, pre, prior), null, 1)} as const;\n`;
export const cViewInputs = () => [read(C_PATHS.result), read(C_PATHS.p1), read(C_PATHS.prereg), read("fixtures/capability/trc1-acvr2b/result.json")] as const;

if (process.argv[1]?.endsWith("trc1-acvr2c-view.ts")) {
  const [fx, p1, pre, prior] = cViewInputs();
  writeFileSync(join(root, C_VIEW_PATH), cViewFile(fx, p1, pre, prior));
  console.log(`wrote ${C_VIEW_PATH}`);
}
