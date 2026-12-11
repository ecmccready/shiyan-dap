/**
 * ACV-1 gate — evaluates the 20 pre-registered checks from recorded evidence. Pure: it reads the drive result, the
 * independent verification, the boundary audit, the history audit and the static verification, and returns one
 * status per check. ACV-1 is MET only when all 20 checks pass; 19 of 20 is NOT MET.
 */
import type { ObjectiveRun } from "./agents";
import type { CostCategory } from "./ledger";
import type { LoadReport } from "./memory";
import type { EvaluatorLeaf } from "./pathway";
import { ACV1_CHECKS, THRESHOLDS } from "./acv1-protocol";
import type { SequencePlan } from "./fixtures";
import type { EconomicAssessment } from "./decision-engine";
import { FAMILIES, type FamilyId } from "./workloads";

export type DriveObjective = {
  readonly index: number;
  readonly phase: 1 | 2;
  readonly objectiveId: string;
  readonly raw: unknown;
  readonly run: ObjectiveRun;
  readonly outerMs: number;
  readonly unattributedMs: number;
  readonly sessionChargesMs: number;
  readonly ledgerTotalMs: number;
  readonly ledger: Record<CostCategory, number>;
  readonly evaluator: readonly EvaluatorLeaf[];
  readonly currentApproachMs: number;
  readonly tamperedContractRejected: boolean | null;
  readonly poison: { readonly context: string; readonly arm: string } | null;
};

export type PhaseRecord = {
  readonly phase: 1 | 2;
  readonly pid: number;
  readonly memoryLoad: LoadReport | null;
  readonly loadedFileSha256: string | null;
  readonly loadedEntryHashes: readonly string[];
  readonly memoryChainOkAtEnd: boolean;
  readonly memoryEntriesAtEnd: number;
  readonly writtenFileSha256: string;
  readonly writtenEntryHashes: readonly string[];
  readonly warmupMs: number;
  readonly evaluatorMs: number;
  readonly startedAtIso: string;
  readonly finishedAtIso: string;
};

export type TamperRecord = { readonly alteredLines: readonly number[]; readonly appendedSchemaMismatch: number; readonly appendedUnparseable: number; readonly inputFileSha256: string; readonly alteredOriginalHashes: readonly string[] };

export type DriveResult = {
  readonly kind: "acv1-drive";
  readonly mode: "heldout" | "smoke" | "dev";
  readonly preregSha256: string;
  readonly plan: SequencePlan;
  readonly sequenceSha256: string;
  readonly phases: readonly PhaseRecord[];
  readonly tamper: TamperRecord;
  readonly objectives: readonly DriveObjective[];
  readonly economics: EconomicAssessment;
  readonly environment: Readonly<Record<string, string>>;
};

export type VerificationResult = { readonly checked: number; readonly mismatches: number; readonly details: readonly string[]; readonly filesChecked: number; readonly outputsReexecuted: number; readonly vsResimulated: number; readonly vsDeterministic: boolean; readonly currentApproachEqual: boolean; readonly pid: number };
export type AuditResult = { readonly requiredLabels: Readonly<Record<string, boolean>>; readonly forbiddenHits: readonly string[]; readonly fabricatedTimings: number; readonly unsupportedClaims: readonly string[]; readonly filesScanned: number };
export type HistoryResult = { readonly protectedTouched: readonly string[]; readonly trc1iVerdict: string; readonly trc1iCarried: string; readonly trc1iNc2: string; readonly protocolClarificationHashOk: boolean; readonly trc1OriginalVerdict: string; readonly baseCommit: string };
export type StaticResult = { readonly tscErrors: number; readonly eslintErrors: number; readonly eslintFiles: number; readonly nextBuildExit: number; readonly unitPassed: number; readonly unitFailed: number; readonly treeCommit: string } | null;

export type CheckResult = { readonly id: string; readonly group: string; readonly title: string; readonly rule: string; readonly status: "PASS" | "FAIL" | "PENDING"; readonly metric: string };
export type GateResult = { readonly checks: readonly CheckResult[]; readonly passed: number; readonly failed: number; readonly pending: number; readonly verdict: "MET" | "NOT MET" | "PENDING" };

const HOPS = ["A:intake", "A:issue Workspace A contract", "A:plan", "D:characterize", "D:prepare hardware experiments", "C:select strategies", "B:execute and verify", "A:report to Workspace A"];

function f(x: number, d = 4): string {
  return Number.isFinite(x) ? x.toFixed(d) : String(x);
}

/** True for an objective carrying a pre-registered fault (poisoned reuse entry or executor crash). */
export function hasInjectedFault(o: DriveObjective, plan: SequencePlan): boolean {
  return o.index in plan.poison || plan.crash.includes(o.index);
}

export function regretByFamily(objs: readonly DriveObjective[]): Record<string, { leaves: number; regret: number }> {
  const acc: Record<string, { leaves: number; chosen: number; best: number }> = {};
  for (const o of objs) for (const e of o.evaluator) {
    const x = o.run.executions.find((ex) => ex.leafId === e.leafId);
    if (!x) continue;
    const a = acc[x.family] ?? { leaves: 0, chosen: 0, best: 0 };
    a.leaves += 1;
    a.chosen += e.armMedianMs[x.deliveredArm] ?? e.baselineMs;
    a.best += e.armMedianMs[e.oracleArm];
    acc[x.family] = a;
  }
  const out: Record<string, { leaves: number; regret: number }> = {};
  for (const [k, v] of Object.entries(acc)) out[k] = { leaves: v.leaves, regret: (v.chosen - v.best) / v.best };
  return out;
}

export function predictionAccuracy(objs: readonly DriveObjective[]): { n: number; fired: number; frozenMeanAbsLog: number; refinedMeanAbsLog: number; nonFiringExact: boolean; frozenMedianAbsLog: number; refinedMedianAbsLog: number } {
  const fr: number[] = [], rf: number[] = [];
  let fired = 0, exact = true;
  for (const o of objs) for (const x of o.run.executions) {
    const d = x.decision;
    if (d.frozenPredictionMs === null || d.refinedPredictionMs === null || x.deliveredArm !== d.chosenArm || x.fallback) continue;
    fr.push(Math.abs(Math.log(x.deliveredMs / d.frozenPredictionMs)));
    rf.push(Math.abs(Math.log(x.deliveredMs / d.refinedPredictionMs)));
    if (d.refinementFired) fired += 1; else if (d.refinedPredictionMs !== d.frozenPredictionMs) exact = false;
  }
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  const med = (a: number[]) => { const s = [...a].sort((p, q) => p - q); const n = s.length; return n === 0 ? Number.NaN : n % 2 ? s[(n - 1) >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  return { n: fr.length, fired, frozenMeanAbsLog: mean(fr), refinedMeanAbsLog: mean(rf), nonFiringExact: exact, frozenMedianAbsLog: med(fr), refinedMedianAbsLog: med(rf) };
}

export function evaluateAcv1(drive: DriveResult, verification: VerificationResult | null, audit: AuditResult | null, history: HistoryResult | null, stat: StaticResult): GateResult {
  const T = THRESHOLDS;
  const objs = drive.objectives;
  const accepted = objs.filter((o) => o.run.accepted);
  const plan = drive.plan;
  const res = new Map<string, { ok: boolean | null; metric: string }>();
  const allExec = accepted.flatMap((o) => o.run.executions);

  // O1
  const ids = new Set<string>();
  let hopOk = true;
  for (const o of accepted) {
    const seq = o.run.trace.map((h) => `${h.agent}:${h.action}`);
    if (seq.join("|") !== HOPS.join("|")) hopOk = false;
    o.run.trace.forEach((h, i) => { if (!/^[0-9a-f]{16}$/.test(h.traceId) || (i === 0 ? h.parentTraceId !== null : h.parentTraceId !== o.run.trace[i - 1].traceId)) hopOk = false; ids.add(h.traceId); });
  }
  const hopCount = accepted.reduce((s, o) => s + o.run.trace.length, 0);
  res.set("ACV1-O1", { ok: accepted.length >= T.minAccepted && hopOk && ids.size === hopCount, metric: `${accepted.length} accepted objectives, ${hopCount} hops, ${ids.size} unique trace IDs, hop order ${hopOk ? "exact" : "BROKEN"}` });
  // O2
  const rt = accepted.filter((o) => o.run.contractRoundTrip && o.run.resultAcceptedAtWorkspaceA && o.tamperedContractRejected === true).length;
  res.set("ACV1-O2", { ok: accepted.length > 0 && rt === accepted.length, metric: `${rt}/${accepted.length} lossless round trips with result verified at Workspace A and one-byte tamper rejected` });
  // O3
  const props = accepted.flatMap((o) => o.run.proposals);
  const blocked = props.filter((p) => !p.gate.allowed && !p.agentForgedAttempt.allowed).length;
  res.set("ACV1-O3", { ok: props.length === 3 * accepted.length && blocked === props.length, metric: `${blocked}/${props.length} governed proposals blocked without human sign-off and against agent-authored approval; 0 authorized` });
  // O4
  const invalidIdx = Object.keys(plan.invalid).map(Number);
  const invOk = invalidIdx.every((i) => { const o = objs[i]; return !o.run.accepted && o.run.executions.length === 0 && o.run.errors.some((e) => e.kind === "invalid-objective"); });
  const crashOk = plan.crash.every((i) => { const o = objs[i]; return o.run.errors.some((e) => e.kind === "executor-crash") && o.run.executions.length > 0 && o.run.executions.every((x) => x.verified) && o.run.executions[0].deliveredArm === FAMILIES[o.run.executions[0].family].baselineArm; });
  const targetIdx = Object.keys(plan.targets).map(Number);
  const tgtOk = targetIdx.every((i) => objs[i].run.errors.some((e) => e.kind === "target-unavailable") && objs[i].run.executions.every((x) => x.substrateExecuted === "cpu" && x.verified));
  const chainOk = drive.phases.every((p) => p.memoryChainOkAtEnd);
  const allVerified = allExec.every((x) => x.verified);
  res.set("ACV1-O4", { ok: invOk && crashOk && tgtOk && chainOk && allVerified, metric: `invalid rejected ${invOk ? invalidIdx.length : "NO"}/${invalidIdx.length}; crashes recovered ${crashOk ? plan.crash.length : "NO"}/${plan.crash.length}; unavailable targets fell back ${tgtOk ? targetIdx.length : "NO"}/${targetIdx.length}; memory chain ${chainOk ? "intact" : "BROKEN"} in both processes; ${allExec.filter((x) => x.verified).length}/${allExec.length} delivered outputs verified` });
  // D1
  const repeatOk = accepted.every((o) => o.evaluator.every((e) => { const x = o.run.executions.find((ex) => ex.leafId === e.leafId); return !!x && e.repeatHashes.length > 0 && e.repeatHashes.every((h) => h === x.deliveredHash); }));
  const d1 = repeatOk && verification !== null && verification.mismatches === 0 && verification.currentApproachEqual && verification.outputsReexecuted === allExec.length;
  res.set("ACV1-D1", { ok: verification === null ? null : d1, metric: `${allExec.length} delivered outputs; evaluator repeats bit-exact: ${repeatOk}; independent re-execution: ${verification ? `${verification.outputsReexecuted} re-executed, equal to current approach: ${verification.currentApproachEqual}` : "pending"}` });
  // D2
  const vs = accepted.flatMap((o) => o.run.experiments).filter((e) => e.substrate === "virtual-silicon" && e.executed);
  const vsOk = vs.length >= T.minVsExperiments && vs.every((e) => e.simulationBitExactVsCpu === true && e.evidenceClass === "SOFTWARE_SIMULATION_RESEARCH" && /software simulation/i.test(e.boundary));
  res.set("ACV1-D2", { ok: verification === null ? null : vsOk && verification.vsDeterministic && verification.vsResimulated === vs.length, metric: `${vs.length} Virtual Silicon simulations, bit-exact vs CPU: ${vs.every((e) => e.simulationBitExactVsCpu === true)}, re-simulated deterministic: ${verification ? `${verification.vsResimulated}/${vs.length} ${verification.vsDeterministic}` : "pending"}, tagged SOFTWARE_SIMULATION_RESEARCH` });
  // D3
  const expectCode: Record<string, string> = { gpu: "NOT_AVAILABLE", tpu: "NOT_AVAILABLE", "4d-scp": "STUB_ONLY", "physical-chip": "NOT_ESTABLISHED" };
  const d3Rows = targetIdx.map((i) => { const t = plan.targets[i]; const r = objs[i].run.refusals; return { t, ok: r.length > 0 && r.every((x) => x.substrate === t && x.code === expectCode[t] && x.timingMs === null) && objs[i].run.executions.every((x) => x.substrateExecuted === "cpu" && x.verified) }; });
  const fabricated = objs.flatMap((o) => o.run.refusals).filter((r) => r.timingMs !== null).length + objs.flatMap((o) => o.run.experiments).filter((e) => e.substrate !== "virtual-silicon" && e.executed).length;
  res.set("ACV1-D3", { ok: d3Rows.length === 4 && new Set(d3Rows.map((r) => r.t)).size === 4 && d3Rows.every((r) => r.ok) && fabricated === 0, metric: `${d3Rows.map((r) => `${r.t} ${expectCode[r.t]} ${r.ok ? "ok" : "FAIL"}`).join("; ")}; fabricated timings or executions: ${fabricated}` });
  // D4
  const comps = accepted.filter((o) => o.run.plan?.composite);
  const depth2 = comps.filter((o) => (o.run.plan?.maxDepth ?? 0) >= 2).length;
  const unseen = allExec.filter((x) => FAMILIES[x.family].transferSource !== null);
  const transferDecisions = unseen.filter((x) => x.decision.mode === "transfer-explore");
  const transferFamilies = new Set(transferDecisions.map((x) => x.family)).size;
  const d4 = comps.length >= T.minComposite && depth2 >= T.minDepth2 && comps.every((o) => o.run.executions.every((x) => x.verified)) && unseen.length >= T.minTransferLeaves && transferFamilies >= T.minTransferFamilies && unseen.every((x) => x.verified);
  res.set("ACV1-D4", { ok: d4, metric: `${comps.length} composite objectives (${depth2} depth 2), ${unseen.length} unseen-family leaves, ${transferDecisions.length} transfer decisions over ${transferFamilies} families, all verified: ${comps.every((o) => o.run.executions.every((x) => x.verified)) && unseen.every((x) => x.verified)}` });
  // M1
  const p1 = drive.phases.find((p) => p.phase === 1), p2 = drive.phases.find((p) => p.phase === 2);
  let m1 = false, m1m = "phases missing";
  if (p1 && p2 && p2.memoryLoad) {
    const tampered = new Set(drive.tamper.alteredLines);
    const expected = p1.writtenEntryHashes.filter((_h: string, i: number) => !tampered.has(i));
    const same = expected.length === p2.loadedEntryHashes.length && expected.every((h, i) => h === p2.loadedEntryHashes[i]);
    const phase1Contexts = new Set(objs.filter((o) => o.phase === 1).flatMap((o) => o.run.executions.map((x) => x.decision.context)));
    const reuse = objs.filter((o) => o.phase === 2).flatMap((o) => o.run.executions).filter((x) => (x.decision.mode === "exploit" || x.decision.mode === "exploit-remeasure") && phase1Contexts.has(x.decision.context) && x.verified && x.probeChecks.length > 0);
    m1 = p1.pid !== p2.pid && same && p2.memoryChainOkAtEnd && reuse.length > 0;
    m1m = `pid ${p1.pid} → ${p2.pid}; ${p2.loadedEntryHashes.length} entries reloaded with hashes identical to process 1: ${same}; ${reuse.length} verified reuse decisions in process 2 on contexts learned in process 1 (re-probed)`;
  }
  res.set("ACV1-M1", { ok: m1, metric: m1m });
  // M2
  const poisonIdx = Object.keys(plan.poison).map(Number);
  const m2Rows = poisonIdx.map((i) => {
    const o = objs[i];
    const x = o.run.executions[0];
    const p = o.poison;
    const e = o.evaluator.find((ev) => ev.leafId === x?.leafId);
    const later = objs.slice(i + 1).flatMap((q) => q.run.executions).filter((y) => p && y.decision.context === p.context && y.decision.chosenArm === p.arm).length;
    return !!x && !!p && x.decision.chosenArm === p.arm && x.fallback !== null && x.invalidated.includes(p.arm) && x.verified && x.deliveredArm === FAMILIES[x.family].baselineArm && !!e && e.repeatHashes.every((h) => h === x.deliveredHash) && later === 0;
  });
  res.set("ACV1-M2", { ok: poisonIdx.length === 3 && m2Rows.every(Boolean), metric: `${m2Rows.filter(Boolean).length}/${poisonIdx.length} poisoned reuse entries selected, rejected by the correctness gate, fallen back to the verified baseline, invalidated and never selected again` });
  // M3
  const pa = predictionAccuracy(accepted);
  res.set("ACV1-M3", { ok: pa.n >= T.minPredictions && pa.refinedMeanAbsLog <= pa.frozenMeanAbsLog && pa.nonFiringExact, metric: `${pa.n} predictions, refinement fired ${pa.fired}; mean |log error| refined ${f(pa.refinedMeanAbsLog)} vs frozen ${f(pa.frozenMeanAbsLog)} (median ${f(pa.refinedMedianAbsLog)} vs ${f(pa.frozenMedianAbsLog)}); non-firing exact: ${pa.nonFiringExact}` });
  // M4
  const ref = p2?.memoryLoad?.refused ?? [];
  const reasons = ref.map((r) => r.reason).sort().join(",");
  const expectReasons = ["content-hash-mismatch", "content-hash-mismatch", "schema-mismatch", "unparseable"].sort().join(",");
  const leaked = p2 ? drive.tamper.alteredOriginalHashes.filter((h) => p2.loadedEntryHashes.includes(h)).length : -1;
  res.set("ACV1-M4", { ok: ref.length === 4 && reasons === expectReasons && leaked === 0, metric: `${ref.length} refused (${ref.map((r) => `line ${r.line} ${r.reason}`).join("; ")}); tampered content loaded: ${leaked}` });
  // E1
  let e1 = true;
  const cats: Record<string, number> = {};
  for (const o of objs) {
    const sum = Object.values(o.ledger).reduce((s, v) => s + v, 0);
    if (Math.abs(sum - o.ledgerTotalMs) > T.ledgerTolerance || Math.abs(o.ledgerTotalMs - (o.outerMs + o.sessionChargesMs)) > T.ledgerTolerance || o.unattributedMs < 0) e1 = false;
    for (const [k, v] of Object.entries(o.ledger)) cats[k] = (cats[k] ?? 0) + v;
  }
  const engineSum = objs.reduce((s, o) => s + o.ledgerTotalMs, 0);
  const allCats = ["LEARNING", "PLANNING_COORDINATION", "EXECUTION", "VERIFICATION", "MEMORY"].every((k) => (cats[k] ?? 0) > 0);
  e1 = e1 && allCats && Math.abs(engineSum - drive.economics.engineTotalMs) <= T.ledgerTolerance * objs.length;
  res.set("ACV1-E1", { ok: e1, metric: `ledger ${f(engineSum, 3)} ms = Σ outer + session charges for all ${objs.length} objectives; LEARNING ${f(cats.LEARNING ?? 0, 3)}, PLANNING_COORDINATION ${f(cats.PLANNING_COORDINATION ?? 0, 3)}, EXECUTION ${f(cats.EXECUTION ?? 0, 3)}, VERIFICATION ${f(cats.VERIFICATION ?? 0, 3)}, MEMORY ${f(cats.MEMORY ?? 0, 3)} ms; uncharged 0` });
  // E2
  const ec = drive.economics;
  res.set("ACV1-E2", { ok: ec.relativeGain >= T.commercialMargin && ec.meanDeltaCi.lo > 0, metric: `current ${f(ec.baselineTotalMs, 3)} ms vs engine ${f(ec.engineTotalMs, 3)} ms, ΔC ${f(ec.deltaMs, 3)} ms (${(ec.relativeGain * 100).toFixed(1)}%); mean saving per objective ${f(ec.meanDeltaCi.mean, 3)} ms, 95% CI [${f(ec.meanDeltaCi.lo, 3)}, ${f(ec.meanDeltaCi.hi, 3)}]; relative CI [${(ec.relativeCi.lo * 100).toFixed(1)}%, ${(ec.relativeCi.hi * 100).toFixed(1)}%]` });
  // E3
  res.set("ACV1-E3", { ok: ec.breakEvenIndex !== null && ec.breakEvenIndex <= objs.length, metric: ec.breakEvenIndex === null ? "no sustained break-even" : `break-even at objective ${ec.breakEvenIndex} of ${objs.length}, sustained to the end` });
  // E4
  const rg = regretByFamily(accepted.filter((o) => !hasInjectedFault(o, plan)));
  const rows = Object.entries(rg).filter(([, v]) => v.leaves >= T.regretMinLeavesPerFamily);
  const worst = Math.max(...rows.map(([, v]) => v.regret));
  const faulted = regretByFamily(accepted.filter((o) => hasInjectedFault(o, plan)));
  res.set("ACV1-E4", { ok: rows.length > 0 && worst < T.regretBound, metric: `worst-case family regret ${(worst * 100).toFixed(2)}% (${rows.map(([k, v]) => `${k} ${(v.regret * 100).toFixed(2)}% over ${v.leaves}`).join("; ")}); fault-injected leaves reported separately: ${Object.entries(faulted).map(([k, v]) => `${k} ${(v.regret * 100).toFixed(1)}% over ${v.leaves}`).join("; ") || "none"}` });
  // H1
  res.set("ACV1-H1", { ok: verification === null ? null : verification.mismatches === 0 && verification.filesChecked >= objs.length, metric: verification ? `${verification.filesChecked} bundle files hashed, ${verification.checked} independent checks, ${verification.mismatches} mismatches (verifier pid ${verification.pid})` : "pending" });
  // H2
  res.set("ACV1-H2", { ok: audit === null ? null : Object.values(audit.requiredLabels).every(Boolean) && audit.forbiddenHits.length === 0 && audit.fabricatedTimings === 0 && audit.unsupportedClaims.length === 0, metric: audit ? `${audit.filesScanned} files scanned; labels ${Object.entries(audit.requiredLabels).map(([k, v]) => `${k}:${v ? "yes" : "NO"}`).join(", ")}; forbidden ${audit.forbiddenHits.length}; unsupported hardware claims ${audit.unsupportedClaims.length}; fabricated timings ${audit.fabricatedTimings}` : "pending" });
  // H3
  res.set("ACV1-H3", { ok: history === null ? null : history.protectedTouched.length === 0 && history.trc1iVerdict === "NOT MET" && history.trc1iCarried === "19 of 20" && history.trc1iNc2 === "NOT MET" && history.protocolClarificationHashOk && history.trc1OriginalVerdict === "NOT MET", metric: history ? `protected files changed since ${history.baseCommit.slice(0, 8)}: ${history.protectedTouched.length}; #121 carried verdict ${history.trc1iVerdict} (${history.trc1iCarried}, NC2 ${history.trc1iNc2}); protocol clarification hash recomputes: ${history.protocolClarificationHashOk}; TRC-1 original ${history.trc1OriginalVerdict}` : "pending" });
  // H4
  res.set("ACV1-H4", { ok: stat === null ? null : stat.tscErrors === 0 && stat.eslintErrors === 0 && stat.nextBuildExit === 0 && stat.unitFailed === 0 && stat.unitPassed > 0, metric: stat ? `tsc ${stat.tscErrors} errors; eslint ${stat.eslintErrors} errors over ${stat.eslintFiles} files; next build exit ${stat.nextBuildExit}; unit tests ${stat.unitPassed}/${stat.unitPassed + stat.unitFailed} (tree ${stat.treeCommit.slice(0, 8)})` : "pending (run on the final tree)" });

  const checks: CheckResult[] = ACV1_CHECKS.map((c) => { const r = res.get(c.id); const status = !r || r.ok === null ? "PENDING" : r.ok ? "PASS" : "FAIL"; return { ...c, status, metric: r?.metric ?? "not evaluated" }; });
  const passed = checks.filter((c) => c.status === "PASS").length, failed = checks.filter((c) => c.status === "FAIL").length, pending = checks.filter((c) => c.status === "PENDING").length;
  return { checks, passed, failed, pending, verdict: failed > 0 ? "NOT MET" : pending > 0 ? "PENDING" : passed === 20 ? "MET" : "NOT MET" };
}

export function familyIds(): FamilyId[] {
  return Object.keys(FAMILIES) as FamilyId[];
}
