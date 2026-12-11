/**
 * Amendment H page data, generated from the committed fixtures (no measurement); check:trc1-acvr2h regenerates and
 * compares it. The common fields are built by #119's own view function (gView, imported unchanged) from Amendment H's
 * fixtures; #119's result is read from #119's own committed fixture, unchanged. Run: npm run trc1-acvr2h:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationG } from "../../src/lib/capability/engine/trc1g/workspace/gates-g";
import type { EvaluationH } from "../../src/lib/capability/engine/trc1h/workspace/gates-h";
import { gView } from "../trc1g-post/trc1-acvr2g-view";
import {
  ASSESSMENT_T158U, DIRECTORY_MAPPING_H, EVIDENCE_BOUNDARY_H, EXPECTED_PASS_H, FRAME_H, H1_RULE, H_NAME, H_PATHS, MECHANISM_RULE_H, PRIOR_RESULTS_H, REPLICATION_RULE_H, SHORTFALL_ANALYSIS_H, THRESHOLDS_H, VERDICT_RULE_H,
} from "../../src/lib/capability/engine/trc1h/protocol-h";

export const H_VIEW_PATH = "src/components/capability/trc1-acvr2h-data.ts";
/** Honest context (owner directions pt157u and t158u before the seal; text written after the run, every number below is read from the fixtures or the run notes). */
export const ASSESSMENT_H: readonly string[] = [
  "Amendment H is the 8th sealed attempt at the carried ACVR-2 verdict: TRC-1 (#112) and Amendments A-G (#113-#119) were all NOT MET. It was declared before the seal as an NC2 closure effort only, with P(NC2) about 0.44 and P(every carried gate) about 0.28; the most likely single outcome was NOT MET, and that is the outcome.",
  "Result: NOT MET on NC2 alone again (19 of 20 carried gates MET, as in #119). H1 did not close NC2: refined 0.1434 vs frozen 0.1353 at N = 88, paired CI [-0.0066, 0.0060]. Row 18 of the closure table is NOT CLOSED.",
  "Why (post-run descriptive analysis, no tuning, trc1h-notes/analysis/hpost.py): the fresh carried sequence had almost no frozen bias (median signed log(actual / frozen) +0.003 on S1 + S2; by process P2a -0.005, P2b +0.055, P4 +0.006). FINDINGS stated before the seal that no causal correction passes NC2 when the carried sequence's frozen bias is that small (#115, +0.02, failed under every rule). The same replay on this run's data: E3 0.1386, E3 + G4 0.1353 (= frozen), H1 0.1434 — none passes NC2 at N = 88.",
  "H1 also lost the REPLICATION gate RNC2 that #119 passed: over 440 workloads refined 0.1531 vs frozen 0.1476 (paired mean gain +0.0062, CI [0.0007, 0.0118] above zero, but the median rule fails). In the post-run replay E3 (0.1431) and E3 + G4 (0.1451) would have passed RNC2 on this run. H1's same-process term overshot inside the long P6 process (264 workloads, process bias +0.072). This is a measured regression of the reported replication verdict and is disclosed, not repaired.",
  "Everything else held on fresh seeds: A4 ΔC +0.003121 (+14.8%), CIs [0.001285, 0.004899] and [0.001315, 0.004902] entirely above zero with the 5% margin; A5 +20.3%; A3 break-even 22, sustained; A6 +21.2%; A9 regret 0.43% at τ 0.9; EW2 +32.0%; EW4 +29.3% (48 packets); R3, R4 (+20.7%), R6 and R9 MET. These carried mechanisms (G1, G2, G3, E1) are #119's, imported unchanged, so this is an independent reproduction of #119's economics, not a new result.",
  "NC2 at N = 88 compares two medians of the same 88 workloads; the refinement is prediction only and never changes a decision or a cost. The frozen predictor was built identically and stays the decision model.",
];
/** Post-run notes (disclosures), fixed before the page was generated. */
export const NOTES_H: readonly string[] = [
  "Base: #119 (cursor/trc-1g-amendment, head df337c5c) is OPEN and not merged into main; Amendment H is stacked on it and its PR targets cursor/trc-1g-amendment. #112-#119 stay immutable (pinned byte-identical).",
  "Quiet box: the still-running detached full check suites of #115-#119 (fullsuite.sh process groups 107994, 131606, 171277, 227863 and 300287) were paused with SIGSTOP during the smoke (01:03:07-01:03:30 PST) and the sealed drive (01:04:39-01:11:11 PST) on 2026-12-11 and resumed with SIGCONT right after each. One P1 development workload still recorded 0.47 foreign cores.",
  "The design is informed by recorded held-out data of #115-#119 (FINDINGS.md, written before the code); fresh 3299-3307 seeds sealed before the first run are the test. No gate, threshold, margin or rule was changed after a result.",
  "EW4 reuses #119's four unit journals of #115-#118 unchanged; after #119 they are no longer previously unseen by the enterprise track, so EW4 here is a repeat measurement on the same packets' source journals with a fresh packet schedule.",
  "G4's acceptance threshold is not applied in Amendment H (H1 replaces it); #119's G4 summary is therefore 'not applicable'.",
  "The post-run replay of E3, E3 + G4 and H1 on this run's recorded predictions (decisions use the frozen model, so the replay is exact) is descriptive only; it is not a new rule and does not change the sealed result.",
  "The enterprise track is a repo Workbench task (acceptance re-verification of committed evidence journals with a simulated growth schedule); it is not a customer or production workload and carries no revenue or customer claim.",
];
const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const OMIT = new Set(["name", "frame", "prior", "shortfallAnalysis", "mechanisms", "g4Rule", "g4", "replicationRule", "verdictRule", "expectedPass", "thresholds", "assessment", "directoryMapping", "evidenceBoundary", "notes"]);

export function hView(fx: string, p1j: string, prej: string, prior119: string) {
  const base = Object.fromEntries(Object.entries(gView(fx, p1j, prej, prior119)).filter(([k]) => !OMIT.has(k))) as Omit<ReturnType<typeof gView>, "name" | "frame" | "prior" | "shortfallAnalysis" | "mechanisms" | "g4Rule" | "g4" | "replicationRule" | "verdictRule" | "expectedPass" | "thresholds" | "assessment" | "directoryMapping" | "evidenceBoundary" | "notes">;
  const e = (JSON.parse(fx) as { evaluation: EvaluationH }).evaluation;
  const d = (JSON.parse(prior119) as { evaluation: EvaluationG }).evaluation;
  return {
    name: H_NAME, frame: FRAME_H, assessmentT158u: ASSESSMENT_T158U, ...base,
    prior: { text: PRIOR_RESULTS_H, verdict119: d.verdict, gates119: d.gates, vsDev119: d.comparisons.vsDev, afterLearning119: d.comparisons.afterLearning, accuracy119: d.accuracyC, enterprise119: { relative: d.enterprise.relative, ci: d.enterprise.ci }, breakEven119: d.breakEven, replicationVerdict119: d.replicationVerdict, replicationGates119: d.replicationGates, replicationAccuracy119: d.replication?.accuracy ?? null, g4Summary119: d.g4Summary },
    shortfallAnalysis: SHORTFALL_ANALYSIS_H, mechanisms: MECHANISM_RULE_H, h1Rule: H1_RULE, replicationRule: REPLICATION_RULE_H, verdictRule: VERDICT_RULE_H, expectedPass: EXPECTED_PASS_H, thresholds: THRESHOLDS_H,
    h1: e.h1Summary, assessment: ASSESSMENT_H, directoryMapping: DIRECTORY_MAPPING_H, evidenceBoundary: EVIDENCE_BOUNDARY_H, notes: NOTES_H,
  };
}
export const hViewFile = (fx: string, p1: string, pre: string, prior: string) =>
  `/* Generated by scripts/trc1h-post/trc1-acvr2h-view.ts from fixtures/capability/trc1-acvr2h/. Do not edit. */\nexport const H_VIEW = ${JSON.stringify(hView(fx, p1, pre, prior), null, 1)} as const;\n`;
export const hViewInputs = () => [read(H_PATHS.result), read(H_PATHS.p1), read(H_PATHS.prereg), read("fixtures/capability/trc1-acvr2g/result.json")] as const;

if (process.argv[1]?.endsWith("trc1-acvr2h-view.ts")) {
  const [fx, p1, pre, prior] = hViewInputs();
  writeFileSync(join(root, H_VIEW_PATH), hViewFile(fx, p1, pre, prior));
  console.log(`wrote ${H_VIEW_PATH}`);
}
