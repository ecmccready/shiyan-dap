/**
 * AIR-2 probes (run in P2-B after the held-out segment; never timed into any arm). G2: the transfer rule refuses every
 * declared mismatch and transfers the matching case; G3: a verification failure is caught and revokes the cell, the
 * correct run verifies; R: durable/journal tamper probes.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "../hash";
import { prepareJobsAR5 } from "../agent-runtime/demo-ar5";
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import { RuntimeExperienceGraphAIR1, RuntimeTransferEvaluatorAIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "./modules-air1";
import { loadDurableAIR1, resealOuterAIR1, type DurableFileAIR1 } from "./durable-air1";
import { verifyJournalAIR1A } from "./runtime-air1a";
import { computeAdapterAIR1 } from "./compute-adapter-air1";
import { BACKEND_A_AIR2, BACKEND_B_AIR2, makeBackendAIR2 } from "./backend-air2";
import { decideTransferAIR2, importFromTextAIR2, type EnvKeyAIR2, type RunningAdapterAIR2, type SourceImportAIR2 } from "./transfer-air2";
import { heldAdaptiveCycleAIR2, transferDeciderAIR2, type HeldContextAIR2, type TrialAIR2 } from "./runtime-air2";
import { PROBE_SEEDS_AIR2, PROBE_SPEC_AIR2, SOURCE_DURABLE_PATH_AIR2 } from "./protocol-air2";
import type { ProbeAIR2 } from "./evaluate-air2";

const spec = (specs: readonly JobSpecAR5[], id: string) => { const s = specs.find((x) => x.id === id); if (!s) throw new Error(`probe spec ${id} missing`); return s; };
const withCell = (imp: SourceImportAIR2, key: string, edit: (c: CellSnapshotAIR1) => CellSnapshotAIR1): SourceImportAIR2 => ({ ...imp, cells: imp.cells.map((c) => (c.key === key ? edit(c) : c)) });

export async function runProbesAIR2(o: {
  root: string; heldSpecs: readonly JobSpecAR5[]; imp: SourceImportAIR2; running: RunningAdapterAIR2; envB: EnvKeyAIR2; defaultStrategy: string;
  envAFingerprintSha256: string; durablePath: string; durableDir: string; preregistrationHash: string; journalPath: string; ctx: HeldContextAIR2; sourcePrereg: { hash: string | null; rehashes: boolean }; expectedSourceSha256: string | null;
}): Promise<{ probes: ProbeAIR2[]; trials: TrialAIR2[] }> {
  const probes: ProbeAIR2[] = [];
  const add = (id: string, gate: ProbeAIR2["gate"], expect: string, observed: string, pass: boolean) => probes.push({ id, gate, expect, observed, pass });
  const target = { backend: BACKEND_B_AIR2, env: o.envB };
  const decide = (id: string, imp: SourceImportAIR2 | null, running = o.running, tgt = target, revoked: Set<string> = new Set()) => decideTransferAIR2(spec(o.heldSpecs, id).params, imp, running, tgt, o.defaultStrategy, revoked);
  const seenAny = o.heldSpecs.find((s) => decideTransferAIR2(s.params, o.imp, o.running, target, o.defaultStrategy, new Set()).action === "TRANSFER");
  const unseen = o.heldSpecs.find((s) => s.id.startsWith("x-unseen-") || s.id.startsWith("s-unseen-"))!;

  // G2: matching case transfers (positive control)
  const pos = seenAny ? decide(seenAny.id, o.imp) : null;
  add("transfer-when-conditions-match", "G2", "a seen-cell workload with a RETAINED/RESOLVABLE Environment A cell -> TRANSFER, C1-C5 true", pos ? `${seenAny!.id}: ${pos.action} ${pos.strategy} ${JSON.stringify(pos.conditions)}` : "no seen-cell TRANSFER found", !!pos && pos.action === "TRANSFER" && Object.values(pos.conditions).every((c) => c === true));
  // G2: unseen key refused
  const u = decide(unseen.id, o.imp);
  add("unseen-condition-refused", "G2", "no Environment A cell with the key -> REFUSE (C2 false), default runs", `${unseen.id}: ${u.action} ${u.strategy} C2=${u.conditions.C2}`, u.action === "REFUSE" && u.conditions.C2 === false && u.strategy === o.defaultStrategy);
  // G2: unresolvable conditional cell refused; rejected cell refused
  if (seenAny && pos?.cellKey) {
    const key = pos.cellKey;
    const unres = withCell(o.imp, key, (c) => ({ ...c, status: "conditional", retained: null, candidates: c.candidates.map((x) => ({ ...x, costs: x.costs.slice(0, 1), n: 1 })) }));
    const d1 = decide(seenAny.id, unres);
    add("conditional-unresolvable-refused", "G2", "matching cell CONDITIONAL with no candidate n >= N_MIN -> REFUSE (C3 false)", `${d1.action} C3=${d1.conditions.C3}`, d1.action === "REFUSE" && d1.conditions.C3 === false);
    const rej = withCell(o.imp, key, (c) => ({ ...c, status: "rejected", retained: null, candidates: c.candidates.map((x) => ({ ...x, state: "rejected" as const, failed: 1 })) }));
    const d2 = decide(seenAny.id, rej);
    add("rejected-cell-refused", "G2", "matching cell REJECTED -> REFUSE (C3 false)", `${d2.action} C3=${d2.conditions.C3}`, d2.action === "REFUSE" && d2.conditions.C3 === false);
    const failedRetained = withCell(o.imp, key, (c) => ({ ...c, candidates: c.candidates.map((x) => (x.id === c.retained ? { ...x, failed: 1 } : x)) }));
    const d3 = decide(seenAny.id, failedRetained);
    add("retained-with-failed-verification-refused", "G2", "retained strategy carrying a failed verification -> REFUSE", `${d3.action}`, d3.action === "REFUSE");
  } else add("conditional-unresolvable-refused", "G2", "needs a seen-cell TRANSFER", "none", false);
  // G2: contract mismatches
  if (seenAny) {
    const dc = decide(seenAny.id, o.imp, { ...o.running, adapterCodeSha256: sha256Text("other adapter code") });
    add("adapter-code-mismatch-refused", "G2", "adapter code sha256 differs -> REFUSE (C1 false)", `${dc.action} C1=${dc.conditions.C1}`, dc.action === "REFUSE" && dc.conditions.C1 === false);
    const dv = decide(seenAny.id, o.imp, { ...o.running, adapterVersion: "2" });
    add("adapter-version-mismatch-refused", "G2", "adapter version differs -> REFUSE (C1 false)", `${dv.action} C1=${dv.conditions.C1}`, dv.action === "REFUSE" && dv.conditions.C1 === false);
    const ds = decide(seenAny.id, o.imp, { ...o.running, contractSchema: "other-contract" });
    add("contract-schema-mismatch-refused", "G2", "contract schema differs -> REFUSE (C1 false)", `${ds.action} C1=${ds.conditions.C1}`, ds.action === "REFUSE" && ds.conditions.C1 === false);
  }
  // G2: source integrity
  const srcText = readFileSync(join(o.root, SOURCE_DURABLE_PATH_AIR2), "utf8");
  const tampered = srcText.replace(/"costs":\[(\d)/, (_m, d: string) => `"costs":[${d === "9" ? "8" : String(Number(d) + 1)}`);
  const t1 = importFromTextAIR2(tampered, "tampered", o.expectedSourceSha256, o.sourcePrereg);
  add("tampered-source-refused", "G2", "source bytes differ from AIR-1A's committed sha256 -> import refused", `accepted ${t1.accepted}: ${t1.reasons.join("; ")}`, !t1.accepted && tampered !== srcText);
  const t2 = importFromTextAIR2(tampered, "tampered-with-own-sha", sha256Text(tampered), o.sourcePrereg);
  add("tampered-source-with-matching-sha-refused", "G2", "even if the expected sha256 were the tampered file's, the checksums refuse it", `accepted ${t2.accepted}: ${t2.reasons.join("; ")}`, !t2.accepted);
  const air1Text = readFileSync(join(o.root, "fixtures/capability/air-1-durable-p1.json"), "utf8");
  const t3 = importFromTextAIR2(air1Text, "substituted", o.expectedSourceSha256, o.sourcePrereg);
  add("substituted-source-refused", "G2", "a different durable file (AIR-1's) presented as the source -> refused", `accepted ${t3.accepted}`, !t3.accepted);
  const t4 = importFromTextAIR2(srcText, "wrong-prereg", o.expectedSourceSha256, { hash: sha256Text("not AIR-1A"), rehashes: true });
  add("wrong-preregistration-source-refused", "G2", "source loaded against a preregistration other than AIR-1A's -> refused by AIR-1's loader", `accepted ${t4.accepted}: ${t4.reasons.join("; ")}`, !t4.accepted);
  const t5 = importFromTextAIR2(srcText, SOURCE_DURABLE_PATH_AIR2, o.expectedSourceSha256, o.sourcePrereg);
  add("correct-source-reimport-identical", "G2", "the committed source re-imports to the same digest", `${t5.digest.slice(0, 16)} vs ${o.imp.digest.slice(0, 16)}`, t5.accepted && t5.digest === o.imp.digest);
  // G2: capacity (C4): a cell retaining w4 (N/2) presented to a backend with N = 1
  if (seenAny && pos?.cellKey) {
    const w4Imp = withCell(o.imp, pos.cellKey, (c) => ({ ...c, status: "retained", retained: "w4", promotion: { C: true, P: true, R: true, G: true }, candidates: c.candidates.map((x) => (x.id === "w4" ? { ...x, failed: 0, state: "retained" as const, costs: [1, 1, 1], n: 3 } : { ...x, state: "eliminated" as const })) }));
    const okB = decide(seenAny.id, w4Imp);
    const one = makeBackendAIR2("B", 1, "0", "probe-backend-n1", "probe: a backend with 1 logical CPU (cannot express N/2)");
    const dn = decide(seenAny.id, w4Imp, o.running, { backend: one, env: { ...o.envB, backend: one.id, cpus: 1, cpusAllowedList: "0" } });
    add("inexpressible-strategy-refused", "G2", "a cell retaining w4 (N/2): Environment B (N = 4) expresses it as 2 workers; a backend with N = 1 cannot -> REFUSE (C4 false)", `N=4: ${okB.action} ${okB.workers}w; N=1: ${dn.action} C4=${dn.conditions.C4}`, okB.action === "TRANSFER" && okB.workers === 2 && dn.action === "REFUSE" && dn.conditions.C4 === false);
  } else add("inexpressible-strategy-refused", "G2", "needs a seen-cell TRANSFER", "none", false);
  // G2: same environment is REUSE, not TRANSFER (C5)
  if (seenAny && o.imp.sourceEnv) {
    const ds = decide(seenAny.id, o.imp, o.running, { backend: BACKEND_A_AIR2, env: o.imp.sourceEnv });
    add("same-environment-is-reuse-not-transfer", "G2", "target environment = source environment -> REUSE (C5 false), never counted as a transfer", `${ds.action} C5=${ds.conditions.C5}`, ds.action === "REUSE" && ds.conditions.C5 === false);
  }
  // G2: no import -> everything refused
  const noImp = o.heldSpecs.map((s) => decideTransferAIR2(s.params, null, o.running, target, o.defaultStrategy, new Set()));
  add("no-environment-a-memory-refuses-all", "G2", "no accepted import -> every held-out workload REFUSED", `${noImp.filter((d) => d.action === "REFUSE").length}/${noImp.length} refused`, noImp.every((d) => d.action === "REFUSE"));
  // G2: Environment B's own knowledge presented to Environment A is not reused
  const asA = loadDurableAIR1(o.durablePath, { preregistrationHash: o.preregistrationHash, fingerprintSha256: o.envAFingerprintSha256, requireFrozen: true });
  const fileB = JSON.parse(readFileSync(o.durablePath, "utf8")) as DurableFileAIR1;
  const runningA: ReuseContextAIR1 = { ...fileB.knowledge.context, fingerprintSha256: o.envAFingerprintSha256 };
  const evA = RuntimeTransferEvaluatorAIR1.decide(computeAdapterAIR1.conditionsOf(spec(o.heldSpecs, seenAny?.id ?? unseen.id).params), RuntimeExperienceGraphAIR1.fromSnapshot(fileB.knowledge.cells), fileB.knowledge.context, runningA);
  add("environment-b-knowledge-not-reused-in-environment-a", "G2", "AIR-2's Environment B durable knowledge loaded with Environment A's fingerprint -> rejected; AIR-1's evaluator -> RECOMPUTE", `load ${asA.accepted ? "accepted" : `rejected (${asA.rejections.map((r) => r.reason).join("; ")})`}; evaluator ${evA.action}`, !asA.accepted && evA.action === "RECOMPUTE");

  // G2 + G3: executed revocation probe in Environment B (wrong reference -> verification fails -> cell revoked -> next decision REFUSE)
  const trials: TrialAIR2[] = [];
  const revoked = new Set<string>();
  const decider = transferDeciderAIR2(o.imp, o.running, target, o.defaultStrategy, revoked);
  const job = { ...PROBE_SPEC_AIR2, index: 0, seeds: [PROBE_SEEDS_AIR2[0]!, PROBE_SEEDS_AIR2[1]!] as const };
  const prepared = prepareJobsAR5([job])[0]!;
  const pctx: HeldContextAIR2 = { ...o.ctx, records: [], onUnverified: (_arm, cellKey) => { if (cellKey) revoked.add(cellKey); } };
  const bad = await heldAdaptiveCycleAIR2(BACKEND_B_AIR2, pctx, decider, "probe", 0, "probe", prepared, "0".repeat(64));
  trials.push(bad);
  const after = decideTransferAIR2(PROBE_SPEC_AIR2.params, o.imp, o.running, target, o.defaultStrategy, revoked);
  add("verification-failure-revokes-transfer", "G2", "a transferred outcome failing verification revokes the cell; the next decision for the cell is REFUSE", `first ${bad.decision?.action} verified ${bad.verified}; revoked ${[...revoked].join(",")}; next ${after.action}`, bad.decision?.action === "TRANSFER" && !bad.verified && revoked.size === 1 && after.action === "REFUSE");
  add("verification-failure-detected", "G3", "the oracle check detects the wrong reference (outcome not counted as verified)", `verified ${bad.verified}`, !bad.verified);
  const good = await heldAdaptiveCycleAIR2(BACKEND_B_AIR2, { ...pctx, onUnverified: undefined }, decider, "probe", 1, "probe", prepared);
  trials.push(good);
  add("probe-correct-run-verified", "G3", "the same probe instance with the correct oracle reference verifies (runs the default after revocation)", `${good.decision?.action} ${good.strategy} verified ${good.verified}`, good.verified && good.decision?.action === "REFUSE");

  // R: durable and journal tamper probes
  const text = readFileSync(o.durablePath, "utf8");
  const tmp = `${o.durableDir}/probe-tamper.json`;
  writeFileSync(tmp, text.replace(/"generation":(\d+)/, (_m, g: string) => `"generation":${Number(g) + 7}`));
  const fpB = (JSON.parse(text) as DurableFileAIR1).fingerprint.sha256;
  const r1 = loadDurableAIR1(tmp, { preregistrationHash: o.preregistrationHash, fingerprintSha256: fpB, requireFrozen: true });
  add("durable-tampered-rejected", "R", "a modified AIR-2 durable file -> rejected (file checksum)", `accepted ${r1.accepted}`, !r1.accepted);
  const r2 = loadDurableAIR1(o.durablePath, { preregistrationHash: sha256Text("other"), fingerprintSha256: fpB, requireFrozen: true });
  add("durable-wrong-preregistration-rejected", "R", "AIR-2 durable file loaded against another preregistration -> rejected", `accepted ${r2.accepted}`, !r2.accepted);
  const f = JSON.parse(text) as DurableFileAIR1;
  const inner = resealOuterAIR1({ ...f, knowledge: { ...f.knowledge, defaultStrategy: f.knowledge.defaultStrategy === "inline" ? "w8" : "inline" } });
  writeFileSync(tmp, `${JSON.stringify(inner)}\n`);
  const r3 = loadDurableAIR1(tmp, { preregistrationHash: o.preregistrationHash, fingerprintSha256: f.fingerprint.sha256, requireFrozen: true });
  add("durable-inner-knowledge-tamper-rejected", "R", "knowledge changed with the outer checksum re-sealed -> knowledge rejected", `accepted ${r3.accepted}, knowledge ${r3.knowledge ? "kept" : "rejected"}`, r3.accepted && r3.knowledge === null);
  const jt = readFileSync(o.journalPath, "utf8");
  const lines = jt.split("\n").filter(Boolean);
  if (lines.length > 1) {
    const l = JSON.parse(lines[0]!) as { records: { actual: { cost: number } }[] };
    if (l.records[0]) l.records[0].actual.cost += 1;
    const bad2 = [JSON.stringify(l), ...lines.slice(1)].join("\n");
    const v = verifyJournalAIR1A(bad2);
    add("journal-tamper-detected", "R", "a modified journal line breaks the hash chain", `ok ${v.ok} ${v.error ?? ""}`, !v.ok);
  }
  rmSync(tmp, { force: true });
  return { probes, trials };
}
