/**
 * ACV-2.1 — evaluation of the 24 acceptance checks from stored evidence (drive record, independent verifier, independent
 * rerun, boundary/history audit and the static verification of the final tree). Pure: it reads results and changes none.
 * MET only when all 24 checks PASS; P4 stays PENDING until the static verification exists.
 */
import { assessEconomics, type EconomicAssessment } from "../aethel-v1/decision-engine";
import { bootstrapMean } from "../aethel-v1/stats";
import type { LoadReport } from "../acv2/memory";
import type { CostCategory } from "../acv2/ledger";
import type { SequencePlan } from "./fixtures";
import { ACV21_CHECKS, BOOTSTRAP_SEED, THRESHOLDS } from "./protocol";
import { SOLVE_TOL } from "../acv2/families";
import type { LeafExecution } from "./engine";
import type { ObjectiveRun } from "./workspace";

export type EvaluatorLeaf = {
  readonly leafId: string;
  readonly family: string;
  readonly referenceArm: string;
  /** Raw repeat timings per strategy (ms); iterative strategies that do not converge include the reference fallback. */
  readonly armRepeatsMs: Readonly<Record<string, readonly number[]>>;
  readonly armMs: Readonly<Record<string, number>>;
  readonly referenceMs: number;
  readonly oracleArm: string;
  readonly referenceHash: string;
  readonly deliveredCorrect: boolean;
  readonly certificateRecheck: boolean;
  readonly repeatHashes: readonly string[];
  readonly fullIteration: { readonly fullMs: number; readonly earlyMs: number; readonly iterations: number; readonly budget: number; readonly residual: number; readonly agrees: boolean } | null;
};
export type DriveObjective = {
  readonly index: number;
  readonly phase: 1 | 2;
  readonly objectiveId: string;
  readonly raw: unknown;
  readonly run: ObjectiveRun;
  readonly outerMs: number;
  readonly unattributedMs: number;
  /** Session work charged to this objective outside its outer timer (memory load before the first, persist after the last). */
  readonly sessionChargesMs: number;
  readonly ledgerTotalMs: number;
  readonly ledger: Record<CostCategory, number>;
  readonly evaluator: readonly EvaluatorLeaf[];
  readonly baselineMs: number;
  readonly tamperedContractRejected: boolean | null;
  readonly poison: { readonly context: string; readonly arm: string } | null;
  readonly decoy: boolean;
  readonly rerun: boolean;
};
export type PhaseRecord = {
  readonly phase: 1 | 2;
  readonly pid: number;
  readonly memoryLoad: LoadReport | null;
  readonly loadedFileSha256: string | null;
  readonly writtenFileSha256: string;
  readonly writtenEntryHashes: readonly string[];
  readonly memoryChainOkAtEnd: boolean;
  readonly memoryEntriesAtEnd: number;
  readonly recommendationsAtEnd: Readonly<Record<string, string | null>>;
  readonly sessionRowsMs: number;
  readonly warmupMs: number;
  readonly evaluatorMs: number;
  readonly startedAtIso: string;
  readonly finishedAtIso: string;
};
export type TamperRecord = { readonly alteredLines: readonly number[]; readonly appendedSchemaMismatch: number; readonly appendedUnparseable: number; readonly inputFileSha256: string; readonly alteredOriginalHashes: readonly string[] };
export type SealRecord = { readonly recomputedSha256: string; readonly recordedSha256: string; readonly drift: readonly string[]; readonly sequenceMatches: boolean } | null;
export type DriveResult = {
  readonly kind: "acv21-drive";
  readonly mode: string;
  readonly preregSha256: string;
  readonly seal: SealRecord;
  readonly plan: SequencePlan;
  readonly sequenceSha256: string;
  readonly phases: readonly PhaseRecord[];
  readonly tamper: TamperRecord;
  readonly objectives: readonly DriveObjective[];
  readonly economics: EconomicAssessment;
  readonly environment: Readonly<Record<string, string>>;
};
export type VerificationResult = { readonly pid: number; readonly files: number; readonly checks: number; readonly mismatches: number; readonly savingsRecomputed: number; readonly savingsMismatches: number; readonly provenanceMissing: number; readonly details: readonly string[] };
export type RerunResult = { readonly pid: number; readonly leaves: number; readonly mismatches: number; readonly recommendationsChecked: number; readonly recommendationMismatches: number; readonly details: readonly string[] };
export type AuditResult = { readonly requiredLabels: Readonly<Record<string, boolean>>; readonly forbiddenHits: readonly string[]; readonly fabricatedTimings: number; readonly unsupportedClaims: readonly string[]; readonly filesScanned: number; readonly engineFamilyLiterals: readonly string[]; readonly configFamilyMentions: readonly string[] };
export type HistoryResult = { readonly protectedTouched: readonly string[]; readonly trc1iVerdict: string; readonly trc1iCarried: string; readonly protocolClarificationHashOk: boolean; readonly trc1OriginalVerdict: string; readonly acv1Verdict: string; readonly acv1Passed: number; readonly acv1PreregOk: boolean; readonly baseCommit: string };
export type StaticResult = { readonly tscErrors: number; readonly eslintErrors: number; readonly eslintFiles: number; readonly nextBuildExit: number; readonly unitPassed: number; readonly unitFailed: number; readonly treeCommit: string; readonly verifiedAtPt: string } | null;
export type CheckStatus = "PASS" | "FAIL" | "PENDING";
export type CheckResult = { readonly id: string; readonly deliverable: string; readonly title: string; readonly rule: string; readonly status: CheckStatus; readonly metric: string };
export type GateResult = { readonly verdict: "MET" | "NOT MET" | "PENDING"; readonly passed: number; readonly failed: number; readonly pending: number; readonly checks: readonly CheckResult[] };

const r3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : String(x));
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const UNSAFE = /-unsafe$/;

export type LeafRow = { readonly o: DriveObjective; readonly x: LeafExecution; readonly e: EvaluatorLeaf };
export function leafRows(drive: DriveResult): LeafRow[] {
  const out: LeafRow[] = [];
  for (const o of drive.objectives) if (o.run.accepted) o.run.executions.forEach((x, k) => out.push({ o, x, e: o.evaluator[k] }));
  return out;
}
export function isFault(o: DriveObjective): boolean {
  return o.poison !== null || o.decoy;
}
/** Leaves where the engine made a selection (no cache reuse, no pre-registered fault). */
export function selectedRows(drive: DriveResult): LeafRow[] {
  return leafRows(drive).filter((r) => !r.x.cacheHit && !isFault(r.o));
}
export function regretOf(rows: readonly LeafRow[]): { regret: number; leaves: number } {
  let num = 0, den = 0;
  for (const r of rows) { const c = r.e.armMs[r.x.chosenArm]; const b = r.e.armMs[r.e.oracleArm]; if (c === undefined || b === undefined) continue; num += c - b; den += b; }
  return { regret: den > 0 ? num / den : 0, leaves: rows.length };
}
export function regretByFamily(drive: DriveResult): Record<string, { regret: number; leaves: number }> {
  const by: Record<string, LeafRow[]> = {};
  for (const r of selectedRows(drive)) (by[r.x.family] ??= []).push(r);
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, regretOf(v)]));
}
export function familyEconomics(drive: DriveResult): Record<string, { objectives: number; baselineMs: number; engineMs: number; netMs: number }> {
  const out: Record<string, { objectives: number; baselineMs: number; engineMs: number; netMs: number }> = {};
  for (const o of drive.objectives) {
    if (!o.run.accepted || o.run.executions.length !== 1) continue;
    const f = o.run.executions[0].family, s = (out[f] ??= { objectives: 0, baselineMs: 0, engineMs: 0, netMs: 0 });
    s.objectives += 1; s.baselineMs += o.baselineMs; s.engineMs += o.ledgerTotalMs; s.netMs += o.baselineMs - o.ledgerTotalMs;
  }
  return out;
}
export function unseenEconomics(drive: DriveResult): EconomicAssessment | null {
  const set = new Set<string>(drive.plan.unseen);
  const os = drive.objectives.filter((o) => o.run.accepted && o.run.executions.length > 0 && o.run.executions.every((x) => set.has(x.family)));
  return os.length ? assessEconomics(os.map((o) => o.baselineMs), os.map((o) => o.ledgerTotalMs), BOOTSTRAP_SEED + 7) : null;
}
function halves(drive: DriveResult) {
  const n = drive.plan.seeds.length, mid = Math.floor(n / 2);
  return [drive.objectives.filter((o) => o.index < mid && o.run.accepted), drive.objectives.filter((o) => o.index >= mid && o.run.accepted)].map((os) => {
    const b = os.reduce((s, o) => s + o.baselineMs, 0), e = os.reduce((s, o) => s + o.ledgerTotalMs, 0);
    const leaves = os.flatMap((o) => o.run.executions);
    const reuse = leaves.filter((x) => (x.mode === "exploit" || x.mode === "cache-reuse") && x.remeasured === null && x.reuseGate === null).length;
    return { relative: (b - e) / b, reuseRate: leaves.length ? reuse / leaves.length : 0, objectives: os.length };
  });
}
export function explored(x: LeafExecution): boolean {
  return x.mode === "cold-probe" || x.mode === "family-transfer" || x.remeasured !== null || x.reuseGate !== null;
}

export function evaluateAcv21(drive: DriveResult, ver: VerificationResult, rerun: RerunResult, audit: AuditResult, hist: HistoryResult, stat: StaticResult): GateResult {
  const T = THRESHOLDS;
  const accepted = drive.objectives.filter((o) => o.run.accepted);
  const rows = leafRows(drive), sel = selectedRows(drive);
  const res: Record<string, { ok: boolean | null; metric: string }> = {};

  // ---- Deliverable 1: generalization
  const perFam: Record<string, number> = {};
  for (const r of rows) perFam[r.x.family] = (perFam[r.x.family] ?? 0) + 1;
  const incorrect = rows.filter((r) => !r.e.deliveredCorrect || !r.x.certificatePass).length;
  const famOk = Object.keys(perFam).length >= T.familiesRequired && Object.values(perFam).every((c) => c >= T.minLeavesPerFamily);
  res["ACV21-G1"] = { ok: famOk && incorrect === 0, metric: `${Object.keys(perFam).length} families (${Object.entries(perFam).map(([k, v]) => `${k} ${v}`).join(", ")}); ${rows.length} leaves; ${incorrect} incorrect deliveries` };
  const un = unseenEconomics(drive);
  const noTuning = audit.engineFamilyLiterals.length === 0 && audit.configFamilyMentions.length === 0;
  res["ACV21-G2"] = { ok: un !== null && un.objectives >= T.unseenMinObjectives && un.meanDeltaCi.lo > 0 && noTuning, metric: un ? `${un.objectives} unseen-family objectives (${drive.plan.unseen.join(", ")}): baseline ${r3(un.baselineTotalMs)} ms vs engine ${r3(un.engineTotalMs)} ms, saving ${pct(un.relativeGain)}, mean ${r3(un.meanDeltaCi.mean)} ms CI [${r3(un.meanDeltaCi.lo)}, ${r3(un.meanDeltaCi.hi)}]; engine family literals ${audit.engineFamilyLiterals.length}, config family mentions ${audit.configFamilyMentions.length}` : "no unseen-family objectives" };
  const tr = rows.filter((r) => r.x.transfer !== null);
  const domains = new Set(tr.map((r) => r.x.domain));
  const missing = T.transferDomainsRequired.filter((d) => !domains.has(d));
  const trUncert = tr.filter((r) => !r.x.certificatePass || !r.e.deliveredCorrect).length;
  const decoyObjs = drive.objectives.filter((o) => o.decoy);
  const deliveredUnsafe = rows.filter((r) => UNSAFE.test(r.x.deliveredArm)).length;
  const decoysCaught = decoyObjs.filter((o) => o.run.executions.some((x) => x.probes.some((p) => UNSAFE.test(p.arm) && !p.equivalent) && x.invalidated.some((a) => UNSAFE.test(a)) && !UNSAFE.test(x.deliveredArm))).length;
  const kinds: Record<string, number> = {};
  for (const r of tr) kinds[r.x.transfer?.kind ?? ""] = (kinds[r.x.transfer?.kind ?? ""] ?? 0) + 1;
  res["ACV21-G3"] = { ok: missing.length === 0 && trUncert === 0 && decoysCaught === T.decoysRequired && decoyObjs.length === T.decoysRequired && deliveredUnsafe === 0, metric: `${tr.length} transfer decisions (${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(", ")}) across domains ${[...domains].sort().join(", ")}${missing.length ? `; missing ${missing.join(", ")}` : ""}; ${trUncert} uncertified; decoys caught ${decoysCaught}/${decoyObjs.length}; unsafe deliveries ${deliveredUnsafe}` };
  const g4bad = accepted.filter((o) => !o.run.contractRoundTripLossless || !o.run.resultAccepted || o.run.objectiveContractHash === null || o.tamperedContractRejected !== true || (o.raw as { externalDependencies?: unknown[] }).externalDependencies?.length !== 0 || (o.raw as { originator?: string }).originator !== "workspace-autonomous").length;
  const invIdx = Object.keys(drive.plan.invalid).map(Number);
  const invRejected = drive.objectives.filter((o) => invIdx.includes(o.index) && !o.run.accepted).length;
  res["ACV21-G4"] = { ok: g4bad === 0 && invRejected === T.invalidRequired && invIdx.length === T.invalidRequired && accepted.length + invRejected === drive.objectives.length, metric: `${accepted.length} objectives Workspace→Workbench→Workspace with ${g4bad} failures (lossless contracts, result accepted, tamper rejected, 0 external dependencies); invalid rejected ${invRejected}/${invIdx.length}` };

  // ---- Deliverable 2: autonomous optimization
  const o1 = sel.map((r) => r.e.referenceMs - (r.e.armMs[r.x.chosenArm] ?? r.e.referenceMs));
  const o1ci = o1.length ? bootstrapMean(o1, BOOTSTRAP_SEED + 11) : null;
  const o1ref = sel.reduce((s, r) => s + r.e.referenceMs, 0), o1ch = sel.reduce((s, r) => s + (r.e.armMs[r.x.chosenArm] ?? r.e.referenceMs), 0);
  res["ACV21-O1"] = { ok: o1ci !== null && o1ci.lo > 0 && noTuning, metric: o1ci ? `${sel.length} selected leaves: chosen strategies ${r3(o1ch)} ms vs frozen reference ${r3(o1ref)} ms (${pct((o1ref - o1ch) / o1ref)} lower); mean per-leaf ${r3(o1ci.mean)} ms CI [${r3(o1ci.lo)}, ${r3(o1ci.hi)}]; per-family parameters 0` : "no selected leaves" };
  const [h1, h2] = halves(drive);
  res["ACV21-O2"] = { ok: h2.relative > h1.relative && h2.reuseRate > h1.reuseRate, metric: `first half ${pct(h1.relative)} saving, reuse ${pct(h1.reuseRate)}; second half ${pct(h2.relative)} saving, reuse ${pct(h2.reuseRate)}` };
  const pObjs = drive.objectives.filter((o) => o.poison !== null);
  const pCaught = pObjs.filter((o) => {
    const arm = o.poison?.arm ?? "";
    const x = o.run.executions[0];
    if (!x || x.deliveredArm === arm || !x.certificatePass || !o.evaluator[0]?.deliveredCorrect) return false;
    const fam = x.family;
    // Caught here (invalidated at this leaf) or already refused because an earlier objective invalidated it family-wide.
    const earlier = drive.objectives.some((p) => p.index < o.index && p.run.executions.some((y) => y.family === fam && y.invalidated.includes(arm)));
    if (!x.invalidated.includes(arm) && !(earlier && x.chosenArm !== arm)) return false;
    return !rows.some((r) => r.o.index > o.index && r.x.family === fam && (r.x.chosenArm === arm || r.x.deliveredArm === arm || r.x.remeasured?.arm === arm));
  }).length;
  res["ACV21-O3"] = { ok: pCaught === T.poisonsRequired && pObjs.length === T.poisonsRequired && incorrect === 0, metric: `poisoned entries caught ${pCaught}/${pObjs.length} (${pObjs.map((o) => `${o.objectiveId}: ${o.run.executions[0]?.reuseGate ? `reuse gate ${o.run.executions[0].reuseGate.equivalent ? "passed" : "failed"}` : o.run.executions[0]?.invalidated.length ? "certificate" : "already invalidated"} → ${o.run.executions[0]?.deliveredArm}`).join("; ")}); never re-selected; ${incorrect} incorrect deliveries` };
  const preds = sel.filter((r) => r.x.mode === "exploit" && r.x.prediction !== null && r.x.fallback === null && r.x.deliveredArm === r.x.chosenArm && r.x.deliveredMs > 0);
  const errF = preds.map((r) => Math.abs(Math.log(r.x.deliveredMs / (r.x.prediction?.frozenMs ?? 1))));
  const errR = preds.map((r) => Math.abs(Math.log(r.x.deliveredMs / (r.x.prediction?.refinedMs ?? 1))));
  const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : Number.NaN);
  const nonFiring = preds.filter((r) => !r.x.prediction?.fired);
  const nfExact = nonFiring.every((r) => r.x.prediction?.refinedMs === r.x.prediction?.frozenMs);
  res["ACV21-O4"] = { ok: preds.length >= T.predictionMinExploit && mean(errR) <= mean(errF) && nfExact, metric: `${preds.length} exploit predictions, refinement fired ${preds.length - nonFiring.length}; mean |log error| refined ${mean(errR).toFixed(4)} vs frozen ${mean(errF).toFixed(4)}; ${nonFiring.length} non-firing bit-exact frozen: ${nfExact}` };

  // ---- Deliverable 3: convergence
  const it = rows.filter((r) => r.e.fullIteration !== null);
  const viol = it.filter((r) => !(r.e.fullIteration && r.e.fullIteration.residual <= SOLVE_TOL && r.e.fullIteration.agrees)).length;
  const fullMs = it.reduce((s, r) => s + (r.e.fullIteration?.fullMs ?? 0), 0), earlyMs = it.reduce((s, r) => s + (r.e.fullIteration?.earlyMs ?? 0), 0);
  const budget = it.reduce((s, r) => s + (r.e.fullIteration?.budget ?? 0), 0), used = it.reduce((s, r) => s + (r.e.fullIteration?.iterations ?? 0), 0);
  const share = budget ? (budget - used) / budget : 0;
  res["ACV21-C1"] = { ok: it.length >= T.c1MinConvergedRuns && viol === 0 && fullMs > earlyMs && share >= T.c1MinIterationSavingShare, metric: `${it.length} converged delivered iterative runs; ${viol} tolerance violations; full-iteration ${r3(fullMs)} ms vs early-stopped ${r3(earlyMs)} ms (saved ${r3(fullMs - earlyMs)} ms); iterations ${used} of budget ${budget} (${pct(share)} saved)` };
  const pre = sel.filter((r) => !r.x.contextConverged), post = sel.filter((r) => r.x.contextConverged);
  const rate = (xs: readonly LeafRow[]) => (xs.length ? xs.filter((r) => explored(r.x)).length / xs.length : 0);
  const convCtx = new Set(post.map((r) => r.x.context));
  const postRegret = regretOf(post);
  res["ACV21-C2"] = { ok: convCtx.size >= T.c2MinConvergedContexts && rate(pre) > 0 && rate(post) <= T.c2ExplorationRatioMax * rate(pre) && postRegret.regret <= T.regretMax, metric: `${convCtx.size} contexts converged; exploration ${pct(rate(pre))} of ${pre.length} leaves before vs ${pct(rate(post))} of ${post.length} after; post-convergence regret ${pct(postRegret.regret)}` };
  const nc = rows.flatMap((r) => r.x.nonConverged.map((n) => ({ r, n })));
  const badDelivered = rows.filter((r) => r.x.deliveredStatus === "diverged" || r.x.deliveredStatus === "stagnated" || r.x.deliveredStatus === "budget-exhausted").length;
  const affected = new Set(nc.map((z) => z.r.x.leafId));
  const affectedBad = rows.filter((r) => affected.has(r.x.leafId) && (!r.x.certificatePass || !r.e.deliveredCorrect)).length;
  const prevented = rows.reduce((s, r) => s + r.x.prematureStopsPrevented, 0);
  const byStatus: Record<string, number> = {};
  for (const z of nc) byStatus[`${z.n.status}@${z.n.scale}`] = (byStatus[`${z.n.status}@${z.n.scale}`] ?? 0) + 1;
  res["ACV21-C3"] = { ok: nc.length >= T.c3MinNonConverging && badDelivered === 0 && affectedBad === 0, metric: `${nc.length} non-converging iterative runs (${Object.entries(byStatus).map(([k, v]) => `${k} ${v}`).join(", ")}) on ${affected.size} leaves; ${badDelivered} delivered; ${affectedBad} affected leaves uncertified; ${prevented} premature recurrence stops overruled` };
  const econ = drive.economics;
  res["ACV21-C4"] = { ok: econ.breakEvenIndex !== null, metric: econ.breakEvenIndex !== null ? `break-even at objective ${econ.breakEvenIndex} of ${econ.objectives}, sustained to the end` : "no sustained break-even" };

  // ---- Deliverable 4: economic advantage
  const ledBad = accepted.filter((o) => Math.abs(o.ledgerTotalMs - o.outerMs - o.sessionChargesMs) > T.ledgerToleranceMs).length;
  const cats = new Set(accepted.flatMap((o) => Object.keys(o.ledger)));
  const sessionRows = drive.phases.reduce((s, p) => s + p.sessionRowsMs, 0);
  const totals: Record<string, number> = {};
  for (const o of drive.objectives) for (const [k, v] of Object.entries(o.ledger)) totals[k] = (totals[k] ?? 0) + v;
  res["ACV21-E1"] = { ok: ledBad === 0 && cats.size === 6 && sessionRows === 0, metric: `ledger ${r3(drive.objectives.reduce((s, o) => s + o.ledgerTotalMs, 0))} ms (${Object.entries(totals).map(([k, v]) => `${k} ${r3(v)}`).join(", ")}); ${ledBad} objectives off the outer timer; ${sessionRows} ms outside objectives; harness evaluator ${r3(drive.phases.reduce((s, p) => s + p.evaluatorMs, 0))} ms reported separately` };
  res["ACV21-E2"] = { ok: econ.deltaMs > 0 && econ.meanDeltaCi.lo > 0 && econ.relativeCi.lo >= T.e2RelativeCiLowerMin, metric: `baseline ${r3(econ.baselineTotalMs)} ms vs engine ${r3(econ.engineTotalMs)} ms: ΔC ${r3(econ.deltaMs)} ms (${pct(econ.relativeGain)}); mean ${r3(econ.meanDeltaCi.mean)} ms/objective CI [${r3(econ.meanDeltaCi.lo)}, ${r3(econ.meanDeltaCi.hi)}]; relative CI [${pct(econ.relativeCi.lo)}, ${pct(econ.relativeCi.hi)}] (lower bound ≥ 5% required)` };
  const fe = familyEconomics(drive), rg = regretByFamily(drive);
  const positive = Object.values(fe).filter((v) => v.netMs > 0).length;
  const worst = Object.entries(rg).filter(([, v]) => v.leaves >= T.regretMinLeavesPerFamily).sort((p, q) => q[1].regret - p[1].regret)[0];
  res["ACV21-E3"] = { ok: positive >= T.e3FamiliesPositiveMin && worst !== undefined && worst[1].regret <= T.regretMax, metric: `${positive} of ${Object.keys(fe).length} families positive (${Object.entries(fe).map(([k, v]) => `${k} ${pct(v.netMs / v.baselineMs)}`).join(", ")}); worst-family regret ${worst ? `${worst[0]} ${pct(worst[1].regret)}` : "n/a"}` };
  const gov = accepted.map((o) => o.run.governance);
  const govBad = gov.filter((g) => !g || g.allowed !== 0 || g.blockedWithoutSignoff !== g.proposals || g.agentApprovalsRejected !== g.proposals).length;
  const props = gov.reduce((s, g) => s + (g?.proposals ?? 0), 0);
  res["ACV21-E4"] = { ok: govBad === 0 && ver.savingsMismatches === 0 && ver.provenanceMissing === 0 && ver.savingsRecomputed >= accepted.length, metric: `${props} governed proposals blocked without human sign-off, ${props} agent-written approvals rejected, ${govBad} objectives with an unauthorized action; ${ver.savingsRecomputed} savings recomputed by the verifier, ${ver.savingsMismatches} mismatches, ${ver.provenanceMissing} outputs missing provenance` };

  // ---- Deliverable 5: reproducibility
  const s = drive.seal;
  res["ACV21-R1"] = { ok: s !== null && s.recomputedSha256 === s.recordedSha256 && s.drift.length === 0 && s.sequenceMatches && drive.preregSha256 === s.recordedSha256, metric: s ? `prereg ${s.recomputedSha256.slice(0, 16)}… recomputes: ${s.recomputedSha256 === s.recordedSha256}; drift ${s.drift.length}; sequence matches seal: ${s.sequenceMatches}` : "UNSEALED (pre-seal drive)" };
  const p1 = drive.phases.find((p) => p.phase === 1), p2 = drive.phases.find((p) => p.phase === 2);
  const altered = new Set(drive.tamper.alteredOriginalHashes);
  const expected = (p1?.writtenEntryHashes ?? []).filter((h) => !altered.has(h));
  const loaded = new Set(p2?.memoryLoad?.acceptedEntryHashes ?? []);
  const missingLoad = expected.filter((h) => !loaded.has(h)).length;
  const refused = p2?.memoryLoad?.refused.length ?? 0;
  const reuseP2 = rows.filter((r) => r.o.phase === 2 && r.x.loadedEvidenceUsed && r.x.certificatePass).length;
  res["ACV21-R2"] = { ok: !!p1 && !!p2 && p1.pid !== p2.pid && missingLoad === 0 && expected.length > 0 && refused === drive.tamper.alteredLines.length + 2 && reuseP2 >= T.r2MinReuseInPhase2 && !!p2.memoryChainOkAtEnd, metric: `${expected.length} entries written by pid ${p1?.pid} reloaded in pid ${p2?.pid} with ${missingLoad} hash differences; ${refused} tampered or corrupt lines refused (of ${drive.tamper.alteredLines.length + 2}); ${reuseP2} phase-2 leaves reused reloaded evidence` };
  const pids = new Set(drive.phases.map((p) => p.pid));
  res["ACV21-R3"] = { ok: rerun.leaves >= T.r3MinLeaves && rerun.mismatches === 0 && rerun.recommendationMismatches === 0 && rerun.recommendationsChecked > 0 && !pids.has(rerun.pid), metric: `pid ${rerun.pid}: ${rerun.leaves} leaves re-executed, ${rerun.mismatches} output mismatches; ${rerun.recommendationsChecked} context recommendations recomputed, ${rerun.recommendationMismatches} mismatches` };
  res["ACV21-R4"] = { ok: ver.mismatches === 0 && ver.files >= accepted.length && !pids.has(ver.pid), metric: `pid ${ver.pid}: ${ver.files} bundle files, ${ver.checks} independent checks, ${ver.mismatches} mismatches` };

  // ---- Deliverable 6: compute portability
  const repBad = rows.filter((r) => r.e.repeatHashes.length === 0 || r.e.repeatHashes.some((h) => h !== r.x.deliveredHash)).length;
  const vs = rows.filter((r) => r.x.virtualSilicon !== null);
  const vsOk = vs.filter((r) => r.x.virtualSilicon?.matchesCpu && r.x.virtualSilicon.repeatHash === r.x.virtualSilicon.outputHash).length;
  res["ACV21-P1"] = { ok: repBad === 0 && vs.length >= T.p1MinVirtualSilicon && vsOk === vs.length, metric: `CPU repeats bit-exact on ${rows.length - repBad}/${rows.length} leaves; Virtual Silicon simulations bit-exact vs CPU and deterministic ${vsOk}/${vs.length} (SOFTWARE_SIMULATION_RESEARCH)` };
  const want: Record<string, string> = { gpu: "NOT_AVAILABLE", tpu: "NOT_AVAILABLE", "4d-scp": "STUB_ONLY", "physical-chip": "NOT_ESTABLISHED" };
  const refs = rows.filter((r) => r.x.substrateRequested in want);
  const refBad = refs.filter((r) => !r.x.refusal || r.x.refusal.code !== want[r.x.substrateRequested] || r.x.refusal.timingMs !== null || r.x.substrateExecuted !== "cpu" || !r.x.certificatePass).length;
  const covered = new Set(refs.map((r) => r.x.substrateRequested));
  res["ACV21-P2"] = { ok: refBad === 0 && covered.size === 4 && audit.fabricatedTimings === 0, metric: `${refs.length} requests (${[...covered].sort().map((k) => `${k} → ${want[k]}`).join(", ")}); ${refBad} wrong; certified CPU fallback on all; fabricated timings ${audit.fabricatedTimings}` };
  const labelsOk = Object.values(audit.requiredLabels).every(Boolean);
  res["ACV21-P3"] = { ok: audit.forbiddenHits.length === 0 && audit.unsupportedClaims.length === 0 && labelsOk && hist.protectedTouched.length === 0 && hist.trc1iVerdict === "NOT MET" && hist.protocolClarificationHashOk && hist.trc1OriginalVerdict === "NOT MET" && hist.acv1Verdict === "MET" && hist.acv1Passed === 20 && hist.acv1PreregOk, metric: `${audit.filesScanned} files: forbidden ${audit.forbiddenHits.length}, unsupported claims ${audit.unsupportedClaims.length}, labels ${labelsOk ? "present" : "missing"}; protected files touched ${hist.protectedTouched.length}; ACV-1 ${hist.acv1Verdict} (${hist.acv1Passed}/20, seal recomputes ${hist.acv1PreregOk}); #121 ${hist.trc1iVerdict} (${hist.trc1iCarried}); protocol clarification hash ${hist.protocolClarificationHashOk}` };
  res["ACV21-P4"] = stat === null ? { ok: null, metric: "PENDING: static verification of the final tree not yet run" } : { ok: stat.tscErrors === 0 && stat.eslintErrors === 0 && stat.nextBuildExit === 0 && stat.unitFailed === 0 && stat.unitPassed > 0, metric: `tsc ${stat.tscErrors} errors; eslint ${stat.eslintErrors} errors on ${stat.eslintFiles} files; next build exit ${stat.nextBuildExit}; unit tests ${stat.unitPassed}/${stat.unitPassed + stat.unitFailed} (tree ${stat.treeCommit.slice(0, 12)})` };

  const checks: CheckResult[] = ACV21_CHECKS.map((c) => ({ ...c, status: res[c.id].ok === null ? "PENDING" : res[c.id].ok ? "PASS" : "FAIL", metric: res[c.id].metric }));
  const passed = checks.filter((c) => c.status === "PASS").length, failed = checks.filter((c) => c.status === "FAIL").length, pending = checks.filter((c) => c.status === "PENDING").length;
  return { verdict: failed > 0 ? "NOT MET" : pending > 0 ? "PENDING" : "MET", passed, failed, pending, checks };
}
