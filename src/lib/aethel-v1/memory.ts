/**
 * Aethel Node v1.0 — persistent verified memory. A hash-chained, versioned experience ledger stored as JSON lines.
 * Every entry carries the SHA-256 of its canonical content and the recorded hash of the entry before it. Loading recomputes
 * every hash and refuses entries whose content was changed, whose schema does not match, or whose line does not parse; a
 * refused entry is never reused. Storage is text in and text out, so the same module runs in the browser and in Node; the
 * acceptance drive writes the text to a file in one process and reloads it in a fresh process.
 */
import { canonicalLine, sha256Hex } from "./sha256";
import type { FamilyId, SizeClass } from "./workloads";

export const MEMORY_SCHEMA = "aethel-v1/memory@1";

export type ObservationRecord = {
  readonly type: "observation";
  readonly context: string;
  readonly family: FamilyId;
  readonly sizeClass: SizeClass;
  readonly arm: string;
  readonly size: number;
  readonly ops: number;
  readonly measuredMs: number;
  readonly msPerOp: number;
  readonly outputHash: string;
  readonly certificate: "pass";
  readonly environment: string;
  readonly objectiveId: string;
};
export type InvalidationRecord = { readonly type: "invalidation"; readonly context: string; readonly arm: string; readonly reason: string; readonly objectiveId: string };
export type MemoryRecord = ObservationRecord | InvalidationRecord;

export type MemoryEntry = {
  readonly schema: string;
  readonly seq: number;
  readonly key: string;
  readonly version: number;
  readonly prevHash: string;
  readonly record: MemoryRecord;
  readonly entryHash: string;
};

export type Refusal = { readonly line: number; readonly reason: "content-hash-mismatch" | "schema-mismatch" | "unparseable" | "chain-break" };
export type LoadReport = { readonly lines: number; readonly accepted: number; readonly refused: readonly Refusal[]; /** Recorded entry hashes of the accepted lines, in file order. */ readonly acceptedEntryHashes: readonly string[] };

const GENESIS = "0".repeat(64);

export function keyOf(context: string, arm: string): string {
  return sha256Hex(`${context}|${arm}`);
}

function entryHashOf(e: Omit<MemoryEntry, "entryHash">): string {
  return sha256Hex(canonicalLine({ schema: e.schema, seq: e.seq, key: e.key, version: e.version, prevHash: e.prevHash, record: e.record }));
}

type KeyState = { observations: ObservationRecord[]; invalidated: boolean; loaded: boolean };

export class VerifiedMemory {
  private entries: MemoryEntry[] = [];
  private state = new Map<string, KeyState>();
  private versions = new Map<string, number>();

  get size(): number {
    return this.entries.length;
  }

  get headHash(): string {
    return this.entries.length ? this.entries[this.entries.length - 1].entryHash : GENESIS;
  }

  append(record: MemoryRecord): MemoryEntry {
    const key = keyOf(record.context, record.arm);
    const version = (this.versions.get(key) ?? 0) + 1;
    const base = { schema: MEMORY_SCHEMA, seq: this.entries.length, key, version, prevHash: this.headHash, record };
    const entry: MemoryEntry = { ...base, entryHash: entryHashOf(base) };
    this.apply(entry, false);
    return entry;
  }

  private apply(entry: MemoryEntry, loaded: boolean): void {
    this.entries.push(entry);
    this.versions.set(entry.key, entry.version);
    const st = this.state.get(entry.key) ?? { observations: [], invalidated: false, loaded };
    if (entry.record.type === "invalidation") { st.observations = []; st.invalidated = true; }
    else { st.observations.push(entry.record); st.invalidated = false; st.loaded = st.loaded && loaded; }
    this.state.set(entry.key, st);
  }

  observations(context: string, arm: string): readonly ObservationRecord[] {
    return this.state.get(keyOf(context, arm))?.observations ?? [];
  }

  /** True when the evidence for this (context, arm) came only from a loaded file (reuse across a process restart). */
  isLoadedOnly(context: string, arm: string): boolean {
    return this.state.get(keyOf(context, arm))?.loaded ?? false;
  }

  /** Arms with current (not invalidated) verified observations in a context. */
  armsWithEvidence(context: string): readonly string[] {
    const arms = new Set<string>();
    for (const e of this.entries) if (e.record.context === context) arms.add(e.record.arm);
    return [...arms].filter((a) => this.observations(context, a).length > 0).sort();
  }

  /** Current verified observations of one arm across every context of a family. */
  familyArmObservations(family: string, arm: string): readonly ObservationRecord[] {
    const out: ObservationRecord[] = [];
    const contexts = new Set<string>();
    for (const e of this.entries) if (e.record.type === "observation" && e.record.family === family && e.record.arm === arm) contexts.add(e.record.context);
    for (const c of contexts) out.push(...this.observations(c, arm));
    return out;
  }

  wasInvalidated(context: string, arm: string): boolean {
    return this.entries.some((e) => e.record.type === "invalidation" && e.record.context === context && e.record.arm === arm);
  }

  all(): readonly MemoryEntry[] {
    return this.entries;
  }

  /** Recompute every hash and the chain; true when the in-memory ledger is intact. */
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

  /**
   * Load JSON-lines text. Entries are re-hashed; a refused entry is skipped and reported. The chain continues through the
   * recorded hash of a refused entry so one corrupted record cannot hide the rest. Accepted entries keep their original
   * sequence numbers in the report and are re-sequenced in the loaded ledger.
   */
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
      if (!e || typeof e !== "object" || e.schema !== MEMORY_SCHEMA || typeof e.entryHash !== "string" || !e.record) { refused.push({ line: idx, reason: "schema-mismatch" }); return; }
      if (e.prevHash !== prevRecorded) { refused.push({ line: idx, reason: "chain-break" }); prevRecorded = e.entryHash; return; }
      prevRecorded = e.entryHash;
      if (entryHashOf(e) !== e.entryHash || keyOf(e.record.context, e.record.arm) !== e.key) { refused.push({ line: idx, reason: "content-hash-mismatch" }); return; }
      accepted.push(e);
    });
    for (const e of accepted) {
      const rebuilt = { schema: MEMORY_SCHEMA, seq: memory.entries.length, key: e.key, version: (memory.versions.get(e.key) ?? 0) + 1, prevHash: memory.headHash, record: e.record };
      memory.apply({ ...rebuilt, entryHash: entryHashOf(rebuilt) }, true);
    }
    return { memory, report: { lines: lines.length, accepted: accepted.length, refused, acceptedEntryHashes: accepted.map((e) => e.entryHash) } };
  }
}
