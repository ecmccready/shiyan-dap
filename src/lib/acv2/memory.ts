/**
 * ACV-2 — persistent verified memory: a hash-chained, versioned experience ledger stored as JSON lines (schema
 * acv2/memory@1). Every entry carries the SHA-256 of its canonical content and the recorded hash of the entry before it.
 * Loading recomputes every hash and refuses entries whose content was changed, whose schema does not match, or whose
 * line does not parse; a refused entry is never reused. Invalidations are family-wide: a strategy caught producing a
 * wrong output is never selected again in that family.
 */
import { canonicalLine, sha256Hex } from "../aethel-v1/sha256";

export const ACV2_MEMORY_SCHEMA = "acv2/memory@1";

export type ObservationRecord = {
  readonly type: "observation";
  readonly context: string;
  readonly family: string;
  readonly arm: string;
  readonly size: number;
  readonly work: number;
  readonly measuredMs: number;
  readonly msPerWork: number;
  readonly scale: "full" | "probe";
  readonly outputHash: string;
  readonly verified: "certificate" | "equivalence";
  readonly environment: string;
  readonly objectiveId: string;
};
export type InvalidationRecord = { readonly type: "invalidation"; readonly context: string; readonly family: string; readonly arm: string; readonly reason: string; readonly objectiveId: string };
export type MemoryRecord = ObservationRecord | InvalidationRecord;
export type MemoryEntry = { readonly schema: string; readonly seq: number; readonly key: string; readonly version: number; readonly prevHash: string; readonly record: MemoryRecord; readonly entryHash: string };
export type Refusal = { readonly line: number; readonly reason: "content-hash-mismatch" | "schema-mismatch" | "unparseable" | "chain-break" };
export type LoadReport = { readonly lines: number; readonly accepted: number; readonly refused: readonly Refusal[]; readonly acceptedEntryHashes: readonly string[] };

const GENESIS = "0".repeat(64);
export function keyOf(context: string, arm: string): string {
  return sha256Hex(`${context}|${arm}`);
}
function entryHashOf(e: Omit<MemoryEntry, "entryHash">): string {
  return sha256Hex(canonicalLine({ schema: e.schema, seq: e.seq, key: e.key, version: e.version, prevHash: e.prevHash, record: e.record }));
}

export class VerifiedMemory {
  private entries: MemoryEntry[] = [];
  private versions = new Map<string, number>();
  private obs = new Map<string, ObservationRecord[]>();
  private loadedKeys = new Set<string>();
  private loadedRecords = new WeakSet<ObservationRecord>();
  private invalid = new Set<string>();

  get size(): number {
    return this.entries.length;
  }
  get headHash(): string {
    return this.entries.length ? this.entries[this.entries.length - 1].entryHash : GENESIS;
  }
  append(record: MemoryRecord): MemoryEntry {
    const key = keyOf(record.context, record.arm);
    const base = { schema: ACV2_MEMORY_SCHEMA, seq: this.entries.length, key, version: (this.versions.get(key) ?? 0) + 1, prevHash: this.headHash, record };
    const entry: MemoryEntry = { ...base, entryHash: entryHashOf(base) };
    this.apply(entry, false);
    return entry;
  }
  private apply(entry: MemoryEntry, loaded: boolean): void {
    this.entries.push(entry);
    this.versions.set(entry.key, entry.version);
    const r = entry.record;
    if (r.type === "invalidation") { this.invalid.add(`${r.family}|${r.arm}`); return; }
    const list = this.obs.get(entry.key) ?? [];
    list.push(r);
    this.obs.set(entry.key, list);
    if (loaded) this.loadedRecords.add(r);
    if (loaded) this.loadedKeys.add(entry.key); else if (r.scale === "full") this.loadedKeys.delete(entry.key);
  }
  /** Verified observations of (context, arm) at one scale; empty once the strategy is invalidated in its family. */
  observations(context: string, arm: string, scale: "full" | "probe" = "full"): readonly ObservationRecord[] {
    const list = this.obs.get(keyOf(context, arm)) ?? [];
    if (list.length && this.invalid.has(`${list[0].family}|${arm}`)) return [];
    return list.filter((o) => o.scale === scale);
  }
  isLoadedOnly(context: string, arm: string): boolean {
    return this.loadedKeys.has(keyOf(context, arm));
  }
  /** Whether the most recent `window` full-scale observations (those a decision scores) include evidence reloaded from a previous process. */
  loadedInWindow(context: string, arm: string, window: number): boolean {
    return this.observations(context, arm).slice(-window).some((o) => this.loadedRecords.has(o));
  }
  isInvalidated(family: string, arm: string): boolean {
    return this.invalid.has(`${family}|${arm}`);
  }
  /** Arms with current full-scale evidence in a context. */
  armsWithEvidence(context: string): readonly string[] {
    const arms = new Set<string>();
    for (const e of this.entries) if (e.record.type === "observation" && e.record.context === context) arms.add(e.record.arm);
    return [...arms].filter((a) => this.observations(context, a).length > 0).sort();
  }
  /** Current observations (both scales) of one arm across the contexts of a family whose descriptor matches. */
  familyObservations(family: string, descriptor: string, arm: string): readonly ObservationRecord[] {
    if (this.invalid.has(`${family}|${arm}`)) return [];
    const out: ObservationRecord[] = [];
    for (const e of this.entries) { const r = e.record; if (r.type === "observation" && r.family === family && r.arm === arm && r.context.endsWith(`|${descriptor}`)) out.push(r); }
    return out;
  }
  /** Contexts (of every family) holding full-scale evidence. */
  contexts(): readonly string[] {
    const s = new Set<string>();
    for (const e of this.entries) if (e.record.type === "observation" && e.record.scale === "full") s.add(e.record.context);
    return [...s].sort();
  }
  hasFamilyEvidence(family: string): boolean {
    return this.entries.some((e) => e.record.type === "observation" && e.record.family === family);
  }
  all(): readonly MemoryEntry[] {
    return this.entries;
  }
  verifyChain(): boolean {
    let prev = GENESIS;
    for (let i = 0; i < this.entries.length; i += 1) {
      const e = this.entries[i];
      if (e.seq !== i || e.prevHash !== prev || entryHashOf(e) !== e.entryHash) return false;
      prev = e.entryHash;
    }
    return true;
  }
  serialize(): string {
    return this.entries.map((e) => canonicalLine(e)).join("\n") + (this.entries.length ? "\n" : "");
  }
  static load(text: string): { memory: VerifiedMemory; report: LoadReport } {
    const memory = new VerifiedMemory();
    const refused: Refusal[] = [];
    const lines = text.split("\n").filter((l) => l.length > 0);
    let prevRecorded = GENESIS;
    const accepted: MemoryEntry[] = [];
    lines.forEach((line, idx) => {
      let parsed: unknown;
      try { parsed = JSON.parse(line); } catch { refused.push({ line: idx, reason: "unparseable" }); return; }
      const e = parsed as MemoryEntry;
      if (!e || typeof e !== "object" || e.schema !== ACV2_MEMORY_SCHEMA || typeof e.entryHash !== "string" || !e.record) { refused.push({ line: idx, reason: "schema-mismatch" }); return; }
      if (e.prevHash !== prevRecorded) { refused.push({ line: idx, reason: "chain-break" }); prevRecorded = e.entryHash; return; }
      prevRecorded = e.entryHash;
      if (entryHashOf(e) !== e.entryHash || keyOf(e.record.context, e.record.arm) !== e.key) { refused.push({ line: idx, reason: "content-hash-mismatch" }); return; }
      accepted.push(e);
    });
    for (const e of accepted) {
      const rebuilt = { schema: ACV2_MEMORY_SCHEMA, seq: memory.entries.length, key: e.key, version: (memory.versions.get(e.key) ?? 0) + 1, prevHash: memory.headHash, record: e.record };
      memory.apply({ ...rebuilt, entryHash: entryHashOf(rebuilt) }, true);
    }
    return { memory, report: { lines: lines.length, accepted: accepted.length, refused, acceptedEntryHashes: accepted.map((e) => e.entryHash) } };
  }
}
