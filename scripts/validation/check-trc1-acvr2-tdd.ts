/**
 * check:trc1-acvr2-tdd — TRC-1 + ACVR-2 architecture guarantees: policy memory (content addressing, chain, Merkle,
 * versioning, invalidation, restart, tamper refusal), learning-cost ledger, measured amortization and break-even
 * arithmetic, the ACVR-2 decision engine (correct at every depth, decisions tallied, reproducible regardless of the
 * session's refined model, ABSTAIN never a success), Workspace oversight (relearn avoidance), protocol and seeds.
 * Pure and deterministic apart from the cost-model calibration's own measured numbers (only their sign is checked).
 * Run: npm run check:trc1-acvr2-tdd
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { bigToMatTRC1, matHashTRC1, oracleProductTRC1, prngTRC1, generateTokensTRC1, contractIdTRC1, WORKLOAD_CONTRACT_TRC1, TAU_GRID_TRC1, deterministicOfTRC1, type EnvTRC1 } from "../../src/engine/trc1";
import { SelfStoreTRC1A } from "../../src/lib/capability/engine/trc1a/self-trc1a";
import { PolicyMemoryACVR2, policyIdACVR2, merkleOfHashesACVR2, type CostModelACVR2, type PolicyBodyACVR2 } from "../../src/engine/memory/policy-memory";
import { policyBodyACVR2, policyInvalidReasonsACVR2 } from "../../src/engine/policy/policy";
import { calibrateCostModelACVR2, chooseFeasibleCheck } from "./tdd-helpers-acvr2";
import { runACVR2, chooseACVR2 } from "../../src/engine/acvr2/engine-acvr2";
import { LearningLedgerACVR2 } from "../../src/workspace/economics/ledger";
import { amortizedComparisonACVR2, breakEvenACVR2, breakEvenBootstrapACVR2, cumulativeCurveACVR2 } from "../../src/workspace/economics/amortization";
import { AuditTrailACVR2 } from "../../src/workspace/audit/audit-trail";
import { OversightACVR2 } from "../../src/workspace/oversight/oversight";
import { suiteACVR2, TAKEN_NUMBERS_ACVR2_CHECK, THRESHOLDS_ACVR2, AMENDMENT_GATES_ACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import { sealedFilesACVR2 } from "../../src/engine/acvr2/prereg-acvr2";
import { BASE_COMMIT_TRC1A, PINNED_TRC1_FILES_TRC1A } from "../../src/lib/capability/engine/trc1a/prereg-trc1a";
import { TDD_SEED_BASE_TRC1A } from "../../src/lib/capability/engine/trc1a/protocol-trc1a";
import type { RunRecordTRC1 } from "../../src/engine/trc1";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const tmp = mkdtempSync(join(tmpdir(), "acvr2-tdd-"));
const envA: EnvTRC1 = { machineSha256: "m", backend: "A", cpus: 8, cpusAllowedList: "0-7" } as EnvTRC1;
const envB: EnvTRC1 = { machineSha256: "m", backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const S = TDD_SEED_BASE_TRC1A;
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const CID = contractIdTRC1(WORKLOAD_CONTRACT_TRC1);
const body = (v: number, sup: string | null, tau = 0.8): PolicyBodyACVR2 => policyBodyACVR2({ version: v, supersedes: sup, contractId: CID, tauGrid: TAU_GRID_TRC1, tau, devDepths: [1, 2], sweeps: [{ v }], costModel: model, backend: "A", machineSha256: "m" });

// ---- W3 policy memory ----
{
  const m = new PolicyMemoryACVR2();
  const b1 = body(1, null);
  const id1 = policyIdACVR2(b1);
  check("policy id is content-addressed (same body, same id; changed body, new id)", id1 === policyIdACVR2(body(1, null)) && id1 !== policyIdACVR2(body(1, null, 0.7)));
  let refused = false; try { m.append("APPROVE", id1, "x"); } catch { refused = true; }
  check("APPROVE before CREATE is refused", refused);
  m.append("CREATE", id1, "c", b1);
  check("a created but unapproved policy is not servable", m.servable(CID, TAU_GRID_TRC1) === null);
  refused = false; try { m.append("SERVE", id1, "w"); } catch { refused = true; }
  check("SERVE of an unapproved policy is refused", refused);
  m.append("APPROVE", id1, "a");
  m.append("SERVE", id1, "w1"); m.append("SERVE", id1, "w2");
  check("an approved policy is servable and its serves are counted", m.servable(CID, TAU_GRID_TRC1)?.id === id1 && m.servesOf(id1) === 2);
  const p = join(tmp, "pol.jsonl");
  m.persist(p);
  const l = PolicyMemoryACVR2.load(p);
  check("restart: load re-derives head, Merkle root and state", l.ok && l.head === m.head && l.memory.merkleRoot() === m.merkleRoot() && l.memory.servable(CID, TAU_GRID_TRC1)?.id === id1 && l.memory.servesOf(id1) === 2);
  const lines = readFileSync(p, "utf8").trim().split("\n");
  writeFileSync(join(tmp, "t1.jsonl"), lines.map((x, i) => (i === 0 ? x.replace('"tau":0.8', '"tau":0.7') : x)).join("\n"));
  check("tampered policy body is refused (id no longer re-derives)", !PolicyMemoryACVR2.load(join(tmp, "t1.jsonl")).ok);
  writeFileSync(join(tmp, "t2.jsonl"), [lines[0], ...lines.slice(2)].join("\n"));
  check("dropped event is refused (chain)", !PolicyMemoryACVR2.load(join(tmp, "t2.jsonl")).ok);
  writeFileSync(join(tmp, "t3.jsonl"), [lines[1], lines[0], ...lines.slice(2)].join("\n"));
  check("reordered events are refused", !PolicyMemoryACVR2.load(join(tmp, "t3.jsonl")).ok);
  l.memory.append("INVALIDATE", id1, "contract retired");
  check("an invalidated policy is not servable", l.memory.servable(CID, TAU_GRID_TRC1) === null && l.memory.statusOf(id1) === "invalidated");
  const b2 = body(2, id1, 0.7);
  const id2 = policyIdACVR2(b2);
  l.memory.append("REFRESH", id2, "v2", b2); l.memory.append("APPROVE", id2, "a2");
  check("REFRESH creates a superseding version that is then served", l.memory.servable(CID, TAU_GRID_TRC1)?.id === id2);
  refused = false; try { l.memory.append("REFRESH", policyIdACVR2(body(3, "f".repeat(64))), "v3", body(3, "f".repeat(64))); } catch { refused = true; }
  check("REFRESH of an unknown predecessor is refused", refused);
  check("Merkle root over hashes is order-sensitive and 'empty' for none", merkleOfHashesACVR2([]) === "empty" && merkleOfHashesACVR2(["a", "b"]) !== merkleOfHashesACVR2(["b", "a"]));
  check("policy validity: other contract or grid -> reasons", policyInvalidReasonsACVR2(b1, CID, TAU_GRID_TRC1).length === 0 && policyInvalidReasonsACVR2(b1, "x", TAU_GRID_TRC1).length === 1 && policyInvalidReasonsACVR2(b1, CID, [0.5]).length >= 1);
}

// ---- W5 oversight: relearn avoidance ----
{
  const m = new PolicyMemoryACVR2();
  const ov = new OversightACVR2(m, new AuditTrailACVR2());
  let calls = 0;
  const g1 = ov.obtain(CID, TAU_GRID_TRC1, () => { calls += 1; return body(1, null); });
  const g2 = ov.obtain(CID, TAU_GRID_TRC1, () => { calls += 1; return body(1, null); });
  const g3 = ov.obtain(CID, TAU_GRID_TRC1, () => { calls += 1; return body(1, null); });
  check("relearn only when no established decision exists; then avoided and counted", calls === 1 && g1.relearned && !g2.relearned && !g3.relearned && ov.relearns === 1 && ov.relearnAvoided === 2);
  const s = ov.serve("w", CID, TAU_GRID_TRC1);
  check("serve journals a SERVE and counts an avoided relearn", s?.id === g1.id && m.eventKinds().SERVE === 1 && ov.relearnAvoided === 3);
  check("audit trail verifies", AuditTrailACVR2.verify(ov.audit.entries) && ov.audit.entries.length >= 3);
}

// ---- W1 ledger, amortization, break-even ----
{
  const L = new LearningLedgerACVR2();
  L.add("CREATE", "p1", "x", 1e9, 1.125); L.addPriced("CREATE", "p1", "y", 5, 0.5); L.add("LOAD", "p2a", "z", 1e8, 1.25);
  check("ledger prices, totals and chain-verifies", Math.abs(L.total("CREATE") - 1.625) < 1e-12 && Math.abs(L.total() - 1.75) < 1e-12 && LearningLedgerACVR2.verify(L.entries).ok);
  const bad = L.entries.map((e, i) => (i === 1 ? { ...e, priced: 0.1 } : e));
  check("a changed ledger entry fails verification", !LearningLedgerACVR2.verify(bad).ok);
  const seq = Array.from({ length: 10 }, (_, i) => ({ workload: `w${i}`, primary: 1, baseline: 2, primaryCorrect: true, baselineCorrect: true, oneOff: i === 5 ? 0.5 : 0 }));
  const curve = cumulativeCurveACVR2(seq, 4.5);
  const be = breakEvenACVR2(curve);
  check("break-even = smallest n with cumulative primary < cumulative baseline (4.5 + n < 2n -> n = 5; one-off at 6 keeps it below)", be.n === 5 && be.sustained, JSON.stringify(be));
  check("break-even not reached is null (never extrapolated)", breakEvenACVR2(cumulativeCurveACVR2(seq, 100)).n === null);
  const bci = breakEvenBootstrapACVR2(seq, 4.5, S, 200);
  check("break-even bootstrap on a constant sequence collapses near the point value", bci.lo <= 6 && bci.hi >= 5 && bci.notReachedFraction === 0);
  const cmp = amortizedComparisonACVR2(seq, 4.5, S + 1, 200, 0.05);
  check("amortized comparison charges upfront and one-offs once", Math.abs(cmp.Cprimary - (4.5 + 10 + 0.5) / 10) < 1e-12 && cmp.Cbaseline === 2 && cmp.ciAboveZero);
}

// ---- W2 engine ----
{
  const cal = calibrateCostModelACVR2(envB, S + 2, 64);
  check("cost-model calibration measures positive finite per-action costs", Object.values(cal.model).every((x) => Number.isFinite(x) && x > 0), JSON.stringify(cal.model));
  check("choose: lowest predicted cost among feasible; reuse beats compute under a sane model", chooseACVR2(model, ["REUSE", "COMPUTE"]) === "REUSE" && chooseACVR2(model, ["PROMOTE"]) === "PROMOTE" && chooseFeasibleCheck(model));
  const fams = [{ family: "subst" as const, L: 5, k: 6 }, { family: "iid" as const, L: 4, k: 9 }, { family: "mutsubst" as const, L: 5, k: 7, mu: 0.03 }];
  let allOk = true, tallyOk = true, reproOk = true;
  fams.forEach((g, gi) => {
    const tokens = generateTokensTRC1({ ...g, seed: S + 3 + gi });
    const oracle = matHashTRC1(bigToMatTRC1(oracleProductTRC1(tokens)));
    for (let d = 0; d <= g.L; d += 1) {
      const st = new SelfStoreTRC1A(envB);
      const r = runACVR2(tokens, { kind: "fixed", depth: d }, { store: st, env: envB, rng: prngTRC1(S + 10 + d), journalPath: join(tmp, `e-${gi}-${d}.jsonl`), label: "t", policyId: "p", frozen: model, refined: model });
      if (r.ledger.valueSha256 !== oracle || r.ledger.depth !== d) allOk = false;
      const t = r.ledger.decisions;
      if (t.REUSE.count !== r.ledger.actions.REUSE || t.TRANSFER.count !== r.ledger.actions.TRANSFER || t.COMPUTE.count + t.PROMOTE.count !== r.ledger.actions.COMPUTE) tallyOk = false;
      const st2 = new SelfStoreTRC1A(envB);
      const r2 = runACVR2(tokens, { kind: "fixed", depth: d }, { store: st2, env: envB, rng: prngTRC1(S + 10 + d), journalPath: join(tmp, `f-${gi}-${d}.jsonl`), label: "t", policyId: "p", frozen: model, refined: { ...model, admitNs: 9e9, leafComputeNs: 1 } });
      const det = (x: typeof r) => JSON.stringify([x.ledger.valueSha256, x.ledger.depth, x.ledger.actions, x.ledger.ops.total, x.ledger.merkleRoot, Object.values(x.ledger.decisions).map((v) => v.count)]);
      if (det(r) !== det(r2)) reproOk = false;
    }
  });
  check("engine: every outcome equals the oracle at every fixed depth", allOk);
  check("engine: decision tally agrees with the action ledger (REUSE, TRANSFER, COMPUTE + PROMOTE)", tallyOk);
  check("engine: deterministic outputs do not depend on the session's refined model (decisions use the frozen policy model)", reproOk);
  // reuse across a restart: second workload of a stream reuses; after reload, a TRANSFER from Environment A
  const tokens = generateTokensTRC1({ family: "subst", L: 5, k: 6, seed: S + 7, ruleSeed: S + 8 });
  const stA = new SelfStoreTRC1A(envA);
  const jp = join(tmp, "restart.jsonl");
  runACVR2(tokens, 0.5, { store: stA, env: envA, rng: prngTRC1(S + 9), journalPath: jp, label: "a", policyId: "p", frozen: model, refined: model });
  const lb = SelfStoreTRC1A.load(jp, envB);
  const rb = runACVR2(tokens, 0.5, { store: lb.store, env: envB, rng: prngTRC1(S + 9), journalPath: jp, label: "b", policyId: "p", frozen: model, refined: model });
  check("engine: after a restart in another environment, admitted records are TRANSFERred, not recomputed", lb.ok && rb.ledger.decisions.TRANSFER.count > 0 && rb.ledger.decisions.PROMOTE.count === 0 && rb.ledger.valueSha256 === matHashTRC1(bigToMatTRC1(oracleProductTRC1(tokens))));
  const ab = runACVR2(tokens, 0.5, { store: new SelfStoreTRC1A(envB), env: envB, rng: prngTRC1(S + 9), journalPath: join(tmp, "ab.jsonl"), label: "x", policyId: "p", frozen: model, refined: model, contract: { ...WORKLOAD_CONTRACT_TRC1, version: 99 } });
  check("engine: a contract failure is ABSTAINed (no execution, unmet: value is never the oracle)", ab.ledger.abstained && ab.ledger.decisions.ABSTAIN.count === 1 && ab.ledger.valueSha256 === "abstained");
  check("engine: predicted-vs-actual record per workload", rb.ledger.prediction.actualNs > 0 && rb.ledger.prediction.frozenNs > 0);
  const rec: RunRecordTRC1 = { ledger: rb.ledger, workload: "w", stream: "s", position: 0, unseen: false, L: 5, arm: "E", order: 0, priced: 0, correct: true, oracleSha256: "" };
  check("TRC-1's deterministicOf still applies to engine runs (evaluateTRC1 compatibility)", typeof deterministicOfTRC1(rec).ops === "number");
}

// ---- protocol, seeds, sealing ----
{
  const s = suiteACVR2("run");
  check("sequence sizes: S1 44, S2 44, N 88, unseen 28", s.s1.length === 44 && s.s2.length === 44 && s.s1.length + s.s2.length === THRESHOLDS_ACVR2.sequenceN && [...s.s1, ...s.s2].filter((w) => w.unseen).length === THRESHOLDS_ACVR2.unseenN, `${s.s1.length} ${s.s2.length}`);
  let ok = true; try { TAKEN_NUMBERS_ACVR2_CHECK(); } catch { ok = false; }
  check("every declared seed (dev, S1, S2, calibration) is fresh and in its block", ok);
  check("S2 streams are new (fresh ruleSeeds) with the same shapes", new Set(s.s2.map((w) => w.gen.ruleSeed)).size === 12 && s.s2.every((w) => !s.s1.some((x) => x.gen.ruleSeed === w.gen.ruleSeed)));
  check("ten amendment gates plus the noise rule are declared, distinctly named A1-A10", AMENDMENT_GATES_ACVR2.filter((g) => /^A\d+ /.test(g)).length === 10 && THRESHOLDS_ACVR2.minRelativeMargin === 0.05);
  const sealed = sealedFilesACVR2(root);
  check("sealed files cover the engine, workspace, workbench, M1/M2 and the launcher", ["src/engine/acvr2/engine-acvr2.ts", "src/workspace/economics/amortization.ts", "src/workbench/execution/executor.ts", "src/lib/capability/engine/trc1a/self-trc1a.ts", "scripts/experiments/trc1-acvr2.ts"].every((f) => sealed.includes(f)));
  const same = PINNED_TRC1_FILES_TRC1A.every((rel) => readFileSync(join(root, rel), "utf8") === execFileSync("git", ["show", `${BASE_COMMIT_TRC1A}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  check("every original TRC-1 file and fixture is byte-identical to TRC-1's head", same);
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\ncheck:trc1-acvr2-tdd ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
