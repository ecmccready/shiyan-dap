/**
 * M695 Shared Verified Experience Store.
 * Entries are admitted only from sealed CPU_LIVE receipts whose seal recomputes, whose host fingerprint and
 * library/binary versions match the live host, and whose answer checks passed. Every rejection is counted.
 * Invalidation triggers: host fingerprint change, library/binary version change, residual prediction drift.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { LlmWorkload, MatrixWorkload, PlaneWorkload } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { deriveWorkloads } from "./m691-workloads";

export type ExperienceFamily = string; // "matrix:batched_gemm" | "matrix:fused_gemm_bias_relu" | "llm:<modelId>"

export function familyKey(w: PlaneWorkload): ExperienceFamily {
  return w.family === "small_matrix_kernel" ? `matrix:${w.kernelFamily}` : `llm:${w.modelId}`;
}

export interface LiveFingerprint {
  readonly cpuModel: string;
  readonly cpuCount: number;
  readonly avx512f: boolean;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly llamaCliVersion: string;
  readonly llamaPinsSha256: string;
  readonly modelSha256: Readonly<Record<string, string>>;
  readonly matrixHarnessSourceSha256: string;
  readonly structuralKernelSourceSha256: string;
}

export interface ExperienceEntry {
  readonly entryId: string;
  readonly source: string;
  readonly family: ExperienceFamily;
  readonly level: "FAMILY" | "GLOBAL_LEVER";
  readonly candidateKey: string;
  readonly features: Readonly<Record<string, number | string>>;
  readonly fullCoreMs: number;
  readonly measurementCostCoreMs: number;
  readonly answerPassed: boolean;
}

export interface SourceAudit {
  readonly source: string;
  readonly path: string;
  readonly sealVerified: boolean;
  readonly evidenceLabel: string;
  readonly hostMatch: boolean;
  readonly entriesSeen: number;
  readonly entriesAdmitted: number;
  readonly rejected: Readonly<Record<string, number>>;
  readonly note: string;
}

export interface ExperienceStore {
  readonly entries: ExperienceEntry[];
  readonly audits: readonly SourceAudit[];
  readonly invalidatedFamilies: Set<ExperienceFamily>;
  /** Per-family absolute calibration factor learned from live residuals (multiscale: absolute drift recalibrates, rank drift invalidates). */
  readonly calibration: Map<ExperienceFamily, number>;
  readonly invalidations: { family: string; trigger: string; detail: string }[];
  readonly buildCostCoreMs: number;
  readonly historicalMeasurementCostCoreMs: number;
  readonly storeSha256: string;
}

function readJson(rel: string): Record<string, unknown> | null {
  const p = path.join(process.cwd(), rel);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function verifyReceiptSeal(obj: Record<string, unknown>, field = "receiptSha256"): boolean {
  const claimed = obj[field];
  if (typeof claimed !== "string") return false;
  const body: Record<string, unknown> = { ...obj };
  delete body[field];
  return sha256Canonical(body) === claimed;
}

function gitShow(rev: string, rel: string): string | null {
  try {
    return execFileSync("git", ["show", `${rev}:${rel}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

/** Parse an M693-style LLM candidate id into its lever key (batch/ubatch collapse per the pruning rule). */
export function llmKeyFromPayload(p: Readonly<Record<string, string | number | boolean>>): string | null {
  if (p.useDefaults === true) return null;
  const t = Number(p.threads);
  const kv = String(p.kv ?? "f16");
  const fa = String(p.flashAttn ?? "auto") === "on" ? "on" : "auto";
  const ctx = Number(p.ctx ?? 0) > 0 ? "fit" : "0";
  const mmap = p.mmap === false ? "nommap" : "mmap";
  if (!Number.isFinite(t)) return null;
  return `t${t}_${kv}_fa${fa}_${mmap}_c${ctx}`;
}

export function matrixFeatures(w: MatrixWorkload): Record<string, number> {
  return { m: w.m, n: w.n, k: w.k, batch: w.batchCount, nv: Math.ceil(w.n / 8), logWork: Math.log(w.m * w.n * w.k * w.batchCount) };
}

export function llmFeatures(w: LlmWorkload): Record<string, number | string> {
  return { modelId: w.modelId, trafficPattern: w.trafficPattern, promptBytes: new TextEncoder().encode(w.prompt).length, maxTokens: w.maxTokens };
}

interface RunnerRecord {
  arm: string;
  candidate: { candidateId: string; payload: Record<string, string | number | boolean> };
  rawTrials?: { candidateId: string; coreMs: number; answerPassed: boolean; disturbed?: boolean; isCheapProbe?: boolean }[];
}

function admitM693(rel: string, source: string, live: LiveFingerprint, out: ExperienceEntry[]): SourceAudit {
  const r = readJson(rel);
  const rejected: Record<string, number> = {};
  const bump = (k: string, n = 1) => (rejected[k] = (rejected[k] ?? 0) + n);
  if (!r) return { source, path: rel, sealVerified: false, evidenceLabel: "MISSING", hostMatch: false, entriesSeen: 0, entriesAdmitted: 0, rejected: { MISSING: 1 }, note: "receipt not found" };
  const sealVerified = verifyReceiptSeal(r);
  const host = (r.host ?? {}) as Record<string, unknown>;
  const label = String(r.evidenceLabel ?? (r as { substrate?: string }).substrate ?? "UNLABELLED");
  const hostMatch = host.cpuModel === live.cpuModel && Number(host.cpuCount) === live.cpuCount;
  const libsMatch = host.openblas === live.openblas && host.libxsmm === live.libxsmm;
  const codeCommit = String(r.codeCommit ?? "");
  const pinsThen = codeCommit ? gitShow(codeCommit, "hw/llama-cpu-inference-runner/PINS.json") : null;
  const pinsMatch = pinsThen !== null && sha256Canonical(JSON.parse(pinsThen)) === live.llamaPinsSha256;
  const harnessThen = codeCommit ? gitShow(codeCommit, "hw/m686-intelligence-plane/matrix_trial.c") : null;
  const harnessMatch = harnessThen !== null && sha256Canonical(harnessThen) === live.matrixHarnessSourceSha256;
  const seed = Number(r.heldOutSeed);
  const workloads = Number.isFinite(seed) ? deriveWorkloads(seed, "heldout") : [];
  let seen = 0;
  let admitted = 0;
  for (const w of (r.workloads ?? []) as { workloadId: string; records?: RunnerRecord[] }[]) {
    const wl = workloads.find((x) => x.workloadId === w.workloadId);
    for (const rec of w.records ?? []) {
      for (const t of rec.rawTrials ?? []) {
        if (t.isCheapProbe) continue;
        seen++;
        if (!sealVerified) { bump("SEAL_UNVERIFIED"); continue; }
        if (!hostMatch) { bump("HOST_FINGERPRINT_CHANGED"); continue; }
        if (label !== "CPU_LIVE") { bump("NOT_CPU_LIVE"); continue; }
        if (!libsMatch) { bump("LIBRARY_VERSION_CHANGED"); continue; }
        if (!wl) { bump("WORKLOAD_NOT_REGENERABLE"); continue; }
        if (!t.answerPassed) { bump("ANSWER_CHECK_FAILED"); continue; }
        if (t.disturbed) { bump("DISTURBED_TRIAL"); continue; }
        if (!Number.isFinite(t.coreMs) || t.coreMs <= 0) { bump("NON_FINITE_COST"); continue; }
        if (wl.family === "small_matrix_kernel") {
          if (!harnessMatch) { bump("BINARY_VERSION_CHANGED(matrix harness rebuilt with structural kernels)"); continue; }
          out.push({ entryId: `${source}:${w.workloadId}:${t.candidateId}:${seen}`, source, family: familyKey(wl), level: "FAMILY", candidateKey: t.candidateId, features: matrixFeatures(wl), fullCoreMs: t.coreMs, measurementCostCoreMs: t.coreMs, answerPassed: true });
          admitted++;
        } else {
          if (!pinsMatch) { bump("BINARY_VERSION_CHANGED(llama.cpp pins differ)"); continue; }
          const cand = t.candidateId === rec.candidate.candidateId ? rec.candidate : null;
          const payload = cand?.payload ?? parseM693LlmId(t.candidateId);
          const key = payload ? llmKeyFromPayload(payload) : null;
          if (!key) { bump("DEFAULTS_OR_UNPARSEABLE_CONFIG"); continue; }
          out.push({ entryId: `${source}:${w.workloadId}:${t.candidateId}:${seen}`, source, family: familyKey(wl), level: "FAMILY", candidateKey: key, features: llmFeatures(wl), fullCoreMs: t.coreMs, measurementCostCoreMs: t.coreMs, answerPassed: true });
          admitted++;
        }
      }
    }
  }
  return { source, path: rel, sealVerified, evidenceLabel: label, hostMatch, entriesSeen: seen, entriesAdmitted: admitted, rejected, note: `libsMatch=${libsMatch} llamaPinsMatch=${pinsMatch} matrixHarnessMatch=${harnessMatch}` };
}

export function parseM693LlmId(id: string): Record<string, string | number | boolean> | null {
  const m = /^t(\d+)_b(\d+)_ub(\d+)_(f16|q8_0)_(mmap|nommap)_fa(on|auto)$/.exec(id);
  if (m) return { threads: Number(m[1]), batch: Number(m[2]), ubatch: Number(m[3]), kv: m[4]!, mmap: m[5] === "mmap", flashAttn: m[6]! };
  const e = /^expert_t(\d+)_b(\d+)_ub(\d+)_(f16|q8_0)$/.exec(id);
  if (e) return { threads: Number(e[1]), batch: Number(e[2]), ubatch: Number(e[3]), kv: e[4]!, mmap: true, flashAttn: "auto" };
  return null;
}

/** Receipts that exist on main but cannot feed this store; audited with an explicit reason. */
function auditForeign(rel: string, source: string, live: LiveFingerprint, sealField: string, reason: string): SourceAudit {
  const r = readJson(rel);
  if (!r) return { source, path: rel, sealVerified: false, evidenceLabel: "MISSING", hostMatch: false, entriesSeen: 0, entriesAdmitted: 0, rejected: { MISSING: 1 }, note: "receipt not found" };
  const host = (r.host ?? {}) as Record<string, unknown>;
  const cpuCount = Number(host.cpuCount ?? host.logicalCpus ?? Number.NaN);
  const hostMatch = (host.cpuModel ?? (host.isa as Record<string, unknown> | undefined)?.cpuModel) === live.cpuModel && cpuCount === live.cpuCount;
  const sealVerified = verifyReceiptSeal(r, sealField);
  const label = String(r.substrate ?? r.evidenceClass ?? "UNLABELLED");
  const why = !hostMatch ? "HOST_FINGERPRINT_CHANGED" : reason;
  return { source, path: rel, sealVerified, evidenceLabel: label, hostMatch, entriesSeen: 1, entriesAdmitted: 0, rejected: { [why]: 1 }, note: reason };
}

export interface TrainingReceiptShape {
  readonly receiptSha256: string;
  readonly evidenceLabel: string;
  readonly host: { cpuModel: string; cpuCount: number; avx512f: boolean; openblas: string; libxsmm: string; llamaCliVersion: string; structuralKernelSourceSha256: string; matrixHarnessSourceSha256: string };
  readonly entries: readonly ExperienceEntry[];
  readonly totalCostCoreMs: number;
}

export function buildExperienceStore(live: LiveFingerprint, trainingRel: string): ExperienceStore {
  const c0 = process.cpuUsage();
  const t0 = performance.now();
  const entries: ExperienceEntry[] = [];
  const audits: SourceAudit[] = [];
  const RDIR = "src/lib/optimization-intelligence-plane/receipts";
  audits.push(admitM693(`${RDIR}/m693-heldout-receipt.runner-sealed.json`, "M693_HELDOUT", live, entries));
  audits.push(admitM693(`${RDIR}/m693-pilot-receipt.runner-sealed.json`, "M693_PILOT", live, entries));
  audits.push(admitM693(`${RDIR}/m691-v2-heldout-receipt.runner-sealed.json`, "M691_V2_HELDOUT", live, entries));
  const AH = "src/lib/autonomous-heterogeneous-compute/receipts";
  audits.push(auditForeign(`${AH}/m670-fair-tuning-receipt.json`, "M670", live, "receiptSha256", "HARNESS_MISMATCH: direct llama-cli launcher without the llm_trial.py wrapper and a different cost unit"));
  audits.push(auditForeign(`${AH}/m668-heldout-kernel-receipt.json`, "M668", live, "receiptSha256", "HARNESS_MISMATCH: per-genome compiled kernels on the M668 harness"));
  audits.push(auditForeign(`${AH}/m694-standin-llm-batch-proof.json`, "M694", live, "proofSha256", "HARNESS_MISMATCH: Customer Proof Kit batch workload, not a plane workload"));
  audits.push(auditForeign(`${AH}/m660-llm-inference-receipt.json`, "M660", live, "receiptSha256", "HARNESS_MISMATCH"));
  audits.push(auditForeign(`${AH}/m655-cpu-measured-receipt.json`, "M655", live, "receiptSha256", "HARNESS_MISMATCH"));
  audits.push(auditForeign("src/lib/m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json", "M488", live, "receiptSha256", "HARNESS_MISMATCH: integer workload families"));

  const tr = readJson(trainingRel) as unknown as TrainingReceiptShape | null;
  if (tr) {
    const rejected: Record<string, number> = {};
    const sealVerified = verifyReceiptSeal(tr as unknown as Record<string, unknown>);
    const h = tr.host;
    const hostMatch = h.cpuModel === live.cpuModel && h.cpuCount === live.cpuCount && h.avx512f === live.avx512f;
    const libs = h.openblas === live.openblas && h.libxsmm === live.libxsmm && h.llamaCliVersion === live.llamaCliVersion;
    const kernels = h.structuralKernelSourceSha256 === live.structuralKernelSourceSha256 && h.matrixHarnessSourceSha256 === live.matrixHarnessSourceSha256;
    let admitted = 0;
    for (const e of tr.entries) {
      if (!sealVerified) { rejected.SEAL_UNVERIFIED = (rejected.SEAL_UNVERIFIED ?? 0) + 1; continue; }
      if (tr.evidenceLabel !== "CPU_LIVE") { rejected.NOT_CPU_LIVE = (rejected.NOT_CPU_LIVE ?? 0) + 1; continue; }
      if (!hostMatch) { rejected.HOST_FINGERPRINT_CHANGED = (rejected.HOST_FINGERPRINT_CHANGED ?? 0) + 1; continue; }
      if (!libs) { rejected.LIBRARY_VERSION_CHANGED = (rejected.LIBRARY_VERSION_CHANGED ?? 0) + 1; continue; }
      if (!kernels) { rejected.BINARY_VERSION_CHANGED = (rejected.BINARY_VERSION_CHANGED ?? 0) + 1; continue; }
      if (!e.answerPassed) { rejected.ANSWER_CHECK_FAILED = (rejected.ANSWER_CHECK_FAILED ?? 0) + 1; continue; }
      entries.push(e);
      admitted++;
    }
    audits.push({ source: "M695_TRAINING", path: trainingRel, sealVerified, evidenceLabel: tr.evidenceLabel, hostMatch, entriesSeen: tr.entries.length, entriesAdmitted: admitted, rejected, note: "pre-freeze training experience on fixed public training seeds" });
  } else {
    audits.push({ source: "M695_TRAINING", path: trainingRel, sealVerified: false, evidenceLabel: "MISSING", hostMatch: false, entriesSeen: 0, entriesAdmitted: 0, rejected: { MISSING: 1 }, note: "training receipt missing" });
  }
  const c1 = process.cpuUsage(c0);
  const cpuMs = (c1.user + c1.system) / 1000;
  const wallMs = performance.now() - t0;
  const historical = entries.filter((e) => e.source !== "M695_TRAINING").reduce((s, e) => s + e.measurementCostCoreMs, 0);
  return {
    entries,
    audits,
    invalidatedFamilies: new Set<string>(),
    calibration: new Map<string, number>(),
    invalidations: [],
    buildCostCoreMs: Number(Math.max(cpuMs, wallMs).toFixed(3)),
    historicalMeasurementCostCoreMs: Number(historical.toFixed(3)),
    storeSha256: sha256Canonical(entries.map((e) => [e.entryId, e.candidateKey, e.fullCoreMs])),
  };
}

export type Scope = "SAME_FAMILY" | "CROSS_FAMILY";

function inScope(store: ExperienceStore, e: ExperienceEntry, fam: ExperienceFamily, scope: Scope): boolean {
  if (store.invalidatedFamilies.has(e.family)) return false;
  if (e.level === "GLOBAL_LEVER") return scope === "SAME_FAMILY" ? true : e.family !== fam;
  return scope === "SAME_FAMILY" ? e.family === fam : e.family !== fam && e.family.split(":")[0] === fam.split(":")[0];
}

/** Hierarchical lever factor: median ratio ctx=fit / ctx=0 from GLOBAL_LEVER entries in scope. */
export function llmCtxLeverFactor(store: ExperienceStore, fam: ExperienceFamily, scope: Scope): number | null {
  const ratios = store.entries.filter((e) => e.level === "GLOBAL_LEVER" && inScope(store, e, fam, scope)).map((e) => Number(e.features.ratio));
  const ok = ratios.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (ok.length === 0) return null;
  return ok[Math.floor(ok.length / 2)]!;
}

export interface Prediction {
  readonly candidateId: string;
  readonly predictedCoreMs: number | null;
  readonly relativeScore: number;
  readonly support: number;
  readonly basis: string;
}

function medianOf(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? Number.NaN : s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
}

/** Matrix: nearest neighbours (same candidate) by |dlogWork| + 0.5|dNV|. Absolute for SAME_FAMILY, relative-to-openblas for CROSS_FAMILY. */
export function predictMatrix(store: ExperienceStore, w: MatrixWorkload, candidateIds: readonly string[], scope: Scope): Prediction[] {
  const fam = familyKey(w);
  const f = matrixFeatures(w);
  const pool = store.entries.filter((e) => e.family.startsWith("matrix:") && inScope(store, e, fam, scope));
  // Cross-family: the fusion suffix (_n/_f/_s) does not exist in the other family, so compare the structural base only.
  const baseKey = (id: string) => (scope === "CROSS_FAMILY" && id.startsWith("sy_") ? id.replace(/_[nfs]$/, "") : id);
  const nearest = (cid: string) => {
    const rows = pool.filter((e) => baseKey(e.candidateKey) === baseKey(cid)).map((e) => ({ e, d: Math.abs(Number(e.features.logWork) - f.logWork) + 0.5 * Math.abs(Number(e.features.nv) - f.nv) }));
    rows.sort((a, b) => a.d - b.d);
    return rows.slice(0, 2);
  };
  const base = nearest("openblas_dgemm").concat(nearest("expert_openblas"));
  return candidateIds.map((cid) => {
    const nn = nearest(cid);
    if (nn.length === 0) return { candidateId: cid, predictedCoreMs: null, relativeScore: Number.POSITIVE_INFINITY, support: 0, basis: "no entries in scope" };
    const abs = medianOf(nn.map((x) => x.e.fullCoreMs));
    const ratios = nn.map((x) => {
      const ref = pool.filter((e) => e.candidateKey === "openblas_dgemm" && e.features.m === x.e.features.m && e.features.n === x.e.features.n && e.features.k === x.e.features.k && e.family === x.e.family);
      return ref.length ? x.e.fullCoreMs / medianOf(ref.map((r) => r.fullCoreMs)) : Number.NaN;
    }).filter((r) => Number.isFinite(r));
    const rel = ratios.length ? medianOf(ratios) : abs;
    return {
      candidateId: cid,
      predictedCoreMs: scope === "SAME_FAMILY" ? abs * (store.calibration.get(fam) ?? 1) : null,
      relativeScore: scope === "SAME_FAMILY" ? abs * (store.calibration.get(fam) ?? 1) : rel,
      support: nn.length,
      basis: `${scope} kNN(${nn.length}) baseRefs=${base.length}`,
    };
  });
}

/** LLM: family base cost for the lever key with ctx=0 (scaled by maxTokens), times the hierarchical ctx lever factor. */
export function predictLlm(store: ExperienceStore, w: LlmWorkload, candidates: readonly { candidateId: string; payload: Readonly<Record<string, string | number | boolean>> }[], scope: Scope): Prediction[] {
  const fam = familyKey(w);
  const pool = store.entries.filter((e) => e.family.startsWith("llm:") && e.level === "FAMILY" && inScope(store, e, fam, scope));
  const factor = llmCtxLeverFactor(store, fam, scope);
  const famMins = new Map<string, number>();
  for (const e of pool) famMins.set(e.family, Math.min(famMins.get(e.family) ?? Number.POSITIVE_INFINITY, e.fullCoreMs));
  return candidates.map((c) => {
    const keyCtx0 = llmKeyFromPayload({ ...c.payload, ctx: 0 })!;
    const rows = pool.filter((e) => e.candidateKey === keyCtx0 || e.candidateKey === keyCtx0.replace("_faon_", "_faauto_"));
    if (rows.length === 0) return { candidateId: c.candidateId, predictedCoreMs: null, relativeScore: Number.POSITIVE_INFINITY, support: 0, basis: "no entries in scope" };
    const lever = Number(c.payload.ctx ?? 0) > 0 ? (factor ?? 1) : 1;
    if (scope === "SAME_FAMILY") {
      const byTokens = new Map<number, number[]>();
      for (const e of rows) {
        const mt = Number(e.features.maxTokens);
        byTokens.set(mt, [...(byTokens.get(mt) ?? []), e.fullCoreMs]);
      }
      const pts = [...byTokens.entries()].map(([mt, xs]) => ({ mt, c: medianOf(xs) })).sort((a, b) => Math.abs(a.mt - w.maxTokens) - Math.abs(b.mt - w.maxTokens));
      let base: number;
      if (pts[0]!.mt === w.maxTokens) base = pts[0]!.c;
      else if (pts.length >= 2 && pts[0]!.mt !== pts[1]!.mt) {
        const slope = (pts[1]!.c - pts[0]!.c) / (pts[1]!.mt - pts[0]!.mt);
        base = Math.max(pts[0]!.c * 0.25, pts[0]!.c + slope * (w.maxTokens - pts[0]!.mt));
      } else base = pts[0]!.c * (0.5 + 0.5 * (w.maxTokens / Math.max(1, pts[0]!.mt)));
      base *= store.calibration.get(fam) ?? 1;
      return { candidateId: c.candidateId, predictedCoreMs: base * lever, relativeScore: base * lever, support: rows.length, basis: `SAME_FAMILY n=${rows.length} leverFactor=${lever.toFixed(3)}${factor === null ? "(none)" : ""}` };
    }
    const rel = medianOf(rows.map((e) => e.fullCoreMs / (famMins.get(e.family) ?? e.fullCoreMs)));
    return { candidateId: c.candidateId, predictedCoreMs: null, relativeScore: rel * lever, support: rows.length, basis: `CROSS_FAMILY n=${rows.length} leverFactor=${lever.toFixed(3)}${factor === null ? "(none)" : ""}` };
  });
}

/**
 * Multiscale residual trigger, level 1 (absolute scale): |measured/predicted - 1| above the threshold invalidates the
 * family's absolute calibration and recalibrates it from the live measurement; the ranking is retained.
 */
export function checkResidual(store: ExperienceStore, w: PlaneWorkload, predicted: number | null, measured: number, thresholdPct: number): { residualPct: number | null; recalibrated: boolean; factor: number } {
  if (predicted === null || !Number.isFinite(predicted) || predicted <= 0) return { residualPct: null, recalibrated: false, factor: 1 };
  const residualPct = (measured / predicted - 1) * 100;
  if (Math.abs(residualPct) > thresholdPct) {
    const fam = familyKey(w);
    const factor = measured / predicted;
    store.calibration.set(fam, (store.calibration.get(fam) ?? 1) * factor);
    store.invalidations.push({ family: fam, trigger: "ABSOLUTE_RESIDUAL_DRIFT", detail: `measured ${measured.toFixed(1)} vs predicted ${predicted.toFixed(1)} core_ms (${residualPct.toFixed(1)}%); absolute calibration invalidated and recalibrated, ranking retained` });
    return { residualPct, recalibrated: true, factor };
  }
  return { residualPct, recalibrated: false, factor: 1 };
}

/** Multiscale residual trigger, level 2 (ranking): experience mis-ranked the family -> invalidate its entries. */
export function invalidateForRankDrift(store: ExperienceStore, w: PlaneWorkload, detail: string): void {
  const fam = familyKey(w);
  store.invalidatedFamilies.add(fam);
  store.invalidations.push({ family: fam, trigger: "RANK_DRIFT", detail });
}

export function spearman(a: readonly number[], b: readonly number[]): number | null {
  if (a.length !== b.length || a.length < 3) return null;
  const rank = (xs: readonly number[]) => {
    const idx = xs.map((v, i) => ({ v, i })).sort((x, y) => x.v - y.v);
    const r = new Array<number>(xs.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1]!.v === idx[i]!.v) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k]!.i] = avg;
      i = j + 1;
    }
    return r;
  };
  const ra = rank(a);
  const rb = rank(b);
  const n = a.length;
  const ma = ra.reduce((s, x) => s + x, 0) / n;
  const mb = rb.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (ra[i]! - ma) * (rb[i]! - mb);
    da += (ra[i]! - ma) ** 2;
    db += (rb[i]! - mb) ** 2;
  }
  return da === 0 || db === 0 ? null : num / Math.sqrt(da * db);
}
