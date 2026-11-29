/**
 * Self-improvement CapabilityEvaluator and ImprovementGate for the silicon track.
 * Pure and deterministic. It reads committed measurements. It does not simulate RTL,
 * does not import src/scp or hw/scp4d, and does not modify the Level 4 plant or the ROE.
 * Seeds 9 and 13 are evaluation-only. This module does not tune on them.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CapabilityEvaluator, ImprovementGate } from "./proposed-interfaces";
import { PROMOTION_RULE } from "../reference-ledger/types";

export const EVALUATOR_VERSION = "self-improvement-v1";
/** Fixed evidence epoch for this evaluator version. Replay writes this same value. */
export const EVIDENCE_TIMESTAMP = "2026-11-29T17:20:00.000Z";
export const RUN_MODE = "evaluated from committed fixture" as const;
export const FIXTURE_PATH = "fixtures/capability/self-improvement-v1.json";
export const NEGATIVE_FIXTURE_PATH = "fixtures/capability/self-improvement-v1-negative.json";
export const REPLAY_COMMAND = "npm run capability:self-improvement";
export const CHECK_COMMAND = "npm run check:capability-self-improvement";

const TIMESTAMP_BASIS =
  "Fixed evidence epoch for evaluator version self-improvement-v1. Replay writes this same value. It is not a wall clock.";

const RUN_MODE_REASON =
  "Closed-loop host cycles of scp4d_hybrid_ff are measured by Icarus Verilog in scripts/scp-v0130-heldout.ts. There is no Node cycle model of that closed loop, so this replay does not re-execute the candidate. It reads the committed measurements. Seeds 9 and 13 are evaluation-only and are not used to tune.";

const SOURCE_FILES = [
  "fixtures/scp/v0130-heldout.json",
  "fixtures/scp/v0130-freeze.json",
  "fixtures/scp/v0130-prereg.json",
  "fixtures/virtual-chip/ledger.json",
  "fixtures/scp/v0119-industry-benchmark.json",
  "fixtures/reference-ledger/records.json",
  "fixtures/scp/versa-bitstream/summary.json",
] as const;

const WIDTHS = [8, 10, 12] as const;
const WORKLOADS = ["original", "high"] as const;

export type Verdict = "RETAINED" | "REJECTED";

export type HeldoutRow = {
  workload: string;
  addr_w: number;
  cycles: number;
  evals: number;
  fsd_frames: number;
  k1_frames: number;
  switches: number;
  bit_exact: boolean;
};

export type ComparisonRow = {
  workload: string;
  workload_label: string;
  seed: number;
  addr_w: number;
  candidate_cycles: number;
  candidate_wall_us: number;
  candidate_wall_us_6: number;
  pipelined_k1_cycles: number;
  pipelined_k1_wall_us: number;
  pipelined_k1_wall_us_6: number;
  n4_full_scan_cycles: number;
  n4_full_scan_wall_us: number;
  n4_full_scan_wall_us_6: number;
  strictly_under_both: boolean;
  bit_exact: boolean;
  fsd_frames: number;
  k1_frames: number;
  switches: number;
  both_engines: boolean;
};

export type StrategyRef = {
  strategy: string;
  design: string;
  cycles_source: string;
  fmax_source: string;
  fmax_mhz_median: number;
  fmax_confirmed_by: string;
};

export type SelfImprovementReport = {
  format: "capability-self-improvement-v1";
  evaluator_version: typeof EVALUATOR_VERSION;
  capability: "Self-improvement";
  interfaces: ["CapabilityEvaluator", "ImprovementGate"];
  timestamp: typeof EVIDENCE_TIMESTAMP;
  timestamp_basis: string;
  synthetic: boolean;
  synthetic_note: string | null;
  run_mode: typeof RUN_MODE;
  run_mode_reason: string;
  evidence_label: "simulation / place-and-route evidence only";
  power: "needs real board";
  physical_validation: "not yet physically validated";
  held_out: {
    seeds: number[];
    used_to_fit: false;
    note: string;
  };
  baselines: StrategyRef[];
  candidate: {
    strategy: string;
    design: string;
    source: string;
    fmax_source: string;
    fmax_mhz_median: number;
    percent: number;
    hold: number;
  };
  acceptance: {
    freeze: string;
    prereg: string;
    procedure_sha256: string;
    freeze_locks: string;
    rule: string;
    bit_exact_rule: string;
    both_engines_rule: string;
    fail_rule: string;
  };
  wall_definition: string;
  not_used_for_wall_time: { source: string; reason: string; fmax_mhz_median: number };
  rows: ComparisonRow[];
  correctness: { pass: boolean; summary: string };
  regression: { pass: boolean; summary: string };
  other_checks: { name: string; pass: boolean; retention_check: boolean; summary: string }[];
  verdict: Verdict;
  reason: string;
  ledger: {
    appended: false;
    existing_record_id: string | null;
    reference_status: string | null;
    promotion_rule: string;
    reason: string;
  };
  replay: { command: string; check: string; fixture: string };
  source_hashes: Record<string, string>;
};

type Side = { "8": number; "10": number; "12": number };
type CycleTable = { original: Side; high: Side };

type Sources = {
  heldoutRows: HeldoutRow[];
  heldoutBitExact: boolean;
  percent: number;
  hold: number;
  freezePercent: number;
  freezeHold: number;
  freezeSha: string;
  moduleName: string;
  procedureSha: string;
  wallRule: string;
  bitExactRule: string;
  bothEnginesRule: string;
  failRule: string;
  seeds: { original: number; high: number };
  notUsedToFit: boolean;
  baselineCycles: { k1: CycleTable; n4: CycleTable };
  baselineDesign: { k1: string; n4: string; hybrid: string };
  chipDesign: { k1: string; n4: string };
  baselineFmax: { k1: number; n4: number };
  baselineWall: { k1: CycleTable; n4: CycleTable };
  designFmax: { hybrid: number; k1: number; n4: number };
  designFmaxN: { hybrid: number; k1: number; n4: number };
  hybridRouted: number;
  hybridSeeds: number;
  hybridPerLut: number;
  standalonePerLut: number;
  ledgerId: string | null;
  ledgerStatus: string | null;
  ledgerFmax: number | null;
  ledgerCycles: CycleTable | null;
  ledgerLabels: string[];
  versaFmax: number;
  hashes: Record<string, string>;
};

function rec(v: unknown, path: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`expected object ${path}`);
  return v as Record<string, unknown>;
}
function num(v: unknown, path: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`expected finite number ${path}`);
  return v;
}
function str(v: unknown, path: string): string {
  if (typeof v !== "string" || v.length === 0) throw new Error(`expected string ${path}`);
  return v;
}
function bool(v: unknown, path: string): boolean {
  if (typeof v !== "boolean") throw new Error(`expected boolean ${path}`);
  return v;
}
function side(v: unknown, path: string): Side {
  const o = rec(v, path);
  return { "8": num(o["8"], `${path}.8`), "10": num(o["10"], `${path}.10`), "12": num(o["12"], `${path}.12`) };
}
function cycleTable(v: unknown, path: string): CycleTable {
  const o = rec(v, path);
  return { original: side(o.original, `${path}.original`), high: side(o.high, `${path}.high`) };
}

function parseHeldoutRows(v: unknown, path: string): HeldoutRow[] {
  if (!Array.isArray(v)) throw new Error(`expected array ${path}`);
  return v.map((item, i) => {
    const o = rec(item, `${path}[${i}]`);
    return {
      workload: str(o.workload, `${path}[${i}].workload`),
      addr_w: num(o.addr_w, `${path}[${i}].addr_w`),
      cycles: num(o.cycles, `${path}[${i}].cycles`),
      evals: num(o.evals, `${path}[${i}].evals`),
      fsd_frames: num(o.fsd_frames, `${path}[${i}].fsd_frames`),
      k1_frames: num(o.k1_frames, `${path}[${i}].k1_frames`),
      switches: num(o.switches, `${path}[${i}].switches`),
      bit_exact: bool(o.bit_exact, `${path}[${i}].bit_exact`),
    };
  });
}

function designFacts(designs: Record<string, unknown>, id: string): { fmax: number; n: number; routed: number; seeds: number; perLut: number } {
  const d = rec(designs[id], `designs.${id}`);
  const fmax = rec(d.fmax_mhz, `designs.${id}.fmax_mhz`);
  const seeds = d.seeds_45f;
  if (!Array.isArray(seeds)) throw new Error(`expected seeds_45f for ${id}`);
  const routed = seeds.filter((s) => rec(s, "seed").status === "routed").length;
  return {
    fmax: num(fmax.median, `designs.${id}.fmax_mhz.median`),
    n: num(fmax.n, `designs.${id}.fmax_mhz.n`),
    routed,
    seeds: seeds.length,
    perLut: num(d.decisions_per_s_per_lut, `designs.${id}.decisions_per_s_per_lut`),
  };
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function readSelfImprovementSources(root: string): Sources {
  const raw = new Map<string, string>();
  const hashes: Record<string, string> = {};
  for (const rel of SOURCE_FILES) {
    const text = readFileSync(join(root, rel));
    raw.set(rel, text.toString("utf8"));
    hashes[rel] = sha256(text);
  }
  const json = (rel: string) => JSON.parse(raw.get(rel)!) as unknown;

  const heldout = rec(json("fixtures/scp/v0130-heldout.json"), "heldout");
  const freeze = rec(json("fixtures/scp/v0130-freeze.json"), "freeze");
  const prereg = rec(json("fixtures/scp/v0130-prereg.json"), "prereg");
  const chip = rec(json("fixtures/virtual-chip/ledger.json"), "chip");
  const benchmark = rec(json("fixtures/scp/v0119-industry-benchmark.json"), "benchmark");
  const ledger = rec(json("fixtures/reference-ledger/records.json"), "ledger");
  const versa = rec(json("fixtures/scp/versa-bitstream/summary.json"), "versa");

  const procedure = rec(prereg.selector_procedure, "prereg.selector_procedure");
  const engines = rec(prereg.engines, "prereg.engines");
  const success = rec(prereg.hybrid_success, "prereg.hybrid_success");
  const measured = rec(prereg.baselines_already_measured, "prereg.baselines_already_measured");
  const k1m = rec(measured.pipelined_k1, "pipelined_k1");
  const n4m = rec(measured.n4_full_scan, "n4_full_scan");
  const heldOrig = rec(prereg.held_out_original, "held_out_original");
  const heldHigh = rec(prereg.held_out_high, "held_out_high");

  const entries = chip.entries;
  if (!Array.isArray(entries)) throw new Error("virtual-chip ledger has no entries");
  const chipEntry = entries.map((e) => rec(e, "chip.entry")).find((e) => e.id === "v0.1.30");
  if (!chipEntry) throw new Error("virtual-chip ledger has no v0.1.30 entry");
  const chipBases = rec(chipEntry.baselines, "v0.1.30.baselines");
  const chipK1 = rec(chipBases.k1, "baselines.k1");
  const chipN4 = rec(chipBases.n4, "baselines.n4");

  const records = ledger.records;
  if (!Array.isArray(records)) throw new Error("reference ledger has no records");
  const ledgerEntry = records.map((e) => rec(e, "ledger.record")).find((e) => e.id === "v0.1.30") ?? null;
  const ledgerNumbers = ledgerEntry ? rec(ledgerEntry.numbers, "v0.1.30.numbers") : null;
  const ledgerEvidence = ledgerEntry ? rec(ledgerEntry.evidence, "v0.1.30.evidence") : null;
  const labels = ledgerEvidence && Array.isArray(ledgerEvidence.labels)
    ? ledgerEvidence.labels.filter((l): l is string => typeof l === "string")
    : [];

  const designs = rec(benchmark.designs, "benchmark.designs");
  const hybridId = str(chipEntry.design, "v0.1.30.design");
  const k1Id = str(k1m.id, "pipelined_k1.id");
  const n4Id = str(n4m.id, "n4_full_scan.id");
  const hybrid = designFacts(designs, hybridId);
  const k1 = designFacts(designs, k1Id);
  const n4 = designFacts(designs, n4Id);

  const expectation = str(prereg.per_lut_expectation, "per_lut_expectation");
  const standalone = expectation.match(/standalone full scan \(([0-9.]+)\)/);
  if (!standalone) throw new Error("prereg does not name the standalone full scan figure");

  return {
    heldoutRows: parseHeldoutRows(heldout.rows, "heldout.rows"),
    heldoutBitExact: bool(heldout.bit_exact, "heldout.bit_exact"),
    percent: num(heldout.percent, "heldout.percent"),
    hold: num(heldout.hold, "heldout.hold"),
    freezePercent: num(freeze.percent, "freeze.percent"),
    freezeHold: num(freeze.hold, "freeze.hold"),
    freezeSha: str(freeze.procedure_sha256, "freeze.procedure_sha256"),
    moduleName: str(engines.module, "engines.module"),
    procedureSha: str(procedure.sha256, "procedure.sha256"),
    wallRule: str(success.wall_PASS, "wall_PASS"),
    bitExactRule: str(success.bit_exact_PASS, "bit_exact_PASS"),
    bothEnginesRule: str(success.both_engines, "both_engines"),
    failRule: str(procedure.fail, "fail"),
    seeds: { original: num(heldOrig.seed, "held_out_original.seed"), high: num(heldHigh.seed, "held_out_high.seed") },
    notUsedToFit: bool(heldOrig.not_used_to_fit, "held_out_original.not_used_to_fit")
      && bool(heldHigh.not_used_to_fit, "held_out_high.not_used_to_fit")
      && bool(heldOrig.regenerated, "held_out_original.regenerated") === false
      && bool(heldHigh.regenerated, "held_out_high.regenerated") === false,
    baselineCycles: {
      k1: { original: side(chipK1.original, "k1.original"), high: side(chipK1.high, "k1.high") },
      n4: { original: side(chipN4.original, "n4.original"), high: side(chipN4.high, "n4.high") },
    },
    baselineDesign: { k1: k1Id, n4: n4Id, hybrid: hybridId },
    chipDesign: { k1: str(chipK1.design, "baselines.k1.design"), n4: str(chipN4.design, "baselines.n4.design") },
    baselineFmax: { k1: num(k1m.fmax_mhz_median, "pipelined_k1.fmax"), n4: num(n4m.fmax_mhz_median, "n4.fmax") },
    baselineWall: {
      k1: { original: side(k1m.wall_us_original, "k1.wall.original"), high: side(k1m.wall_us_high, "k1.wall.high") },
      n4: { original: side(n4m.wall_us_original, "n4.wall.original"), high: side(n4m.wall_us_high, "n4.wall.high") },
    },
    designFmax: { hybrid: hybrid.fmax, k1: k1.fmax, n4: n4.fmax },
    designFmaxN: { hybrid: hybrid.n, k1: k1.n, n4: n4.n },
    hybridRouted: hybrid.routed,
    hybridSeeds: hybrid.seeds,
    hybridPerLut: hybrid.perLut,
    standalonePerLut: Number(standalone[1]),
    ledgerId: ledgerEntry ? str(ledgerEntry.id, "ledger.id") : null,
    ledgerStatus: ledgerEntry ? str(ledgerEntry.reference_status, "ledger.reference_status") : null,
    ledgerFmax: ledgerNumbers ? num(ledgerNumbers.fmax_mhz_median, "ledger.fmax") : null,
    ledgerCycles: ledgerNumbers ? cycleTable(ledgerNumbers.cycles, "ledger.cycles") : null,
    ledgerLabels: labels,
    versaFmax: num(versa.fmax_mhz_median, "versa.fmax"),
    hashes,
  };
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function wallUs(cycles: number, fmaxMhz: number): number {
  return cycles / fmaxMhz;
}

function workloadLabel(workload: string, seed: number): string {
  if (workload === "original") return `Original (seed ${seed})`;
  if (workload === "high") return `High-churn (seed ${seed})`;
  return `${workload} (seed ${seed})`;
}

function at(table: Side, addr: number): number {
  const key = String(addr) as "8" | "10" | "12";
  return table[key];
}

export type SyntheticCase = {
  id: string;
  note: string;
  apply: (rows: readonly HeldoutRow[], bitExact: boolean) => { rows: HeldoutRow[]; bit_exact: boolean };
};

/** Declared synthetic alterations. The added cycles and the cleared flag are not measurements. */
export const NEGATIVE_CASES: readonly SyntheticCase[] = [
  {
    id: "worse-wall-time",
    note: "Synthetic. Not a measurement. Adds 10000 cycles to the committed original ADDR_W 8 row so wall time is no longer strictly under both baselines.",
    apply(rows, bitExact) {
      return {
        bit_exact: bitExact,
        rows: rows.map((row) => row.workload === "original" && row.addr_w === 8 ? { ...row, cycles: row.cycles + 10000 } : { ...row }),
      };
    },
  },
  {
    id: "not-bit-exact",
    note: "Synthetic. Not a measurement. Sets bit_exact false on the committed high ADDR_W 12 row.",
    apply(rows) {
      return {
        bit_exact: false,
        rows: rows.map((row) => row.workload === "high" && row.addr_w === 12 ? { ...row, bit_exact: false } : { ...row }),
      };
    },
  },
];

function frameSummary(rows: readonly ComparisonRow[]): string {
  const parts: string[] = [];
  for (const workload of WORKLOADS) {
    const group = rows.filter((row) => row.workload === workload);
    const same = group.every((row) => row.fsd_frames === group[0]?.fsd_frames && row.k1_frames === group[0]?.k1_frames && row.switches === group[0]?.switches);
    const head = group[0];
    if (!head) continue;
    if (same) {
      parts.push(`${head.workload_label}: ${head.fsd_frames} full-scan frames, ${head.k1_frames} K1 frames, ${head.switches} switch${head.switches === 1 ? "" : "es"}, at each ADDR_W.`);
    } else {
      for (const row of group) {
        parts.push(`${row.workload_label} ADDR_W ${row.addr_w}: ${row.fsd_frames} full-scan frames, ${row.k1_frames} K1 frames, ${row.switches} switches.`);
      }
    }
  }
  return parts.join(" ");
}

export function evaluateSelfImprovement(sources: Sources, synthetic?: { id: string; note: string; rows: HeldoutRow[]; bit_exact: boolean }): SelfImprovementReport {
  const rowsIn = synthetic ? synthetic.rows : sources.heldoutRows;
  const fileBitExact = synthetic ? synthetic.bit_exact : sources.heldoutBitExact;
  const failures: string[] = [];

  if (sources.freezeSha !== sources.procedureSha) {
    failures.push("The freeze procedure hash does not match the pre-registration.");
  }
  if (sources.percent !== sources.freezePercent || sources.hold !== sources.freezeHold) {
    failures.push("Held-out percent or hold does not match the freeze.");
  }
  if (sources.chipDesign.k1 !== sources.baselineDesign.k1 || sources.chipDesign.n4 !== sources.baselineDesign.n4) {
    failures.push("Virtual-chip baseline design ids do not match the pre-registration.");
  }
  if (!sources.notUsedToFit) {
    failures.push("The pre-registration does not keep seeds 9 and 13 unused for fitting.");
  }
  if (sources.moduleName !== "scp4d_hybrid_ff") {
    failures.push(`The pre-registered module is ${sources.moduleName}, not scp4d_hybrid_ff.`);
  }
  if (sources.baselineDesign.k1 !== "loop-k1fast-w4l8" || sources.baselineDesign.n4 !== "loop-fsd4-w4l8" || sources.baselineDesign.hybrid !== "loop-hff-w4l8") {
    failures.push("Baseline or candidate design ids do not match the committed v0.1.30 names.");
  }
  if (sources.designFmax.k1 !== sources.baselineFmax.k1 || sources.designFmax.n4 !== sources.baselineFmax.n4) {
    failures.push("Benchmark median Fmax does not match the pre-registered baseline Fmax.");
  }
  if (sources.designFmaxN.hybrid !== 5 || sources.designFmaxN.k1 !== 5 || sources.designFmaxN.n4 !== 5) {
    failures.push("A median Fmax is not from five seeds.");
  }
  for (const name of ["k1", "n4"] as const) {
    for (const workload of WORKLOADS) {
      for (const addr of WIDTHS) {
        const cycles = at(sources.baselineCycles[name][workload], addr);
        const fmax = sources.baselineFmax[name];
        const recorded = at(sources.baselineWall[name][workload], addr);
        if (round6(wallUs(cycles, fmax)) !== recorded) {
          failures.push(`Recorded ${name} wall time at ${workload} ADDR_W ${addr} does not equal cycles / median Fmax rounded to 6 decimals.`);
        }
      }
    }
  }

  const byKey = new Map(rowsIn.map((row) => [`${row.workload}|${row.addr_w}`, row]));
  if (!synthetic && sources.ledgerCycles && sources.ledgerFmax !== null) {
    for (const workload of WORKLOADS) {
      for (const addr of WIDTHS) {
        const row = byKey.get(`${workload}|${addr}`);
        const recorded = at(sources.ledgerCycles[workload], addr);
        if (!row || row.cycles !== recorded) {
          failures.push(`Reference ledger cycles at ${workload} ADDR_W ${addr} do not match the held-out fixture.`);
        }
      }
    }
    if (sources.ledgerFmax !== sources.designFmax.hybrid) {
      failures.push("Reference ledger median Fmax does not match the benchmark median for loop-hff-w4l8.");
    }
  }

  const rows: ComparisonRow[] = [];
  for (const workload of WORKLOADS) {
    for (const addr of WIDTHS) {
      const row = byKey.get(`${workload}|${addr}`);
      if (!row) {
        failures.push(`Missing held-out row ${workload} ADDR_W ${addr}.`);
        continue;
      }
      const seed = sources.seeds[workload];
      const candidateWall = wallUs(row.cycles, sources.designFmax.hybrid);
      const k1Cycles = at(sources.baselineCycles.k1[workload], addr);
      const n4Cycles = at(sources.baselineCycles.n4[workload], addr);
      const k1Wall = wallUs(k1Cycles, sources.baselineFmax.k1);
      const n4Wall = wallUs(n4Cycles, sources.baselineFmax.n4);
      const bothEngines = row.fsd_frames >= 1 && row.k1_frames >= 1;
      const under = candidateWall < k1Wall && candidateWall < n4Wall;
      rows.push({
        workload,
        workload_label: workloadLabel(workload, seed),
        seed,
        addr_w: addr,
        candidate_cycles: row.cycles,
        candidate_wall_us: candidateWall,
        candidate_wall_us_6: round6(candidateWall),
        pipelined_k1_cycles: k1Cycles,
        pipelined_k1_wall_us: k1Wall,
        pipelined_k1_wall_us_6: round6(k1Wall),
        n4_full_scan_cycles: n4Cycles,
        n4_full_scan_wall_us: n4Wall,
        n4_full_scan_wall_us_6: round6(n4Wall),
        strictly_under_both: under,
        bit_exact: row.bit_exact,
        fsd_frames: row.fsd_frames,
        k1_frames: row.k1_frames,
        switches: row.switches,
        both_engines: bothEngines,
      });
    }
  }

  if (byKey.size !== WIDTHS.length * WORKLOADS.length) {
    failures.push(`Expected 6 held-out rows and found ${byKey.size}.`);
  }
  if (fileBitExact !== rows.every((row) => row.bit_exact)) {
    failures.push("The file-level bit_exact flag does not match the rows.");
  }

  for (const row of rows) {
    if (!row.bit_exact) {
      failures.push(`${row.workload_label} ADDR_W ${row.addr_w} is not bit-exact.`);
    }
    if (!row.both_engines) {
      failures.push(`${row.workload_label} ADDR_W ${row.addr_w} does not use both engines (full-scan frames ${row.fsd_frames}, K1 frames ${row.k1_frames}).`);
    }
    if (!row.strictly_under_both) {
      failures.push(`${row.workload_label} ADDR_W ${row.addr_w} candidate wall ${row.candidate_wall_us_6} µs is not strictly under both baselines (Pipelined K1 ${row.pipelined_k1_wall_us_6} µs, N=4 full scan ${row.n4_full_scan_wall_us_6} µs).`);
    }
  }

  const routesPass = sources.hybridRouted === 5 && sources.hybridSeeds === 5;
  if (!routesPass) {
    failures.push(`Place-and-route is ${sources.hybridRouted} of ${sources.hybridSeeds} 45F seeds, not five of five.`);
  }

  const perLutPass = sources.hybridPerLut < sources.standalonePerLut;
  const correctnessPass = rows.length === 6 && rows.every((row) => row.bit_exact && row.both_engines) && fileBitExact === true;
  const regressionPass = rows.length === 6 && rows.every((row) => row.strictly_under_both);
  const verdict: Verdict = failures.length === 0 ? "RETAINED" : "REJECTED";
  const reason = verdict === "RETAINED"
    ? "RETAINED. All six held-out cells are bit-exact, use both engines, and have wall time strictly under Pipelined K1 and strictly under N=4 full scan. Five of five 45F seeds routed. No recorded check degraded."
    : `REJECTED. ${failures.join(" ")}`;

  const labels = sources.ledgerLabels.join(", ") || "none";
  const ledgerReason = verdict === "RETAINED"
    ? `Not appended. Record ${sources.ledgerId ?? "v0.1.30"} already holds this result as ${sources.ledgerStatus ?? "pending"}. Evidence labels: ${labels}. ${PROMOTION_RULE} The ledger format is unchanged.`
    : "Not appended. A rejected candidate is not a ledger record. The ledger format is unchanged.";

  return {
    format: "capability-self-improvement-v1",
    evaluator_version: EVALUATOR_VERSION,
    capability: "Self-improvement",
    interfaces: ["CapabilityEvaluator", "ImprovementGate"],
    timestamp: EVIDENCE_TIMESTAMP,
    timestamp_basis: TIMESTAMP_BASIS,
    synthetic: synthetic !== undefined,
    synthetic_note: synthetic ? synthetic.note : null,
    run_mode: RUN_MODE,
    run_mode_reason: synthetic ? `${RUN_MODE_REASON} ${synthetic.note}` : RUN_MODE_REASON,
    evidence_label: "simulation / place-and-route evidence only",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    held_out: {
      seeds: [sources.seeds.original, sources.seeds.high],
      used_to_fit: false,
      note: "Seeds 9 and 13 are evaluation-only. This evaluator reads their committed results and does not tune on them.",
    },
    baselines: [
      {
        strategy: "Pipelined K1",
        design: sources.baselineDesign.k1,
        cycles_source: "fixtures/virtual-chip/ledger.json",
        fmax_source: "fixtures/scp/v0130-prereg.json",
        fmax_mhz_median: sources.baselineFmax.k1,
        fmax_confirmed_by: "fixtures/scp/v0119-industry-benchmark.json",
      },
      {
        strategy: "N=4 full scan",
        design: sources.baselineDesign.n4,
        cycles_source: "fixtures/virtual-chip/ledger.json",
        fmax_source: "fixtures/scp/v0130-prereg.json",
        fmax_mhz_median: sources.baselineFmax.n4,
        fmax_confirmed_by: "fixtures/scp/v0119-industry-benchmark.json",
      },
    ],
    candidate: {
      strategy: synthetic ? `synthetic ${synthetic.id}` : sources.moduleName,
      design: sources.baselineDesign.hybrid,
      source: synthetic ? "synthetic alteration of fixtures/scp/v0130-heldout.json" : "fixtures/scp/v0130-heldout.json",
      fmax_source: "fixtures/scp/v0119-industry-benchmark.json",
      fmax_mhz_median: sources.designFmax.hybrid,
      percent: sources.percent,
      hold: sources.hold,
    },
    acceptance: {
      freeze: "fixtures/scp/v0130-freeze.json",
      prereg: "fixtures/scp/v0130-prereg.json",
      procedure_sha256: sources.procedureSha,
      freeze_locks: `percent ${sources.percent}, hold ${sources.hold}, and the procedure hash`,
      rule: sources.wallRule,
      bit_exact_rule: sources.bitExactRule,
      both_engines_rule: sources.bothEnginesRule,
      fail_rule: sources.failRule,
    },
    wall_definition: "Wall time in microseconds is closed-loop host cycles divided by that strategy's own five-seed 45F median Fmax in MHz.",
    not_used_for_wall_time: {
      source: "fixtures/scp/versa-bitstream/summary.json",
      reason: "The v0.1.31 Versa image is a reduced configuration. Its median Fmax is not the denominator. The pre-registered wall rule uses the full loop's own five-seed 45F median.",
      fmax_mhz_median: sources.versaFmax,
    },
    rows,
    correctness: {
      pass: correctnessPass,
      summary: correctnessPass
        ? `Bit-exact is the committed flag. All six rows match the golden for the engine that frame used, and each row uses both engines. ${frameSummary(rows)}`
        : `Correctness failed. ${rows.filter((row) => !row.bit_exact).map((row) => `${row.workload_label} ADDR_W ${row.addr_w} is not bit-exact`).join(" ") || "A row does not use both engines."} ${frameSummary(rows)}`,
    },
    regression: {
      pass: regressionPass,
      summary: regressionPass
        ? "No held-out row regressed. Wall time is strictly under Pipelined K1 and strictly under N=4 full scan at all six cells."
        : `Regression. ${rows.filter((row) => !row.strictly_under_both).map((row) => `${row.workload_label} ADDR_W ${row.addr_w} is not strictly under both baselines`).join(" ")}`,
    },
    other_checks: [
      {
        name: "five 45F seeds routed",
        pass: routesPass,
        retention_check: true,
        summary: routesPass
          ? "loop-hff-w4l8 routed five of five 45F seeds in fixtures/scp/v0119-industry-benchmark.json."
          : `loop-hff-w4l8 routed ${sources.hybridRouted} of ${sources.hybridSeeds} 45F seeds.`,
      },
      {
        name: "decisions per second per LUT",
        pass: perLutPass,
        retention_check: false,
        summary: `Recorded ${sources.hybridPerLut} on loop-hff-w4l8. The pre-registration expects this to stay under standalone full scan ${sources.standalonePerLut}. It is not a retention check.`,
      },
    ],
    verdict,
    reason,
    ledger: {
      appended: false,
      existing_record_id: sources.ledgerId,
      reference_status: sources.ledgerStatus,
      promotion_rule: PROMOTION_RULE,
      reason: ledgerReason,
    },
    replay: {
      command: REPLAY_COMMAND,
      check: CHECK_COMMAND,
      fixture: synthetic ? NEGATIVE_FIXTURE_PATH : FIXTURE_PATH,
    },
    source_hashes: sources.hashes,
  };
}

export function canonicalJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function buildSelfImprovementFixtures(root: string): { real: string; negative: string; realReport: SelfImprovementReport; negativeReports: SelfImprovementReport[] } {
  const sources = readSelfImprovementSources(root);
  const realReport = evaluateSelfImprovement(sources);
  const negativeReports = NEGATIVE_CASES.map((item) => {
    const applied = item.apply(sources.heldoutRows, sources.heldoutBitExact);
    return evaluateSelfImprovement(sources, { id: item.id, note: item.note, rows: applied.rows, bit_exact: applied.bit_exact });
  });
  const negative = {
    format: "capability-self-improvement-v1-negative",
    evaluator_version: EVALUATOR_VERSION,
    timestamp: EVIDENCE_TIMESTAMP,
    note: "Synthetic candidates. Not measurements. The gate must reject every case.",
    cases: NEGATIVE_CASES.map((item, i) => ({
      id: item.id,
      note: item.note,
      report: negativeReports[i]!,
    })),
  };
  return {
    real: canonicalJson(realReport),
    negative: canonicalJson(negative),
    realReport,
    negativeReports,
  };
}

export const selfImprovementEvaluator: CapabilityEvaluator<Sources, SelfImprovementReport> = {
  kind: "CapabilityEvaluator",
  capability: "Self-improvement",
  version: EVALUATOR_VERSION,
  evaluate: evaluateSelfImprovement,
};

export const selfImprovementGate: ImprovementGate<SelfImprovementReport> = {
  kind: "ImprovementGate",
  capability: "Self-improvement",
  retain(report) {
    return report.verdict === "RETAINED";
  },
};
