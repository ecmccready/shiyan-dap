/**
 * AIR-1 durable .self() learning file. A new file built on the AR-6 durable layer's rules (schema version, per-record
 * checksums, a file checksum, the preregistration, the machine fingerprint from machineFingerprintAR6 imported
 * read-only; tampered, unverified or mismatched content rejected on load; atomic write). durable-ar6.ts is not edited.
 * The file holds (1) the knowledge: the experience-graph cells, the declared default strategy and its evidence, the
 * frozen flag and the knowledge sha256, and the reuse context (fingerprint, preregistration, adapter id/version/code);
 * and (2) one run record per executed workload. Every load and persist is timed by the caller and charged to C_memory.
 * The file lives in a run-data directory outside the repository (never under src/lib/level4).
 */
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { sha256Text, sortKeys } from "../hash";
import { machineFingerprintAR6 } from "../agent-runtime/durable-ar6";
import { knowledgeSha256AIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "./modules-air1";
import type { ConditionsAIR1 } from "./contract-air1";

export const DURABLE_SCHEMA_AIR1 = "air1-durable-self";
export const DURABLE_VERSION_AIR1 = 1;
export const DURABLE_DIR_AIR1 = "/workspace/air1-run-data";

const checksum = (value: unknown) => sha256Text(JSON.stringify(sortKeys(value)));
export const fingerprintAIR1 = () => machineFingerprintAR6();

/** One run record: everything the user asked every run to carry. */
export type RunRecordBodyAIR1 = {
  readonly id: string;
  readonly workload: { readonly id: string; readonly instance: string; readonly family: string; readonly fingerprint: string; readonly contractSha256: string; readonly conditions: ConditionsAIR1; readonly segment: string; readonly round: number };
  readonly strategy: { readonly id: string; readonly mode: string; readonly why: string; readonly transfer: string };
  readonly predicted: { readonly cost: number | null; readonly source: string };
  readonly actual: { readonly cost: number; readonly wallSeconds: number; readonly outputSha256: string | null };
  readonly verification: { readonly checked: boolean; readonly verified: boolean; readonly oracle: string };
  readonly cost: { readonly execution: number; readonly planning: number; readonly verification: number; readonly memory: number; readonly learning: number };
  readonly provenance: { readonly process: number; readonly pid: number; readonly preregistrationHash: string; readonly adapterCodeSha256: string; readonly referenceSha256: string };
  readonly status: "promoted" | "rejected" | "uncertain";
  readonly statusReason: string;
  /** The exact conditions under which reuse of this run's experience is permitted (null: not admitted for reuse). */
  readonly reuseConditions: { readonly conditionKey: string; readonly context: ReuseContextAIR1; readonly requires: string } | null;
};
export type RunRecordAIR1 = RunRecordBodyAIR1 & { readonly checksum: string };
export const sealRecordAIR1 = (body: RunRecordBodyAIR1): RunRecordAIR1 => ({ ...body, checksum: checksum(body) });

export type KnowledgeAIR1 = {
  readonly cells: readonly CellSnapshotAIR1[];
  readonly defaultStrategy: string | null;
  readonly defaultEvidence: Readonly<Record<string, unknown>> | null;
  readonly frozen: boolean;
  readonly sha256: string;
  readonly context: ReuseContextAIR1;
};
export type DurableFileAIR1 = {
  readonly schema: typeof DURABLE_SCHEMA_AIR1;
  readonly version: typeof DURABLE_VERSION_AIR1;
  readonly preregistrationHash: string;
  readonly fingerprint: { readonly sha256: string; readonly fields: Record<string, unknown> };
  readonly generation: number;
  readonly writer: { readonly phase: string; readonly pid: number; readonly round: number };
  readonly knowledge: KnowledgeAIR1 & { readonly checksum: string };
  readonly records: readonly RunRecordAIR1[];
  readonly fileChecksum: string;
};

export function knowledgeAIR1(cells: readonly CellSnapshotAIR1[], defaultStrategy: string | null, defaultEvidence: Record<string, unknown> | null, frozen: boolean, context: ReuseContextAIR1): KnowledgeAIR1 {
  return { cells, defaultStrategy, defaultEvidence, frozen, sha256: knowledgeSha256AIR1(cells, defaultStrategy), context };
}

/** The file checksum covers the header, the knowledge checksum and the ordered list of record checksums (each record carries its own). */
export const fileChecksumAIR1 = (f: Omit<DurableFileAIR1, "fileChecksum">): string =>
  checksum({ schema: f.schema, version: f.version, preregistrationHash: f.preregistrationHash, fingerprint: f.fingerprint, generation: f.generation, writer: f.writer, knowledgeChecksum: f.knowledge.checksum, recordChecksums: f.records.map((r) => r.checksum) });

export function sealKnowledgeAIR1(knowledge: KnowledgeAIR1): KnowledgeAIR1 & { readonly checksum: string } {
  return { ...knowledge, checksum: checksum(knowledge) };
}

export function buildDurableAIR1(input: { preregistrationHash: string; generation: number; writer: { phase: string; pid: number; round: number }; knowledge: KnowledgeAIR1 & { readonly checksum: string }; records: readonly RunRecordAIR1[]; fingerprint?: { sha256: string; fields: Record<string, unknown> } }): DurableFileAIR1 {
  const body = { schema: DURABLE_SCHEMA_AIR1, version: DURABLE_VERSION_AIR1, preregistrationHash: input.preregistrationHash, fingerprint: input.fingerprint ?? fingerprintAIR1(), generation: input.generation, writer: input.writer, knowledge: input.knowledge, records: input.records } as const;
  return { ...body, fileChecksum: fileChecksumAIR1(body) };
}

export function assertInsideAIR1(path: string, dir: string): void {
  const abs = resolve(path);
  if (!abs.startsWith(resolve(dir) + sep)) throw new Error(`durable path ${abs} is outside ${dir}`);
  if (abs.includes(`${sep}level4${sep}`)) throw new Error("durable path inside level4");
}

/** Atomic persist (temp file, fsync, rename). Returns bytes and the file sha256. */
export function persistDurableAIR1(path: string, file: DurableFileAIR1, dir: string = DURABLE_DIR_AIR1): { bytes: number; fileSha256: string } {
  assertInsideAIR1(path, dir);
  const text = `${JSON.stringify(file)}\n`;
  const tmp = `${path}.tmp-${process.pid}`;
  const fd = openSync(tmp, "w");
  try { writeSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, path);
  const dfd = openSync(dirname(path), "r");
  try { fsyncSync(dfd); } finally { closeSync(dfd); }
  return { bytes: Buffer.byteLength(text), fileSha256: sha256Text(text) };
}

export type LoadRejectionAIR1 = { readonly scope: "file" | "knowledge" | "record"; readonly id: string | null; readonly reason: string };
export type LoadResultAIR1 = { readonly accepted: boolean; readonly file: DurableFileAIR1 | null; readonly knowledge: KnowledgeAIR1 | null; readonly records: readonly RunRecordAIR1[]; readonly rejections: readonly LoadRejectionAIR1[]; readonly fileSha256: string | null };

/**
 * Load: the whole file is rejected if unreadable, its file checksum fails, schema/version or preregistration differ, or the
 * machine fingerprint differs (stale). The knowledge is rejected if its checksum or its knowledge sha256 fails, or (when
 * `requireFrozen`) it is not frozen. A record is rejected if its checksum fails, or if it claims "promoted" without a
 * verified outcome.
 */
export function loadDurableAIR1(path: string, expected: { preregistrationHash: string; fingerprintSha256?: string; requireFrozen?: boolean }): LoadResultAIR1 {
  const reject = (reason: string, fileSha256: string | null = null): LoadResultAIR1 => ({ accepted: false, file: null, knowledge: null, records: [], rejections: [{ scope: "file", id: null, reason }], fileSha256 });
  if (!existsSync(path)) return reject("missing");
  const text = readFileSync(path, "utf8");
  const fileSha256 = sha256Text(text);
  let file: DurableFileAIR1;
  try { file = JSON.parse(text) as DurableFileAIR1; } catch { return reject("unreadable", fileSha256); }
  const { fileChecksum, ...body } = file;
  if (fileChecksumAIR1(body) !== fileChecksum) return reject("file checksum mismatch (tampered)", fileSha256);
  if (file.schema !== DURABLE_SCHEMA_AIR1 || file.version !== DURABLE_VERSION_AIR1) return reject("schema or version differs (stale)", fileSha256);
  if (file.preregistrationHash !== expected.preregistrationHash) return reject("preregistration differs (stale)", fileSha256);
  const fp = expected.fingerprintSha256 ?? fingerprintAIR1().sha256;
  if (file.fingerprint.sha256 !== fp) return reject("machine fingerprint differs (stale)", fileSha256);
  const rejections: LoadRejectionAIR1[] = [];
  const { checksum: kSum, ...k } = file.knowledge;
  let knowledge: KnowledgeAIR1 | null = k;
  if (checksum(k) !== kSum) { rejections.push({ scope: "knowledge", id: null, reason: "knowledge checksum mismatch" }); knowledge = null; }
  else if (knowledgeSha256AIR1(k.cells, k.defaultStrategy) !== k.sha256) { rejections.push({ scope: "knowledge", id: null, reason: "knowledge sha256 does not re-derive" }); knowledge = null; }
  else if (expected.requireFrozen && !k.frozen) { rejections.push({ scope: "knowledge", id: null, reason: "knowledge not frozen" }); knowledge = null; }
  const records: RunRecordAIR1[] = [];
  for (const r of file.records) {
    const { checksum: rSum, ...rb } = r;
    if (checksum(rb) !== rSum) { rejections.push({ scope: "record", id: r.id, reason: "record checksum mismatch" }); continue; }
    if (r.status === "promoted" && !r.verification.verified) { rejections.push({ scope: "record", id: r.id, reason: "promoted without a verified outcome" }); continue; }
    records.push(r);
  }
  return { accepted: true, file, knowledge, records, rejections, fileSha256 };
}

/** Re-seal a modified file's outer checksum so only an inner checksum is wrong (tamper probes). */
export function resealOuterAIR1(file: DurableFileAIR1): DurableFileAIR1 {
  const { fileChecksum: _drop, ...body } = file;
  void _drop;
  return { ...body, fileChecksum: fileChecksumAIR1(body) };
}
