/**
 * TRC-1 + ACVR-2 — W3 persistent policy memory. Durable, content-addressed, Merkle-chained memory of learned policies
 * and of every policy lifecycle event (CREATE, APPROVE, SERVE, REFRESH, INVALIDATE):
 *  - a policy is a content-addressed record: its id is sha256 over its canonical body, so the same learned decision has
 *    the same id in every session and a changed body is a different policy;
 *  - every event is one line of an append-only journal; each line's hash covers its sequence number, the previous line's
 *    hash, its kind, its policy id, its detail and (for CREATE) the policy body; the Merkle root over all event hashes
 *    is the memory's provenance digest;
 *  - load (restart or recovery) re-derives every policy id and every chain link and refuses the whole file on any
 *    mismatch, an event for an unknown policy, an APPROVE before CREATE or a SERVE of a policy that is not approved or
 *    has been invalidated;
 *  - versioning: a REFRESH creates a new version that supersedes an earlier one; INVALIDATE retires a version for good.
 * Only deterministic events are journaled (no timings), so an independent replay reproduces the same journal head.
 */
import { hash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { stableJson } from "@/lib/capability/engine/hash";

const sha = (s: string) => hash("sha256", s, "hex");

/** Content id of any canonical body (sorted-key JSON). */
export const contentIdACVR2 = (kind: string, body: unknown) => sha(`${kind}|${stableJson(body)}`);

/** Binary Merkle root over hashes (last node duplicated on odd levels); "empty" for none. */
export function merkleOfHashesACVR2(hashes: readonly string[]): string {
  if (hashes.length === 0) return "empty";
  let level = [...hashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(sha(`node|${level[i]!}|${level[i + 1] ?? level[i]!}`));
    level = next;
  }
  return level[0]!;
}

export type CostModelACVR2 = {
  /** ns per unit decision or step, measured; the policy freezes one copy for decisions, sessions refine a copy for predictions */
  readonly leafComputeNs: number;
  readonly tetComputeNs: number;
  readonly admitNs: number;
  readonly foldNs: number;
  readonly reconstructNsPerToken: number;
  readonly persistNsPerRecord: number;
};

export type PolicyBodyACVR2 = {
  readonly kind: "stopping-policy";
  readonly version: number;
  readonly supersedes: string | null;
  readonly contractId: string;
  readonly tauGrid: readonly number[];
  readonly tau: number;
  readonly devDepths: readonly number[];
  readonly devSweepDigest: string;
  readonly costModel: CostModelACVR2;
  readonly createdIn: { readonly backend: string; readonly machineSha256: string };
};
export const policyIdACVR2 = (b: PolicyBodyACVR2) => contentIdACVR2("policy", b);

export type PolicyEventKindACVR2 = "CREATE" | "APPROVE" | "SERVE" | "REFRESH" | "INVALIDATE";
export type PolicyEventACVR2 = { readonly seq: number; readonly prev: string; readonly kind: PolicyEventKindACVR2; readonly policyId: string; readonly detail: string; readonly body: PolicyBodyACVR2 | null; readonly hash: string };
const eventHash = (e: Omit<PolicyEventACVR2, "hash">) => sha(`pevt|${e.seq}|${e.prev}|${e.kind}|${e.policyId}|${e.detail}|${e.body ? stableJson(e.body) : ""}`);

export type PolicyStatusACVR2 = "created" | "approved" | "invalidated";

export class PolicyMemoryACVR2 {
  private readonly events: PolicyEventACVR2[] = [];
  private readonly bodies = new Map<string, PolicyBodyACVR2>();
  private readonly status = new Map<string, PolicyStatusACVR2>();
  private readonly serves = new Map<string, number>();
  private pending: PolicyEventACVR2[] = [];
  head = "genesis";

  get size(): number { return this.events.length; }
  get policies(): number { return this.bodies.size; }
  statusOf(id: string): PolicyStatusACVR2 | null { return this.status.get(id) ?? null; }
  bodyOf(id: string): PolicyBodyACVR2 | null { return this.bodies.get(id) ?? null; }
  servesOf(id: string): number { return this.serves.get(id) ?? 0; }
  merkleRoot(): string { return merkleOfHashesACVR2(this.events.map((e) => e.hash)); }
  eventKinds(): Record<PolicyEventKindACVR2, number> {
    const out: Record<PolicyEventKindACVR2, number> = { CREATE: 0, APPROVE: 0, SERVE: 0, REFRESH: 0, INVALIDATE: 0 };
    for (const e of this.events) out[e.kind] += 1;
    return out;
  }

  /** Legality of an event against the current state (shared by append and load). */
  private check(kind: PolicyEventKindACVR2, policyId: string, body: PolicyBodyACVR2 | null): string | null {
    if (kind === "CREATE" || kind === "REFRESH") {
      if (!body) return `${kind} without a policy body`;
      if (policyIdACVR2(body) !== policyId) return `${kind} policy id does not re-derive from its body`;
      if (this.bodies.has(policyId)) return `${kind} of an existing policy`;
      if (kind === "REFRESH" && (!body.supersedes || !this.bodies.has(body.supersedes))) return "REFRESH must supersede a known policy";
      if (kind === "CREATE" && body.supersedes !== null) return "CREATE cannot supersede";
      return null;
    }
    if (body) return `${kind} carries a body`;
    const st = this.status.get(policyId);
    if (!st) return `${kind} of an unknown policy`;
    if (kind === "APPROVE") return st === "created" ? null : `APPROVE of a ${st} policy`;
    if (kind === "SERVE") return st === "approved" ? null : `SERVE of a ${st} policy`;
    return st === "invalidated" ? "INVALIDATE of an invalidated policy" : null;
  }
  private apply(e: PolicyEventACVR2): void {
    if (e.body) { this.bodies.set(e.policyId, e.body); this.status.set(e.policyId, "created"); }
    if (e.kind === "APPROVE") this.status.set(e.policyId, "approved");
    if (e.kind === "INVALIDATE") this.status.set(e.policyId, "invalidated");
    if (e.kind === "SERVE") this.serves.set(e.policyId, (this.serves.get(e.policyId) ?? 0) + 1);
    this.events.push(e);
    this.head = e.hash;
  }

  append(kind: PolicyEventKindACVR2, policyId: string, detail: string, body: PolicyBodyACVR2 | null = null): PolicyEventACVR2 {
    const bad = this.check(kind, policyId, body);
    if (bad) throw new Error(`policy memory refused: ${bad}`);
    const base = { seq: this.events.length, prev: this.head, kind, policyId, detail, body };
    const e = Object.freeze({ ...base, hash: eventHash(base) });
    this.apply(e);
    this.pending.push(e);
    return e;
  }

  /** Latest approved, not invalidated policy for this contract and grid (null: no established decision). */
  servable(contractId: string, tauGrid: readonly number[]): { id: string; body: PolicyBodyACVR2 } | null {
    let best: { id: string; body: PolicyBodyACVR2 } | null = null;
    for (const [id, body] of this.bodies) {
      if (this.status.get(id) !== "approved" || body.contractId !== contractId || stableJson(body.tauGrid) !== stableJson(tauGrid)) continue;
      if (!best || body.version > best.body.version) best = { id, body };
    }
    return best;
  }

  /** Append pending events to the journal file (one line each). */
  persist(path: string): { lines: number; bytes: number } {
    if (this.pending.length === 0) return { lines: 0, bytes: 0 };
    const text = this.pending.map((e) => JSON.stringify(e)).join("\n") + "\n";
    appendFileSync(path, text);
    const lines = this.pending.length;
    this.pending = [];
    return { lines, bytes: Buffer.byteLength(text) };
  }

  /** Restart / recovery: re-verify every line; any mismatch refuses the whole file. */
  static load(path: string): { ok: boolean; reasons: string[]; memory: PolicyMemoryACVR2; events: number; head: string } {
    const m = new PolicyMemoryACVR2();
    if (!existsSync(path)) return { ok: false, reasons: ["no policy journal"], memory: m, events: 0, head: m.head };
    const lines = readFileSync(path, "utf8").split("\n").filter((l) => l.length > 0);
    const reasons: string[] = [];
    for (const [i, line] of lines.entries()) {
      let e: PolicyEventACVR2;
      try { e = JSON.parse(line) as PolicyEventACVR2; } catch { reasons.push(`line ${i} is not JSON`); break; }
      if (e.seq !== i) { reasons.push(`line ${i} has seq ${e.seq}`); break; }
      if (e.prev !== m.head) { reasons.push(`line ${i} breaks the chain`); break; }
      if (eventHash({ seq: e.seq, prev: e.prev, kind: e.kind, policyId: e.policyId, detail: e.detail, body: e.body }) !== e.hash) { reasons.push(`line ${i} hash mismatch`); break; }
      const bad = m.check(e.kind, e.policyId, e.body);
      if (bad) { reasons.push(`line ${i}: ${bad}`); break; }
      m.apply(Object.freeze(e));
    }
    if (reasons.length) return { ok: false, reasons, memory: new PolicyMemoryACVR2(), events: 0, head: "genesis" };
    return { ok: true, reasons, memory: m, events: m.size, head: m.head };
  }
}
