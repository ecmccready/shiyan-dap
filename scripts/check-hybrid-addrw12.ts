/** TEST ONLY. Locks the hybrid ADDR_W 12 frame-buffer fix record.
 * Does not re-simulate. The Icarus replay is npm run hybrid:verify-addrw12.
 * Does not read seeds 9 or 13. Power is needs real board.
 *
 * Run: npm run check:hybrid-addrw12
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const FIXTURE = "fixtures/capability/hybrid-addrw12-fix-v1.json";
const V03 = "fixtures/capability/adaptive-compute-v03.json";
const V03_SHA256 = "8f2674c5b9a966799a2c90f37edde5c1c3685a958c47101ef7aaa96c716fafcf";
const FILE_SHA256 = "e128467fd4da45df927bbd861f83791d31334f429a2c6617170db30002cd59d3";
const BODY_SHA256 = "9d6137974028f960ab8d16a189c2e71eaade7d4b5fad9a812e151663ba7c9361";
const PRE_FIX_RTL = "2d233285a0900246eeabbda378df7d882ee03e5242ed53c6b092cd437085c2a3";
const HYBRID_FMAX = 39.474205017089844;

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

const text = read(FIXTURE);
const doc = JSON.parse(text) as {
  format: string;
  fixture_sha256: string;
  iverilog: string;
  replay_command: string;
  check_command: string;
  hybrid_percent: number;
  hybrid_hold: number;
  addr_w_rtl: number;
  pre_fix_rtl_sha256: string;
  post_fix_rtl_sha256: string;
  frozen_v03_fixture: string;
  frozen_v03_fixture_sha256: string;
  power: string;
  physical_validation: string;
  fmax_mhz: { hybrid: number; "event-driven": number; "n4-full-scan": number };
  fmax_note: string;
  root_cause: string;
  before_fix: { cases: BeforeCase[] };
  after_fix: {
    bit_exact: boolean;
    cells: number;
    addrw12_full_cells: number;
    v03_grid_cells: number;
    mismatches: number;
    v03_grid_cycle_regression: string;
    cells_detail: Cell[];
  };
};
type Strategy = {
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
  fmax_mhz: number;
  wall_us: number;
  wall_us_6: number;
};
type Cell = {
  workload: string;
  role: "v03-grid" | "addrw12-full";
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  strategies: Record<"event-driven" | "n4-full-scan" | "hybrid", Strategy>;
};
type BeforeCase = {
  seed: number;
  frames: number;
  workload: string;
  bit_exact: boolean;
  cycles: number;
  got_changes: number;
  want_changes: number;
  missing_keys: number;
  extra_keys: number;
  symmetric_mismatches: number;
  frame0_got_changes: number;
  frame0_want_changes: number;
};
type Frozen = {
  cells: Cell[];
  excluded?: Cell[];
};

const body = sha(JSON.stringify({ ...doc, fixture_sha256: "" }, null, 2) + "\n");
check("fixture file hash is the committed replay", sha(text) === FILE_SHA256);
check("fixture body hash matches the recorded field", doc.fixture_sha256 === BODY_SHA256 && body === BODY_SHA256);
check("format is the addrw12 fix record", doc.format === "hybrid-addrw12-fix-v1");
check("replay command is the Icarus script", doc.replay_command === "npm run hybrid:verify-addrw12" && doc.check_command === "npm run check:hybrid-addrw12");
check("Icarus line is version 12.0", doc.iverilog.startsWith("Icarus Verilog version 12.0"));
check("percent 8 and hold 1 stay frozen", doc.hybrid_percent === 8 && doc.hybrid_hold === 1 && doc.addr_w_rtl === 11);
check("power stays needs real board and no physical validation is claimed",
  doc.power === "needs real board" && doc.physical_validation === "not yet physically validated");
check("hybrid Fmax is the committed pre-fix median",
  doc.fmax_mhz.hybrid === HYBRID_FMAX && doc.fmax_note.includes("pre-fix baseline") && doc.fmax_note.includes("was not re-run"));
check("root cause is the wrapped eof slot",
  doc.root_cause.includes("(1<<ADDR_W)+1") && doc.root_cause.includes("entry 0"));

const v03Text = read(V03);
check("frozen v0.3 fixture hash is unchanged", sha(v03Text) === V03_SHA256 && doc.frozen_v03_fixture === V03 && doc.frozen_v03_fixture_sha256 === V03_SHA256);

const rtl = read("hw/scp4d/rtl/scp4d_hybrid_ff.v");
check("frame buffer depth is one past 1<<ADDR_W", /localparam integer BDEP = DEPTH \+ 1;/.test(rtl) && /bufm \[0:BDEP-1\]/.test(rtl));
check("pointers index the full slot", /bufm\[bwr\]/.test(rtl) && /bufm\[brd\]/.test(rtl) && !/bufm\[bwr\[ADDR_W-1:0\]\]/.test(rtl) && !/bufm\[brd\[ADDR_W-1:0\]\]/.test(rtl));
check("post-fix RTL hash matches the file and is not the placed source",
  doc.post_fix_rtl_sha256 === sha(rtl) && doc.pre_fix_rtl_sha256 === PRE_FIX_RTL && doc.post_fix_rtl_sha256 !== PRE_FIX_RTL);

const burst = doc.before_fix.cases.find((item) => item.seed === 17 && item.frames === 2);
check("pre-fix seed 17 burst is the recorded mismatch",
  burst?.bit_exact === false && burst.cycles === 13393 && burst.got_changes === 641 && burst.want_changes === 2086
  && burst.missing_keys === 1557 && burst.extra_keys === 112 && burst.symmetric_mismatches === 1669
  && burst.frame0_got_changes === 0 && burst.frame0_want_changes === 1038);
check("pre-fix training cases are all inexact and frame 0 emitted nothing",
  doc.before_fix.cases.length === 4
  && doc.before_fix.cases.every((item) => item.bit_exact === false && item.frame0_got_changes === 0 && item.missing_keys > 0 && item.want_changes > item.got_changes));

const train = JSON.parse(read("fixtures/capability/adaptive-compute-v03-train.json")) as Frozen;
const held = JSON.parse(read("fixtures/capability/adaptive-compute-v03-heldout.json")) as Frozen;
const frozen = new Map<string, Cell>();
for (const cell of [...train.cells, ...held.cells]) frozen.set(`${cell.workload}|${cell.seed}|${cell.addr_w}|${cell.fraction}|${cell.frames}`, cell);
let grid = 0;
let gridBad = 0;
let full = 0;
let fullBad = 0;
const seeds = new Set<number>();
const STRATEGIES = ["event-driven", "n4-full-scan", "hybrid"] as const;
for (const cell of doc.after_fix.cells_detail) {
  seeds.add(cell.seed);
  for (const id of STRATEGIES) {
    const row = cell.strategies[id];
    const wallOk = row.wall_us === row.cycles / row.fmax_mhz && row.wall_us_6 === round6(row.wall_us) && row.fmax_mhz === doc.fmax_mhz[id];
    const exact = row.bit_exact && row.missing_keys === 0 && row.extra_keys === 0 && row.got_changes === row.want_changes;
    if (cell.role === "addrw12-full") {
      full += 1;
      if (!(exact && wallOk && cell.addr_w === 12 && cell.fraction === 1)) fullBad += 1;
    } else {
      grid += 1;
      const prior = frozen.get(`${cell.workload}|${cell.seed}|${cell.addr_w}|${cell.fraction}|${cell.frames}`);
      const want = prior?.strategies[id];
      if (!(exact && wallOk && want && want.bit_exact && want.cycles === row.cycles && want.eng_cycles === row.eng_cycles && want.evals === row.evals && want.fsd_frames === row.fsd_frames && want.k1_frames === row.k1_frames)) gridBad += 1;
    }
  }
}
const fullCells = doc.after_fix.cells_detail.filter((cell) => cell.role === "addrw12-full");
const seed17 = fullCells.find((cell) => cell.seed === 17 && cell.frames === 2);
check("after-fix ADDR_W 12 full replacement is bit-exact with 0 mismatches",
  doc.after_fix.bit_exact === true && doc.after_fix.mismatches === 0 && full === 24 && fullBad === 0
  && doc.after_fix.addrw12_full_cells === 8
  && seed17?.strategies.hybrid.cycles === 11198 && seed17.strategies.hybrid.missing_keys === 0);
check("existing v0.3 cells have no cycle or bit-exact regression",
  doc.after_fix.v03_grid_cycle_regression === "none" && grid === 120 && gridBad === 0 && doc.after_fix.v03_grid_cells === 40 && doc.after_fix.cells === 48);
check("seeds 9 and 13 are not in the record", ![9, 13, 31, 35].some((seed) => seeds.has(seed)) && [17, 23, 53, 59].every((seed) => seeds.has(seed)));

const excluded = new Map<string, Cell>();
for (const cell of train.excluded ?? []) excluded.set(`${cell.seed}|${cell.frames}`, cell);
const beforeMatchesExcluded = doc.before_fix.cases.every((item) => {
  const row = excluded.get(`${item.seed}|${item.frames}`)?.strategies.hybrid;
  return row?.bit_exact === false && row.cycles === item.cycles;
});
check("pre-fix hybrid cycles match the excluded v0.3 training rows", beforeMatchesExcluded);

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package.json wires the replay and the check",
  pkg.scripts?.["hybrid:verify-addrw12"]?.includes("scripts/hybrid-addrw12-verify.ts") === true
  && pkg.scripts?.["check:hybrid-addrw12"]?.includes("scripts/check-hybrid-addrw12.ts") === true);

const watched = [FIXTURE, "scripts/hybrid-addrw12-verify.ts", "hw/scp4d/rtl/scp4d_hybrid_ff.v", "package.json"];
check("new record, replay, and RTL do not use the banned wording", watched.every((rel) => !/Layer/.test(read(rel))));

if (failed) {
  console.log(`FAIL check-hybrid-addrw12 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-hybrid-addrw12 (${n} checks)`);
