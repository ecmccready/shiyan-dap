/**
 * M183 - Atomic write-ahead durable store for the Universal Failure Containment Protocol.
 *
 * Coordinated on-disk artifacts under storageDir:
 *   - ledger.jsonl                      : append-only hash-chained canonical JSONL events
 *   - snapshots/<workbenchId>.json      : SHA-256-sealed WorkbenchStateSnapshot (committed epoch)
 *   - snapshots/.committed-prev/<id>.json : atomic backup of previous committed snapshot for rollback
 *   - metadata.json                     : SHA-256-sealed committed epoch manifest (single atomic commit point)
 *   - intent-journal.jsonl              : write-ahead intent journal (IN_FLIGHT -> FINALIZED)
 *
 * Safety invariants:
 *   - Partial/uncommitted writes (orphaned *.tmp files, torn trailing ledger lines past metadata.ledgerLength,
 *     or uncommitted snapshot renames before metadata.json rename) are deterministically rolled back on startup
 *     and explicitly reported as PERSISTENCE_PARTIAL_WRITE_RECOVERED.
 *   - Committed tampering (any 1-byte mutation to metadata.json, any committed ledger line within
 *     0..metadata.ledgerLength-1, or any committed snapshot without a matching committed backup) is strictly
 *     rejected as PERSISTENCE_COMMITTED_TAMPER and never silently truncated.
 */
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  truncateSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";
import { canonicalJson, deepFreeze, hashOf } from "../autonomous-optimization-proof/contract";
import {
  ATOMIC_LEDGER_SCHEMA,
  ATOMIC_METADATA_SCHEMA,
  ATOMIC_SNAPSHOT_SCHEMA,
  INTENT_JOURNAL_SCHEMA,
  type AtomicLedgerEntry,
  type AtomicLedgerEntryPayload,
  type AtomicLedgerEventType,
  type CpuFamilyId,
  type FailureClass,
  type FaultRecord,
  type IdempotencyRecord,
  type IntentJournalAction,
  type IntentJournalEntry,
  type IntentJournalEntryPayload,
  type ProtocolPrincipalRecord,
  type ProtocolWorkbenchRecord,
  type TerminalIntentState,
  type WorkbenchStateSnapshot,
} from "./contract";

export const LEDGER_GENESIS = "0".repeat(64);

export interface PersistedSnapshotFile {
  readonly schema: typeof ATOMIC_SNAPSHOT_SCHEMA;
  readonly workbenchId: string;
  readonly committedEpoch: number;
  readonly snapshot: WorkbenchStateSnapshot;
  readonly snapshotSha256: string;
}

export interface PersistedMetadataPayload {
  readonly schema: typeof ATOMIC_METADATA_SCHEMA;
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly committedEpoch: number;
  readonly ledgerLength: number;
  readonly ledgerHeadSha256: string;
  readonly snapshotSeals: Readonly<Record<string, string>>;
  readonly repeats: number;
  readonly defaultBudgetCostUnits: number;
  readonly defaultExperienceCapacity: number;
  readonly tenantBudgetCostUnits: number;
  readonly tenantCommittedCostUnits: number;
  readonly maxFailoverAttempts: number;
  readonly mismatchQuarantineThreshold: number;
  readonly nextWorkbenchSequence: Readonly<Record<string, number>>;
  readonly nextReceiptSequence: number;
  readonly nextIncidentSequence: number;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedChargeMs: number;
  readonly workbenches: readonly ProtocolWorkbenchRecord[];
  readonly principals: readonly ProtocolPrincipalRecord[];
  readonly idempotencyRecords: readonly IdempotencyRecord[];
  readonly faultIncidents: readonly FaultRecord[];
}

export interface PersistedMetadataFile extends PersistedMetadataPayload {
  readonly metadataSha256: string;
}

export interface LedgerAppendSpec {
  readonly eventType: AtomicLedgerEventType;
  readonly tenantId: string;
  readonly workbenchId?: string | null;
  readonly principalId?: string | null;
  readonly idempotencyKey?: string | null;
  readonly failureClass?: FailureClass | null;
  readonly outcome: string;
  readonly detail?: Readonly<Record<string, string | number | boolean | null>>;
}

export type PersistenceFaultStep =
  | "NONE"
  | "SNAPSHOT_WRITE"
  | "LEDGER_APPEND"
  | "METADATA_RENAME";

export interface PartialWriteRecoveryNotice {
  readonly failureClass: "PERSISTENCE_PARTIAL_WRITE_RECOVERED";
  readonly artifact: string;
  readonly actionTaken: string;
}

export interface OpenStoreSuccess {
  readonly ok: true;
  readonly isFresh: boolean;
  readonly metadata: PersistedMetadataFile | null;
  readonly ledgerEntries: readonly AtomicLedgerEntry[];
  readonly snapshots: ReadonlyMap<string, WorkbenchStateSnapshot>;
  readonly pendingInFlightIntents: readonly IntentJournalEntry[];
  readonly recoveryNotices: readonly PartialWriteRecoveryNotice[];
}

export interface OpenStoreFailure {
  readonly ok: false;
  readonly failureClass: "PERSISTENCE_COMMITTED_TAMPER";
  readonly reason: string;
}

export type OpenStoreResult = OpenStoreSuccess | OpenStoreFailure;

function writeAndFsyncFile(filePath: string, content: string): void {
  const fd = openSync(filePath, "w", 0o600);
  try {
    writeSync(fd, content, 0, "utf8");
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function appendAndFsyncFile(filePath: string, content: string): void {
  const fd = openSync(filePath, "a", 0o600);
  try {
    writeSync(fd, content, 0, "utf8");
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function atomicWriteJson(filePath: string, content: string): void {
  const tmpPath = filePath + ".tmp";
  writeAndFsyncFile(tmpPath, content);
  renameSync(tmpPath, filePath);
}

function safeUnlink(filePath: string): void {
  if (existsSync(filePath)) {
    unlinkSync(filePath);
  }
}

function verifySnapshotFileContent(
  raw: string,
  expectedWorkbenchId: string
): { readonly ok: true; readonly parsed: PersistedSnapshotFile } | { readonly ok: false; readonly reason: string } {
  let parsed: PersistedSnapshotFile;
  try {
    parsed = JSON.parse(raw) as PersistedSnapshotFile;
  } catch {
    return { ok: false, reason: "snapshot json parse error for " + expectedWorkbenchId };
  }
  if (
    parsed.schema !== ATOMIC_SNAPSHOT_SCHEMA ||
    parsed.workbenchId !== expectedWorkbenchId ||
    typeof parsed.snapshotSha256 !== "string"
  ) {
    return { ok: false, reason: "snapshot schema mismatch for " + expectedWorkbenchId };
  }
  const computed = hashOf(parsed.snapshot);
  if (computed !== parsed.snapshotSha256) {
    return { ok: false, reason: "snapshot internal seal mismatch for " + expectedWorkbenchId };
  }
  return { ok: true, parsed };
}

export class AtomicProtocolStore {
  readonly storageDir: string;
  readonly ledgerPath: string;
  readonly metadataPath: string;
  readonly intentJournalPath: string;
  readonly snapshotsDir: string;
  readonly committedPrevDir: string;

  private ledgerEntries: AtomicLedgerEntry[] = [];
  private ledgerByteLength = 0;
  private journalSequence = 0;
  private committedMetadata: PersistedMetadataFile | null = null;
  private committedSnapshots = new Map<string, PersistedSnapshotFile>();

  constructor(storageDir: string) {
    this.storageDir = storageDir;
    this.ledgerPath = join(storageDir, "ledger.jsonl");
    this.metadataPath = join(storageDir, "metadata.json");
    this.intentJournalPath = join(storageDir, "intent-journal.jsonl");
    this.snapshotsDir = join(storageDir, "snapshots");
    this.committedPrevDir = join(this.snapshotsDir, ".committed-prev");
    mkdirSync(this.storageDir, { recursive: true });
    mkdirSync(this.snapshotsDir, { recursive: true });
    mkdirSync(this.committedPrevDir, { recursive: true });
  }

  snapshotFilePath(workbenchId: string): string {
    return join(this.snapshotsDir, workbenchId + ".json");
  }

  prevSnapshotFilePath(workbenchId: string): string {
    return join(this.committedPrevDir, workbenchId + ".json");
  }

  getLedgerEntries(): readonly AtomicLedgerEntry[] {
    return this.ledgerEntries.slice();
  }

  getLedgerHead(): string {
    return this.ledgerEntries.length === 0
      ? LEDGER_GENESIS
      : this.ledgerEntries[this.ledgerEntries.length - 1].entrySha256;
  }

  getCommittedMetadata(): PersistedMetadataFile | null {
    return this.committedMetadata;
  }

  private cleanupOrphanedTmpFiles(dir: string, notices: PartialWriteRecoveryNotice[]): void {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      if (name.endsWith(".tmp")) {
        safeUnlink(join(dir, name));
        notices.push({
          failureClass: "PERSISTENCE_PARTIAL_WRITE_RECOVERED",
          artifact: join(dir, name),
          actionTaken: "removed orphaned staging tmp file during startup recovery",
        });
      }
    }
  }

  openAndRecover(): OpenStoreResult {
    const recoveryNotices: PartialWriteRecoveryNotice[] = [];

    // 1. Clean up orphaned staging .tmp files across store directories.
    this.cleanupOrphanedTmpFiles(this.storageDir, recoveryNotices);
    this.cleanupOrphanedTmpFiles(this.snapshotsDir, recoveryNotices);
    this.cleanupOrphanedTmpFiles(this.committedPrevDir, recoveryNotices);

    const hasMeta = existsSync(this.metadataPath);
    const hasLedger = existsSync(this.ledgerPath);

    if (!hasMeta && !hasLedger) {
      this.ledgerEntries = [];
      this.ledgerByteLength = 0;
      this.committedMetadata = null;
      this.committedSnapshots.clear();
      const pending = this.loadIntentJournalPending();
      return {
        ok: true,
        isFresh: true,
        metadata: null,
        ledgerEntries: [],
        snapshots: new Map(),
        pendingInFlightIntents: pending,
        recoveryNotices,
      };
    }

    if (!hasMeta && hasLedger) {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason: "metadata.json missing while ledger.jsonl exists",
      };
    }

    // 2. Verify committed metadata.json seal strictly.
    let parsedMeta: PersistedMetadataFile;
    try {
      const rawMeta = readFileSync(this.metadataPath, "utf8");
      parsedMeta = JSON.parse(rawMeta) as PersistedMetadataFile;
    } catch {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason: "metadata.json parse error",
      };
    }

    if (
      parsedMeta.schema !== ATOMIC_METADATA_SCHEMA ||
      typeof parsedMeta.metadataSha256 !== "string"
    ) {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason: "metadata.json schema invalid",
      };
    }

    const { metadataSha256, ...metaBody } = parsedMeta;
    if (hashOf(metaBody) !== metadataSha256) {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason: "metadata.json SHA-256 seal mismatch (committed metadata tampered)",
      };
    }

    // 3. Verify ledger.jsonl against committed metadata.ledgerLength and metadata.ledgerHeadSha256.
    if (!hasLedger && parsedMeta.ledgerLength > 0) {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason: "ledger.jsonl missing while committed metadata expects entries",
      };
    }

    const rawLedger = hasLedger ? readFileSync(this.ledgerPath, "utf8") : "";
    const rawLines = rawLedger.length === 0 ? [] : rawLedger.split("\n");
    // Drop single trailing empty string after final newline.
    if (rawLines.length > 0 && rawLines[rawLines.length - 1] === "") {
      rawLines.pop();
    }

    if (rawLines.length < parsedMeta.ledgerLength) {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason:
          "ledger.jsonl truncated below committed ledgerLength (" +
          String(rawLines.length) +
          " < " +
          String(parsedMeta.ledgerLength) +
          ")",
      };
    }

    const verifiedEntries: AtomicLedgerEntry[] = [];
    let expectedPrev = LEDGER_GENESIS;
    let committedContentRebuilt = "";

    for (let i = 0; i < parsedMeta.ledgerLength; i += 1) {
      const line = rawLines[i];
      let entry: AtomicLedgerEntry;
      try {
        entry = JSON.parse(line) as AtomicLedgerEntry;
      } catch {
        return {
          ok: false,
          failureClass: "PERSISTENCE_COMMITTED_TAMPER",
          reason: "committed ledger line " + String(i) + " JSON parse error",
        };
      }
      if (
        entry.schema !== ATOMIC_LEDGER_SCHEMA ||
        entry.sequence !== i ||
        entry.prevSha256 !== expectedPrev
      ) {
        return {
          ok: false,
          failureClass: "PERSISTENCE_COMMITTED_TAMPER",
          reason: "committed ledger line " + String(i) + " chain/sequence mismatch",
        };
      }
      const { entrySha256, ...payload } = entry;
      if (hashOf(payload) !== entrySha256) {
        return {
          ok: false,
          failureClass: "PERSISTENCE_COMMITTED_TAMPER",
          reason: "committed ledger line " + String(i) + " entrySha256 mismatch",
        };
      }
      verifiedEntries.push(deepFreeze(entry));
      expectedPrev = entrySha256;
      committedContentRebuilt += line + "\n";
    }

    if (expectedPrev !== parsedMeta.ledgerHeadSha256) {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason: "ledger head hash does not match committed metadata.ledgerHeadSha256",
      };
    }

    // If there are extra/torn trailing lines beyond committed metadata.ledgerLength, truncate them safely.
    const committedBytes = Buffer.byteLength(committedContentRebuilt, "utf8");
    const actualBytes = Buffer.byteLength(rawLedger, "utf8");
    if (rawLines.length > parsedMeta.ledgerLength || actualBytes !== committedBytes) {
      writeAndFsyncFile(this.ledgerPath, committedContentRebuilt);
      recoveryNotices.push({
        failureClass: "PERSISTENCE_PARTIAL_WRITE_RECOVERED",
        artifact: this.ledgerPath,
        actionTaken:
          "rolled back uncommitted/torn trailing ledger data beyond committed ledgerLength=" +
          String(parsedMeta.ledgerLength),
      });
    }

    // 4. Verify every committed snapshot against metadata.snapshotSeals (recovering uncommitted renames via .committed-prev).
    const recoveredSnapshots = new Map<string, WorkbenchStateSnapshot>();
    const recoveredSnapshotFiles = new Map<string, PersistedSnapshotFile>();

    for (const [wbId, expectedSeal] of Object.entries(parsedMeta.snapshotSeals)) {
      const snapPath = this.snapshotFilePath(wbId);
      const prevPath = this.prevSnapshotFilePath(wbId);

      if (!existsSync(snapPath)) {
        return {
          ok: false,
          failureClass: "PERSISTENCE_COMMITTED_TAMPER",
          reason: "committed snapshot file missing for " + wbId,
        };
      }

      const rawSnap = readFileSync(snapPath, "utf8");
      const checked = verifySnapshotFileContent(rawSnap, wbId);

      if (checked.ok && checked.parsed.snapshotSha256 === expectedSeal) {
        recoveredSnapshots.set(wbId, checked.parsed.snapshot);
        recoveredSnapshotFiles.set(wbId, checked.parsed);
        continue;
      }

      // Check whether this was an uncommitted snapshot rename from a crash before metadata.json rename:
      // only recover if the current snapshot has a valid internal seal for a newer epoch AND
      // .committed-prev holds the exact committed seal.
      if (
        checked.ok &&
        checked.parsed.committedEpoch > parsedMeta.committedEpoch &&
        existsSync(prevPath)
      ) {
        const rawPrev = readFileSync(prevPath, "utf8");
        const checkedPrev = verifySnapshotFileContent(rawPrev, wbId);
        if (checkedPrev.ok && checkedPrev.parsed.snapshotSha256 === expectedSeal) {
          atomicWriteJson(snapPath, rawPrev);
          recoveredSnapshots.set(wbId, checkedPrev.parsed.snapshot);
          recoveredSnapshotFiles.set(wbId, checkedPrev.parsed);
          recoveryNotices.push({
            failureClass: "PERSISTENCE_PARTIAL_WRITE_RECOVERED",
            artifact: snapPath,
            actionTaken:
              "restored committed snapshot epoch " +
              String(parsedMeta.committedEpoch) +
              " from .committed-prev for " +
              wbId,
          });
          continue;
        }
      }

      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason:
          "committed snapshot tamper detected for " +
          wbId +
          (checked.ok ? " (seal mismatch vs metadata)" : " (" + checked.reason + ")"),
      };
    }

    // Remove any orphaned uncommitted snapshot files for Workbenches not present in committed metadata.snapshotSeals.
    for (const fileName of readdirSync(this.snapshotsDir)) {
      if (!fileName.endsWith(".json")) continue;
      const wbId = fileName.slice(0, -".json".length);
      if (!(wbId in parsedMeta.snapshotSeals)) {
        safeUnlink(join(this.snapshotsDir, fileName));
        recoveryNotices.push({
          failureClass: "PERSISTENCE_PARTIAL_WRITE_RECOVERED",
          artifact: join(this.snapshotsDir, fileName),
          actionTaken: "removed uncommitted snapshot file not present in committed metadata for " + wbId,
        });
      }
    }

    this.ledgerEntries = verifiedEntries;
    this.ledgerByteLength = committedBytes;
    this.committedMetadata = deepFreeze(parsedMeta);
    this.committedSnapshots = recoveredSnapshotFiles;

    const pendingInFlightIntents = this.loadIntentJournalPending();

    return {
      ok: true,
      isFresh: false,
      metadata: this.committedMetadata,
      ledgerEntries: this.ledgerEntries.slice(),
      snapshots: recoveredSnapshots,
      pendingInFlightIntents,
      recoveryNotices,
    };
  }

  private loadIntentJournalPending(): IntentJournalEntry[] {
    if (!existsSync(this.intentJournalPath)) {
      this.journalSequence = 0;
      return [];
    }
    const raw = readFileSync(this.intentJournalPath, "utf8");
    const lines = raw.split("\n").filter((l) => l.length > 0);
    const inFlightMap = new Map<string, IntentJournalEntry>();
    let validCount = 0;
    let rebuilt = "";

    for (const line of lines) {
      let parsed: IntentJournalEntry;
      try {
        parsed = JSON.parse(line) as IntentJournalEntry;
      } catch {
        // Torn trailing journal line from crash: ignore and truncate safely.
        break;
      }
      if (parsed.schema !== INTENT_JOURNAL_SCHEMA) {
        break;
      }
      const { entrySha256, ...body } = parsed;
      if (hashOf(body) !== entrySha256) {
        break;
      }
      validCount += 1;
      rebuilt += line + "\n";
      if (parsed.action === "IN_FLIGHT") {
        inFlightMap.set(parsed.idempotencyKey, deepFreeze(parsed));
      } else if (parsed.action === "FINALIZED") {
        inFlightMap.delete(parsed.idempotencyKey);
      }
    }

    if (validCount < lines.length) {
      writeAndFsyncFile(this.intentJournalPath, rebuilt);
    }
    this.journalSequence = validCount;
    return Array.from(inFlightMap.values());
  }

  appendIntentJournal(input: {
    readonly action: IntentJournalAction;
    readonly idempotencyKey: string;
    readonly intentSha256: string;
    readonly tenantId: string;
    readonly principalId: string;
    readonly familyId: CpuFamilyId;
    readonly size: number;
    readonly seed: number;
    readonly phaseLabel: string;
    readonly terminalState?: TerminalIntentState | null;
    readonly receiptSha256?: string | null;
  }): IntentJournalEntry {
    const payload: IntentJournalEntryPayload = {
      schema: INTENT_JOURNAL_SCHEMA,
      sequence: this.journalSequence,
      timestampIso: new Date().toISOString(),
      action: input.action,
      idempotencyKey: input.idempotencyKey,
      intentSha256: input.intentSha256,
      tenantId: input.tenantId,
      principalId: input.principalId,
      familyId: input.familyId,
      size: input.size,
      seed: input.seed,
      phaseLabel: input.phaseLabel,
      terminalState: input.terminalState ?? null,
      receiptSha256: input.receiptSha256 ?? null,
    };
    const entry: IntentJournalEntry = deepFreeze({
      ...payload,
      entrySha256: hashOf(payload),
    });
    appendAndFsyncFile(this.intentJournalPath, canonicalJson(entry) + "\n");
    this.journalSequence += 1;
    return entry;
  }

  /**
   * Atomically commits a new epoch across snapshots, ledger.jsonl, and metadata.json.
   * On any write error, rolls back all touched files to the prior committed epoch so
   * zero partial-write inconsistency can remain on disk.
   */
  commitEpoch(input: {
    readonly events: readonly LedgerAppendSpec[];
    readonly updatedSnapshots: ReadonlyMap<string, WorkbenchStateSnapshot>;
    readonly metadataWithoutEpoch: Omit<
      PersistedMetadataPayload,
      "schema" | "committedEpoch" | "ledgerLength" | "ledgerHeadSha256" | "snapshotSeals"
    >;
    readonly faultStep?: PersistenceFaultStep;
  }): PersistedMetadataFile {
    const faultStep = input.faultStep ?? "NONE";
    const priorEpoch = this.committedMetadata?.committedEpoch ?? 0;
    const nextEpoch = priorEpoch + 1;
    const priorLedgerLen = this.ledgerEntries.length;
    const priorLedgerBytes = this.ledgerByteLength;

    const updatedSnapshotFiles = new Map<string, PersistedSnapshotFile>();
    const nextSnapshotSeals: Record<string, string> = {
      ...(this.committedMetadata?.snapshotSeals ?? {}),
    };

    const touchedSnapshotIds: string[] = [];

    try {
      // Phase 1: Stage and commit updated snapshots (backing up prior committed snapshots first).
      for (const [wbId, snap] of input.updatedSnapshots.entries()) {
        const snapPath = this.snapshotFilePath(wbId);
        const prevPath = this.prevSnapshotFilePath(wbId);
        const existingCommitted = this.committedSnapshots.get(wbId);
        if (existingCommitted && existsSync(snapPath)) {
          atomicWriteJson(prevPath, canonicalJson(existingCommitted));
        }

        const fileObj: PersistedSnapshotFile = deepFreeze({
          schema: ATOMIC_SNAPSHOT_SCHEMA,
          workbenchId: wbId,
          committedEpoch: nextEpoch,
          snapshot: snap,
          snapshotSha256: hashOf(snap),
        });
        const tmpPath = snapPath + ".tmp";
        writeAndFsyncFile(tmpPath, canonicalJson(fileObj));

        if (faultStep === "SNAPSHOT_WRITE") {
          throw new Error("INJECTED_PERSISTENCE_ERROR: snapshot write/rename interrupted");
        }

        renameSync(tmpPath, snapPath);
        touchedSnapshotIds.push(wbId);
        updatedSnapshotFiles.set(wbId, fileObj);
        nextSnapshotSeals[wbId] = fileObj.snapshotSha256;
      }

      // Phase 2: Build and append hash-chained ledger entries.
      const newEntries: AtomicLedgerEntry[] = [];
      let prevSha = this.getLedgerHead();
      let seq = priorLedgerLen;
      let appendedText = "";

      for (const ev of input.events) {
        const payload: AtomicLedgerEntryPayload = {
          schema: ATOMIC_LEDGER_SCHEMA,
          sequence: seq,
          epoch: nextEpoch,
          timestampIso: new Date().toISOString(),
          prevSha256: prevSha,
          eventType: ev.eventType,
          tenantId: ev.tenantId,
          workbenchId: ev.workbenchId ?? null,
          principalId: ev.principalId ?? null,
          idempotencyKey: ev.idempotencyKey ?? null,
          failureClass: ev.failureClass ?? null,
          outcome: ev.outcome,
          detail: ev.detail ?? {},
        };
        const entry: AtomicLedgerEntry = deepFreeze({
          ...payload,
          entrySha256: hashOf(payload),
        });
        newEntries.push(entry);
        prevSha = entry.entrySha256;
        seq += 1;
        appendedText += canonicalJson(entry) + "\n";
      }

      if (appendedText.length > 0) {
        appendAndFsyncFile(this.ledgerPath, appendedText);
      }

      if (faultStep === "LEDGER_APPEND") {
        throw new Error("INJECTED_PERSISTENCE_ERROR: ledger append interrupted before metadata commit");
      }

      // Phase 3: Write metadata.json.tmp and atomically rename to metadata.json (single commit point).
      const metaPayload: PersistedMetadataPayload = {
        schema: ATOMIC_METADATA_SCHEMA,
        ...input.metadataWithoutEpoch,
        committedEpoch: nextEpoch,
        ledgerLength: seq,
        ledgerHeadSha256: prevSha,
        snapshotSeals: nextSnapshotSeals,
      };
      const metaFile: PersistedMetadataFile = deepFreeze({
        ...metaPayload,
        metadataSha256: hashOf(metaPayload),
      });

      const metaTmpPath = this.metadataPath + ".tmp";
      writeAndFsyncFile(metaTmpPath, canonicalJson(metaFile));

      if (faultStep === "METADATA_RENAME") {
        throw new Error("INJECTED_PERSISTENCE_ERROR: metadata atomic rename failed");
      }

      renameSync(metaTmpPath, this.metadataPath);

      // Commit succeeded: update in-memory state.
      for (const entry of newEntries) {
        this.ledgerEntries.push(entry);
      }
      this.ledgerByteLength = priorLedgerBytes + Buffer.byteLength(appendedText, "utf8");
      for (const [wbId, fileObj] of updatedSnapshotFiles.entries()) {
        this.committedSnapshots.set(wbId, fileObj);
      }
      this.committedMetadata = metaFile;
      return metaFile;
    } catch (err) {
      // Roll back every staged/partial disk artifact back to prior committed epoch.
      safeUnlink(this.metadataPath + ".tmp");
      for (const wbId of input.updatedSnapshots.keys()) {
        safeUnlink(this.snapshotFilePath(wbId) + ".tmp");
      }
      for (const wbId of touchedSnapshotIds) {
        const snapPath = this.snapshotFilePath(wbId);
        const prevCommitted = this.committedSnapshots.get(wbId);
        if (prevCommitted) {
          atomicWriteJson(snapPath, canonicalJson(prevCommitted));
        } else {
          safeUnlink(snapPath);
        }
      }
      if (existsSync(this.ledgerPath)) {
        truncateSync(this.ledgerPath, priorLedgerBytes);
      }
      throw err;
    }
  }
}
