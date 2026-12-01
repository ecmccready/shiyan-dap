/** TEST ONLY. Icarus Verilog replay of the hybrid frame-buffer fix.
 * ADDR_W 12 full replacement is 2048 events plus a separate eof token.
 * Seeds 9 and 13 are not read. Percent 8 and hold 1 are not retuned.
 * Power is needs real board. The committed Fmax is not re-measured.
 *
 * Run: npm run hybrid:verify-addrw12
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { HELD_OUT_SEEDS, TRAIN_SEEDS, WORKLOADS } from "../src/lib/capability/adaptive-compute-v03-plan";
import { canonicalJson } from "../src/lib/capability/self-improvement-evaluator";
import { hostHeader } from "./scp-v0114-rtl-model";
import { freshEde, stepEde, stepFsd, type Change, type Tok } from "./scp-v0120-ede-model";
import { mulberry32 } from "./scp-v012-fixtures";

const root = resolve(join(import.meta.dirname, ".."));
const OUT = "fixtures/capability/hybrid-addrw12-fix-v1.json";
const V03 = "fixtures/capability/adaptive-compute-v03.json";
const BENCH = "fixtures/scp/v0119-industry-benchmark.json";
const RTL = "hw/scp4d/rtl/scp4d_hybrid_ff.v";
const PRE_FIX_RTL_SHA256 = "2d233285a0900246eeabbda378df7d882ee03e5242ed53c6b092cd437085c2a3";
const FORBIDDEN = new Set([9, 13, 31, 35]);
const SEEDS = [...TRAIN_SEEDS, ...HELD_OUT_SEEDS];

const ENGINES = [
  { id: "event-driven", engine: 0, design: "loop-k1fast-w4l8", module: "scp4d_ede_pipe", fmax_basis: "committed median, RTL not edited by this fix" },
  { id: "n4-full-scan", engine: 1, design: "loop-fsd4-w4l8", module: "scp4d_fsd_n", fmax_basis: "committed median, RTL not edited by this fix" },
  { id: "hybrid", engine: 2, design: "loop-hff-w4l8", module: "scp4d_hybrid_ff", fmax_basis: "pre-fix baseline. Buffer depth changed. Place-and-route was not re-run." },
] as const;

type StrategyId = (typeof ENGINES)[number]["id"];

/** Change-set counts from the pre-fix hybrid, Icarus Verilog 12.0, before this RTL edit.
 * Host cycles match the excluded rows of fixtures/capability/adaptive-compute-v03-train.json.
 */
const BEFORE_FIX = [
  { seed: 17, frames: 2, workload: "burst", cycles: 13393, eng_cycles: 12376, evals: 3491, fsd_frames: 1, k1_frames: 1, got: 641, want: 2086, missing: 1557, extra: 112, frame0_got: 0, frame0_want: 1038 },
  { seed: 23, frames: 2, workload: "burst", cycles: 13432, eng_cycles: 12411, evals: 3498, fsd_frames: 1, k1_frames: 1, got: 619, want: 2036, missing: 1527, extra: 110, frame0_got: 0, frame0_want: 1017 },
  { seed: 17, frames: 8, workload: "sustained", cycles: 37934, eng_cycles: 24639, evals: 15779, fsd_frames: 7, k1_frames: 1, got: 6671, want: 8183, missing: 1794, extra: 282, frame0_got: 0, frame0_want: 1038 },
  { seed: 23, frames: 8, workload: "sustained", cycles: 38022, eng_cycles: 24731, evals: 15786, fsd_frames: 7, k1_frames: 1, got: 6675, want: 8155, missing: 1757, extra: 277, frame0_got: 0, frame0_want: 1017 },
] as const;

function shapeOf(addrW: number): { nx: number; ny: number; nz: number; channels: number; D: number } {
  if (addrW === 12) return { nx: 32, ny: 32, nz: 2, channels: 1, D: 2048 };
  if (addrW === 10) return { nx: 32, ny: 32, nz: 1, channels: 1, D: 1024 };
  if (addrW === 8) return { nx: 16, ny: 16, nz: 1, channels: 1, D: 256 };
  throw new Error(`addr ${addrW} is not 8, 10 or 12`);
}

function buildActivity(addrW: number, seed: number, fraction: number, frameCount: number) {
  const shape = shapeOf(addrW);
  const D = shape.D;
  const fracKey = Math.round(fraction * 10000);
  const rng = mulberry32((Math.imul(seed, 10007) + Math.imul(addrW, 97) + fracKey) >>> 0);
  const code = new Array<number>(D).fill(0);
  const grids: number[][] = [];
  const tokens: Tok[] = [];
  const k = Math.max(1, Math.round(fraction * D));
  for (let frame = 0; frame < frameCount; frame++) {
    const idx = Array.from({ length: D }, (_, i) => i);
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(rng() * (D - i));
      const tmp = idx[i]!;
      idx[i] = idx[j]!;
      idx[j] = tmp;
    }
    const picked = idx.slice(0, k).sort((a, b) => a - b);
    const before = code.slice();
    for (const cell of picked) code[cell] = (rng() < 0.5 ? -1 : 1) * (2 + ((seed + frame + cell) % 5));
    grids.push(code.slice());
    const changed: number[] = [];
    for (let e = 0; e < D; e++) if (code[e] !== before[e]) changed.push(e);
    const last = frame === frameCount - 1;
    if (changed.length === 0) tokens.push({ elem: 0, code: 0, event: false, eof: true, last });
    else changed.forEach((elem, i) => tokens.push({
      elem, code: code[elem]!, event: true, eof: i === changed.length - 1, last: last && i === changed.length - 1,
    }));
  }
  return { D, k, tokens, grids, shape, events: tokens.filter((t) => t.event).length };
}

function framesOf(tokens: readonly Tok[]): Tok[][] {
  const frames: Tok[][] = [];
  let cur: Tok[] = [];
  for (const t of tokens) {
    cur.push(t);
    if (t.eof) { frames.push(cur); cur = []; }
  }
  return frames;
}

function hybridPlan(D: number, tokens: readonly Tok[]): boolean[] {
  const pred: boolean[] = [];
  let useFsd = false;
  let prevHi = false;
  let seen = false;
  for (const one of framesOf(tokens)) {
    const events = one.filter((t) => t.event).length;
    const hi = events * 100 >= D * 8;
    if (!seen) { useFsd = hi; prevHi = hi; seen = true; pred.push(useFsd); continue; }
    pred.push(useFsd);
    if (!useFsd && hi) useFsd = true;
    else if (useFsd && !hi) useFsd = false;
    prevHi = hi;
  }
  return pred;
}

function reference(kind: "event-driven" | "n4-full-scan" | "hybrid", D: number, tokens: readonly Tok[]): Change[] {
  const state = freshEde(D);
  const changes: Change[] = [];
  const plan = kind === "hybrid" ? hybridPlan(D, tokens) : null;
  framesOf(tokens).forEach((one, i) => {
    const useFsd = kind === "n4-full-scan" || plan?.[i] === true;
    const step = useFsd ? stepFsd(state, D, 0, one) : stepEde(state, D, 0, false, [], one);
    changes.push(...step.changes.map((c) => ({ ...c, frame: kind === "hybrid" ? i : state.frame - 1 })));
  });
  return changes;
}

function multiset(keys: readonly string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const key of keys) map.set(key, (map.get(key) ?? 0) + 1);
  return map;
}

function diffKeys(got: readonly string[], want: readonly string[]) {
  const g = multiset(got);
  const w = multiset(want);
  let missing = 0;
  let extra = 0;
  for (const [key, n] of w) missing += Math.max(0, n - (g.get(key) ?? 0));
  for (const [key, n] of g) extra += Math.max(0, n - (w.get(key) ?? 0));
  const same = got.length === want.length && got.every((key, i) => key === want[i]);
  return { missing, extra, same };
}

function shaFile(rel: string): string {
  return createHash("sha256").update(readFileSync(join(root, rel))).digest("hex");
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

type CellJob = {
  workload: string;
  role: "v03-grid" | "addrw12-full";
  seed: number;
  addrW: number;
  fraction: number;
  frames: number;
};

const jobs: CellJob[] = [];
for (const workload of WORKLOADS) {
  for (const seed of SEEDS) {
    for (const addrW of workload.addr) {
      jobs.push({ workload: workload.id, role: "v03-grid", seed, addrW, fraction: workload.fraction, frames: workload.frames });
    }
  }
}
for (const frames of [2, 8] as const) {
  for (const seed of SEEDS) {
    jobs.push({
      workload: frames === 2 ? "burst" : "sustained",
      role: "addrw12-full",
      seed,
      addrW: 12,
      fraction: 1,
      frames,
    });
  }
}
for (const job of jobs) {
  if (FORBIDDEN.has(job.seed)) throw new Error(`seed ${job.seed} is protected`);
}

const bench = JSON.parse(readFileSync(join(root, BENCH), "utf8")) as {
  designs: Record<string, { fmax_mhz?: { median?: number; n?: number } }>;
};
const fmax = Object.fromEntries(ENGINES.map((eng) => {
  const median = bench.designs[eng.design]?.fmax_mhz?.median;
  const n = bench.designs[eng.design]?.fmax_mhz?.n;
  if (typeof median !== "number" || n !== 5) throw new Error(`missing five-seed median Fmax for ${eng.design}`);
  return [eng.id, median];
})) as Record<StrategyId, number>;

const iverilogV = spawnSync("iverilog", ["-V"], { encoding: "utf8" });
const iverilogLine = `${iverilogV.stdout ?? ""}\n${iverilogV.stderr ?? ""}`.split("\n").map((l) => l.trim()).find((l) => l.startsWith("Icarus")) ?? "";
if (iverilogV.status !== 0 || !iverilogLine.includes("12.0")) {
  console.error(iverilogLine || "iverilog 12.0 missing");
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "hybrid-addrw12-"));
const sources = [
  "hw/scp4d/tb/scp4d_loop_v03_activity_tb.v",
  "hw/scp4d/rtl/scp4d_tenc_q_w4l8_bram.v",
  "hw/scp4d/rtl/scp4d_tenc_q.v",
  "hw/scp4d/rtl/scp4d_tdec_s_w4_fast.v",
  "hw/scp4d/rtl/scp4d_fe_r_fast.v",
  "hw/scp4d/rtl/scp4d_k1_tap.v",
  "hw/scp4d/rtl/scp4d_ede_pipe.v",
  "hw/scp4d/rtl/scp4d_fsd_n.v",
  "hw/scp4d/rtl/scp4d_hybrid_ff.v",
  "hw/scp4d/rtl/scp4d_ede_coh.v",
  "hw/scp4d/rtl/scp4d_fsd_n_coh.v",
].map((p) => join(root, p));
const bins = new Map<number, string>();
for (const eng of ENGINES) {
  const bin = join(dir, `e${eng.engine}.vvp`);
  const comp = spawnSync("iverilog", ["-g2012", "-Pscp4d_loop_v03_activity_tb.ADDR_W=11", `-Pscp4d_loop_v03_activity_tb.ENGINE=${eng.engine}`, "-o", bin, ...sources], { encoding: "utf8" });
  if (comp.status !== 0) {
    console.error(comp.stderr?.slice(-1500));
    process.exit(1);
  }
  bins.set(eng.engine, bin);
  console.log(`compiled ${eng.id}`);
}

type Measure = {
  cycles: number;
  eng_cycles: number;
  evals: number;
  bit_exact: boolean;
  fsd_frames: number;
  k1_frames: number;
  got_changes: number;
  want_changes: number;
  missing_keys: number;
  extra_keys: number;
  design: string;
  module: string;
  fmax_mhz: number;
  fmax_basis: string;
  wall_us: number;
  wall_us_6: number;
};

const measured: {
  workload: string;
  role: CellJob["role"];
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  D: number;
  picked_per_frame: number;
  events: number;
  strategies: Record<StrategyId, Measure>;
}[] = [];
let bad = 0;

for (const job of jobs) {
  const w = buildActivity(job.addrW, job.seed, job.fraction, job.frames);
  const T = w.grids.length;
  const times = Array.from({ length: T }, (_, i) => 1000 + i * 100);
  const h = hostHeader({ eps: [1], times, meta: null } as never);
  const tag = `${job.role}-s${job.seed}a${job.addrW}f${Math.round(job.fraction * 10000)}n${job.frames}`;
  const w32 = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  writeFileSync(join(dir, `${tag}.hex`), w.grids.flat().map(w32).join("\n") + "\n");
  const hdr = Buffer.from(h.eps).toString("hex").match(/../g)!.concat(Buffer.from(h.tm).toString("hex").match(/../g)!);
  writeFileSync(join(dir, `${tag}h.hex`), hdr.join("\n") + "\n");
  const strategies = {} as Record<StrategyId, Measure>;
  for (const eng of ENGINES) {
    const run = spawnSync("vvp", [
      "-n", bins.get(eng.engine)!,
      "+nbytes=0", `+codes=${join(dir, `${tag}.hex`)}`, `+hdr=${join(dir, `${tag}h.hex`)}`,
      `+nhdr=${h.eps.length + h.tm.length}`, `+nx=${w.shape.nx}`, `+ny=${w.shape.ny}`, `+nz=${w.shape.nz}`, "+c=1",
      `+t=${T}`, "+g=1", "+pred=1", `+tmlen=${h.tm.length}`,
    ], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
    const lines = (run.stdout ?? "").split("\n");
    const total = lines.find((l) => l.startsWith("TOTAL ")) ?? "";
    const num = (k: string) => Number(total.match(new RegExp(`${k}=(-?\\d+)`))?.[1]);
    const fr = lines.filter((l) => l.startsWith("FRAME ")).map((l) => l.trim().split(/\s+/));
    const got = lines.filter((l) => l.startsWith("CHG ")).map((l) => l.slice(4).trim().split(/\s+/).join(":")).sort();
    const want = reference(eng.id, w.D, w.tokens).map((c) => `${c.frame}:${c.elem}:${c.decision}`).sort();
    const delta = diffKeys(got, want);
    const exact = num("ok") === 1 && fr.length === T && delta.same;
    if (!exact) {
      bad += 1;
      console.error(`NOT EXACT ${tag} ${eng.id} ok=${num("ok")} frames ${fr.length}/${T} got ${got.length} want ${want.length} missing ${delta.missing} extra ${delta.extra}`);
    }
    const fsdFrames = fr.filter((p) => p[11] === "1").length;
    const mhz = fmax[eng.id];
    const wall = num("cycles") / mhz;
    strategies[eng.id] = {
      cycles: num("cycles"),
      eng_cycles: num("eng_cycles"),
      evals: num("evals"),
      bit_exact: exact,
      fsd_frames: fsdFrames,
      k1_frames: fr.length - fsdFrames,
      got_changes: got.length,
      want_changes: want.length,
      missing_keys: delta.missing,
      extra_keys: delta.extra,
      design: eng.design,
      module: eng.module,
      fmax_mhz: mhz,
      fmax_basis: eng.fmax_basis,
      wall_us: wall,
      wall_us_6: round6(wall),
    };
  }
  measured.push({
    workload: job.workload,
    role: job.role,
    seed: job.seed,
    addr_w: job.addrW,
    fraction: job.fraction,
    frames: job.frames,
    D: w.D,
    picked_per_frame: w.k,
    events: w.events,
    strategies,
  });
  console.log(`${tag} ${ENGINES.map((e) => `${e.id} cyc=${strategies[e.id].cycles} exact=${strategies[e.id].bit_exact}`).join(" | ")}`);
}

type FrozenStrategy = { cycles: number; eng_cycles: number; evals: number; bit_exact: boolean; fsd_frames: number; k1_frames: number };
type FrozenCell = {
  workload: string;
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  strategies: Record<StrategyId, FrozenStrategy>;
};
const train = JSON.parse(readFileSync(join(root, "fixtures/capability/adaptive-compute-v03-train.json"), "utf8")) as { cells: FrozenCell[]; excluded: FrozenCell[] };
const held = JSON.parse(readFileSync(join(root, "fixtures/capability/adaptive-compute-v03-heldout.json"), "utf8")) as { cells: FrozenCell[] };
const frozen = new Map<string, FrozenCell>();
for (const cell of [...train.cells, ...held.cells]) frozen.set(`${cell.workload}|${cell.seed}|${cell.addr_w}|${cell.fraction}|${cell.frames}`, cell);
const excluded = new Map<string, FrozenCell>();
for (const cell of train.excluded) excluded.set(`${cell.seed}|${cell.frames}`, cell);

const regressions: string[] = [];
for (const cell of measured) {
  if (cell.role !== "v03-grid") continue;
  const prior = frozen.get(`${cell.workload}|${cell.seed}|${cell.addr_w}|${cell.fraction}|${cell.frames}`);
  if (!prior) {
    regressions.push(`missing frozen cell ${cell.workload} seed ${cell.seed} addr ${cell.addr_w}`);
    continue;
  }
  for (const eng of ENGINES) {
    const got = cell.strategies[eng.id];
    const want = prior.strategies[eng.id];
    if (!got.bit_exact || got.cycles !== want.cycles || got.eng_cycles !== want.eng_cycles || got.evals !== want.evals || got.fsd_frames !== want.fsd_frames || got.k1_frames !== want.k1_frames || want.bit_exact !== true) {
      regressions.push(`${cell.workload} seed ${cell.seed} addr ${cell.addr_w} ${eng.id} cyc ${got.cycles}!=${want.cycles} exact ${got.bit_exact}`);
    }
  }
}
for (const cell of measured.filter((item) => item.role === "addrw12-full" && (item.seed === 17 || item.seed === 23))) {
  const prior = excluded.get(`${cell.seed}|${cell.frames}`);
  if (!prior) {
    regressions.push(`missing excluded seed ${cell.seed} frames ${cell.frames}`);
    continue;
  }
  for (const id of ["event-driven", "n4-full-scan"] as const) {
    const got = cell.strategies[id];
    const want = prior.strategies[id];
    if (!got.bit_exact || got.cycles !== want.cycles || got.eng_cycles !== want.eng_cycles || got.evals !== want.evals) {
      regressions.push(`excluded seed ${cell.seed} frames ${cell.frames} ${id} cyc ${got.cycles}!=${want.cycles}`);
    }
  }
  const hy = prior.strategies.hybrid;
  const before = BEFORE_FIX.find((item) => item.seed === cell.seed && item.frames === cell.frames);
  if (!before || hy.cycles !== before.cycles || hy.eng_cycles !== before.eng_cycles || hy.evals !== before.evals || hy.bit_exact !== false) {
    regressions.push(`before-fix record does not match the excluded hybrid row seed ${cell.seed} frames ${cell.frames}`);
  }
}
if (bad > 0 || regressions.length > 0) {
  for (const line of regressions) console.error(`REGRESSION ${line}`);
  console.error(`VERIFY FAIL exact_failures=${bad} regressions=${regressions.length}`);
  process.exit(1);
}

const postFixRtl = shaFile(RTL);
if (postFixRtl === PRE_FIX_RTL_SHA256) {
  console.error("hybrid RTL hash is still the pre-fix source");
  process.exit(1);
}

const fullCells = measured.filter((cell) => cell.role === "addrw12-full");
const doc = {
  format: "hybrid-addrw12-fix-v1",
  provenance: "icarus-verilog",
  iverilog: iverilogLine,
  simulator: "Icarus Verilog vvp, closed-loop host cycles of scp4d_loop_v03_activity_tb",
  testbench: "hw/scp4d/tb/scp4d_loop_v03_activity_tb.v",
  measure_script: "scripts/hybrid-addrw12-verify.ts",
  replay_command: "npm run hybrid:verify-addrw12",
  check_command: "npm run check:hybrid-addrw12",
  hybrid_percent: 8,
  hybrid_hold: 1,
  addr_w_rtl: 11,
  rtl: RTL,
  pre_fix_rtl_sha256: PRE_FIX_RTL_SHA256,
  post_fix_rtl_sha256: postFixRtl,
  frozen_v03_fixture: V03,
  frozen_v03_fixture_sha256: shaFile(V03),
  power: "needs real board",
  physical_validation: "not yet physically validated",
  evidence_label: "simulation evidence. Place-and-route was not re-run for the frame-buffer depth change.",
  fmax_source: BENCH,
  fmax_mhz: fmax,
  fmax_note: "Median Fmax values are the committed five-seed 45F numbers. loop-hff-w4l8 is a pre-fix baseline: scp4d_hybrid_ff buffer depth changed from 1<<ADDR_W to (1<<ADDR_W)+1, and place-and-route was not re-run. Do not treat the hybrid Fmax as a post-fix measurement. Wall time is host cycles divided by that median, in microseconds.",
  root_cause: "scp4d_hybrid_ff stores the first frame in a block RAM of depth 1<<ADDR_W. At the placed ADDR_W of 11 that depth is 2048. The closed loop emits one token per changed address and then a separate eof token, so a full-replacement frame is 2049 beats. The write and read pointers are ADDR_W+1 bits, but the RAM index kept only the low ADDR_W bits. The eof beat wrapped onto entry 0, playback ended on that first beat, and the frame's events never reached the engine. Depth is now (1<<ADDR_W)+1 and both pointers index the full slot.",
  before_fix: {
    reproduced_on: "Icarus Verilog 12.0, pre-fix scp4d_hybrid_ff, seeds 17 and 23, fraction 1, ADDR_W 12, frames 2 and 8. Event-driven and N=4 on the same cells were bit-exact. Held-out seeds 53 and 59 were not part of this pre-fix failure record. Seeds 9 and 13 were not run.",
    cases: BEFORE_FIX.map((item) => ({
      seed: item.seed,
      addr_w: 12,
      fraction: 1,
      frames: item.frames,
      workload: item.workload,
      D: 2048,
      strategy: "hybrid",
      bit_exact: false,
      cycles: item.cycles,
      eng_cycles: item.eng_cycles,
      evals: item.evals,
      fsd_frames: item.fsd_frames,
      k1_frames: item.k1_frames,
      got_changes: item.got,
      want_changes: item.want,
      missing_keys: item.missing,
      extra_keys: item.extra,
      symmetric_mismatches: item.missing + item.extra,
      frame0_got_changes: item.frame0_got,
      frame0_want_changes: item.frame0_want,
    })),
  },
  after_fix: {
    bit_exact: true,
    cells: measured.length,
    addrw12_full_cells: fullCells.length,
    v03_grid_cells: measured.length - fullCells.length,
    mismatches: 0,
    v03_grid_cycle_regression: "none",
    cells_detail: measured,
  },
  fixture_sha256: "",
};

const fixtureSha = createHash("sha256").update(canonicalJson({ ...doc, fixture_sha256: "" })).digest("hex");
const text = canonicalJson({ ...doc, fixture_sha256: fixtureSha });
writeFileSync(join(root, OUT), text);
console.log(`wrote ${OUT}`);
console.log(`fixture_sha256 ${fixtureSha}`);
console.log(`file_sha256 ${createHash("sha256").update(text).digest("hex")}`);
console.log(`post_fix_rtl_sha256 ${postFixRtl}`);
console.log(`VERIFY PASS cells=${measured.length} mismatches=0`);
