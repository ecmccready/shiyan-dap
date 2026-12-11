/**
 * Amendment I page data, generated from the committed fixtures (no measurement); check:trc1-acvr2i regenerates and
 * compares it. The common fields are built by #120's own view function (hView, imported unchanged, which builds on
 * #119's gView) from Amendment I's fixtures; #120's result is read from #120's own committed fixture, unchanged.
 * Run: npm run trc1-acvr2i:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EvaluationH } from "../../src/lib/capability/engine/trc1h/workspace/gates-h";
import type { EvaluationI } from "../../src/lib/capability/engine/trc1i/workspace/gates-i";
import { hView } from "../trc1h-post/trc1-acvr2h-view";
import {
  ASSESSMENT_T158U, ATTEMPT_I, DIRECTORY_MAPPING_I, EVIDENCE_BOUNDARY_I, EXPECTED_PASS_I, FRAME_I, I1_RULE, I_NAME, I_PATHS, MECHANISM_RULE_I, PRIOR_RESULTS_I, REPLICATION_RULE_I, SHORTFALL_ANALYSIS_I, THRESHOLDS_I, VERDICT_RULE_I,
} from "../../src/lib/capability/engine/trc1i/protocol-i";

export const I_VIEW_PATH = "src/components/capability/trc1-acvr2i-data.ts";
/** Honest context (owner directions pt159u and t160u before the seal; text written after the run, every number below is read from the fixtures or the run notes). */
export const ASSESSMENT_I: readonly string[] = [
  "Amendment I is the 9th sealed attempt at the carried ACVR-2 verdict: TRC-1 (#112) and Amendments A-H (#113-#120) were all NOT MET, and NC2 itself failed in sealed runs #115, #116, #118, #119 and #120 (#114 had no NC2 gate). It was declared before the seal as an NC2 closure effort only, with P(NC2) about 0.42 and P(every carried gate) about 0.26; the most likely single outcome was NOT MET, and that is the outcome.",
  "Result: NOT MET on NC2 alone again (19 of 20 carried gates MET, as in #119 and #120). It was closer than in #119 or #120: the refined median error is below frozen (0.1345 vs 0.1419 at N = 88) and the paired mean gain is +0.0087, but its 95% CI [-0.0007, 0.0180] is not entirely above zero, so NC2's rule is not met. Row 19 of the closure table is NOT CLOSED. There is no overall MET.",
  "The fresh draw was biased this time (median signed log(actual / frozen) +0.079 on S1 + S2; by process P2a +0.074, P2b +0.232, P4 +0.048), unlike #120 (+0.003). I1 fired on 64 of the 88 carried workloads (56 times with the plain global candidate, 8 with H1's) and on 416 of 440 overall. It did not fire on the 24 P2a workloads, because the evidence gate needs at least 5 recorded gains whose mean exceeds their standard error; that warm-up is the price of the t160u rule (correct only when the measured improvement exceeds its expected error).",
  "Post-run descriptive replay on this run's recorded predictions (exact; no tuning; trc1i-notes/analysis/ipost.py): E3 0.1328 (NC2 rule not met), E3 + G4 0.1334 (not met), H1 0.1424 (not met), I1 as sealed 0.1345 (not met, matches the recorded result); the ungated plain global correction would have met NC2 here (0.1261), a hindsight observation that is not a rule and does not change the sealed result.",
  "The REPLICATION verdict recovered: R3, R4 (+23.0%), R6, R9 and RNC2 MET; RNC2 refined 0.1495 vs frozen 0.1581, paired CI [0.0121, 0.0259] entirely above zero (#120 had lost RNC2). The 440-workload run is supporting evidence only; the carried verdict stays on the 88-workload sequence.",
  "Everything else held on fresh seeds: A4 ΔC +0.003763 (+16.8%), CIs [0.002009, 0.005664] (development-selected) and [0.001978, 0.005585] (strongest) entirely above zero with the 5% margin; A5 +22.5%; A3 break-even 25, sustained; A6 +21.1%; A9 regret 0.42% at τ 0.9; EW2 +28.1%; EW4 +24.3% (48 packets). These carried mechanisms (G1, G2, G3, E1) are #119's / #120's, imported unchanged, so this is a further independent reproduction of their economics, not a new result.",
  "NC2 at N = 88 compares two medians of the same 88 workloads; the refinement is prediction only and never changes a decision or a cost. The frozen predictor was built identically and stays the decision model.",
];
/** Post-run notes (disclosures), fixed before the page was generated. */
export const NOTES_I: readonly string[] = [
  "Base: #120 (cursor/trc-1h-amendment, head 3e1c8416) is OPEN and not merged into main; Amendment I is stacked on it and its PR targets cursor/trc-1h-amendment. #112-#120 stay immutable (pinned byte-identical).",
  "Quiet box: the still-running detached full check suites of #115-#120 (fullsuite.sh process groups 107994, 131606, 171277, 227863, 300287 and 348535) were paused with SIGSTOP during the two smokes (01:50:57-01:51:20 and 01:53:16-01:53:39 PST) and the sealed drive (01:54:59-02:04:00 PST) on 2026-12-11 and resumed with SIGCONT right after each. Foreign load from other processes on the shared machine was still recorded: mean 0.59 foreign cores in P1 (5 rounds above 0.3, maximum 3.66), and 0.11 / 0.12 / 0.34 (maximum 1.66) / 0.12 / 0.22 (maximum 2.23) in P2a / P2b / P4 / P5 / P6; the noise rule passed (mean 0.21, maximum 0.59).",
  "Two smokes before the seal: smoke-1 found that, when I1 keeps the frozen prediction, the recorded refined value was the engine's separately summed value (about 1e-16 relative away from frozen); fixed before the seal by recording the frozen value exactly (commit 6aa830ed), with a TDD check. No rule, threshold or parameter changed.",
  "The design is informed by recorded held-out data of #115-#120 (FINDINGS.md, written before the code); fresh seeds in blocks 3310-3318, sealed before the first run, are the test. No gate, threshold, margin or rule was changed after a result.",
  "EW4 reuses #119's four unit journals of #115-#118 unchanged (as #120 did); they are no longer previously unseen by the enterprise track, so EW4 here is a repeat measurement with a fresh packet schedule.",
  "H1 is used only as one of I1's two candidates; G4 is not applied. #120's H1 summary is therefore 'not applicable' and I1's firing counts are reported instead.",
  "The post-run replay of E3, E3 + G4, H1 and the plain global correction on this run's recorded predictions is descriptive only; it is not a new rule and does not change the sealed result.",
  "The enterprise track is a repo Workbench task (acceptance re-verification of committed evidence journals with a simulated growth schedule); it is not a customer or production workload and carries no revenue or customer claim.",
];
const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const OMIT = new Set(["name", "frame", "assessmentT158u", "prior", "shortfallAnalysis", "mechanisms", "h1Rule", "replicationRule", "verdictRule", "expectedPass", "thresholds", "h1", "assessment", "directoryMapping", "evidenceBoundary", "notes"]);
type BaseI = Omit<ReturnType<typeof hView>, "name" | "frame" | "assessmentT158u" | "prior" | "shortfallAnalysis" | "mechanisms" | "h1Rule" | "replicationRule" | "verdictRule" | "expectedPass" | "thresholds" | "h1" | "assessment" | "directoryMapping" | "evidenceBoundary" | "notes">;

export function iView(fx: string, p1j: string, prej: string, prior119: string, prior120: string) {
  const base = Object.fromEntries(Object.entries(hView(fx, p1j, prej, prior119)).filter(([k]) => !OMIT.has(k))) as BaseI;
  const e = (JSON.parse(fx) as { evaluation: EvaluationI }).evaluation;
  const h = (JSON.parse(prior120) as { evaluation: EvaluationH }).evaluation;
  return {
    name: I_NAME, frame: FRAME_I, assessmentT158u: ASSESSMENT_T158U, attempt: ATTEMPT_I, ...base,
    prior: { text: PRIOR_RESULTS_I, verdict119: "NOT MET" as const, verdict120: h.verdict, gates120: h.gates, vsDev120: h.comparisons.vsDev, afterLearning120: h.comparisons.afterLearning, accuracy120: h.accuracyC, enterprise120: { relative: h.enterprise.relative, ci: h.enterprise.ci }, breakEven120: h.breakEven, replicationVerdict120: h.replicationVerdict, replicationGates120: h.replicationGates, replicationAccuracy120: h.replication?.accuracy ?? null },
    shortfallAnalysis: SHORTFALL_ANALYSIS_I, mechanisms: MECHANISM_RULE_I, i1Rule: I1_RULE, replicationRule: REPLICATION_RULE_I, verdictRule: VERDICT_RULE_I, expectedPass: EXPECTED_PASS_I, thresholds: THRESHOLDS_I,
    i1: e.i1Summary, assessment: ASSESSMENT_I, directoryMapping: DIRECTORY_MAPPING_I, evidenceBoundary: EVIDENCE_BOUNDARY_I, notes: NOTES_I,
  };
}
export const iViewFile = (fx: string, p1: string, pre: string, prior119: string, prior120: string) =>
  `/* Generated by scripts/trc1i-post/trc1-acvr2i-view.ts from fixtures/capability/trc1-acvr2i/. Do not edit. */\nexport const I_VIEW = ${JSON.stringify(iView(fx, p1, pre, prior119, prior120), null, 1)} as const;\n`;
export const iViewInputs = () => [read(I_PATHS.result), read(I_PATHS.p1), read(I_PATHS.prereg), read("fixtures/capability/trc1-acvr2g/result.json"), read("fixtures/capability/trc1-acvr2h/result.json")] as const;

if (process.argv[1]?.endsWith("trc1-acvr2i-view.ts")) {
  const [fx, p1, pre, p119, p120] = iViewInputs();
  writeFileSync(join(root, I_VIEW_PATH), iViewFile(fx, p1, pre, p119, p120));
  console.log(`wrote ${I_VIEW_PATH}`);
}
