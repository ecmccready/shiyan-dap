/**
 * TRC-1 + ACVR-2 — W3 policy-memory probes (run in P4, Environment B, after the sequence; their own costs are measured
 * and reported in the probe detail, never charged to an arm). They work on copies of the live policy journal so the
 * measured journal is untouched.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { PolicyMemoryACVR2, type PolicyBodyACVR2 } from "@/engine/memory/policy-memory";
import { policyInvalidReasonsACVR2 } from "@/engine/policy/policy";
import { AuditTrailACVR2 } from "@/workspace/audit/audit-trail";
import { OversightACVR2 } from "@/workspace/oversight/oversight";
import type { PolicyProbeACVR2 } from "@/workbench/results/records";

export function policyMemoryProbesACVR2(a: { journal: string; scratchBase: string; contractId: string; grid: readonly number[]; liveHead: string; liveId: string; relearn: (supersedes: string) => { body: PolicyBodyACVR2; ns: number } }): PolicyProbeACVR2[] {
  const out: PolicyProbeACVR2[] = [];
  const P = (name: string, pass: boolean, detail?: string) => out.push({ group: "policy-memory", name, pass, detail });
  // restart / recovery: a fresh load of the live journal reproduces its head and serves the same policy
  const re = PolicyMemoryACVR2.load(a.journal);
  P("restart-reload-same-head-and-policy", re.ok && re.head === a.liveHead && re.memory.servable(a.contractId, a.grid)?.id === a.liveId, `head ${re.head.slice(0, 12)}`);
  // relearn avoidance: two requests for the established decision; the learner must never run
  let calls = 0;
  const ov = new OversightACVR2(re.memory, new AuditTrailACVR2());
  const t0 = process.hrtime.bigint();
  const g1 = ov.obtain(a.contractId, a.grid, () => { calls += 1; throw new Error("relearn must not run"); });
  const g2 = ov.obtain(a.contractId, a.grid, () => { calls += 1; throw new Error("relearn must not run"); });
  const lookupNs = Number(process.hrtime.bigint() - t0);
  P("relearn-avoided-for-established-decision", calls === 0 && !g1.relearned && !g2.relearned && g1.id === a.liveId && g2.id === a.liveId && ov.relearnAvoided === 2 && ov.relearns === 0, `2 requests, learner calls ${calls}, lookup ${lookupNs} ns`);
  // contract change: the policy is not valid for another contract and nothing is served for it
  P("contract-change-invalidates", policyInvalidReasonsACVR2(re.memory.bodyOf(a.liveId)!, `${a.contractId}-other`, a.grid).includes("workload contract changed") && re.memory.servable(`${a.contractId}-other`, a.grid) === null);
  // invalidation: on a copy, INVALIDATE the live policy; SERVE is refused; the next request relearns exactly once (REFRESH, superseding), approved, served
  const copy = `${a.scratchBase}-invalidate.jsonl`;
  copyFileSync(a.journal, copy);
  const c = PolicyMemoryACVR2.load(copy);
  const ov2 = new OversightACVR2(c.memory, new AuditTrailACVR2());
  ov2.invalidate(a.liveId, "probe: invalidated by the Workspace");
  let serveRefused = false;
  try { c.memory.append("SERVE", a.liveId, "probe"); } catch { serveRefused = true; }
  let relearnNs = 0;
  let calls2 = 0;
  const g3 = ov2.obtain(a.contractId, a.grid, () => { calls2 += 1; const r = a.relearn(a.liveId); relearnNs = r.ns; return r.body; });
  c.memory.persist(copy);
  const c2 = PolicyMemoryACVR2.load(copy);
  P("invalidated-policy-refused-then-relearned-once", serveRefused && calls2 === 1 && g3.relearned && g3.body.supersedes === a.liveId && g3.body.version === 2 && c2.ok && c2.memory.servable(a.contractId, a.grid)?.id === g3.id && c2.memory.statusOf(a.liveId) === "invalidated", `relearn cost ${relearnNs} ns (probe only, not charged to an arm)`);
  // tamper: change the learned tau inside the CREATE line of a copy; the whole file is refused
  const tam = `${a.scratchBase}-tamper.jsonl`;
  const lines = readFileSync(a.journal, "utf8").split("\n");
  const ci = lines.findIndex((l) => l.includes('"kind":"CREATE"'));
  lines[ci] = lines[ci]!.replace(/"tau":([0-9.]+)/, (_m, x: string) => `"tau":${x === "0.5" ? "0.6" : "0.5"}`);
  writeFileSync(tam, lines.join("\n"));
  const t = PolicyMemoryACVR2.load(tam);
  P("tampered-policy-journal-refused", !t.ok && t.reasons.length > 0, t.reasons[0]);
  // a dropped line breaks the chain
  const drop = `${a.scratchBase}-drop.jsonl`;
  const ls = readFileSync(a.journal, "utf8").split("\n").filter(Boolean);
  writeFileSync(drop, [ls[0], ...ls.slice(2)].join("\n") + "\n");
  P("dropped-event-refused", !PolicyMemoryACVR2.load(drop).ok);
  return out;
}
