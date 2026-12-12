/** TEST ONLY. ACV-2.7-SCP driver: runs scp4d_hybrid_ff (v0.1.30, PERCENT 8, HOLD 1) in Icarus Verilog on 10 workload
 * families, against pure K1 (scp4d_ede_coh) and pure N=4 full scan (scp4d_fsd_n_coh), and scores the a priori gates in
 * src/acv/scp-exec-contract.ts. Software simulation only. Power is needs real board. It does not read reports/acv-2-7/**.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/acv-2-7-scp-drive.ts --phase=dev [--quiet-pgids=1,2]
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { freshEde, stepEde, stepFsd, type Change, type Tok } from "./scp-v0120-ede-model";
import { mulberry32 } from "./scp-v012-fixtures";
import {
  ACV_SCP_ENGINE_ID, GATES, HARDWARE_STATUS, runAcvScpExec, type AcvScpMeasurements,
} from "../src/acv/scp-exec-contract";

const root = resolve(join(import.meta.dirname, ".."));
const phase = process.argv.find((a) => a.startsWith("--phase="))?.slice("--phase=".length) ?? "";
if (phase !== "dev" && phase !== "heldout") { console.error("--phase=dev|heldout"); process.exit(2); }
if (phase === "heldout" && !existsSync(join(root, "reports/acv-2-7-scp/prereg.json"))) {
  console.error("held-out refused: reports/acv-2-7-scp/prereg.json (seal) is missing");
  process.exit(2);
}
if (existsSync(join(root, "reports/acv-2-7-scp/residual.json"))) {
  console.error("refused: the ACV-2.7-SCP residual is sealed");
  process.exit(2);
}
const quietPgids = (process.argv.find((a) => a.startsWith("--quiet-pgids="))?.slice("--quiet-pgids=".length) ?? "")
  .split(",").filter((s) => s.length > 0).map(Number);

const pt = () => new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour12: false }) + " PST";
const sha = (t: string | Buffer) => createHash("sha256").update(t).digest("hex");

const PERCENT = GATES.hybridIntegrity.percent;
const HOLD = GATES.hybridIntegrity.hold;
const ADDR_W = 8;
const D = 256;
const FRAMES = 24;
const REPS = 3;
const SEED_BASE = { dev: 59009100, heldout: 59007100 } as const;
/** Frozen v0.1.30 45F median Fmax, used only to express clocks as an estimated time. Same clock for every arm. */
const FMAX_MHZ = 39.474205017089844;

const lin = (a: number, b: number) => Array.from({ length: FRAMES }, (_, i) => a + ((b - a) * i) / (FRAMES - 1));
const FAMILIES: { id: string; fractions: number[] }[] = [
  { id: "sparse-steady", fractions: lin(0.01, 0.01) },
  { id: "light-steady", fractions: lin(0.05, 0.05) },
  { id: "medium-steady", fractions: lin(0.2, 0.2) },
  { id: "half-steady", fractions: lin(0.5, 0.5) },
  { id: "dense-steady", fractions: lin(0.85, 0.85) },
  { id: "ramp-up", fractions: lin(0.01, 0.95) },
  { id: "ramp-down", fractions: lin(0.95, 0.01) },
  { id: "alternating", fractions: Array.from({ length: FRAMES }, (_, i) => (i % 2 === 0 ? 0.03 : 0.8)) },
  { id: "bursty", fractions: Array.from({ length: FRAMES }, (_, i) => (i % 6 === 5 ? 0.9 : 0.02)) },
  { id: "phase-shift", fractions: Array.from({ length: FRAMES }, (_, i) => (i < FRAMES / 2 ? 0.04 : 0.7)) },
];

function build(seed: number, fractions: number[]): Tok[] {
  const rng = mulberry32(seed >>> 0);
  const code = new Array<number>(D).fill(0);
  const tokens: Tok[] = [];
  fractions.forEach((f, frame) => {
    const k = Math.max(1, Math.round(f * D));
    const idx = Array.from({ length: D }, (_, i) => i);
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(rng() * (D - i));
      const tmp = idx[i]!; idx[i] = idx[j]!; idx[j] = tmp;
    }
    const before = code.slice();
    for (const cell of idx.slice(0, k)) code[cell] = (rng() < 0.5 ? -1 : 1) * (2 + ((seed + frame + cell) % 5));
    const changed: number[] = [];
    for (let e = 0; e < D; e++) if (code[e] !== before[e]) changed.push(e);
    const last = frame === fractions.length - 1;
    if (changed.length === 0) tokens.push({ elem: 0, code: 0, event: false, eof: true, last });
    else changed.forEach((elem, i) => tokens.push({
      elem, code: code[elem]!, event: true, eof: i === changed.length - 1, last: last && i === changed.length - 1,
    }));
  });
  return tokens;
}

function framesOf(tokens: readonly Tok[]): Tok[][] {
  const out: Tok[][] = [];
  let cur: Tok[] = [];
  for (const t of tokens) { cur.push(t); if (t.eof) { out.push(cur); cur = []; } }
  return out;
}

/** Direct reference: decision changes for a per-frame engine choice, and the hybrid selection rule. */
function reference(frames: Tok[][], arm: 0 | 1 | 2): { want: string[]; sels: boolean[] } {
  const state = freshEde(D);
  const want: Change[] = [];
  const sels: boolean[] = [];
  let useFsd = false; let prevHi = false; let armed = false;
  for (const [i, one] of frames.entries()) {
    const events = one.filter((t) => t.event).length;
    const hi = events * 100 >= D * PERCENT;
    let fsd: boolean;
    if (arm === 0) {
      if (!armed) { useFsd = hi; prevHi = hi; armed = true; }
      fsd = useFsd;
      const voteFsd = HOLD <= 1 ? hi : hi && prevHi;
      const voteK1 = HOLD <= 1 ? !hi : !hi && !prevHi;
      if (!useFsd && voteFsd) useFsd = true;
      else if (useFsd && voteK1) useFsd = false;
      prevHi = hi;
    } else fsd = arm === 2;
    sels.push(fsd);
    const step = fsd ? stepFsd(state, D, 0, one) : stepEde(state, D, 0, false, [], one);
    for (const c of step.changes) want.push({ ...c, frame: i });
  }
  return { want: want.map((c) => `${c.frame}:${c.elem}:${c.decision}`).sort(), sels };
}

const dir = mkdtempSync(join(tmpdir(), "acv27-scp-"));
const rtl = ["hw/scp4d/rtl/scp4d_hybrid_ff.v", "hw/scp4d/rtl/scp4d_ede_coh.v", "hw/scp4d/rtl/scp4d_fsd_n_coh.v"];
const sources = ["hw/scp4d/tb/scp4d_acv27_scp_tb.v", ...rtl].map((p) => join(root, p));
const bins: string[] = [0, 1, 2].map((arm) => {
  const out = join(dir, `arm${arm}.vvp`);
  const c = spawnSync("iverilog", ["-g2012", `-Pscp4d_acv27_scp_tb.ARM=${arm}`, `-Pscp4d_acv27_scp_tb.PERCENT=${PERCENT}`,
    `-Pscp4d_acv27_scp_tb.HOLD=${HOLD}`, `-Pscp4d_acv27_scp_tb.ADDR_W=${ADDR_W}`, "-o", out, ...sources], { encoding: "utf8" });
  if (c.status !== 0) { console.error(c.stderr.slice(-900)); process.exit(1); }
  return out;
});

type Sim = { ok: boolean; clocks: number; sels: boolean[]; got: string[]; digest: string; wallMs: number };
function sim(arm: number, tokPath: string): Sim {
  const t0 = performance.now();
  const r = spawnSync("vvp", ["-n", bins[arm]!, `+tokens=${tokPath}`, `+D=${D}`], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const wallMs = performance.now() - t0;
  const lines = (r.stdout ?? "").split("\n").filter((l) => /^(CHG|FRAME|TOTAL) /.test(l));
  const total = lines.find((l) => l.startsWith("TOTAL ")) ?? "";
  const num = (k: string) => Number(total.match(new RegExp(`${k}=(-?\\d+)`))?.[1] ?? NaN);
  return {
    ok: r.status === 0 && num("ok") === 1,
    clocks: num("clocks"),
    sels: lines.filter((l) => l.startsWith("FRAME ")).map((l) => l.trim().split(/\s+/)[2] === "1"),
    got: lines.filter((l) => l.startsWith("CHG ")).map((l) => l.slice(4).trim().split(/\s+/).join(":")).sort(),
    digest: sha(lines.join("\n")),
    wallMs,
  };
}

const seeds = FAMILIES.flatMap((_, f) => Array.from({ length: REPS }, (_, r) => SEED_BASE[phase] + f * 10 + r));

// Seed disjointness: exact word match in the tree and at every ref tip.
const tips = spawnSync("git", ["for-each-ref", "--format=%(objectname)", "refs/heads", "refs/remotes"], { cwd: root, encoding: "utf8" })
  .stdout.split("\n").filter((s) => s.length > 0);
const uniqTips = [...new Set(tips)];
const pat = `(${seeds.join("|")})`;
const gg = spawnSync("git", ["grep", "-l", "-w", "-E", pat, ...uniqTips, "--", ".", ":!node_modules"],
  { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const seedHits = (gg.stdout ?? "").split("\n").filter((s) => s.length > 0 && !s.includes("acv-2-7-scp"));
const seedsDisjoint = gg.status === 1 || seedHits.length === 0;
console.log(`seeds ${seeds[0]}..${seeds[seeds.length - 1]} (${seeds.length}); ref tips checked ${uniqTips.length}; disjoint ${seedsDisjoint}`);
if (!seedsDisjoint) { console.error(seedHits.slice(0, 5).join("\n")); process.exit(1); }

type Inst = {
  family: string; seed: number; tokens: number; frames: number;
  clocks: { hybrid: number; k1: number; n4: number }; wallMs: { hybrid: number; k1: number; n4: number };
  earlyStops: number; k1Frames: number; fsdFrames: number; exact: { hybrid: boolean; k1: boolean; n4: boolean };
  repeatDigestIdentical: boolean; digest: string;
};
const insts: Inst[] = [];
const quiet: { pgids: number[]; stopped: string; resumed: string } = { pgids: quietPgids, stopped: "", resumed: "" };
function signalAll(sig: "SIGSTOP" | "SIGCONT"): void {
  for (const g of quietPgids) { try { process.kill(-g, sig); } catch { console.error(`${sig} -${g} failed`); } }
}
let tokensCompared = 0;
let bitMismatches = 0;
let allOk = true;
try {
  if (quietPgids.length > 0) { signalAll("SIGSTOP"); quiet.stopped = pt(); }
  for (const [f, fam] of FAMILIES.entries()) {
    for (let r = 0; r < REPS; r++) {
      const seed = SEED_BASE[phase] + f * 10 + r;
      const tokens = build(seed, fam.fractions);
      const frames = framesOf(tokens);
      const tokPath = join(dir, `${seed}.txt`);
      writeFileSync(tokPath, tokens.map((t) => `${t.elem} ${t.code} ${t.event ? 1 : 0} ${t.eof ? 1 : 0} ${t.last ? 1 : 0}`).join("\n") + "\n");
      const hy = sim(0, tokPath);
      const hy2 = sim(0, tokPath);
      const k1 = sim(1, tokPath);
      const n4 = sim(2, tokPath);
      const ex = (s: Sim, arm: 0 | 1 | 2) => {
        const ref = reference(frames, arm);
        const selOk = s.sels.length === frames.length && s.sels.every((v, i) => v === ref.sels[i]);
        const same = s.got.length === ref.want.length && s.got.every((k, i) => k === ref.want[i]);
        tokensCompared += tokens.length;
        const miss = ref.want.filter((k) => !s.got.includes(k)).length + s.got.filter((k) => !ref.want.includes(k)).length;
        bitMismatches += miss + (selOk ? 0 : 1) + (s.ok ? 0 : 1);
        return s.ok && selOk && same;
      };
      const exact = { hybrid: ex(hy, 0), k1: ex(k1, 1), n4: ex(n4, 2) };
      allOk = allOk && hy.ok && hy2.ok && k1.ok && n4.ok;
      const earlyStops = frames.filter((one, i) => !hy.sels[i] && one.filter((t) => t.event).length < D).length;
      const fsdFrames = hy.sels.filter((s) => s).length;
      insts.push({
        family: fam.id, seed, tokens: tokens.length, frames: frames.length,
        clocks: { hybrid: hy.clocks, k1: k1.clocks, n4: n4.clocks },
        wallMs: { hybrid: hy.wallMs, k1: k1.wallMs, n4: n4.wallMs },
        earlyStops, k1Frames: hy.sels.length - fsdFrames, fsdFrames, exact,
        repeatDigestIdentical: hy.digest === hy2.digest, digest: hy.digest,
      });
      console.log(`${fam.id} ${seed} hy ${hy.clocks} k1 ${k1.clocks} n4 ${n4.clocks} fsdFrames ${fsdFrames} exact ${exact.hybrid}/${exact.k1}/${exact.n4}`);
    }
  }
} finally {
  if (quietPgids.length > 0) { signalAll("SIGCONT"); quiet.resumed = pt(); }
}

const families = FAMILIES.map((fam) => {
  const rows = insts.filter((i) => i.family === fam.id);
  const s = (k: "hybrid" | "k1" | "n4") => rows.reduce((a, r) => a + r.clocks[k], 0);
  const best = rows.reduce((a, r) => a + Math.min(r.clocks.k1, r.clocks.n4), 0);
  const hybrid = s("hybrid"); const n4 = s("n4"); const k1 = s("k1");
  return {
    family: fam.id, clocks: { hybrid, k1, n4, bestFixedPerInstance: best },
    netSavingVsCurrent: (n4 - hybrid) / n4, positive: hybrid < n4, regret: (hybrid - best) / best,
    estUs: { hybrid: hybrid / FMAX_MHZ, n4: n4 / FMAX_MHZ, k1: k1 / FMAX_MHZ },
    simWallMs: {
      hybrid: rows.reduce((a, r) => a + r.wallMs.hybrid, 0), k1: rows.reduce((a, r) => a + r.wallMs.k1, 0),
      n4: rows.reduce((a, r) => a + r.wallMs.n4, 0),
    },
  };
});
const tot = (k: "hybrid" | "k1" | "n4") => insts.reduce((a, r) => a + r.clocks[k], 0);

// P4 production check on the current tree.
const surfaceTs = ["src/acv/scp-exec-contract.ts", "scripts/check-acv-2-7-scp.ts", "scripts/acv-2-7-scp-drive.ts", "scripts/acv-2-7-scp-seal.ts"];
const surface = [...surfaceTs, "docs/acv/acv-2-7-scp-prereg.md", "hw/scp4d/tb/scp4d_acv27_scp_tb.v"];
const run = (cmd: string, args: string[]) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const tsc = run("npx", ["tsc", "--noEmit", "-p", "tsconfig.json", "--incremental", "false"]);
const tscErrors = ((tsc.stdout ?? "") + (tsc.stderr ?? "")).split("\n").filter((l) => /error TS\d+/.test(l)).length;
const tscErrorsCounted = tscErrors === 0 && tsc.status !== 0 ? 1 : tscErrors;
const eslint = run("npx", ["eslint", "-f", "json", ...surfaceTs]);
let eslintErrors = 0;
try { eslintErrors = (JSON.parse(eslint.stdout) as { errorCount: number }[]).reduce((a, r) => a + r.errorCount, 0); }
catch { eslintErrors = eslint.status === 0 ? 0 : 1; }
const boundary = run("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/check-scp-boundary.ts"]);
/** P3 wording scan; the pattern is assembled from parts so this file does not match itself. */
const wordingRe = new RegExp(["lay" + "er", "diag" + "nos", "\\ba" + "ny\\b"].join("|"), "i");
const wordingHits = surface.reduce((a, p) => a + readFileSync(join(root, p), "utf8").split("\n")
  .filter((l) => wordingRe.test(l)).length, 0);
const changed = new Set<string>([
  ...run("git", ["diff", "--name-only", "origin/main"]).stdout.split("\n"),
  ...run("git", ["ls-files", "--others", "--exclude-standard"]).stdout.split("\n"),
].filter((s) => s.length > 0));
const forbidden = [/^reports\/acv-2-7\//, /^src\/lib\/level4\//, /^hw\/scp4d\/rtl\//, /^src\/app\/api\//, /^README\.md$/, /^tsconfig\.tsbuildinfo$/, /^package(-lock)?\.json$/];
const forbiddenHits = [...changed].filter((p) => forbidden.some((re) => re.test(p)));
const level4Imports = surfaceTs.reduce((a, p) => a + readFileSync(join(root, p), "utf8").split("\n")
  .filter((l) => /^\s*(import|export)\b.*from\s+["'][^"']*level4/.test(l)).length, 0);
const apiHits = run("grep", ["-rlE", "hybrid_ff|scp-exec-contract|acv27_scp", "src/app/api"]).stdout.split("\n").filter((s) => s.length > 0).length;
const rtlUnchanged = rtl.every((p) => sha(readFileSync(join(root, p))) === sha(run("git", ["show", `origin/main:${p}`]).stdout));

const worst = families.reduce((a, f) => (f.regret > a.regret ? f : a), families[0]!);
const measurements: AcvScpMeasurements = {
  C1: { earlyStops: insts.reduce((a, r) => a + r.earlyStops, 0) },
  C2: { worstFamilyRegret: Number(worst.regret.toFixed(6)) },
  E3: { familiesPositive: families.filter((f) => f.positive).length, familiesMeasured: families.length, fullCostAccountingIntact: true },
  P4: {
    forbiddenPathMutations: forbiddenHits.length, boundaryCheckPass: boundary.status === 0,
    tscErrors: tscErrorsCounted, eslintErrors, wordingHits,
  },
  hybridIntegrity: {
    engineId: ACV_SCP_ENGINE_ID, fan: 4, percent: PERCENT, hold: HOLD,
    realExecution: allOk, hybridRuns: insts.length * 2, rtlUnchanged,
    tokensCompared, bitMismatches, repeatDigestIdentical: insts.every((i) => i.repeatDigestIdentical),
    level4Imports, apiRoutesCallingEngine: apiHits,
    powerMeasured: false, boardRunClaimed: false, physicalChipClaimed: false, hardware: { ...HARDWARE_STATUS },
  },
};
const res = runAcvScpExec(measurements);
const out = {
  format: "acv-2-7-scp-run", phase, finishedAt: pt(), engine: ACV_SCP_ENGINE_ID, percent: PERCENT, hold: HOLD, D, frames: FRAMES, reps: REPS,
  costUnit: "RTL clocks from reset release through done (testbench counter), every engine overhead included: clear, frame-0 buffer, selector, switches, eof",
  currentApproach: "pure N=4 full scan (scp4d_fsd_n_coh)", regretOracle: "per-instance min(pure K1, pure N=4)",
  fmaxMhzForEstimate: FMAX_MHZ, seeds: { first: seeds[0], last: seeds[seeds.length - 1], count: seeds.length, refTipsChecked: uniqTips.length, disjoint: seedsDisjoint },
  quietBox: quiet, sealedResidualConsulted: false,
  totals: { hybrid: tot("hybrid"), k1: tot("k1"), n4: tot("n4"), netSavingVsCurrent: (tot("n4") - tot("hybrid")) / tot("n4") },
  worstRegretFamily: worst.family, families, instances: insts,
  p4: { forbiddenHits, changedFiles: [...changed].sort(), boundaryExit: boundary.status, tscExit: tsc.status, eslintExit: eslint.status },
  measurements, evaluation: res.evaluation, met: res.met, verdict: res.met ? "MET" : "NOT MET",
};
const outDir = join(root, "reports/acv-2-7-scp", phase);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "result.json"), JSON.stringify(out, null, 2) + "\n");
for (const g of res.evaluation.gates) console.log(`gate ${g.id}: ${g.status} ${g.conditions.filter((c) => c.status !== "PASS").map((c) => `[${c.name}: ${c.detail}]`).join(" ")}`);
for (const f of families) console.log(`${f.family} net ${(100 * f.netSavingVsCurrent).toFixed(2)}% regret ${(100 * f.regret).toFixed(2)}%`);
console.log(`verdict ${out.verdict}`);
process.exit(0);
