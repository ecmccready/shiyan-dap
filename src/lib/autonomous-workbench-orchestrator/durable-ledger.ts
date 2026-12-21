/**
 * M182 - Append-only hash-chained on-disk JSONL ledger and per-Workbench snapshot persistence.
 *
 * Disk layout under storageDir:
 *   - ledger.jsonl                : append-only canonical JSONL, hash-chained from genesis
 *   - snapshots/<workbenchId>.json: SHA-256-sealed WorkbenchStateSnapshot (including M180 experience ledger)
 *   - orchestrator-meta.json      : SHA-256-sealed orchestrator registry, principals, audit, and spans
 *
 * Verification fails closed on any parse error, sequence gap, prevSha256 break, entry hash mismatch,
 * metadata seal mismatch, or snapshot hash mismatch against the verified ledger.
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { canonicalJson, deepFreeze, hashOf } from "../autonomous-optimization-proof/contract";
import type {
  Principal,
  TransactionSpan,
  WorkbenchStateSnapshot,
} from "../multi-workbench-transaction";
import {
  DURABLE_LEDGER_SCHEMA,
  ORCHESTRATOR_META_SCHEMA,
  WORKBENCH_SNAPSHOT_FILE_SCHEMA,
  type DurableLedgerEntry,
  type DurableLedgerEntryPayload,
  type OrchestratorLedgerEventType,
  type WorkbenchRuntimeRecord,
} from "./contract";

const GENESIS = "0".repeat(64);

export interface DurableLedgerAppendInput {
  readonly eventType: OrchestratorLedgerEventType;
  readonly tenantId: string;
  readonly workbenchId?: string | null;
  readonly principalId?: string | null;
  readonly idempotencyKey?: string | null;
  readonly outcome: string;
  readonly experienceSnapshotSha256?: string | null;
  readonly detail?: Readonly<Record<string, string | number | boolean | null>>;
}

export interface PersistedWorkbenchSnapshotFile {
  readonly schema: typeof WORKBENCH_SNAPSHOT_FILE_SCHEMA;
  readonly workbenchId: string;
  readonly snapshot: WorkbenchStateSnapshot;
  readonly snapshotSha256: string;
}

export interface PersistedPrincipalRecord {
  readonly principal: Principal;
  readonly workbenchScope: readonly string[] | null;
}

export interface PersistedIdempotencyBinding {
  readonly idempotencyKey: string;
  readonly workbenchId: string;
  readonly intentSha256: string;
}

export interface PersistedOrchestratorMetaPayload {
  readonly schema: typeof ORCHESTRATOR_META_SCHEMA;
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly repeats: number;
  readonly faultQuarantineThreshold: number;
  readonly defaultBudgetCostUnits: number;
  readonly defaultExperienceCapacity: number;
  readonly systemProvisionerId: string;
  readonly nextDomainSequence: Readonly<Record<string, number>>;
  readonly principals: readonly PersistedPrincipalRecord[];
  readonly workbenches: readonly WorkbenchRuntimeRecord[];
  readonly idempotencyBindings: readonly PersistedIdempotencyBinding[];
  readonly auditSerialized: string;
  readonly spans: readonly TransactionSpan[];
}

export interface PersistedOrchestratorMeta extends PersistedOrchestratorMetaPayload {
  readonly metaSha256: string;
}

export type OnDiskLedgerVerification =
  | { readonly ok: true; readonly entries: readonly DurableLedgerEntry[]; readonly headSha256: string }
  | { readonly ok: false; readonly reason: string; readonly lineNumber?: number };

export class DurableLedgerStore {
  readonly storageDir: string;
  readonly ledgerPath: string;
  readonly snapshotsDir: string;
  readonly metaPath: string;

  private entries: DurableLedgerEntry[] = [];
  private head = GENESIS;

  constructor(storageDir: string, existing?: { entries: readonly DurableLedgerEntry[]; headSha256: string }) {
    this.storageDir = storageDir;
    this.ledgerPath = join(storageDir, "ledger.jsonl");
    this.snapshotsDir = join(storageDir, "snapshots");
    this.metaPath = join(storageDir, "orchestrator-meta.json");

    mkdirSync(this.storageDir, { recursive: true });
    mkdirSync(this.snapshotsDir, { recursive: true });

    if (existing) {
      this.entries = existing.entries.map((e) => deepFreeze({ ...e }));
      this.head = existing.headSha256;
    } else if (!existsSync(this.ledgerPath)) {
      writeFileSync(this.ledgerPath, "", "utf8");
    }
  }

  get length(): number {
    return this.entries.length;
  }

  headSha256(): string {
    return this.head;
  }

  list(): readonly DurableLedgerEntry[] {
    return deepFreeze(this.entries.map((e) => ({ ...e })));
  }

  append(input: DurableLedgerAppendInput): DurableLedgerEntry {
    const payload: DurableLedgerEntryPayload = {
      schema: DURABLE_LEDGER_SCHEMA,
      sequence: this.entries.length,
      eventType: input.eventType,
      tenantId: input.tenantId,
      workbenchId: input.workbenchId ?? null,
      principalId: input.principalId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      outcome: input.outcome,
      experienceSnapshotSha256: input.experienceSnapshotSha256 ?? null,
      detail: { ...(input.detail ?? {}) },
      prevSha256: this.head,
    };
    const entry: DurableLedgerEntry = deepFreeze({
      ...payload,
      entrySha256: hashOf(payload),
    });
    appendFileSync(this.ledgerPath, canonicalJson(entry) + "\n", "utf8");
    this.entries.push(entry);
    this.head = entry.entrySha256;
    return entry;
  }

  snapshotPath(workbenchId: string): string {
    return join(this.snapshotsDir, workbenchId + ".json");
  }

  writeWorkbenchSnapshot(workbenchId: string, snapshot: WorkbenchStateSnapshot): string {
    const body = {
      schema: WORKBENCH_SNAPSHOT_FILE_SCHEMA,
      workbenchId,
      snapshot,
    };
    const snapshotSha256 = hashOf(body);
    const filePayload: PersistedWorkbenchSnapshotFile = {
      ...body,
      snapshotSha256,
    };
    writeFileSync(this.snapshotPath(workbenchId), canonicalJson(filePayload), "utf8");
    return snapshotSha256;
  }

  writeMeta(payload: PersistedOrchestratorMetaPayload): string {
    const metaSha256 = hashOf(payload);
    const sealed: PersistedOrchestratorMeta = { ...payload, metaSha256 };
    writeFileSync(this.metaPath, canonicalJson(sealed), "utf8");
    return metaSha256;
  }

  static verifyOnDiskLedger(storageDir: string): OnDiskLedgerVerification {
    const ledgerPath = join(storageDir, "ledger.jsonl");
    if (!existsSync(ledgerPath)) {
      return { ok: false, reason: "REJECTED_LEDGER_MISSING" };
    }
    const raw = readFileSync(ledgerPath, "utf8");
    const lines = raw.split("\n").filter((line) => line.length > 0);
    const parsedEntries: DurableLedgerEntry[] = [];
    let head = GENESIS;

    for (let i = 0; i < lines.length; i += 1) {
      let entry: DurableLedgerEntry;
      try {
        entry = JSON.parse(lines[i]) as DurableLedgerEntry;
      } catch {
        return { ok: false, reason: "REJECTED_LEDGER_CORRUPT_JSON", lineNumber: i + 1 };
      }
      if (!entry || entry.schema !== DURABLE_LEDGER_SCHEMA) {
        return { ok: false, reason: "REJECTED_LEDGER_SCHEMA", lineNumber: i + 1 };
      }
      if (entry.sequence !== i) {
        return { ok: false, reason: "REJECTED_LEDGER_SEQUENCE", lineNumber: i + 1 };
      }
      if (entry.prevSha256 !== head) {
        return { ok: false, reason: "REJECTED_LEDGER_CHAIN_BREAK", lineNumber: i + 1 };
      }
      const { entrySha256, ...payload } = entry;
      if (hashOf(payload) !== entrySha256) {
        return { ok: false, reason: "REJECTED_LEDGER_TAMPER", lineNumber: i + 1 };
      }
      head = entrySha256;
      parsedEntries.push(deepFreeze({ ...entry }));
    }

    return { ok: true, entries: deepFreeze(parsedEntries), headSha256: head };
  }

  static readWorkbenchSnapshot(
    storageDir: string,
    workbenchId: string
  ):
    | { readonly ok: true; readonly snapshot: WorkbenchStateSnapshot; readonly snapshotSha256: string }
    | { readonly ok: false; readonly reason: string } {
    const path = join(storageDir, "snapshots", workbenchId + ".json");
    if (!existsSync(path)) {
      return { ok: false, reason: "REJECTED_SNAPSHOT_FILE_MISSING" };
    }
    let parsed: PersistedWorkbenchSnapshotFile;
    try {
      parsed = JSON.parse(readFileSync(path, "utf8")) as PersistedWorkbenchSnapshotFile;
    } catch {
      return { ok: false, reason: "REJECTED_SNAPSHOT_FILE_UNPARSEABLE" };
    }
    if (
      !parsed ||
      parsed.schema !== WORKBENCH_SNAPSHOT_FILE_SCHEMA ||
      parsed.workbenchId !== workbenchId
    ) {
      return { ok: false, reason: "REJECTED_SNAPSHOT_FILE_SCHEMA" };
    }
    const { snapshotSha256, ...body } = parsed;
    if (hashOf(body) !== snapshotSha256) {
      return { ok: false, reason: "REJECTED_SNAPSHOT_FILE_SEAL_MISMATCH" };
    }
    return { ok: true, snapshot: parsed.snapshot, snapshotSha256 };
  }

  static readMeta(
    storageDir: string
  ):
    | { readonly ok: true; readonly meta: PersistedOrchestratorMeta }
    | { readonly ok: false; readonly reason: string } {
    const path = join(storageDir, "orchestrator-meta.json");
    if (!existsSync(path)) {
      return { ok: false, reason: "REJECTED_META_MISSING" };
    }
    let parsed: PersistedOrchestratorMeta;
    try {
      parsed = JSON.parse(readFileSync(path, "utf8")) as PersistedOrchestratorMeta;
    } catch {
      return { ok: false, reason: "REJECTED_META_UNPARSEABLE" };
    }
    if (!parsed || parsed.schema !== ORCHESTRATOR_META_SCHEMA) {
      return { ok: false, reason: "REJECTED_META_SCHEMA" };
    }
    const { metaSha256, ...payload } = parsed;
    if (hashOf(payload) !== metaSha256) {
      return { ok: false, reason: "REJECTED_META_SEAL_MISMATCH" };
    }
    return { ok: true, meta: parsed };
  }
}
