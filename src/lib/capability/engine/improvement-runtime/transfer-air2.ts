/**
 * AIR-2 cross-environment transfer: import Environment A's verified knowledge (AIR-1A's committed frozen durable file,
 * read-only) and decide, per workload, whether a retained Environment A result may be applied in Environment B
 * (TRANSFER), only under the declared portable conditions C1-C5; otherwise REFUSE (Environment B's default runs).
 * Pure functions of the stored import, the running adapter and the target backend (no clock, no randomness), so P2 and
 * P3 re-derive every decision bit-for-bit.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../hash";
import type { JobParamsAR5 } from "../agent-runtime/kernels-ar5";
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import { CONTRACT_SCHEMA_AIR1, CONTRACT_VERSION_AIR1, conditionKeyAIR1 } from "./contract-air1";
import { computeAdapterAIR1 } from "./compute-adapter-air1";
import { N_MIN_AIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "./modules-air1";
import { fileChecksumAIR1, loadDurableAIR1, type DurableFileAIR1 } from "./durable-air1";
import { resolveCellAIR1A } from "./model-air1a";
import { BACKEND_A_AIR2, type BackendAIR2 } from "./backend-air2";
import { SOURCE_DURABLE_PATH_AIR2, SOURCE_P1_FIXTURE_PATH_AIR2, SOURCE_PREREG_PATH_AIR2 } from "./protocol-air2";

/** Environment identity used by C5 (same environment => REUSE, different => TRANSFER). */
export type EnvKeyAIR2 = { readonly machineSha256: string; readonly backend: string; readonly cpus: number; readonly cpusAllowedList: string };
export const envKeyEqualAIR2 = (a: EnvKeyAIR2, b: EnvKeyAIR2) => stableJson(a) === stableJson(b);

export type SourceImportAIR2 = {
  readonly accepted: boolean;
  readonly reasons: readonly string[];
  readonly sourcePath: string;
  readonly sourceSha256: string | null;
  readonly expectedSha256: string | null;
  readonly sourcePreregistrationHash: string | null;
  readonly knowledgeSha256: string | null;
  readonly context: ReuseContextAIR1 | null;
  readonly sourceEnv: EnvKeyAIR2 | null;
  readonly cells: readonly CellSnapshotAIR1[];
  readonly digest: string;
};

/** AIR-1A's preregistration hash, read from its committed sealed file (must re-hash). */
export function sourcePreregistrationAIR2(root: string): { hash: string | null; rehashes: boolean } {
  const text = readFileSync(join(root, SOURCE_PREREG_PATH_AIR2), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const h = body.preregistrationHash as string;
  delete body.preregistrationHash;
  return { hash: h ?? null, rehashes: seal(body, "preregistrationHash").hash === h };
}
export function expectedSourceShaAIR2(root: string): string | null {
  const fx = JSON.parse(readFileSync(join(root, SOURCE_P1_FIXTURE_PATH_AIR2), "utf8")) as { durable_snapshot?: { sha256?: string } };
  return fx.durable_snapshot?.sha256 ?? null;
}

/**
 * Import from a source file text. The source environment is AIR-1A's declared environment: the machine recorded in the
 * file's fingerprint, the whole machine (AIR-1A was launched without an affinity mask; it refused to run unless the
 * machine had 8 logical CPUs), Environment A's backend id.
 */
export function importFromTextAIR2(text: string, path: string, expectedSha256: string | null, prereg: { hash: string | null; rehashes: boolean }): SourceImportAIR2 {
  const reasons: string[] = [];
  const sourceSha256 = sha256Text(text);
  const fail = (): SourceImportAIR2 => { const body = { accepted: false, reasons, sourcePath: path, sourceSha256, expectedSha256, sourcePreregistrationHash: prereg.hash, knowledgeSha256: null, context: null, sourceEnv: null, cells: [] as CellSnapshotAIR1[] }; return { ...body, digest: sha256Text(stableJson(body)) }; };
  if (!expectedSha256 || sourceSha256 !== expectedSha256) { reasons.push(`source sha256 ${sourceSha256.slice(0, 12)} differs from AIR-1A's committed record ${String(expectedSha256).slice(0, 12)} (substituted or modified source)`); return fail(); }
  if (!prereg.hash || !prereg.rehashes) { reasons.push("AIR-1A's preregistration does not re-hash"); return fail(); }
  let file: DurableFileAIR1;
  try { file = JSON.parse(text) as DurableFileAIR1; } catch { reasons.push("source unreadable"); return fail(); }
  const { fileChecksum, ...body } = file;
  if (fileChecksumAIR1(body) !== fileChecksum) { reasons.push("source file checksum mismatch (tampered)"); return fail(); }
  // AIR-1's loader, against the source's own recorded machine fingerprint (the source environment's identity as recorded).
  const tmp = loadFromTextAIR2(text, prereg.hash, file.fingerprint?.sha256 ?? "");
  if (!tmp.accepted || !tmp.knowledge) { reasons.push(`AIR-1 loader refused the source: ${tmp.rejections.map((r) => r.reason).join("; ")}`); return fail(); }
  const k = tmp.knowledge;
  const sourceEnv: EnvKeyAIR2 = { machineSha256: file.fingerprint.sha256, backend: BACKEND_A_AIR2.id, cpus: Number((file.fingerprint.fields as { logical_cores?: number }).logical_cores ?? 0), cpusAllowedList: BACKEND_A_AIR2.affinity };
  const out = { accepted: true, reasons, sourcePath: path, sourceSha256, expectedSha256, sourcePreregistrationHash: prereg.hash, knowledgeSha256: k.sha256, context: k.context, sourceEnv, cells: k.cells };
  return { ...out, digest: sha256Text(stableJson(out)) };
}

/** AIR-1's loadDurableAIR1 (unchanged) reads a path; the import writes the exact bytes it hashed to a private temp file so the bytes checked are the bytes hashed. */
function loadFromTextAIR2(text: string, preregistrationHash: string, fingerprintSha256: string) {
  const dir = mkdtempSync(join(tmpdir(), "air2-src-"));
  try { const p = join(dir, "source.json"); writeFileSync(p, text); return loadDurableAIR1(p, { preregistrationHash, fingerprintSha256, requireFrozen: true }); } finally { rmSync(dir, { recursive: true, force: true }); }
}

export function importSourceAIR2(root: string): SourceImportAIR2 {
  const text = readFileSync(join(root, SOURCE_DURABLE_PATH_AIR2), "utf8");
  return importFromTextAIR2(text, SOURCE_DURABLE_PATH_AIR2, expectedSourceShaAIR2(root), sourcePreregistrationAIR2(root));
}

export type RunningAdapterAIR2 = { readonly adapterId: string; readonly adapterVersion: string; readonly adapterCodeSha256: string; readonly contractSchema: string; readonly contractVersion: number };
export const runningAdapterAIR2 = (adapterCodeSha256: string): RunningAdapterAIR2 => ({ adapterId: computeAdapterAIR1.id, adapterVersion: computeAdapterAIR1.version, adapterCodeSha256, contractSchema: CONTRACT_SCHEMA_AIR1, contractVersion: CONTRACT_VERSION_AIR1 });

export type TransferActionAIR2 = "TRANSFER" | "REUSE" | "REFUSE";
export type TransferDecisionAIR2 = {
  readonly action: TransferActionAIR2;
  readonly strategy: string;
  readonly sourceStrategy: string | null;
  readonly cellKey: string | null;
  readonly workers: number | null;
  readonly conditions: { readonly C1: boolean | null; readonly C2: boolean | null; readonly C3: boolean | null; readonly C4: boolean | null; readonly C5: boolean | null };
  readonly reason: string;
};

/** The declared transfer rule (TRANSFER_RULE_AIR2). */
export function decideTransferAIR2(p: JobParamsAR5, imp: SourceImportAIR2 | null, running: RunningAdapterAIR2, target: { backend: BackendAIR2; env: EnvKeyAIR2 }, defaultStrategy: string, revoked: ReadonlySet<string>): TransferDecisionAIR2 {
  const key = conditionKeyAIR1(computeAdapterAIR1.conditionsOf(p));
  const refuse = (reason: string, conditions: TransferDecisionAIR2["conditions"], cellKey: string | null = null, sourceStrategy: string | null = null): TransferDecisionAIR2 => ({ action: "REFUSE", strategy: defaultStrategy, sourceStrategy, cellKey, workers: target.backend.allocationOf(defaultStrategy)?.workers ?? null, conditions, reason: `REFUSE: ${reason}; Environment B's default ${defaultStrategy} runs` });
  const none = { C1: null, C2: null, C3: null, C4: null, C5: null };
  if (!imp || !imp.accepted || !imp.context) return refuse(`no accepted Environment A knowledge${imp && imp.reasons.length ? ` (${imp.reasons.join("; ")})` : ""}`, none);
  const c = imp.context;
  const C1 = c.adapterId === running.adapterId && c.adapterVersion === running.adapterVersion && c.adapterCodeSha256 === running.adapterCodeSha256 && running.contractSchema === CONTRACT_SCHEMA_AIR1 && running.contractVersion === CONTRACT_VERSION_AIR1;
  if (!C1) {
    const which = c.adapterId !== running.adapterId ? "adapter id" : c.adapterVersion !== running.adapterVersion ? "adapter version" : c.adapterCodeSha256 !== running.adapterCodeSha256 ? "adapter code sha256" : "contract schema/version";
    return refuse(`C1 contract: ${which} differs between Environment A's knowledge and the running adapter`, { ...none, C1: false });
  }
  const cell = imp.cells.find((x) => x.key === key) ?? null;
  if (!cell) return refuse(`C2 condition: no Environment A cell has the condition key ${key}`, { ...none, C1: true, C2: false });
  if (revoked.has(key)) return refuse(`revoked: a transferred strategy failed verification in this environment for cell ${key}`, { ...none, C1: true, C2: true, C3: false }, key);
  let s: string | null = null;
  let evidence = "";
  if (cell.status === "retained" && cell.retained) {
    const cand = cell.candidates.find((x) => x.id === cell.retained);
    if (cand && cand.failed === 0 && cand.costs.length >= N_MIN_AIR1 && cell.promotion?.C && cell.promotion.P && cell.promotion.R && cell.promotion.G) { s = cell.retained; evidence = `RETAINED ${s} (n ${cand.costs.length}, separated bounds, no failed verification)`; }
  } else if (cell.status === "conditional") {
    const r = resolveCellAIR1A(cell);
    if (r) { s = r.strategy; evidence = `CONDITIONAL, resolved to ${s} by AIR-1A's RESOLVE rule (mean ${r.mean.toFixed(5)}, n ${r.n})`; }
  }
  if (!s) return refuse(`C3 evidence: Environment A cell ${key} is ${cell.status} with no retained or resolvable candidate`, { ...none, C1: true, C2: true, C3: false }, key);
  const alloc = target.backend.allocationOf(s);
  if (!alloc) return refuse(`C4 expressible: backend ${target.backend.id} (N = ${target.backend.cpus}) cannot express ${s}`, { C1: true, C2: true, C3: true, C4: false, C5: null }, key, s);
  const same = imp.sourceEnv !== null && envKeyEqualAIR2(imp.sourceEnv, target.env);
  const conditions = { C1: true, C2: true, C3: true, C4: true, C5: !same };
  if (same) return { action: "REUSE", strategy: s, sourceStrategy: s, cellKey: key, workers: alloc.workers, conditions, reason: `REUSE (same environment, not a transfer): ${evidence}` };
  return { action: "TRANSFER", strategy: s, sourceStrategy: s, cellKey: key, workers: alloc.workers, conditions, reason: `TRANSFER: Environment A cell ${key} ${evidence}; ${s} resolves to ${alloc.workers} worker(s) on ${target.backend.id}` };
}

export function transferTableAIR2(specs: readonly JobSpecAR5[], imp: SourceImportAIR2 | null, running: RunningAdapterAIR2, target: { backend: BackendAIR2; env: EnvKeyAIR2 }, defaultStrategy: string) {
  const rows = specs.map((s) => { const d = decideTransferAIR2(s.params, imp, running, target, defaultStrategy, new Set()); return { job: s.id, action: d.action, strategy: d.strategy, cellKey: d.cellKey, workers: d.workers, conditions: d.conditions }; });
  return { rows, sha256: sha256Text(stableJson(rows)) };
}
