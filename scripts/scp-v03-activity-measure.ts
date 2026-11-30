/** TEST ONLY. Closed-loop Icarus measurements of the three placed strategies
 * on one constant-activity family. Does not tune percent or hold.
 * Does not read seeds 9 or 13. Power is needs real board.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/scp-v03-activity-measure.ts --seeds=17 --addr=8 --fractions=0.004,0.95 --frames=4 --out=/tmp/probe.json
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { HELD_OUT_SEEDS, PROTECTED_SEEDS, TRAIN_SEEDS, WORKLOADS } from "../src/lib/capability/adaptive-compute-v03-plan";
import { freshEde, stepEde, stepFsd, type Change, type Tok } from "./scp-v0120-ede-model";
import { hostHeader } from "./scp-v0114-rtl-model";
import { mulberry32 } from "./scp-v012-fixtures";

const root = resolve(join(import.meta.dirname, ".."));
const FORBIDDEN = new Set([9, 13]);

const ENGINES = [
  { id: "event-driven", engine: 0, design: "loop-k1fast-w4l8", module: "scp4d_ede_pipe" },
  { id: "n4-full-scan", engine: 1, design: "loop-fsd4-w4l8", module: "scp4d_fsd_n" },
  { id: "hybrid", engine: 2, design: "loop-hff-w4l8", module: "scp4d_hybrid_ff" },
] as const;

function arg(name: string, fallback: string): string {
  return process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
}

const suite = arg("suite", "");
const outPath = arg("out", "");
type Job = { seed: number; addrW: number; fraction: number; frames: number };
let jobs: Job[];
if (suite === "train" || suite === "heldout") {
  const seedList = suite === "train" ? TRAIN_SEEDS : HELD_OUT_SEEDS;
  jobs = [];
  for (const workload of WORKLOADS) {
    for (const seed of seedList) {
      for (const addrW of workload.addr) jobs.push({ seed, addrW, fraction: workload.fraction, frames: workload.frames });
    }
  }
} else {
  const seeds = arg("seeds", "17").split(",").map(Number);
  const addrs = arg("addr", "8").split(",").map(Number);
  const fractions = arg("fractions", "0.004").split(",").map(Number);
  const frames = Number(arg("frames", "8"));
  jobs = [];
  for (const seed of seeds) for (const addrW of addrs) for (const fraction of fractions) jobs.push({ seed, addrW, fraction, frames });
}
for (const job of jobs) {
  if (FORBIDDEN.has(job.seed) || (PROTECTED_SEEDS as readonly number[]).includes(job.seed) || !Number.isInteger(job.seed)) {
    throw new Error(`seed ${job.seed} is protected or not an integer`);
  }
}

function shapeOf(addrW: number): { nx: number; ny: number; nz: number; channels: number; D: number } {
  if (addrW === 12) return { nx: 32, ny: 32, nz: 2, channels: 1, D: 2048 };
  if (addrW === 10) return { nx: 32, ny: 32, nz: 1, channels: 1, D: 1024 };
  if (addrW === 8) return { nx: 16, ny: 16, nz: 1, channels: 1, D: 256 };
  throw new Error(`addr ${addrW} is not 8, 10 or 12`);
}

/** Deterministic constant-activity workload. Same picker as scripts/scp-v0130-train.ts.
 * The seed mixes the caller seed, ADDR_W and the declared fraction so each cell is its own stream.
 * Seeds 9 and 13 are rejected above. This function does not read a held-out file.
 */
export function buildActivity(addrW: number, seed: number, fraction: number, frameCount: number) {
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

function golden(kind: "ede" | "fsd", D: number, tokens: readonly Tok[]): Change[] {
  const state = freshEde(D);
  const changes: Change[] = [];
  for (const one of framesOf(tokens)) {
    const step = kind === "fsd" ? stepFsd(state, D, 0, one) : stepEde(state, D, 0, false, [], one);
    changes.push(...step.changes.map((c) => ({ ...c, frame: state.frame - 1 })));
  }
  return changes;
}

/** Hybrid frame choice. Same rule as scripts/scp-v0130-train.ts, percent 8, hold 1. Not retuned. */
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
    const voteFsd = hi;
    const voteK1 = !hi;
    if (!useFsd && voteFsd) useFsd = true;
    else if (useFsd && voteK1) useFsd = false;
    prevHi = hi;
  }
  return pred;
}

function hybridGolden(D: number, tokens: readonly Tok[]): Change[] {
  const plan = hybridPlan(D, tokens);
  const state = freshEde(D);
  const changes: Change[] = [];
  framesOf(tokens).forEach((one, i) => {
    const step = plan[i] ? stepFsd(state, D, 0, one) : stepEde(state, D, 0, false, [], one);
    changes.push(...step.changes.map((c) => ({ ...c, frame: i })));
  });
  return changes;
}

const dir = mkdtempSync(join(tmpdir(), "scp4d-v03-"));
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

const iverilogV = spawnSync("iverilog", ["-V"], { encoding: "utf8" });
const iverilogLine = `${iverilogV.stdout ?? ""}\n${iverilogV.stderr ?? ""}`.split("\n").map((l) => l.trim()).find((l) => l.startsWith("Icarus")) ?? "";
if (iverilogV.status !== 0 && !iverilogLine) {
  console.error("iverilog missing");
  process.exit(1);
}

const bins = new Map<number, string>();
for (const eng of ENGINES) {
  const bin = join(dir, `e${eng.engine}.vvp`);
  const comp = spawnSync("iverilog", ["-g2012", "-Pscp4d_loop_v03_activity_tb.ADDR_W=11", `-Pscp4d_loop_v03_activity_tb.ENGINE=${eng.engine}`, "-o", bin, ...sources], { encoding: "utf8" });
  if (comp.status !== 0) {
    console.error(comp.stderr?.slice(-1200));
    process.exit(1);
  }
  bins.set(eng.engine, bin);
  console.log(`compiled ${eng.id}`);
}

type Row = {
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  D: number;
  picked_per_frame: number;
  events: number;
  strategy: string;
  design: string;
  module: string;
  cycles: number;
  eng_cycles: number;
  evals: number;
  bit_exact: boolean;
  fsd_frames: number;
  k1_frames: number;
};

const rows: Row[] = [];
let bad = 0;

for (const job of jobs) {
  const { seed, addrW, fraction, frames } = job;
  const w = buildActivity(addrW, seed, fraction, frames);
      const T = w.grids.length;
      const times = Array.from({ length: T }, (_, i) => 1000 + i * 100);
      const h = hostHeader({ eps: [1], times, meta: null } as never);
      const tag = `s${seed}a${addrW}f${Math.round(fraction * 10000)}`;
      const w32 = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
      writeFileSync(join(dir, `${tag}.hex`), w.grids.flat().map(w32).join("\n") + "\n");
      const hdr = Buffer.from(h.eps).toString("hex").match(/../g)!.concat(Buffer.from(h.tm).toString("hex").match(/../g)!);
      writeFileSync(join(dir, `${tag}h.hex`), hdr.join("\n") + "\n");
      const args = [
        "-n", bins.get(0)!,
        "+nbytes=0", `+codes=${join(dir, `${tag}.hex`)}`, `+hdr=${join(dir, `${tag}h.hex`)}`,
        `+nhdr=${h.eps.length + h.tm.length}`, `+nx=${w.shape.nx}`, `+ny=${w.shape.ny}`, `+nz=${w.shape.nz}`, "+c=1",
        `+t=${T}`, "+g=1", "+pred=1", `+tmlen=${h.tm.length}`,
      ];
      for (const eng of ENGINES) {
        const runArgs = args.slice();
        runArgs[1] = bins.get(eng.engine)!;
        const run = spawnSync("vvp", runArgs, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
        const lines = (run.stdout ?? "").split("\n");
        const total = lines.find((l) => l.startsWith("TOTAL ")) ?? "";
        const num = (k: string) => Number(total.match(new RegExp(`${k}=(-?\\d+)`))?.[1]);
        const fr = lines.filter((l) => l.startsWith("FRAME ")).map((l) => l.trim().split(/\s+/));
        const got = lines.filter((l) => l.startsWith("CHG ")).map((l) => l.slice(4).trim().split(/\s+/).join(":")).sort();
        const want = (eng.id === "n4-full-scan" ? golden("fsd", w.D, w.tokens) : eng.id === "hybrid" ? hybridGolden(w.D, w.tokens) : golden("ede", w.D, w.tokens))
          .map((c) => `${c.frame}:${c.elem}:${c.decision}`).sort();
        const exact = num("ok") === 1 && fr.length === T && got.length === want.length && got.every((k, i) => k === want[i]);
        if (!exact) {
          bad += 1;
          console.error(`NOT EXACT ${tag} ${eng.id} ok=${num("ok")} frames ${fr.length}/${T} chg ${got.length}/${want.length} ${run.stderr?.slice(-300) ?? ""}`);
        }
        const fsdFrames = fr.filter((p) => p[11] === "1").length;
        const row: Row = {
          seed, addr_w: addrW, fraction, frames, D: w.D, picked_per_frame: w.k, events: w.events,
          strategy: eng.id, design: eng.design, module: eng.module,
          cycles: num("cycles"), eng_cycles: num("eng_cycles"), evals: num("evals"),
          bit_exact: exact, fsd_frames: fsdFrames, k1_frames: fr.length - fsdFrames,
        };
        rows.push(row);
      }
      const mine = rows.filter((r) => r.seed === seed && r.addr_w === addrW && r.fraction === fraction && r.frames === frames);
      console.log(`${tag} frames=${frames} D=${w.D} k=${w.k} events=${w.events} | ${mine.map((r) => `${r.strategy} cyc=${r.cycles} exact=${r.bit_exact}`).join(" | ")}`);
}

const doc = {
  format: "adaptive-compute-v03-measure",
  provenance: "icarus-verilog",
  iverilog: iverilogLine,
  simulator: "Icarus Verilog vvp, closed-loop host cycles of scp4d_loop_v03_activity_tb",
  hybrid_percent: 8,
  hybrid_hold: 1,
  hybrid_note: "PERCENT=8 and HOLD=1 are compiled into the hybrid instance. They are the frozen v0.1.30 pair and are not swept.",
  addr_w_rtl: 11,
  rows,
  bit_exact: bad === 0,
};
if (outPath) writeFileSync(outPath, JSON.stringify(doc, null, 2) + "\n");
console.log(bad === 0 ? `MEASURED ${rows.length} bit-exact` : `MEASURED with ${bad} mismatches`);
process.exit(bad === 0 ? 0 : 1);
