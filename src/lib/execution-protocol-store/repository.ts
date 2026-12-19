/**
 * aethel.execution-store/1 - Postgres-ready repository contract and durable implementations (M173).
 *
 * ExecutionProtocolRepository is an async interface so a future Neon Postgres adapter can drop in
 * behind the exact same contract without changing callers.
 *
 *   appendReceipt              verifies the receipt seal, routes to the CPU_LIVE or
 *                              VIRTUAL_RESEARCH_SIMULATION_ONLY partition, idempotent for an identical
 *                              duplicate receiptId, rejects a conflicting duplicate receiptId.
 *   listReceipts               filter by providerClass, familyId, verified, limit; re-verifies seals.
 *   savePolicySnapshot         verifies the Workspace A policy seal; atomic, versioned, monotonic sequence.
 *   loadLatestPolicySnapshot   re-verifies the policy seal on load; tampered storage raises a typed error.
 *   getLedgerSummary           strictly separated accounting summary for one partition.
 *   commitReceiptAndPolicy     atomic commit of one sealed receipt plus the updated policy snapshot.
 *
 * Implementations: InMemoryExecutionRepository and FileSystemExecutionRepository (JSONL receipt logs
 * cpu-live-receipts.jsonl / virtual-research-receipts.jsonl, write-temp-rename policy snapshots,
 * write-ahead commit journal for receipt + policy atomicity).
 */
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deepFreeze, hashOf, type ExecutionFamilyId, type ProviderClass } from "../execution-protocol/contract";
import { canonicalLine } from "../aethel-v1/sha256";
import { verifyReceiptSeal, type ExecutionReceipt } from "../execution-protocol/receipt";
import { WorkspaceASelfEngine } from "../execution-protocol/workspace-a-self";
import {
  buildCpuLiveLedger,
  buildVirtualResearchLedger,
  type LedgerCertification,
} from "./accounting";

export const POLICY_SNAPSHOT_SCHEMA = "aethel.execution-store-policy-snapshot/1" as const;
export const COMMIT_JOURNAL_SCHEMA = "aethel.execution-store-commit-journal/1" as const;

export const CPU_LIVE_RECEIPT_LOG = "cpu-live-receipts.jsonl" as const;
export const VIRTUAL_RESEARCH_RECEIPT_LOG = "virtual-research-receipts.jsonl" as const;
export const POLICY_SNAPSHOT_DIR = "policy-snapshots" as const;
export const COMMIT_JOURNAL_FILE = "commit-journal.json" as const;

export type StoreErrorCode =
  | "REJECTED_RECEIPT_SEAL_MISMATCH"
  | "REJECTED_RECEIPT_SUBSTRATE_TAG_MISMATCH"
  | "REJECTED_LEDGER_PARTITION_MISMATCH"
  | "REJECTED_DUPLICATE_CONFLICTING_RECEIPT"
  | "REJECTED_POLICY_SEAL_MISMATCH_TAMPER_DETECTED"
  | "REJECTED_STORAGE_TAMPER_DETECTED"
  | "REJECTED_POLICY_SEQUENCE_NOT_MONOTONIC";

export class ExecutionStoreError extends Error {
  readonly code: StoreErrorCode;
  readonly detail: string;
  constructor(code: StoreErrorCode, detail: string) {
    super(code + ": " + detail);
    this.code = code;
    this.detail = detail;
    this.name = "ExecutionStoreError";
  }
}

export interface ReceiptListFilter {
  readonly providerClass?: ProviderClass;
  readonly familyId?: ExecutionFamilyId;
  readonly verified?: boolean;
  readonly limit?: number;
}

export type AppendReceiptResult =
  | {
      readonly ok: true;
      readonly status: "APPENDED" | "IDEMPOTENT_DUPLICATE";
      readonly receiptId: string;
      readonly receiptSha256: string;
      readonly partition: ProviderClass;
      readonly partitionCount: number;
    }
  | { readonly ok: false; readonly code: StoreErrorCode; readonly receiptId: string; readonly reason: string };

export interface AppendReceiptOptions {
  /** When set, the receipt must belong to this partition or the append is rejected. */
  readonly expectedPartition?: ProviderClass;
}

export interface PolicySnapshotRecord {
  readonly schema: typeof POLICY_SNAPSHOT_SCHEMA;
  readonly sequence: number;
  readonly policySha256: string;
  readonly serializedPolicy: string;
  readonly snapshotSha256: string;
}

export interface LoadedPolicySnapshot {
  readonly sequence: number;
  readonly policySha256: string;
  readonly serializedPolicy: string;
  readonly snapshotSha256: string;
}

export type SavePolicyResult =
  | { readonly ok: true; readonly sequence: number; readonly policySha256: string; readonly snapshotSha256: string }
  | { readonly ok: false; readonly code: StoreErrorCode; readonly reason: string };

export interface ExecutionProtocolRepository {
  readonly kind: "in-memory" | "filesystem";
  appendReceipt(receipt: ExecutionReceipt, options?: AppendReceiptOptions): Promise<AppendReceiptResult>;
  listReceipts(filter?: ReceiptListFilter): Promise<readonly ExecutionReceipt[]>;
  countReceipts(providerClass: ProviderClass): Promise<number>;
  savePolicySnapshot(serializedPolicy: string): Promise<SavePolicyResult>;
  loadLatestPolicySnapshot(): Promise<LoadedPolicySnapshot | null>;
  listPolicySnapshotSequences(): Promise<readonly number[]>;
  getLedgerSummary(providerClass: ProviderClass): Promise<LedgerCertification>;
  commitReceiptAndPolicy(receipt: ExecutionReceipt, serializedPolicy: string | null, options?: AppendReceiptOptions): Promise<AppendReceiptResult>;
}

// ---------------- shared validation ----------------

export function receiptPartitionError(receipt: ExecutionReceipt): StoreErrorCode | null {
  if (!verifyReceiptSeal(receipt)) return "REJECTED_RECEIPT_SEAL_MISMATCH";
  if (receipt.providerClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY") {
    if (receipt.liveCustomerEligible !== false || receipt.researchEvidenceOnly !== true) return "REJECTED_RECEIPT_SUBSTRATE_TAG_MISMATCH";
  } else if (receipt.providerClass === "CPU_LIVE") {
    if (receipt.liveCustomerEligible !== true) return "REJECTED_RECEIPT_SUBSTRATE_TAG_MISMATCH";
  } else {
    return "REJECTED_RECEIPT_SUBSTRATE_TAG_MISMATCH";
  }
  return null;
}

export function snapshotCore(sequence: number, policySha256: string, serializedPolicy: string): Omit<PolicySnapshotRecord, "snapshotSha256"> {
  return { schema: POLICY_SNAPSHOT_SCHEMA, sequence, policySha256, serializedPolicy };
}

export function buildPolicySnapshotRecord(sequence: number, serializedPolicy: string): SavePolicyResult & { record?: PolicySnapshotRecord } {
  const d = WorkspaceASelfEngine.deserializePolicyState(serializedPolicy);
  if (!d.ok) return { ok: false, code: "REJECTED_POLICY_SEAL_MISMATCH_TAMPER_DETECTED", reason: d.reason };
  const core = snapshotCore(sequence, d.policySha256, serializedPolicy);
  return { ok: true, sequence, policySha256: d.policySha256, snapshotSha256: hashOf(core), record: { ...core, snapshotSha256: hashOf(core) } };
}

export function verifyPolicySnapshotRecord(value: unknown): LoadedPolicySnapshot {
  if (value === null || typeof value !== "object") throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "policy snapshot is not an object");
  const r = value as Partial<PolicySnapshotRecord>;
  if (r.schema !== POLICY_SNAPSHOT_SCHEMA || typeof r.sequence !== "number" || typeof r.policySha256 !== "string" || typeof r.serializedPolicy !== "string" || typeof r.snapshotSha256 !== "string") {
    throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "policy snapshot envelope is malformed");
  }
  if (hashOf(snapshotCore(r.sequence, r.policySha256, r.serializedPolicy)) !== r.snapshotSha256) {
    throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "policy snapshot seal mismatch at sequence " + String(r.sequence));
  }
  const d = WorkspaceASelfEngine.deserializePolicyState(r.serializedPolicy);
  if (!d.ok || d.policySha256 !== r.policySha256) {
    throw new ExecutionStoreError("REJECTED_POLICY_SEAL_MISMATCH_TAMPER_DETECTED", d.ok ? "policy hash mismatch" : d.reason);
  }
  return { sequence: r.sequence, policySha256: r.policySha256, serializedPolicy: r.serializedPolicy, snapshotSha256: r.snapshotSha256 };
}

function applyFilter(all: readonly ExecutionReceipt[], filter: ReceiptListFilter | undefined): readonly ExecutionReceipt[] {
  let out = [...all];
  if (filter?.familyId !== undefined) out = out.filter((r) => r.familyId === filter.familyId);
  if (filter?.verified !== undefined) out = out.filter((r) => r.verified === filter.verified);
  if (filter?.limit !== undefined) out = out.slice(0, Math.max(0, filter.limit));
  return deepFreeze(out);
}

function ledgerFor(providerClass: ProviderClass, receipts: readonly ExecutionReceipt[]): LedgerCertification {
  return providerClass === "CPU_LIVE" ? buildCpuLiveLedger(receipts) : buildVirtualResearchLedger(receipts);
}

function clone<T>(v: T): T {
  return deepFreeze(structuredClone(v) as T);
}

// ---------------- in-memory ----------------

export class InMemoryExecutionRepository implements ExecutionProtocolRepository {
  readonly kind = "in-memory" as const;
  private readonly ledgers: Record<ProviderClass, ExecutionReceipt[]> = { CPU_LIVE: [], VIRTUAL_RESEARCH_SIMULATION_ONLY: [] };
  private readonly snapshots: PolicySnapshotRecord[] = [];

  async appendReceipt(receipt: ExecutionReceipt, options?: AppendReceiptOptions): Promise<AppendReceiptResult> {
    const err = receiptPartitionError(receipt);
    if (err) return { ok: false, code: err, receiptId: receipt.receiptId, reason: "receipt failed verification before write" };
    if (options?.expectedPartition && options.expectedPartition !== receipt.providerClass) {
      return { ok: false, code: "REJECTED_LEDGER_PARTITION_MISMATCH", receiptId: receipt.receiptId, reason: "receipt " + receipt.providerClass + " cannot be appended to the " + options.expectedPartition + " ledger" };
    }
    for (const p of ["CPU_LIVE", "VIRTUAL_RESEARCH_SIMULATION_ONLY"] as const) {
      const existing = this.ledgers[p].find((r) => r.receiptId === receipt.receiptId);
      if (existing) {
        if (existing.receiptSha256 === receipt.receiptSha256 && p === receipt.providerClass) {
          return { ok: true, status: "IDEMPOTENT_DUPLICATE", receiptId: receipt.receiptId, receiptSha256: receipt.receiptSha256, partition: p, partitionCount: this.ledgers[p].length };
        }
        return { ok: false, code: "REJECTED_DUPLICATE_CONFLICTING_RECEIPT", receiptId: receipt.receiptId, reason: "receiptId already stored with different content or partition" };
      }
    }
    this.ledgers[receipt.providerClass].push(clone(receipt));
    return { ok: true, status: "APPENDED", receiptId: receipt.receiptId, receiptSha256: receipt.receiptSha256, partition: receipt.providerClass, partitionCount: this.ledgers[receipt.providerClass].length };
  }

  async listReceipts(filter?: ReceiptListFilter): Promise<readonly ExecutionReceipt[]> {
    const all = filter?.providerClass ? this.ledgers[filter.providerClass] : [...this.ledgers.CPU_LIVE, ...this.ledgers.VIRTUAL_RESEARCH_SIMULATION_ONLY];
    for (const r of all) {
      if (receiptPartitionError(r)) throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "stored receipt " + r.receiptId + " failed verification");
    }
    return applyFilter(all, filter);
  }

  async countReceipts(providerClass: ProviderClass): Promise<number> {
    return this.ledgers[providerClass].length;
  }

  async savePolicySnapshot(serializedPolicy: string): Promise<SavePolicyResult> {
    const seq = this.snapshots.length + 1;
    const built = buildPolicySnapshotRecord(seq, serializedPolicy);
    if (!built.ok || !built.record) return { ok: false, code: built.ok ? "REJECTED_STORAGE_TAMPER_DETECTED" : built.code, reason: built.ok ? "snapshot build failed" : built.reason };
    this.snapshots.push(built.record);
    return { ok: true, sequence: seq, policySha256: built.policySha256, snapshotSha256: built.snapshotSha256 };
  }

  async loadLatestPolicySnapshot(): Promise<LoadedPolicySnapshot | null> {
    if (this.snapshots.length === 0) return null;
    return verifyPolicySnapshotRecord(this.snapshots[this.snapshots.length - 1]);
  }

  async listPolicySnapshotSequences(): Promise<readonly number[]> {
    return this.snapshots.map((s) => s.sequence);
  }

  async getLedgerSummary(providerClass: ProviderClass): Promise<LedgerCertification> {
    await this.listReceipts({ providerClass });
    return ledgerFor(providerClass, this.ledgers[providerClass]);
  }

  async commitReceiptAndPolicy(receipt: ExecutionReceipt, serializedPolicy: string | null, options?: AppendReceiptOptions): Promise<AppendReceiptResult> {
    if (serializedPolicy !== null) {
      const pre = buildPolicySnapshotRecord(this.snapshots.length + 1, serializedPolicy);
      if (!pre.ok) return { ok: false, code: pre.code, receiptId: receipt.receiptId, reason: pre.reason };
    }
    const res = await this.appendReceipt(receipt, options);
    if (res.ok && serializedPolicy !== null) {
      const saved = await this.savePolicySnapshot(serializedPolicy);
      if (!saved.ok) return { ok: false, code: saved.code, receiptId: receipt.receiptId, reason: saved.reason };
    }
    return res;
  }
}

// ---------------- filesystem ----------------

interface CommitJournal {
  readonly schema: typeof COMMIT_JOURNAL_SCHEMA;
  readonly receipt: ExecutionReceipt;
  readonly policySnapshot: PolicySnapshotRecord | null;
  readonly journalSha256: string;
}

function fsyncPath(path: string): void {
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function atomicWrite(path: string, contents: string): void {
  const tmp = path + ".tmp-" + String(process.pid) + "-" + String(Date.now());
  writeFileSync(tmp, contents, "utf8");
  fsyncPath(tmp);
  renameSync(tmp, path);
}

function padSeq(n: number): string {
  return String(n).padStart(8, "0");
}

export class FileSystemExecutionRepository implements ExecutionProtocolRepository {
  readonly kind = "filesystem" as const;
  readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    mkdirSync(rootDir, { recursive: true });
    mkdirSync(join(rootDir, POLICY_SNAPSHOT_DIR), { recursive: true });
    this.recoverJournal();
  }

  private logPath(p: ProviderClass): string {
    return join(this.rootDir, p === "CPU_LIVE" ? CPU_LIVE_RECEIPT_LOG : VIRTUAL_RESEARCH_RECEIPT_LOG);
  }

  private snapshotPath(seq: number): string {
    return join(this.rootDir, POLICY_SNAPSHOT_DIR, "policy-" + padSeq(seq) + ".json");
  }

  private readLog(p: ProviderClass): ExecutionReceipt[] {
    const path = this.logPath(p);
    if (!existsSync(path)) return [];
    const text = readFileSync(path, "utf8");
    const out: ExecutionReceipt[] = [];
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.trim() === "") continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", p + " receipt log line " + String(i + 1) + " is not valid JSON");
      }
      const r = parsed as ExecutionReceipt;
      const err = receiptPartitionError(r);
      if (err) throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", p + " receipt log line " + String(i + 1) + " failed verification (" + err + ")");
      if (r.providerClass !== p) throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", p + " receipt log line " + String(i + 1) + " belongs to " + r.providerClass);
      out.push(deepFreeze(r));
    }
    return out;
  }

  private sequences(): number[] {
    const dir = join(this.rootDir, POLICY_SNAPSHOT_DIR);
    return readdirSync(dir)
      .filter((f) => /^policy-\d{8}\.json$/.test(f))
      .map((f) => Number(f.slice(7, 15)))
      .sort((a, b) => a - b);
  }

  private readSnapshot(seq: number): LoadedPolicySnapshot {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(this.snapshotPath(seq), "utf8"));
    } catch {
      throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "policy snapshot " + String(seq) + " is not valid JSON");
    }
    const loaded = verifyPolicySnapshotRecord(parsed);
    if (loaded.sequence !== seq) throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "policy snapshot sequence mismatch at " + String(seq));
    return loaded;
  }

  private writeSnapshot(record: PolicySnapshotRecord): void {
    const path = this.snapshotPath(record.sequence);
    if (existsSync(path)) {
      const existing = this.readSnapshot(record.sequence);
      if (existing.snapshotSha256 === record.snapshotSha256) return;
      throw new ExecutionStoreError("REJECTED_POLICY_SEQUENCE_NOT_MONOTONIC", "policy snapshot sequence " + String(record.sequence) + " already exists with different content");
    }
    atomicWrite(path, JSON.stringify(record, null, 2) + "\n");
  }

  private recoverJournal(): void {
    const path = join(this.rootDir, COMMIT_JOURNAL_FILE);
    if (!existsSync(path)) return;
    let parsed: CommitJournal;
    try {
      parsed = JSON.parse(readFileSync(path, "utf8")) as CommitJournal;
    } catch {
      throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "commit journal is not valid JSON");
    }
    if (parsed.schema !== COMMIT_JOURNAL_SCHEMA || hashOf({ schema: parsed.schema, receipt: parsed.receipt, policySnapshot: parsed.policySnapshot }) !== parsed.journalSha256) {
      throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "commit journal seal mismatch");
    }
    this.appendRaw(parsed.receipt);
    if (parsed.policySnapshot) this.writeSnapshot(parsed.policySnapshot);
    unlinkSync(path);
  }

  private appendRaw(receipt: ExecutionReceipt): AppendReceiptResult {
    for (const p of ["CPU_LIVE", "VIRTUAL_RESEARCH_SIMULATION_ONLY"] as const) {
      const existing = this.readLog(p).find((r) => r.receiptId === receipt.receiptId);
      if (existing) {
        if (existing.receiptSha256 === receipt.receiptSha256 && p === receipt.providerClass) {
          return { ok: true, status: "IDEMPOTENT_DUPLICATE", receiptId: receipt.receiptId, receiptSha256: receipt.receiptSha256, partition: p, partitionCount: this.readLog(p).length };
        }
        return { ok: false, code: "REJECTED_DUPLICATE_CONFLICTING_RECEIPT", receiptId: receipt.receiptId, reason: "receiptId already stored with different content or partition" };
      }
    }
    const path = this.logPath(receipt.providerClass);
    const prior = existsSync(path) ? readFileSync(path, "utf8") : "";
    atomicWrite(path, prior + canonicalLine(receipt) + "\n");
    return { ok: true, status: "APPENDED", receiptId: receipt.receiptId, receiptSha256: receipt.receiptSha256, partition: receipt.providerClass, partitionCount: this.readLog(receipt.providerClass).length };
  }

  async appendReceipt(receipt: ExecutionReceipt, options?: AppendReceiptOptions): Promise<AppendReceiptResult> {
    this.recoverJournal();
    const err = receiptPartitionError(receipt);
    if (err) return { ok: false, code: err, receiptId: receipt.receiptId, reason: "receipt failed verification before write" };
    if (options?.expectedPartition && options.expectedPartition !== receipt.providerClass) {
      return { ok: false, code: "REJECTED_LEDGER_PARTITION_MISMATCH", receiptId: receipt.receiptId, reason: "receipt " + receipt.providerClass + " cannot be appended to the " + options.expectedPartition + " ledger" };
    }
    return this.appendRaw(receipt);
  }

  async listReceipts(filter?: ReceiptListFilter): Promise<readonly ExecutionReceipt[]> {
    this.recoverJournal();
    const all = filter?.providerClass ? this.readLog(filter.providerClass) : [...this.readLog("CPU_LIVE"), ...this.readLog("VIRTUAL_RESEARCH_SIMULATION_ONLY")];
    return applyFilter(all, filter);
  }

  async countReceipts(providerClass: ProviderClass): Promise<number> {
    this.recoverJournal();
    return this.readLog(providerClass).length;
  }

  async savePolicySnapshot(serializedPolicy: string): Promise<SavePolicyResult> {
    this.recoverJournal();
    const seqs = this.sequences();
    const seq = (seqs.length ? seqs[seqs.length - 1] : 0) + 1;
    const built = buildPolicySnapshotRecord(seq, serializedPolicy);
    if (!built.ok || !built.record) return { ok: false, code: built.ok ? "REJECTED_STORAGE_TAMPER_DETECTED" : built.code, reason: built.ok ? "snapshot build failed" : built.reason };
    this.writeSnapshot(built.record);
    return { ok: true, sequence: seq, policySha256: built.policySha256, snapshotSha256: built.snapshotSha256 };
  }

  async loadLatestPolicySnapshot(): Promise<LoadedPolicySnapshot | null> {
    this.recoverJournal();
    const seqs = this.sequences();
    // Verify the full snapshot chain so tampering with a historical snapshot is detected too.
    let prev = 0;
    let latest: LoadedPolicySnapshot | null = null;
    for (const s of seqs) {
      if (s !== prev + 1) throw new ExecutionStoreError("REJECTED_STORAGE_TAMPER_DETECTED", "policy snapshot sequence gap before " + String(s));
      latest = this.readSnapshot(s);
      prev = s;
    }
    return latest;
  }

  async listPolicySnapshotSequences(): Promise<readonly number[]> {
    this.recoverJournal();
    return this.sequences();
  }

  async getLedgerSummary(providerClass: ProviderClass): Promise<LedgerCertification> {
    const receipts = await this.listReceipts({ providerClass });
    return ledgerFor(providerClass, receipts);
  }

  /**
   * Atomic commit: a sealed write-ahead journal holding the receipt and the next policy snapshot is
   * written first (temp + rename), then the receipt log and snapshot are applied, then the journal is
   * removed. A crash mid-commit is completed on the next open via recoverJournal().
   */
  async commitReceiptAndPolicy(receipt: ExecutionReceipt, serializedPolicy: string | null, options?: AppendReceiptOptions): Promise<AppendReceiptResult> {
    this.recoverJournal();
    const err = receiptPartitionError(receipt);
    if (err) return { ok: false, code: err, receiptId: receipt.receiptId, reason: "receipt failed verification before write" };
    if (options?.expectedPartition && options.expectedPartition !== receipt.providerClass) {
      return { ok: false, code: "REJECTED_LEDGER_PARTITION_MISMATCH", receiptId: receipt.receiptId, reason: "receipt " + receipt.providerClass + " cannot be appended to the " + options.expectedPartition + " ledger" };
    }
    let snapshot: PolicySnapshotRecord | null = null;
    if (serializedPolicy !== null) {
      const seqs = this.sequences();
      const seq = (seqs.length ? seqs[seqs.length - 1] : 0) + 1;
      const built = buildPolicySnapshotRecord(seq, serializedPolicy);
      if (!built.ok || !built.record) return { ok: false, code: built.ok ? "REJECTED_STORAGE_TAMPER_DETECTED" : built.code, receiptId: receipt.receiptId, reason: built.ok ? "snapshot build failed" : built.reason };
      snapshot = built.record;
    }
    const core = { schema: COMMIT_JOURNAL_SCHEMA, receipt, policySnapshot: snapshot };
    const journal: CommitJournal = { ...core, journalSha256: hashOf(core) };
    const journalPath = join(this.rootDir, COMMIT_JOURNAL_FILE);
    atomicWrite(journalPath, JSON.stringify(journal) + "\n");
    const res = this.appendRaw(receipt);
    if (res.ok && snapshot) this.writeSnapshot(snapshot);
    unlinkSync(journalPath);
    return res;
  }
}
