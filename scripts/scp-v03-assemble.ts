/** Groups Icarus measurement rows into the v0.3 train or held-out fixture.
 * Does not invent cycle counts. Rows that are outside the declared grid are kept
 * under excluded when --kind=train.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/scp-v03-assemble.ts --kind=train --out=fixtures/capability/adaptive-compute-v03-train.json /tmp/a.json /tmp/b.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GENERATOR, HELD_OUT_SEEDS, TRAIN_SEEDS, WORKLOADS } from "../src/lib/capability/adaptive-compute-v03-plan";
import { canonicalJson } from "../src/lib/capability/self-improvement-evaluator";

type Row = {
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  D: number;
  picked_per_frame: number;
  events: number;
  strategy: "event-driven" | "n4-full-scan" | "hybrid";
  design: string;
  module: string;
  cycles: number;
  eng_cycles: number;
  evals: number;
  bit_exact: boolean;
  fsd_frames: number;
  k1_frames: number;
};

const kind = process.argv.find((a) => a.startsWith("--kind="))?.slice("--kind=".length);
const out = process.argv.find((a) => a.startsWith("--out="))?.slice("--out=".length);
const inputs = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if ((kind !== "train" && kind !== "heldout") || !out || inputs.length === 0) {
  console.error("usage: --kind=train|heldout --out=path measure.json ...");
  process.exit(2);
}

const seeds = kind === "train" ? TRAIN_SEEDS : HELD_OUT_SEEDS;
const files = inputs.map((p) => JSON.parse(readFileSync(p, "utf8")) as { provenance: string; iverilog: string; simulator: string; rows: Row[] });
const iverilog = files[0]!.iverilog;
if (files.some((f) => f.provenance !== "icarus-verilog" || f.iverilog !== iverilog)) {
  throw new Error("measurement files disagree on provenance");
}
const rows = files.flatMap((f) => f.rows);
const groups = new Map<string, Row[]>();
for (const row of rows) {
  const id = `${row.seed}|${row.addr_w}|${row.fraction}|${row.frames}`;
  const list = groups.get(id) ?? [];
  list.push(row);
  groups.set(id, list);
}

const STRATEGIES = ["event-driven", "n4-full-scan", "hybrid"] as const;
function cellFrom(list: Row[]) {
  if (list.length !== 3) throw new Error(`expected 3 strategies, got ${list.length}`);
  const head = list[0]!;
  const strategies: Record<string, unknown> = {};
  for (const id of STRATEGIES) {
    const row = list.find((item) => item.strategy === id);
    if (!row) throw new Error(`missing ${id}`);
    strategies[id] = {
      cycles: row.cycles,
      eng_cycles: row.eng_cycles,
      evals: row.evals,
      bit_exact: row.bit_exact,
      fsd_frames: row.fsd_frames,
      k1_frames: row.k1_frames,
      design: row.design,
      module: row.module,
    };
  }
  const plan = WORKLOADS.find((item) => item.fraction === head.fraction && item.frames === head.frames);
  return {
    workload: plan?.id ?? "outside-plan",
    seed: head.seed,
    addr_w: head.addr_w,
    fraction: head.fraction,
    frames: head.frames,
    D: head.D,
    picked_per_frame: head.picked_per_frame,
    events: head.events,
    strategies,
    allExact: list.every((row) => row.bit_exact),
  };
}

const built = [...groups.values()].map(cellFrom);
const want = new Set<string>();
for (const workload of WORKLOADS) {
  for (const seed of seeds) for (const addr of workload.addr) want.add(`${workload.id}|${seed}|${addr}`);
}
const cells = [];
const excluded = [];
for (const cell of built) {
  const id = `${cell.workload}|${cell.seed}|${cell.addr_w}`;
  const inGrid = want.has(id);
  const { allExact: _exact, ...rest } = cell;
  if (inGrid) {
    cells.push(rest);
    want.delete(id);
    if (!cell.allExact && kind === "train") {
      throw new Error(`${id} is in the training grid and is not bit-exact for every strategy`);
    }
  } else {
    const reason = "Outside the declared grid. ADDR_W 12 full replacement fills the hybrid frame buffer (depth 1<<11) with 2048 tokens, and the hybrid change set did not match the golden model on the training burst. Those cycles are not a selector cost.";
    excluded.push({ ...rest, reason });
  }
}
if (want.size > 0) throw new Error(`missing cells: ${[...want].join(", ")}`);

const header = {
  provenance: "icarus-verilog" as const,
  iverilog,
  simulator: files[0]!.simulator,
  testbench: "hw/scp4d/tb/scp4d_loop_v03_activity_tb.v",
  measure_script: "scripts/scp-v03-activity-measure.ts",
  generator: GENERATOR,
  hybrid_percent: 8,
  hybrid_hold: 1,
  addr_w_rtl: 11,
  fmax_source: "fixtures/scp/v0119-industry-benchmark.json",
};
const doc = kind === "train"
  ? { format: "adaptive-compute-v03-train", ...header, cells, excluded }
  : { format: "adaptive-compute-v03-heldout", ...header, cells };
if (kind === "heldout" && excluded.length > 0) {
  throw new Error(`held-out has ${excluded.length} cells outside the bit-exact grid`);
}
writeFileSync(resolve(out), canonicalJson(doc));
console.log(`wrote ${out} cells=${cells.length} excluded=${kind === "train" ? excluded.length : 0}`);
