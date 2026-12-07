/**
 * AR-6: durable .self() memory. This is the one NEW piece, a file layer only. It serializes and restores the existing
 * in-memory stores through their public fields: InstanceOutcomeMemoryAR5A (`images`, `receipts`, `receiptReferences`),
 * which hold the V1.0 PersistentSelfStore L1Images. It also holds Workspace A's calibration record (the medians and the
 * constants derived from them). The store classes are not changed. Level 4's durable-self.ts is not used. The file carries
 * a schema version, per-record and per-image checksums, a file checksum, the preregistration it belongs to, and a machine
 * fingerprint. Admission is verified-only and ROE-retained-only. On load, tampered, unverified, ROE-unretained, and stale
 * records are rejected. Stale means another schema, another preregistration, or another machine fingerprint. Every load
 * and persist is timed and charged by the caller.
 */
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, realpathSync, renameSync, writeSync } from "node:fs";
import { cpus, hostname, totalmem, type as osType, release, arch } from "node:os";
import { dirname, resolve, sep } from "node:path";
import { sha256Text, sortKeys } from "../hash";
import { decodeOutcomeAR5, deriveConstantsAR5, type CalibrationMedianAR5, type ConstantsAR5 } from "./policy-ar5";
import { InstanceOutcomeMemoryAR5A } from "./memory-ar5a";
import type { L1Image } from "../virtual-silicon/persistent-memory-v10";
import { recordIdAR6, EXPERIENCE_NAMESPACE_AR6 } from "./agents-ar6";
import { roeRecheckAR6, type RoeDecisionAR6 } from "./roe-adapter-ar6";

export const DURABLE_SCHEMA_AR6 = "ar6-durable-self";
export const DURABLE_SCHEMA_VERSION_AR6 = 1;
/** Declared location: one file in a run-data directory outside the repository source tree (never under src/lib/level4). */
export const DURABLE_DIR_AR6 = "/workspace/ar6-run-data";
export const DURABLE_FILE_AR6 = `${DURABLE_DIR_AR6}/durable-self-ar6.json`;

export const DURABLE_RULE_AR6 =
  `Durable .self() memory (declared). Location: ${DURABLE_FILE_AR6}, a run-data directory outside the repository (persist refuses any path outside ${DURABLE_DIR_AR6}). Schema "${DURABLE_SCHEMA_AR6}" version ${DURABLE_SCHEMA_VERSION_AR6}, namespace ${EXPERIENCE_NAMESPACE_AR6}. Contents: (1) the calibration record: the P0 calibration medians, the constants derived from them, the calibration artifact's sha256, and its all-verified flag. (2) Per job: the V1.0 .self() store image (L1Image) and its checksum, plus the held records. Each record is the 16-word identity receipt, the reference prefix of the instance it was written for, the ROE decision (gates, prior, posterior, e0, e, delta_e, G, I, retain), its verified flag, the round and process that wrote it, its record id (sha256 of job, receipt and reference prefix, first 16 hex), and its checksum. (3) The preregistration hash it belongs to. (4) The machine fingerprint: sha256 of the CPU model, logical cores, total RAM, OS type, release and architecture, Node and V8 versions, /etc/machine-id, and hostname. (5) A generation counter, the writer (phase, pid, round), and a file checksum over everything else. Checksums are sha256 over canonical JSON (sorted keys). They detect accidental or naive change, not a forger who recomputes them; the V0/V1.0 witness chain inside the store still re-derives every cell state at recall. Persist: after every measured round, the whole file is rewritten atomically (write to a temporary file, fsync, rename). Only receipts that carry a ROE decision with retain = true are written. A receipt in memory without one (an ROE bypass) is refused and counted. Load: the whole file is rejected if it is unreadable, its file checksum fails, its schema or version differs, its preregistration differs, or its machine fingerprint differs (stale). The calibration record is rejected if its checksum fails, it is not verified, or the constants do not re-derive from its medians with deriveConstantsAR5. The integrated system would then recalibrate, charged. A job's image is rejected if its checksum fails (all of that job's records go with it). A record is rejected if its checksum fails (tampered), if it or its decoded receipt is not verified (unverified), if its ROE decision does not re-derive with ROE's gatedImprovement or is not retain (ROE bypass), or if its decoded job, record id or index does not match. Admitted records are restored into a NEW InstanceOutcomeMemoryAR5A through its public maps; the unchanged store admission (witness chain) still applies at every recall. Load and persist time are measured and charged to the integrated system at the main-thread price (1 + 1/8 per second).`;

const canon = (value: unknown) => JSON.stringify(sortKeys(value));
const checksum = (value: unknown) => sha256Text(canon(value));

export type DurableRecordBodyAR6 = { readonly id: string; readonly job: number; readonly index: number; readonly receipt: readonly number[]; readonly referencePrefix: string; readonly roe: RoeDecisionAR6; readonly verified: boolean; readonly round: number; readonly writtenBy: string };
export type DurableRecordAR6 = DurableRecordBodyAR6 & { readonly checksum: string };
export type DurableJobAR6 = { readonly job: number; readonly image: L1Image; readonly imageChecksum: string; readonly records: readonly DurableRecordAR6[] };
export type DurableCalibrationAR6 = { readonly body: { readonly source: string; readonly calibrationSha256: string; readonly medians: readonly CalibrationMedianAR5[]; readonly constants: ConstantsAR5; readonly verified: boolean }; readonly checksum: string };
export type DurableFileAR6 = {
  readonly schema: string; readonly schemaVersion: number; readonly namespace: string; readonly preregistrationHash: string;
  readonly machineFingerprint: { readonly sha256: string; readonly fields: Record<string, unknown> };
  readonly generation: number; readonly writer: { readonly phase: string; readonly pid: number; readonly round: number };
  readonly calibration: DurableCalibrationAR6; readonly jobs: readonly DurableJobAR6[]; readonly fileChecksum: string;
};

export function machineFingerprintAR6(): { sha256: string; fields: Record<string, unknown> } {
  const fields = {
    cpu_model: cpus()[0]?.model ?? "unknown", logical_cores: cpus().length, ram_total_bytes: totalmem(),
    os: `${osType()} ${release()} ${arch()}`, node: process.version, v8: process.versions.v8,
    machine_id: existsSync("/etc/machine-id") ? readFileSync("/etc/machine-id", "utf8").trim() : null, hostname: hostname(),
  };
  return { sha256: checksum(fields), fields };
}

export function calibrationRecordAR6(source: string, calibrationSha256: string, medians: readonly CalibrationMedianAR5[], constants: ConstantsAR5, verified: boolean): DurableCalibrationAR6 {
  const body = { source, calibrationSha256, medians, constants, verified };
  return { body, checksum: checksum(body) };
}

/** Persist refuses any target outside the declared run-data directory. */
export function assertInsideDurableDirAR6(path: string, dir: string = DURABLE_DIR_AR6): string | null {
  const target = resolve(path);
  const parent = existsSync(dirname(target)) ? realpathSync(dirname(target)) : null;
  const root = existsSync(dir) ? realpathSync(dir) : null;
  if (root === null) return `durable directory ${dir} does not exist`;
  if (parent === null || !(parent === root || parent.startsWith(root + sep))) return `path ${path} is outside the durable directory ${dir}`;
  if (/\/src\/lib\/level4(\/|$)/.test(target)) return `path ${path} is under src/lib/level4`;
  return null;
}

export type PersistResultAR6 = { readonly ok: boolean; readonly reason: string | null; readonly bytes: number; readonly records: number; readonly refusedNoRoe: number; readonly fileSha256: string | null; readonly generation: number };

/** Serialize the memory (public maps) + ROE decisions + calibration record; write atomically. */
export function persistDurableAR6(path: string, input: { memory: InstanceOutcomeMemoryAR5A; roeById: ReadonlyMap<string, { roe: RoeDecisionAR6; round: number; writtenBy: string }>; calibration: DurableCalibrationAR6; preregistrationHash: string; generation: number; writer: { phase: string; pid: number; round: number } }, dir: string = DURABLE_DIR_AR6): PersistResultAR6 {
  const guard = assertInsideDurableDirAR6(path, dir);
  if (guard !== null) return { ok: false, reason: guard, bytes: 0, records: 0, refusedNoRoe: 0, fileSha256: null, generation: input.generation };
  let refusedNoRoe = 0;
  let records = 0;
  const jobs: DurableJobAR6[] = [];
  for (const job of [...input.memory.images.keys()].sort((a, b) => a - b)) {
    const image = input.memory.images.get(job)!;
    const receipts = input.memory.receipts.get(job) ?? [];
    const refs = input.memory.receiptReferences.get(job) ?? [];
    const out: DurableRecordAR6[] = [];
    for (let i = 0; i < receipts.length; i += 1) {
      const id = recordIdAR6(job, receipts[i]!, refs[i]!);
      const r = input.roeById.get(id);
      if (!r || !r.roe.retain) { refusedNoRoe += 1; continue; }
      const body: DurableRecordBodyAR6 = { id, job, index: out.length, receipt: receipts[i]!, referencePrefix: refs[i]!, roe: r.roe, verified: decodeOutcomeAR5(receipts[i]!).verified && r.roe.gates.safety, round: r.round, writtenBy: r.writtenBy };
      out.push({ ...body, checksum: checksum(body) });
      records += 1;
    }
    jobs.push({ job, image, imageChecksum: checksum(image), records: out });
  }
  const body = {
    schema: DURABLE_SCHEMA_AR6, schemaVersion: DURABLE_SCHEMA_VERSION_AR6, namespace: EXPERIENCE_NAMESPACE_AR6, preregistrationHash: input.preregistrationHash,
    machineFingerprint: machineFingerprintAR6(), generation: input.generation, writer: input.writer, calibration: input.calibration, jobs,
  };
  const text = `${canon({ ...body, fileChecksum: checksum(body) })}\n`;
  const tmp = `${path}.tmp-${process.pid}`;
  const fd = openSync(tmp, "w");
  writeSync(fd, text);
  fsyncSync(fd);
  closeSync(fd);
  renameSync(tmp, path);
  return { ok: true, reason: null, bytes: Buffer.byteLength(text), records, refusedNoRoe, fileSha256: sha256Text(text), generation: input.generation };
}

export type LoadRejectionAR6 = { readonly scope: "file" | "calibration" | "image" | "record"; readonly id: string | null; readonly job: number | null; readonly reason: string };
export type LoadResultAR6 = {
  readonly fileAccepted: boolean; readonly fileSha256: string | null; readonly bytes: number; readonly generation: number | null; readonly writer: DurableFileAR6["writer"] | null;
  readonly memory: InstanceOutcomeMemoryAR5A; readonly roeById: Map<string, { roe: RoeDecisionAR6; round: number; writtenBy: string }>;
  readonly calibration: DurableCalibrationAR6 | null; readonly constants: ConstantsAR5 | null;
  readonly admittedIds: string[]; readonly rejected: LoadRejectionAR6[];
};

/** Load and verify; restore admitted records into a NEW InstanceOutcomeMemoryAR5A through its public maps. */
export function loadDurableAR6(path: string, expected: { preregistrationHash: string; fingerprintSha256?: string }): LoadResultAR6 {
  const memory = new InstanceOutcomeMemoryAR5A();
  const roeById = new Map<string, { roe: RoeDecisionAR6; round: number; writtenBy: string }>();
  const rejected: LoadRejectionAR6[] = [];
  const admittedIds: string[] = [];
  const empty = (reason: string, sha: string | null, bytes: number): LoadResultAR6 => ({ fileAccepted: false, fileSha256: sha, bytes, generation: null, writer: null, memory, roeById, calibration: null, constants: null, admittedIds, rejected: [...rejected, { scope: "file", id: null, job: null, reason }] });
  let text: string;
  try { text = readFileSync(path, "utf8"); } catch (error) { return empty(`unreadable (${(error as Error).message.split("\n")[0]})`, null, 0); }
  const sha = sha256Text(text);
  const bytes = Buffer.byteLength(text);
  let file: DurableFileAR6;
  try { file = JSON.parse(text) as DurableFileAR6; } catch { return empty("unreadable (not JSON)", sha, bytes); }
  const { fileChecksum, ...body } = file;
  if (checksum(body) !== fileChecksum) return empty("tampered file (file checksum mismatch)", sha, bytes);
  if (file.schema !== DURABLE_SCHEMA_AR6 || file.schemaVersion !== DURABLE_SCHEMA_VERSION_AR6) return empty(`stale (schema ${file.schema} v${file.schemaVersion})`, sha, bytes);
  if (file.preregistrationHash !== expected.preregistrationHash) return empty("stale (another preregistration)", sha, bytes);
  const fp = expected.fingerprintSha256 ?? machineFingerprintAR6().sha256;
  if (file.machineFingerprint?.sha256 !== fp || checksum(file.machineFingerprint.fields) !== file.machineFingerprint.sha256) return empty("stale (machine fingerprint mismatch)", sha, bytes);
  let calibration: DurableCalibrationAR6 | null = file.calibration;
  let constants: ConstantsAR5 | null = null;
  if (!calibration || checksum(calibration.body) !== calibration.checksum) { rejected.push({ scope: "calibration", id: null, job: null, reason: "tampered calibration record (checksum mismatch)" }); calibration = null; }
  else if (!calibration.body.verified) { rejected.push({ scope: "calibration", id: null, job: null, reason: "unverified calibration record" }); calibration = null; }
  else {
    const derived = deriveConstantsAR5(calibration.body.medians);
    if (canon(derived) !== canon(calibration.body.constants)) { rejected.push({ scope: "calibration", id: null, job: null, reason: "constants do not re-derive from the medians" }); calibration = null; }
    else constants = derived;
  }
  for (const j of file.jobs) {
    if (checksum(j.image) !== j.imageChecksum) { rejected.push({ scope: "image", id: null, job: j.job, reason: "tampered image (checksum mismatch)" }); for (const r of j.records) rejected.push({ scope: "record", id: r.id, job: j.job, reason: "its image was rejected" }); continue; }
    const receipts: number[][] = [];
    const refs: string[] = [];
    for (const r of j.records) {
      const { checksum: c, ...rb } = r;
      let reason: string | null = null;
      if (checksum(rb) !== c) reason = "tampered record (checksum mismatch)";
      else if (r.job !== j.job || decodeOutcomeAR5(r.receipt).job !== j.job) reason = "job mismatch";
      else if (recordIdAR6(j.job, r.receipt, r.referencePrefix) !== r.id) reason = "record id mismatch";
      else if (!r.verified || !decodeOutcomeAR5(r.receipt).verified || !r.roe.gates.safety) reason = "unverified record";
      else if (!roeRecheckAR6(r.roe) || !r.roe.retain) reason = "ROE decision does not re-derive or is not retain (ROE bypass)";
      if (reason !== null) { rejected.push({ scope: "record", id: r.id, job: j.job, reason }); continue; }
      receipts.push([...r.receipt]);
      refs.push(r.referencePrefix);
      roeById.set(r.id, { roe: r.roe, round: r.round, writtenBy: r.writtenBy });
      admittedIds.push(r.id);
    }
    memory.images.set(j.job, j.image);
    memory.receipts.set(j.job, receipts);
    memory.receiptReferences.set(j.job, refs);
  }
  return { fileAccepted: true, fileSha256: sha, bytes, generation: file.generation, writer: file.writer, memory, roeById, calibration, constants, admittedIds, rejected };
}

/** Rewrite a parsed durable file with fresh checksums (used ONLY by the probes, to model a tamperer who recomputes checksums). */
export function resealDurableForProbeAR6(file: DurableFileAR6, options: { records: boolean; images: boolean }): string {
  const jobs = file.jobs.map((j) => ({ ...j, imageChecksum: options.images ? checksum(j.image) : j.imageChecksum, records: j.records.map((r) => { const { checksum: c, ...rb } = r; return { ...rb, checksum: options.records ? checksum(rb) : c }; }) }));
  const { fileChecksum: _f, ...rest } = { ...file, jobs };
  void _f;
  const fp = rest.machineFingerprint;
  const body = { ...rest, machineFingerprint: fp };
  return `${canon({ ...body, fileChecksum: checksum(body) })}\n`;
}

/** The fingerprint hash of a set of fingerprint fields (used by the fingerprint-mismatch probe and the check). */
export function fingerprintOfFieldsAR6(fields: Record<string, unknown>): string {
  return checksum(fields);
}
