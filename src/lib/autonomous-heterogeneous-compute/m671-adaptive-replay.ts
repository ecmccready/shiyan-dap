/**
 * M671-M674 offline retrospective replay of the sealed M670 search trials.
 * Evidence label: RETROSPECTIVE_REPLAY. Not a new CPU_LIVE result and not held-out evidence.
 * No benchmark is run here; every number is derived from logged M670 search trials.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m645-five-term-cpu-instrumentation";

export const REPLAY_LABEL = "RETROSPECTIVE_REPLAY" as const;
export const M670_RECEIPT_REL = "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json";
export const PROTOCOL_REL = "src/lib/autonomous-heterogeneous-compute/receipts/m671-m674-replay-protocol.json";
export const REPLAY_RECEIPT_REL = "src/lib/autonomous-heterogeneous-compute/receipts/m671-m674-replay-receipt.json";
export const PROTOCOL_COMMIT = "6d95bfbc1d0777a79ec5b2e9880e8d22e50ecbd6";
export const PROTOCOL_FILE_SHA256 = "97f1cb1fd4d57e26818d4ca9f802b95589f0f2046824d92c5159ac660d51741a";
export const M670_FILE_SHA256 = "b77816a0a80bb9cd15070ae8a13302ae9dcde4b13b998b735fac07fdfdb2d9a8";

const MODELS = ["smol135-q4", "smol360-q4", "qwen05-q4"] as const;
const ARMS = ["EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH", "SHIYAN_EARLY_STOP"] as const;
const NOISE_FLOOR = 0.03892;
const JOB_COUNTS = [1000, 10000, 100000] as const;
const PRIMARY_N = 10000;
const FIELDS = ["threads", "threads_batch", "batch", "ubatch", "kv", "mmap", "flash_attn", "pinning"] as const;

export interface SearchTrial {
  arm: string;
  modelId: string;
  stage: string;
  order: number;
  setupId: string;
  setup: Record<string, string | number | boolean>;
  trafficPattern: string;
  wallMs: number;
  servingWallMs: number;
  cpuMs: number;
  loadMs: number;
  peakRssKb: number;
  qualityPass: boolean;
}

interface M670ReceiptShape {
  receiptSha256: string;
  searchTrials: SearchTrial[];
  noiseFloor: { establishedFloor: number };
}

export function readJson(rel: string): unknown {
  return JSON.parse(readFileSync(path.join(process.cwd(), rel), "utf8")) as unknown;
}

export function fileSha256(rel: string): string {
  return createHash("sha256").update(readFileSync(path.join(process.cwd(), rel))).digest("hex");
}

export function median(values: ReadonlyArray<number>): number {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return Number.NaN;
  return n % 2 === 1 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

function mean(values: ReadonlyArray<number>): number {
  return values.length === 0 ? Number.NaN : values.reduce((a, b) => a + b, 0) / values.length;
}

function round(x: number, digits = 6): number {
  if (!Number.isFinite(x)) return x;
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: ReadonlyArray<T>, rnd: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

type ScoreMode = "primary" | "sensitivity";

interface ModelIndex {
  trials: SearchTrial[];
  disqualified: Set<string>;
  refPrimary: Map<string, number>;
  refAll: Map<string, number>;
  setupCostWall: Map<string, number>;
  setupTrials: Map<string, number>;
  setupDef: Map<string, Record<string, string | number | boolean>>;
  firstSeen: Map<string, number>;
}

function buildModelIndex(all: SearchTrial[], modelId: string): ModelIndex {
  const trials = all.filter((t) => t.modelId === modelId);
  const disqualified = new Set<string>();
  for (const t of trials) if (!t.qualityPass) disqualified.add(t.setupId);
  const bySetup = new Map<string, SearchTrial[]>();
  for (const t of trials) {
    const list = bySetup.get(t.setupId) ?? [];
    list.push(t);
    bySetup.set(t.setupId, list);
  }
  const refPrimary = new Map<string, number>();
  const refAll = new Map<string, number>();
  const setupCostWall = new Map<string, number>();
  const setupTrials = new Map<string, number>();
  const setupDef = new Map<string, Record<string, string | number | boolean>>();
  for (const [sid, list] of bySetup) {
    setupDef.set(sid, list[0].setup);
    refAll.set(sid, median(list.map((t) => t.servingWallMs)));
    setupCostWall.set(sid, list.reduce((a, t) => a + t.wallMs, 0));
    setupTrials.set(sid, list.length);
    const warm: number[] = [];
    for (const arm of ARMS) {
      const s2 = list.filter((t) => t.arm === arm && t.stage === "stage2_confirm").sort((a, b) => a.order - b.order);
      for (let i = 0; i + 2 < s2.length + 0 && i < s2.length; i += 3) {
        const triple = s2.slice(i, i + 3);
        if (triple.length === 3) warm.push(triple[1].servingWallMs, triple[2].servingWallMs);
      }
    }
    if (warm.length > 0) refPrimary.set(sid, median(warm));
    else refPrimary.set(sid, median(list.filter((t) => t.stage !== "stage2_confirm").map((t) => t.servingWallMs)));
  }
  // first appearance order across arms concatenated
  const firstSeen = new Map<string, number>();
  let idx = 0;
  for (const arm of ARMS) {
    for (const t of trials.filter((x) => x.arm === arm).sort((a, b) => a.order - b.order)) {
      if (!firstSeen.has(t.setupId)) firstSeen.set(t.setupId, idx++);
    }
  }
  return { trials, disqualified, refPrimary, refAll, setupCostWall, setupTrials, setupDef, firstSeen };
}

function refOf(ix: ModelIndex, sid: string, mode: ScoreMode): number {
  return (mode === "primary" ? ix.refPrimary : ix.refAll).get(sid) ?? Number.NaN;
}

// ---------- prefix selection ----------
interface PrefixState {
  k: number;
  selected: string | null;
  bestObserved: number | null;
  bestTrace: Array<number | null>;
  costWall: number;
  costCpu: number;
  costLoad: number;
}

function selectAtPrefix(prefix: ReadonlyArray<SearchTrial>, ix: ModelIndex): string | null {
  const by = new Map<string, SearchTrial[]>();
  for (const t of prefix) {
    const l = by.get(t.setupId) ?? [];
    l.push(t);
    by.set(t.setupId, l);
  }
  let best: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const [sid, l] of by) {
    if (ix.disqualified.has(sid)) continue;
    if (l.some((t) => !t.qualityPass)) continue;
    const m = median(l.map((t) => t.servingWallMs));
    if (m < bestScore) {
      bestScore = m;
      best = sid;
    }
  }
  return best;
}

function bestTraceOf(seq: ReadonlyArray<SearchTrial>, ix: ModelIndex): Array<number | null> {
  const trace: Array<number | null> = [];
  for (let k = 1; k <= seq.length; k++) {
    const sel = selectAtPrefix(seq.slice(0, k), ix);
    if (sel === null) {
      trace.push(null);
      continue;
    }
    const obs = seq.slice(0, k).filter((t) => t.setupId === sel).map((t) => t.servingWallMs);
    trace.push(median(obs));
  }
  return trace;
}

function stateAt(seq: ReadonlyArray<SearchTrial>, ix: ModelIndex, k: number, trace: Array<number | null>): PrefixState {
  const prefix = seq.slice(0, k);
  return {
    k,
    selected: selectAtPrefix(prefix, ix),
    bestObserved: trace[k - 1],
    bestTrace: trace,
    costWall: prefix.reduce((a, t) => a + t.wallMs, 0),
    costCpu: prefix.reduce((a, t) => a + t.cpuMs, 0),
    costLoad: prefix.reduce((a, t) => a + t.loadMs, 0),
  };
}

function adaptiveStop(seq: ReadonlyArray<SearchTrial>, ix: ModelIndex, n: number): number {
  const trace = bestTraceOf(seq, ix);
  for (let k = 6; k <= 23; k++) {
    const b = trace[k - 1];
    if (b === null) continue;
    let r = 0;
    let gSum = 0;
    for (let j = k - 5 + 1; j <= k; j++) {
      const prev = j - 2 >= 0 ? trace[j - 2] : null;
      const cur = trace[j - 1];
      if (cur === null) continue;
      if (prev === null) {
        r += 1;
        gSum += 1; // first eligible discovery counts as a full improvement
        continue;
      }
      const rel = (prev - cur) / prev;
      if (rel > NOISE_FLOOR) {
        r += 1;
        gSum += rel;
      }
    }
    const g = r > 0 ? gSum / r : 0;
    const expectedSaving = n * b * (r / 5) * g;
    const nextCost = mean(seq.slice(0, k).map((t) => t.wallMs));
    if (expectedSaving <= nextCost) return k;
  }
  return seq.length;
}

function patienceStop(seq: ReadonlyArray<SearchTrial>, ix: ModelIndex): number {
  const trace = bestTraceOf(seq, ix);
  let lastImprove = 0;
  for (let j = 1; j <= seq.length; j++) {
    const prev = j - 2 >= 0 ? trace[j - 2] : null;
    const cur = trace[j - 1];
    if (cur !== null && (prev === null || (prev - cur) / prev > NOISE_FLOOR)) lastImprove = j;
    if (j >= 6 && j < seq.length && cur !== null && j - lastImprove >= 4) return j;
  }
  return seq.length;
}

interface PolicyOutcome {
  trials: number;
  selected: string | null;
  qualityFailure: boolean;
  searchWallMs: number;
  searchCpuMs: number;
  searchLoadMs: number;
  selectedPeakRssKb: number | null;
  refScore: number | null;
  regret: number | null;
  totalCostByJobs: Record<string, number | null>;
}

function outcome(seq: ReadonlyArray<SearchTrial>, ix: ModelIndex, k: number, fixed: PolicyOutcome | null, mode: ScoreMode): PolicyOutcome {
  const trace = bestTraceOf(seq, ix);
  const st = stateAt(seq, ix, k, trace);
  const sel = st.selected;
  const qf = sel === null || ix.disqualified.has(sel);
  const ref = qf || sel === null ? null : refOf(ix, sel, mode);
  const rss = sel === null ? null : median(ix.trials.filter((t) => t.setupId === sel).map((t) => t.peakRssKb));
  const total: Record<string, number | null> = {};
  for (const n of JOB_COUNTS) total[String(n)] = ref === null ? null : st.costWall + n * ref;
  let regret: number | null = null;
  if (fixed && ref !== null && fixed.refScore !== null) regret = (ref - fixed.refScore) / fixed.refScore;
  return {
    trials: k,
    selected: sel,
    qualityFailure: qf,
    searchWallMs: st.costWall,
    searchCpuMs: st.costCpu,
    searchLoadMs: st.costLoad,
    selectedPeakRssKb: rss,
    refScore: ref,
    regret,
    totalCostByJobs: total,
  };
}

function runM671(all: SearchTrial[], indexes: Map<string, ModelIndex>, mode: ScoreMode) {
  const sequences: Array<Record<string, unknown>> = [];
  const agg = {
    fixed: [] as PolicyOutcome[],
    adaptive: [] as PolicyOutcome[],
    patience: [] as PolicyOutcome[],
    randomAdaptiveCost: [] as Array<Record<string, number>>,
    randomAdaptiveTrials: [] as number[],
    randomAdaptiveRegret: [] as number[],
    randomPatienceCost: [] as Array<Record<string, number>>,
    randomPatienceTrials: [] as number[],
  };
  let seqIdx = 0;
  for (const m of MODELS) {
    const ix = indexes.get(m)!;
    for (const arm of ARMS) {
      const seq = all.filter((t) => t.modelId === m && t.arm === arm).sort((a, b) => a.order - b.order);
      const fixed = outcome(seq, ix, 24, null, mode);
      fixed.regret = fixed.qualityFailure ? null : 0;
      const adaptiveByN: Record<string, PolicyOutcome> = {};
      for (const n of JOB_COUNTS) {
        const k = adaptiveStop(seq, ix, n);
        adaptiveByN[String(n)] = outcome(seq, ix, k, fixed, mode);
      }
      const adaptive = adaptiveByN[String(PRIMARY_N)];
      const patience = outcome(seq, ix, patienceStop(seq, ix), fixed, mode);
      // random order
      const rnd = mulberry32(671000 + seqIdx);
      const ra: PolicyOutcome[] = [];
      const rp: PolicyOutcome[] = [];
      for (let p = 0; p < 200; p++) {
        const sh = shuffled(seq, rnd);
        const f2 = outcome(sh, ix, 24, null, mode);
        ra.push(outcome(sh, ix, adaptiveStop(sh, ix, PRIMARY_N), f2, mode));
        rp.push(outcome(sh, ix, patienceStop(sh, ix), f2, mode));
      }
      const raCost: Record<string, number> = {};
      const rpCost: Record<string, number> = {};
      for (const n of JOB_COUNTS) {
        raCost[String(n)] = mean(ra.map((o) => o.totalCostByJobs[String(n)] ?? Number.NaN));
        rpCost[String(n)] = mean(rp.map((o) => o.totalCostByJobs[String(n)] ?? Number.NaN));
      }
      sequences.push({
        modelId: m,
        arm,
        fixed24: fixed,
        adaptiveByJobs: adaptiveByN,
        patience,
        randomOrderAdaptive: {
          meanTrials: round(mean(ra.map((o) => o.trials))),
          meanRegret: round(mean(ra.map((o) => o.regret ?? Number.NaN))),
          qualityFailures: ra.filter((o) => o.qualityFailure).length,
          meanTotalCostByJobs: Object.fromEntries(Object.entries(raCost).map(([k, v]) => [k, round(v)])),
        },
        randomOrderPatience: {
          meanTrials: round(mean(rp.map((o) => o.trials))),
          qualityFailures: rp.filter((o) => o.qualityFailure).length,
          meanTotalCostByJobs: Object.fromEntries(Object.entries(rpCost).map(([k, v]) => [k, round(v)])),
        },
      });
      agg.fixed.push(fixed);
      agg.adaptive.push(adaptive);
      agg.patience.push(patience);
      agg.randomAdaptiveCost.push(raCost);
      agg.randomAdaptiveTrials.push(mean(ra.map((o) => o.trials)));
      agg.randomAdaptiveRegret.push(mean(ra.map((o) => o.regret ?? Number.NaN)));
      agg.randomPatienceCost.push(rpCost);
      agg.randomPatienceTrials.push(mean(rp.map((o) => o.trials)));
      seqIdx += 1;
    }
  }
  const medTrials = (os: PolicyOutcome[]) => median(os.map((o) => o.trials));
  const medRegret = (os: PolicyOutcome[]) => median(os.map((o) => o.regret).filter((x): x is number => x !== null));
  const qf = (os: PolicyOutcome[]) => os.filter((o) => o.qualityFailure).length;
  const medCost = (os: PolicyOutcome[], n: number) =>
    median(os.map((o) => o.totalCostByJobs[String(n)]).filter((x): x is number => x !== null));
  const summary = {
    sequences: sequences.length,
    fixed24: { medianTrials: medTrials(agg.fixed), qualityFailures: qf(agg.fixed), medianTotalCostByJobs: Object.fromEntries(JOB_COUNTS.map((n) => [String(n), round(medCost(agg.fixed, n))])) },
    adaptive: {
      medianTrials: medTrials(agg.adaptive),
      trialsPerSequence: agg.adaptive.map((o) => o.trials),
      medianRegret: round(medRegret(agg.adaptive)),
      qualityFailures: qf(agg.adaptive),
      medianSearchWallMs: round(median(agg.adaptive.map((o) => o.searchWallMs))),
      medianTotalCostByJobs: Object.fromEntries(JOB_COUNTS.map((n) => [String(n), round(medCost(agg.adaptive, n))])),
    },
    patience: {
      medianTrials: medTrials(agg.patience),
      trialsPerSequence: agg.patience.map((o) => o.trials),
      medianRegret: round(medRegret(agg.patience)),
      qualityFailures: qf(agg.patience),
      medianTotalCostByJobs: Object.fromEntries(JOB_COUNTS.map((n) => [String(n), round(medCost(agg.patience, n))])),
    },
    randomOrderAdaptive: {
      medianOfMeanTrials: round(median(agg.randomAdaptiveTrials)),
      medianOfMeanRegret: round(median(agg.randomAdaptiveRegret)),
      medianOfMeanTotalCostByJobs: Object.fromEntries(JOB_COUNTS.map((n) => [String(n), round(median(agg.randomAdaptiveCost.map((c) => c[String(n)])))])),
    },
    randomOrderPatience: {
      medianOfMeanTrials: round(median(agg.randomPatienceTrials)),
      medianOfMeanTotalCostByJobs: Object.fromEntries(JOB_COUNTS.map((n) => [String(n), round(median(agg.randomPatienceCost.map((c) => c[String(n)])))])),
    },
    medianFixedSearchWallMs: round(median(agg.fixed.map((o) => o.searchWallMs))),
  };
  const gates = {
    medianTrialsAtMost18: summary.adaptive.medianTrials <= 18,
    medianRegretWithinNoiseFloor: summary.adaptive.medianRegret <= NOISE_FLOOR,
    noExtraQualityFailures: summary.adaptive.qualityFailures <= summary.fixed24.qualityFailures,
    totalCostNotAbovePatience: summary.adaptive.medianTotalCostByJobs[String(PRIMARY_N)] <= summary.patience.medianTotalCostByJobs[String(PRIMARY_N)],
    totalCostNotAboveRandomOrderAdaptive:
      summary.adaptive.medianTotalCostByJobs[String(PRIMARY_N)] <= summary.randomOrderAdaptive.medianOfMeanTotalCostByJobs[String(PRIMARY_N)],
  };
  const pass = Object.values(gates).every(Boolean);
  return { summary, gates, verdict: pass ? "PASS" : "DROP", sequences };
}

// ---------- M672 ----------
function keyOf(setup: Record<string, string | number | boolean>): string[] {
  return FIELDS.map((f) => String(setup[f]));
}

function hamming(a: string[], b: string[]): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[piv][col])) piv = r;
    [m[col], m[piv]] = [m[piv], m[col]];
    const p = m[col][col];
    if (Math.abs(p) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / p;
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => (Math.abs(row[i]) < 1e-12 ? 0 : row[n] / row[i]));
}

interface Row {
  id: string;
  keys: string[];
  y: number;
}

function ridgePredict(train: Row[], test: string[], lambda: number): number {
  const levels = FIELDS.map((_, i) => [...new Set(train.map((r) => r.keys[i]))].sort());
  const offsets: number[] = [];
  let dim = 1;
  for (const l of levels) {
    offsets.push(dim);
    dim += l.length;
  }
  const encode = (keys: string[]) => {
    const v = new Array<number>(dim).fill(0);
    v[0] = 1;
    keys.forEach((k, i) => {
      const j = levels[i].indexOf(k);
      if (j >= 0) v[offsets[i] + j] = 1;
    });
    return v;
  };
  const xtx = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
  const xty = new Array<number>(dim).fill(0);
  for (const r of train) {
    const x = encode(r.keys);
    for (let i = 0; i < dim; i++) {
      if (x[i] === 0) continue;
      xty[i] += x[i] * r.y;
      for (let j = 0; j < dim; j++) xtx[i][j] += x[i] * x[j];
    }
  }
  for (let i = 1; i < dim; i++) xtx[i][i] += lambda;
  xtx[0][0] += 1e-9;
  const beta = solveLinear(xtx, xty);
  const x = encode(test);
  return x.reduce((a, v, i) => a + v * beta[i], 0);
}

function spearman(a: number[], b: number[]): number {
  const rank = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]);
    const r = new Array<number>(v.length);
    let i = 0;
    while (i < idx.length) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
      i = j + 1;
    }
    return r;
  };
  const ra = rank(a);
  const rb = rank(b);
  const ma = mean(ra);
  const mb = mean(rb);
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (ra[i] - ma) * (rb[i] - mb);
    da += (ra[i] - ma) ** 2;
    db += (rb[i] - mb) ** 2;
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

function runM672(indexes: Map<string, ModelIndex>, mode: ScoreMode) {
  const perModel: Array<Record<string, unknown>> = [];
  const pooled = { target: [] as number[], surface: [] as number[], nearest: [] as number[], random: [] as number[], medianP: [] as number[] };
  const modelWins: boolean[] = [];
  for (const m of MODELS) {
    const ix = indexes.get(m)!;
    const ids = [...ix.setupDef.keys()].sort();
    const rows: Row[] = ids.filter((id) => !ix.disqualified.has(id)).map((id) => ({ id, keys: keyOf(ix.setupDef.get(id)!), y: refOf(ix, id, mode) }));
    const errs = { surface: [] as number[], nearest: [] as number[], random: [] as number[], medianP: [] as number[] };
    const preds = { surface: [] as number[], nearest: [] as number[] };
    const targets: number[] = [];
    for (let h = 0; h < rows.length; h++) {
      const test = rows[h];
      const train = rows.filter((_, i) => i !== h);
      const surface = ridgePredict(train, test.keys, 1.0);
      let bestD = Number.POSITIVE_INFINITY;
      for (const tr of train) bestD = Math.min(bestD, hamming(tr.keys, test.keys));
      const tied = train.filter((tr) => hamming(tr.keys, test.keys) === bestD).map((tr) => tr.y);
      const nearest = median(tied);
      const randomErr = mean(train.map((tr) => Math.abs(tr.y - test.y) / test.y));
      const medP = median(train.map((tr) => tr.y));
      errs.surface.push(Math.abs(surface - test.y) / test.y);
      errs.nearest.push(Math.abs(nearest - test.y) / test.y);
      errs.random.push(randomErr);
      errs.medianP.push(Math.abs(medP - test.y) / test.y);
      preds.surface.push(surface);
      preds.nearest.push(nearest);
      targets.push(test.y);
    }
    const ms = median(errs.surface);
    const mn = median(errs.nearest);
    modelWins.push(ms < mn);
    perModel.push({
      modelId: m,
      distinctSetups: ids.length,
      eligibleSetups: rows.length,
      disqualifiedSetups: ids.length - rows.length,
      medianAbsRelError: {
        SURFACE: round(ms),
        NEAREST: round(mn),
        RANDOM: round(median(errs.random)),
        MEDIAN: round(median(errs.medianP)),
      },
      spearman: { SURFACE: round(spearman(preds.surface, targets)), NEAREST: round(spearman(preds.nearest, targets)) },
    });
    pooled.target.push(...targets);
    pooled.surface.push(...preds.surface);
    pooled.nearest.push(...preds.nearest);
    pooled.random.push(...errs.random);
    pooled.medianP.push(...errs.medianP);
  }
  const pooledErr = {
    SURFACE: median(pooled.surface.map((p, i) => Math.abs(p - pooled.target[i]) / pooled.target[i])),
    NEAREST: median(pooled.nearest.map((p, i) => Math.abs(p - pooled.target[i]) / pooled.target[i])),
    RANDOM: median(pooled.random),
    MEDIAN: median(pooled.medianP.map((p, i) => Math.abs(p - pooled.target[i]) / pooled.target[i])),
  };
  const sp = { SURFACE: spearman(pooled.surface, pooled.target), NEAREST: spearman(pooled.nearest, pooled.target) };
  const gates = {
    beatsRandomPooled: pooledErr.SURFACE < pooledErr.RANDOM,
    beatsNearestPooled: pooledErr.SURFACE < pooledErr.NEAREST,
    beatsNearestOnTwoOfThreeModels: modelWins.filter(Boolean).length >= 2,
    spearmanAboveNearest: sp.SURFACE > sp.NEAREST,
  };
  return {
    perModel,
    pooled: {
      eligibleSetups: pooled.target.length,
      medianAbsRelError: Object.fromEntries(Object.entries(pooledErr).map(([k, v]) => [k, round(v)])),
      spearman: { SURFACE: round(sp.SURFACE), NEAREST: round(sp.NEAREST) },
    },
    gates,
    verdict: Object.values(gates).every(Boolean) ? "PASS" : "DROP",
  };
}

// ---------- M674 ----------
interface WalkResult {
  regretCurveMean: number;
  setupsToWithinFloor: number;
  trialsToWithinFloor: number;
  wallMsToWithinFloor: number;
}

function walk(order: ReadonlyArray<string>, ix: ModelIndex, mode: ScoreMode): WalkResult {
  const eligible = [...ix.setupDef.keys()].filter((id) => !ix.disqualified.has(id));
  const best = Math.min(...eligible.map((id) => refOf(ix, id, mode)));
  let cur = Number.POSITIVE_INFINITY;
  let trials = 0;
  let wall = 0;
  const regrets: number[] = [];
  let setupsTo = order.length;
  let trialsTo = 0;
  let wallTo = 0;
  let reached = false;
  order.forEach((sid, i) => {
    trials += ix.setupTrials.get(sid) ?? 0;
    wall += ix.setupCostWall.get(sid) ?? 0;
    if (!ix.disqualified.has(sid)) cur = Math.min(cur, refOf(ix, sid, mode));
    const reg = Number.isFinite(cur) ? (cur - best) / best : 1;
    regrets.push(reg);
    if (!reached && Number.isFinite(cur) && reg <= NOISE_FLOOR) {
      reached = true;
      setupsTo = i + 1;
      trialsTo = trials;
      wallTo = wall;
    }
  });
  if (!reached) {
    trialsTo = trials;
    wallTo = wall;
  }
  return { regretCurveMean: mean(regrets), setupsToWithinFloor: setupsTo, trialsToWithinFloor: trialsTo, wallMsToWithinFloor: wallTo };
}

function runM674(indexes: Map<string, ModelIndex>, mode: ScoreMode) {
  const rotations: Array<Record<string, unknown>> = [];
  let tWinsCold = 0;
  let tWinsScr = 0;
  const pooledT: number[] = [];
  const pooledC: number[] = [];
  const pooledS: number[] = [];
  MODELS.forEach((target, ti) => {
    const ix = indexes.get(target)!;
    const sources = MODELS.filter((m) => m !== target);
    const train: Row[] = [];
    for (const s of sources) {
      const sx = indexes.get(s)!;
      const ids = [...sx.setupDef.keys()].filter((id) => !sx.disqualified.has(id));
      const med = median(ids.map((id) => refOf(sx, id, mode)));
      for (const id of ids) train.push({ id: s + ":" + id, keys: keyOf(sx.setupDef.get(id)!), y: refOf(sx, id, mode) / med });
    }
    const candidates = [...ix.setupDef.keys()];
    const predicted = candidates.map((id) => ({ id, p: ridgePredict(train, keyOf(ix.setupDef.get(id)!), 1.0) }));
    const transferOrder = predicted.sort((a, b) => a.p - b.p || a.id.localeCompare(b.id)).map((x) => x.id);
    const coldOrder = [...candidates].sort((a, b) => ix.firstSeen.get(a)! - ix.firstSeen.get(b)!);
    const t = walk(transferOrder, ix, mode);
    const c = walk(coldOrder, ix, mode);
    const rnd = mulberry32(674000 + ti);
    const scr: WalkResult[] = [];
    for (let p = 0; p < 200; p++) scr.push(walk(shuffled(transferOrder, rnd), ix, mode));
    const scrMean = mean(scr.map((w) => w.regretCurveMean));
    if (t.regretCurveMean < c.regretCurveMean) tWinsCold++;
    if (t.regretCurveMean < scrMean) tWinsScr++;
    pooledT.push(t.regretCurveMean);
    pooledC.push(c.regretCurveMean);
    pooledS.push(scrMean);
    const shared = candidates.filter((id) => sources.every((s) => indexes.get(s)!.setupDef.has(id)));
    rotations.push({
      targetModel: target,
      sourceModels: sources,
      sourceTrainingRows: train.length,
      candidateSetups: candidates.length,
      eligibleCandidateSetups: candidates.filter((id) => !ix.disqualified.has(id)).length,
      sharedAcrossAllThreeModels: shared.length,
      sharedEligibleOnTarget: shared.filter((id) => !ix.disqualified.has(id)).length,
      transfer: { regretCurveMean: round(t.regretCurveMean), setupsToWithinFloor: t.setupsToWithinFloor, trialsToWithinFloor: t.trialsToWithinFloor, wallMsToWithinFloor: round(t.wallMsToWithinFloor) },
      coldStart: { regretCurveMean: round(c.regretCurveMean), setupsToWithinFloor: c.setupsToWithinFloor, trialsToWithinFloor: c.trialsToWithinFloor, wallMsToWithinFloor: round(c.wallMsToWithinFloor) },
      scrambledMemory: {
        meanRegretCurveMean: round(scrMean),
        medianRegretCurveMean: round(median(scr.map((w) => w.regretCurveMean))),
        medianSetupsToWithinFloor: median(scr.map((w) => w.setupsToWithinFloor)),
      },
      transferFirstFive: transferOrder.slice(0, 5),
    });
  });
  const gates = {
    beatsColdOnTwoOfThree: tWinsCold >= 2,
    beatsScrambledOnTwoOfThree: tWinsScr >= 2,
    pooledBeatsCold: mean(pooledT) < mean(pooledC),
    pooledBeatsScrambled: mean(pooledT) < mean(pooledS),
  };
  return {
    rotations,
    pooled: { transfer: round(mean(pooledT)), coldStart: round(mean(pooledC)), scrambledMemory: round(mean(pooledS)) },
    gates,
    verdict: Object.values(gates).every(Boolean) ? "PASS" : "DROP",
  };
}

// ---------- data support ----------
function dataSupport(all: SearchTrial[], indexes: Map<string, ModelIndex>) {
  const overlap: Array<Record<string, unknown>> = [];
  for (const m of MODELS) {
    const sets = ARMS.map((a) => new Set(all.filter((t) => t.modelId === m && t.arm === a).map((t) => t.setupId)));
    const pairs: Record<string, number> = {};
    for (let i = 0; i < ARMS.length; i++)
      for (let j = i + 1; j < ARMS.length; j++) pairs[ARMS[i] + "&" + ARMS[j]] = [...sets[i]].filter((s) => sets[j].has(s)).length;
    overlap.push({ modelId: m, distinctSetups: new Set(all.filter((t) => t.modelId === m).map((t) => t.setupId)).size, pairwiseSharedSetups: pairs });
  }
  const modelSets = MODELS.map((m) => new Set(all.filter((t) => t.modelId === m).map((t) => t.setupId)));
  const sharedAll = [...modelSets[0]].filter((s) => modelSets[1].has(s) && modelSets[2].has(s)).sort();
  const sharedQuality = sharedAll.map((sid) => ({
    setupId: sid,
    qualityPassByModel: Object.fromEntries(MODELS.map((m) => [m, !indexes.get(m)!.disqualified.has(sid)])),
  }));
  const ratios: number[] = [];
  const stage1Ratios: number[] = [];
  for (const m of MODELS)
    for (const arm of ARMS) {
      const s2 = all.filter((t) => t.modelId === m && t.arm === arm && t.stage === "stage2_confirm").sort((a, b) => a.order - b.order);
      for (let i = 0; i + 3 <= s2.length; i += 3) {
        const g = s2.slice(i, i + 3);
        const warm = median([g[1].servingWallMs, g[2].servingWallMs]);
        ratios.push(g[0].servingWallMs / warm);
        const s1 = all.find((t) => t.modelId === m && t.arm === arm && t.setupId === g[0].setupId && t.stage !== "stage2_confirm");
        if (s1) stage1Ratios.push(s1.servingWallMs / warm);
      }
    }
  const qualityFailures = Object.fromEntries(MODELS.map((m) => [m, all.filter((t) => t.modelId === m && !t.qualityPass).length]));
  const disqualifiedSetups = Object.fromEntries(MODELS.map((m) => [m, indexes.get(m)!.disqualified.size]));
  return {
    searchTrials: all.length,
    trafficPatternsInSearch: [...new Set(all.map((t) => t.trafficPattern))],
    withinModelArmOverlap: overlap,
    setupsSharedByAllThreeModels: sharedAll.length,
    sharedSetupQuality: sharedQuality,
    searchPhaseNoiseDetection: {
      perTrialContaminationFields: false,
      idleWaitBeforeEachArmSearch: true,
      conclusion: "The search phase logged no per-trial or post-search load or contamination check, so search trials cannot be shown clean. The held-out phase was disturbed by a host process, and search trials may have been too.",
    },
    repeatStructure: {
      confirmationTriples: ratios.length,
      medianFirstRepeatOverWarmMedian: round(median(ratios)),
      medianStage1OverWarmMedian: round(median(stage1Ratios)),
      note: "The first of three confirmation repeats is systematically slower in serving wall and CPU time; stage-1 single runs resemble that slow repeat. Differences of this size dwarf the 3.89% noise floor.",
    },
    noiseFloor: NOISE_FLOOR,
    qualityFailingTrialsByModel: qualityFailures,
    disqualifiedSetupsByModel: disqualifiedSetups,
    generalizationCaveat: "Only three models, one host, one tuning task. Cross-model evidence from three rotations is weak and cannot establish generalization.",
  };
}

export function buildReplay() {
  const receipt = readJson(M670_RECEIPT_REL) as M670ReceiptShape;
  const { receiptSha256, ...body } = receipt as M670ReceiptShape & Record<string, unknown>;
  const sealOk = sha256Canonical(body) === receiptSha256;
  const all = receipt.searchTrials;
  const indexes = new Map<string, ModelIndex>();
  for (const m of MODELS) indexes.set(m, buildModelIndex(all, m));
  const support = dataSupport(all, indexes);
  const m671 = runM671(all, indexes, "primary");
  const m672 = runM672(indexes, "primary");
  const m674 = runM674(indexes, "primary");
  const m671s = runM671(all, indexes, "sensitivity");
  const m672s = runM672(indexes, "sensitivity");
  const m674s = runM674(indexes, "sensitivity");
  // M673 decision rule from the protocol: build only if M671 or M672 shows real signal.
  // M671 met its preset gates, but those gates did not compare its full cost with fixed 24.
  // Real signal is judged as a preset pass together with a lower paired full cost than fixed 24 at the primary job count.
  const pairedRel: number[] = [];
  for (const s of m671.sequences) {
    const fixed = s.fixed24 as PolicyOutcome;
    const adaptive = (s.adaptiveByJobs as Record<string, PolicyOutcome>)[String(PRIMARY_N)];
    const f = fixed.totalCostByJobs[String(PRIMARY_N)];
    const a = adaptive.totalCostByJobs[String(PRIMARY_N)];
    if (f !== null && a !== null) pairedRel.push(a / f - 1);
  }
  const m671PairedMedianRelVsFixed = median(pairedRel);
  const m671RealSignal = m671.verdict === "PASS" && m671PairedMedianRelVsFixed < 0 && Math.abs(m671PairedMedianRelVsFixed) > NOISE_FLOOR;
  const m672RealSignal = m672.verdict === "PASS";
  const m673 = m671RealSignal || m672RealSignal
    ? { status: "BUILD_REQUIRED", reason: "M671 or M672 showed real signal.", m671PairedMedianRelVsFixed: round(m671PairedMedianRelVsFixed) }
    : {
        status: "SKIPPED",
        m671PairedMedianRelVsFixed: round(m671PairedMedianRelVsFixed),
        reason:
          "M672 was dropped. M671 met its preset gates, but those gates compared it only with patience and random order; paired against fixed 24 its full cost at 10,000 jobs differs by less than the noise floor, so it showed no real signal. Replay also cannot evaluate allocating trials to settings that were never measured.",
      };
  const passing = [m671RealSignal ? "M671" : null, m672RealSignal ? "M672" : null, m674.verdict === "PASS" ? "M674" : null].filter(Boolean);
  return {
    receiptKind: "M671_M674_OFFLINE_REPLAY_RECEIPT",
    milestone: "M671-M674",
    evidenceLabel: REPLAY_LABEL,
    notNewCpuLiveResult: true,
    notHeldOutEvidence: true,
    benchmarksRun: false,
    substrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSilicon: "SIMULATION_ONLY",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    machineTransfer: "UNTESTED_SINGLE_HOST",
    source: {
      m670Receipt: M670_RECEIPT_REL,
      m670ReceiptSha256: receiptSha256,
      m670ReceiptFileSha256: fileSha256(M670_RECEIPT_REL),
      m670SealVerified: sealOk,
      m670NoiseFloor: receipt.noiseFloor.establishedFloor,
      heldOutCasesUsed: false,
    },
    protocol: {
      path: PROTOCOL_REL,
      commit: PROTOCOL_COMMIT,
      fileSha256: fileSha256(PROTOCOL_REL),
      committedBeforeComparisons: true,
    },
    dataSupport: support,
    m671AdaptiveBudget: m671,
    m672CostSurface: m672,
    m673AdaptiveAllocation: m673,
    m674CrossModelTransfer: m674,
    sensitivityAllTrialsMedianReference: {
      note: "Sensitivity only: reference score = median over all logged trials of the setup, including the slow first confirmation repeat.",
      m671: { verdict: m671s.verdict, gates: m671s.gates, summary: m671s.summary },
      m672: { verdict: m672s.verdict, gates: m672s.gates, pooled: m672s.pooled },
      m674: { verdict: m674s.verdict, gates: m674s.gates, pooled: m674s.pooled },
    },
    ideasWithRealSignal: passing,
    m671PresetVerdict: m671.verdict,
    m675Recommendation: passing.length === 0 ? "NO_TIMED_TEST_FOR_THESE_IDEAS" : "CONSIDER_TIMED_TEST_FOR_PASSING_IDEAS",
    honestyFooter:
      'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
  };
}
