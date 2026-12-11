/**
 * TRC-1 + ACVR-2 — W5 audit trail (Workspace). Every supervisory act (policy approval, serving, refresh, invalidation,
 * cost-model refinement, drift flags, allocation of a phase to an environment) and every evidence hand-off from the
 * Workbench is one hash-chained entry. The trail is written into each phase's raw output and re-verified by the check.
 */
import { hash } from "node:crypto";

export type AuditActorACVR2 = "workspace" | "workbench";
export type AuditEntryACVR2 = { readonly seq: number; readonly actor: AuditActorACVR2; readonly act: string; readonly subject: string; readonly detail: string; readonly prev: string; readonly hash: string };
const sha = (s: string) => hash("sha256", s, "hex");
const h = (e: Omit<AuditEntryACVR2, "hash">) => sha(`audit|${e.seq}|${e.prev}|${e.actor}|${e.act}|${e.subject}|${e.detail}`);

export class AuditTrailACVR2 {
  readonly entries: AuditEntryACVR2[] = [];
  get head(): string { return this.entries.length ? this.entries[this.entries.length - 1]!.hash : "genesis"; }
  record(actor: AuditActorACVR2, act: string, subject: string, detail = ""): void {
    const base = { seq: this.entries.length, actor, act, subject, detail, prev: this.head };
    this.entries.push(Object.freeze({ ...base, hash: h(base) }));
  }
  static verify(entries: readonly AuditEntryACVR2[]): boolean {
    let prev = "genesis";
    return entries.every((e, i) => { const ok = e.seq === i && e.prev === prev && h({ seq: e.seq, actor: e.actor, act: e.act, subject: e.subject, detail: e.detail, prev: e.prev }) === e.hash; prev = e.hash; return ok; });
  }
  counts(): Record<string, number> { const o: Record<string, number> = {}; for (const e of this.entries) o[`${e.actor}:${e.act}`] = (o[`${e.actor}:${e.act}`] ?? 0) + 1; return o; }
}
