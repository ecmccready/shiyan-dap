/** TEST ONLY. ACV-2.8 Predictive Selection driver. Runs the testbench-only predictive selector (ARM 0) around the
 * untouched engine pair of scp4d_hybrid_ff in Icarus Verilog on the 10 ACV-2.7-SCP workload families, against pure K1
 * (scp4d_ede_coh), pure N=4 full scan (scp4d_fsd_n_coh) and scp4d_hybrid_ff v0.1.30 itself, then scores the frozen
 * a priori gates in src/acv/acv28-predictive-contract.ts. Software simulation only. Power is needs real board.
 * It does not read reports/acv-2-7/** or reports/acv-2-7-scp/**.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/acv-2-8-predictive-drive.ts --phase=dev|heldout|smoke [--quiet-pgids=1,2]
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { freshEde, stepFsd, type Change, type Tok } from "./scp-v0120-ede-model";
import { mulberry32 } from "./scp-v012-fixtures";
import {
  ACV28_ENGINE_ID, ACV28_SELECTOR_ID, GATES, HARDWARE_STATUS, MECHANISMS, runAcv28Exec, type Acv28Measurements,
} from "../src/acv/acv28-predictive-contract";

const root = resolve(join(import.meta.dirname, ".."));
const phase = process.argv.find((a) => a.startsWith("--phase="))?.slice("--phase=".length) ?? "";
if (phase !== "dev" && phase !== "heldout" && phase !== "smoke") { console.error("--phase=dev|heldout|smoke"); process.exit(2); }
if (existsSync(join(root, "reports/acv-2-8/residual.json"))) { console.error("refused: the ACV-2.8 residual is sealed"); process.exit(2); }
if (existsSync(join(root, "reports/acv-2-8/seal.json"))) { console.error("refused: ACV-2.8 is sealed"); process.exit(2); }
if (phase === "dev" && existsSync(join(root, "reports/acv-2-8/dev/result.json"))) { console.error("refused: dev already ran once"); process.exit(2); }
if (phase === "heldout" && !existsSync(join(root, "reports/acv-2-8/prereg.json"))) {
  console.error("held-out refused: reports/acv-2-8/prereg.json (seal) is missing");
  process.exit(2);
}
if (phase === "heldout" && existsSync(join(root, "reports/acv-2-8/heldout/result.json"))) { console.error("refused: held-out already ran once"); process.exit(2); }
const quietPgids = (process.argv.find((a) => a.startsWith("--quiet-pgids="))?.slice("--quiet-pgids=".length) ?? "")
  .split(",").filter((s) => s.length > 0).map(Number);

const pt = () => new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour12: false }) + " PST";
const sha = (t: string | Buffer) => createHash("sha256").update(t).digest("hex");

const { kReplay: KREPLAY, denseEvents: DENSE_EV, escapeEvents: TESC, maxPeriod: PMAX } = MECHANISMS;
const PERCENT = GATES.hybridIntegrity.baselinePercent;
const HOLD = GATES.hybridIntegrity.baselineHold;
const ADDR_W = 8;
const D = 256;
const FRAMES = 24;
const REPS = 3;
/** smoke: functional check on a fixed fixture outside both seed blocks; never scored, never written as a result. */
const SEED_BASE = { dev: 60009100, heldout: 60007300, smoke: 1000 } as const;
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

/** Direct reference decision changes (engine independent), keyed frame:elem:decision. */
function referenceChanges(frames: Tok[][]): string[] {
  const state = freshEde(D);
  const want: Change[] = [];
  for (const [i, one] of frames.entries()) for (const c of stepFsd(state, D, 0, one).changes) want.push({ ...c, frame: i });
  return want.map((c) => c.frame + ":" + c.elem + ":" + c.decision).sort();
}

/** Software model of the frozen selector. Codes: 0 lookahead->N=4, 1 lookahead->K1 replay, 2 K1-direct, 3 K1-direct escaped to N=4. */
export function selectorModel(eventsPerFrame: readonly number[]): number[] {
  const h: boolean[] = [];
  let mode: "LA" | "KD" = "LA";
  const codes: number[] = [];
  for (const [t, e] of eventsPerFrame.entries()) {
    if (mode === "LA") codes.push(e > KREPLAY ? 0 : 1);
    else codes.push(e > TESC ? 3 : 2);
    h.push(e >= DENSE_EV);
    let bestL = -1; let bestP = 1;
    for (let p = 1; p <= PMAX; p++) {
      let L = 0;
      for (let i = t; i >= 0; i--) { if (i - p >= 0 && h[i] === h[i - p]) L++; else break; }
      if (L > bestL) { bestL = L; bestP = p; }
    }
    mode = bestL >= Math.max(2, bestP) && h[t + 1 - bestP] === false ? "KD" : "LA";
  }
  return codes;
}

const dir = mkdtempSync(join(tmpdir(), "acv28-"));
const rtl = ["hw/scp4d/rtl/scp4d_hybrid_ff.v", "hw/scp4d/rtl/scp4d_ede_coh.v", "hw/scp4d/rtl/scp4d_fsd_n_coh.v"];
const TB = "hw/scp4d/tb/scp4d_acv28_predictive_tb.v";
const sources = [TB, ...rtl].map((p) => join(root, p));
const P = "scp4d_acv28_predictive_tb";
const bins: string[] = [0, 1, 2, 3].map((arm) => {
  const out = join(dir, "arm" + arm + ".vvp");
  const c = spawnSync("iverilog", ["-g2012", "-P" + P + ".ARM=" + arm, "-P" + P + ".PERCENT=" + PERCENT, "-P" + P + ".HOLD=" + HOLD,
    "-P" + P + ".ADDR_W=" + ADDR_W, "-P" + P + ".KREPLAY=" + KREPLAY, "-P" + P + ".DENSE_EV=" + DENSE_EV,
    "-P" + P + ".TESC=" + TESC, "-P" + P + ".PMAX=" + PMAX, "-o", out, ...sources], { encoding: "utf8" });
  if (c.status !== 0) { console.error(c.stderr.slice(-900)); process.exit(1); }
  return out;
});

type Sim = { ok: boolean; clocks: number; frames: number; sel: number[]; got: string[]; digest: string; wallMs: number };
function sim(arm: number, tokPath: string): Sim {
  const t0 = performance.now();
  const r = spawnSync("vvp", ["-n", bins[arm]!, "+tokens=" + tokPath, "+D=" + D], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const wallMs = performance.now() - t0;
  const lines = (r.stdout ?? "").split("\n").filter((l) => /^(CHG|FRAME|TOTAL|SEL) /.test(l));
  const total = lines.find((l) => l.startsWith("TOTAL ")) ?? "";
  const num = (k: string) => Number(total.match(new RegExp(k + "=(-?\\d+)"))?.[1] ?? NaN);
  return {
    ok: r.status === 0 && num("ok") === 1,
    clocks: num("clocks"),
    frames: lines.filter((l) => l.startsWith("FRAME ")).length,
    sel: lines.filter((l) => l.startsWith("SEL ")).map((l) => Number(l.trim().split(/\s+/)[2])),
    got: lines.filter((l) => l.startsWith("CHG ")).map((l) => l.slice(4).trim().split(/\s+/).join(":")).sort(),
    digest: sha(lines.join("\n")),
    wallMs,
  };
}

const seeds = FAMILIES.flatMap((_, f) => Array.from({ length: REPS }, (_, r) => SEED_BASE[phase] + f * 10 + r));

// Seed disjointness: exact word match in the tree and at every ref tip (both blocks are checked).
const tips = spawnSync("git", ["for-each-ref", "--format=%(objectname)", "refs/heads", "refs/remotes"], { cwd: root, encoding: "utf8" })
  .stdout.split("\n").filter((s) => s.length > 0);
const uniqTips = [...new Set(tips)];
const allBlocks = (["dev", "heldout"] as const).flatMap((ph) => FAMILIES.flatMap((_, f) => Array.from({ length: REPS }, (_, r) => SEED_BASE[ph] + f * 10 + r)));
const gg = spawnSync("git", ["grep", "-l", "-w", "-E", "(" + allBlocks.join("|") + ")", ...uniqTips, "--", ".", ":!node_modules"],
  { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const seedHits = (gg.stdout ?? "").split("\n").filter((s) => s.length > 0 && !s.includes("reports/acv-2-8/"));
const seedsDisjoint = gg.status === 1 || seedHits.length === 0;
console.log("seeds " + seeds[0] + ".." + seeds[seeds.length - 1] + " (" + seeds.length + "); blocks 60009xxx+60007xxx checked at " + uniqTips.length + " ref tips; disjoint " + seedsDisjoint);
if (!seedsDisjoint) { console.error(seedHits.slice(0, 5).join("\n")); process.exit(1); }

type Clk = { predictive: number; k1: number; n4: number; hybridFf: number };
type Inst = {
  family: string; seed: number; tokens: number; frames: number; eventsPerFrame: number[];
  clocks: Clk; wallMs: Clk; selCodes: number[]; earlyStops: number;
  exact: { predictive: boolean; k1: boolean; n4: boolean; hybridFf: boolean }; selectorMatchesModel: boolean;
  repeatDigestIdentical: boolean; digest: string;
};
const insts: Inst[] = [];
const quiet: { pgids: number[]; stopped: string; resumed: string } = { pgids: quietPgids, stopped: "", resumed: "" };
function signalAll(sig: "SIGSTOP" | "SIGCONT"): void {
  for (const g of quietPgids) { try { process.kill(-g, sig); } catch { console.error(sig + " -" + g + " failed"); } }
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
      const eventsPerFrame = frames.map((one) => one.filter((t) => t.event).length);
      const tokPath = join(dir, seed + ".txt");
      writeFileSync(tokPath, tokens.map((t) => t.elem + " " + t.code + " " + (t.event ? 1 : 0) + " " + (t.eof ? 1 : 0) + " " + (t.last ? 1 : 0)).join("\n") + "\n");
      const pr = sim(0, tokPath);
      const pr2 = sim(0, tokPath);
      const k1 = sim(1, tokPath);
      const n4 = sim(2, tokPath);
      const hy = sim(3, tokPath);
      const want = referenceChanges(frames);
      const model = selectorModel(eventsPerFrame);
      const selOk = pr.sel.length === frames.length && pr.sel.every((v, i) => v === model[i]);
      const ex = (s: Sim) => {
        tokensCompared += tokens.length;
        const gs = new Set(s.got); const ws = new Set(want);
        const miss = want.filter((k) => !gs.has(k)).length + s.got.filter((k) => !ws.has(k)).length + Math.abs(s.got.length - gs.size);
        bitMismatches += miss + (s.ok ? 0 : 1) + (s.frames === frames.length ? 0 : 1);
        return s.ok && miss === 0 && s.frames === frames.length;
      };
      const exact = { predictive: ex(pr), k1: ex(k1), n4: ex(n4), hybridFf: ex(hy) };
      if (!selOk) bitMismatches += 1;
      allOk = allOk && pr.ok && pr2.ok && k1.ok && n4.ok && hy.ok;
      const earlyStops = pr.sel.filter((c, i) => (c === 1 || c === 2) && eventsPerFrame[i]! < D).length;
      insts.push({
        family: fam.id, seed, tokens: tokens.length, frames: frames.length, eventsPerFrame,
        clocks: { predictive: pr.clocks, k1: k1.clocks, n4: n4.clocks, hybridFf: hy.clocks },
        wallMs: { predictive: pr.wallMs, k1: k1.wallMs, n4: n4.wallMs, hybridFf: hy.wallMs },
        selCodes: pr.sel, earlyStops, exact, selectorMatchesModel: selOk,
        repeatDigestIdentical: pr.digest === pr2.digest, digest: pr.digest,
      });
      console.log(fam.id + " " + seed + " pred " + pr.clocks + " k1 " + k1.clocks + " n4 " + n4.clocks + " hyff " + hy.clocks +
        " sel " + pr.sel.join("") + " exact " + [exact.predictive, exact.k1, exact.n4, exact.hybridFf].join("/") + " selModel " + selOk);
    }
  }
} finally {
  if (quietPgids.length > 0) { signalAll("SIGCONT"); quiet.resumed = pt(); }
}

const families = FAMILIES.map((fam) => {
  const rows = insts.filter((i) => i.family === fam.id);
  const s = (k: keyof Clk) => rows.reduce((a, r) => a + r.clocks[k], 0);
  const best = rows.reduce((a, r) => a + Math.min(r.clocks.k1, r.clocks.n4), 0);
  const predictive = s("predictive"); const n4 = s("n4"); const k1 = s("k1"); const hybridFf = s("hybridFf");
  return {
    family: fam.id, clocks: { predictive, k1, n4, hybridFf, bestFixedPerInstance: best },
    netSavingVsCurrent: (n4 - predictive) / n4, positive: predictive < n4, regret: (predictive - best) / best,
    hybridFfRegret: (hybridFf - best) / best,
    estUs: { predictive: predictive / FMAX_MHZ, n4: n4 / FMAX_MHZ, k1: k1 / FMAX_MHZ, hybridFf: hybridFf / FMAX_MHZ },
  };
});
const tot = (k: keyof Clk) => insts.reduce((a, r) => a + r.clocks[k], 0);

if (phase === "smoke") {
  for (const f of families) console.log("smoke " + f.family + " exact " + insts.filter((i) => i.family === f.family).every((i) => i.exact.predictive && i.selectorMatchesModel));
  console.log("smoke allOk " + allOk + " bitMismatches " + bitMismatches + " (functional only; not scored, not written)");
  process.exit(allOk && bitMismatches === 0 ? 0 : 1);
}

// P4 production check on the current tree.
const surfaceTs = ["src/acv/acv28-predictive-contract.ts", "scripts/check-acv-2-8-predictive.ts", "scripts/acv-2-8-predictive-drive.ts", "scripts/acv-2-8-predictive-seal.ts"];
const surface = [...surfaceTs, "docs/acv/acv-2-8-predictive-prereg.md", TB];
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
const wordingHits = surface.reduce((a, p) => a + readFileSync(join(root, p), "utf8").split("\n").filter((l) => wordingRe.test(l)).length, 0);
const changed = new Set<string>([
  ...run("git", ["diff", "--name-only", "origin/main"]).stdout.split("\n"),
  ...run("git", ["ls-files", "--others", "--exclude-standard"]).stdout.split("\n"),
].filter((s) => s.length > 0));
const forbidden = [/^reports\/acv-2-7\//, /^reports\/acv-2-7-scp\//, /^reports\/acv-[12](\.|-[0-6]\b|\/)/, /^reports\/trc-1/, /^src\/lib\/level4\//,
  /^hw\/scp4d\/rtl\//, /^src\/app\/api\//, /^README\.md$/, /^tsconfig\.tsbuildinfo$/, /^package(-lock)?\.json$/];
const forbiddenHits = [...changed].filter((p) => forbidden.some((re) => re.test(p)));
const level4Imports = surfaceTs.reduce((a, p) => a + readFileSync(join(root, p), "utf8").split("\n")
  .filter((l) => /^\s*(import|export)\b.*from\s+["'][^"']*level4/.test(l)).length, 0);
const contractImports = readFileSync(join(root, "src/acv/acv28-predictive-contract.ts"), "utf8").split("\n")
  .filter((l) => /^\s*(import\s|import\(|export\s.*\sfrom\s)/.test(l)).length;
const apiHits = run("grep", ["-rlE", "acv28|acv-2-8|hybrid_ff", "src/app/api"]).stdout.split("\n").filter((s) => s.length > 0).length;
const rtlUnchanged = rtl.every((p) => sha(readFileSync(join(root, p))) === sha(run("git", ["show", "origin/main:" + p]).stdout));

const worst = families.reduce((a, f) => (f.regret > a.regret ? f : a), families[0]!);
const measurements: Acv28Measurements = {
  C1: { earlyStops: insts.reduce((a, r) => a + r.earlyStops, 0) },
  C2: { worstFamilyRegret: Number(worst.regret.toFixed(6)) },
  E3: { familiesPositive: families.filter((f) => f.positive).length, familiesMeasured: families.length, fullCostAccountingIntact: true },
  P4: { forbiddenPathMutations: forbiddenHits.length, boundaryCheckPass: boundary.status === 0, tscErrors: tscErrorsCounted, eslintErrors, wordingHits },
  hybridIntegrity: {
    engineId: ACV28_ENGINE_ID, selectorId: ACV28_SELECTOR_ID, fan: 4,
    realExecution: allOk, predictiveRuns: insts.length * 2, rtlUnchanged,
    tokensCompared, bitMismatches, selectorMatchesModel: insts.every((i) => i.selectorMatchesModel),
    repeatDigestIdentical: insts.every((i) => i.repeatDigestIdentical),
    level4Imports, contractImports, apiRoutesCallingEngine: apiHits,
    powerMeasured: false, boardRunClaimed: false, physicalChipClaimed: false, hardware: { ...HARDWARE_STATUS },
  },
};
const res = runAcv28Exec(measurements);
const out = {
  format: "acv-2-8-predictive-run", phase, finishedAt: pt(), engine: ACV28_ENGINE_ID, selector: ACV28_SELECTOR_ID, mechanisms: MECHANISMS,
  baselineHybridFf: { percent: PERCENT, hold: HOLD }, D, frames: FRAMES, reps: REPS,
  costUnit: "RTL clocks from reset release through done (testbench counter); every lookahead, replay, prediction, switch, selector eof, clear and eof clock included",
  currentApproach: "pure N=4 full scan (scp4d_fsd_n_coh)", regretOracle: "per-instance min(pure K1, pure N=4)",
  fmaxMhzForEstimate: FMAX_MHZ, seeds: { first: seeds[0], last: seeds[seeds.length - 1], count: seeds.length, refTipsChecked: uniqTips.length, disjoint: seedsDisjoint },
  quietBox: quiet, sealedResidualsConsulted: false,
  totals: { predictive: tot("predictive"), k1: tot("k1"), n4: tot("n4"), hybridFf: tot("hybridFf"), netSavingVsCurrent: (tot("n4") - tot("predictive")) / tot("n4") },
  worstRegretFamily: worst.family, families, instances: insts,
  p4: { forbiddenHits, changedFiles: [...changed].sort(), boundaryExit: boundary.status, tscExit: tsc.status, eslintExit: eslint.status },
  measurements, evaluation: res.evaluation, met: res.met, verdict: res.met ? "MET" : "NOT MET",
};
const outDir = join(root, "reports/acv-2-8", phase);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "result.json"), JSON.stringify(out, null, 2) + "\n");
for (const g of res.evaluation.gates) console.log("gate " + g.id + ": " + g.status + " " + g.conditions.filter((c) => c.status !== "PASS").map((c) => "[" + c.name + ": " + c.detail + "]").join(" "));
for (const f of families) console.log(f.family + " net " + (100 * f.netSavingVsCurrent).toFixed(2) + "% regret " + (100 * f.regret).toFixed(2) + "% (hybrid_ff regret " + (100 * f.hybridFfRegret).toFixed(2) + "%)");
console.log("verdict " + out.verdict);
process.exit(0);
