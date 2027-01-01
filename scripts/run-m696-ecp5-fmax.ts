/**
 * M696: ECP5 Fmax search, SHIYAN vs OPTUNA vs RANDOM with equal full-cost wall-time budgets.
 * Toolchain timing ESTIMATE from nextpnr. SIMULATION_ONLY / toolchain-only, never CPU_LIVE. ECP5 board readiness 0 of 5.
 * Physical board: needs real board.
 *
 *   OSS_CAD_SUITE=/workspace/tools/oss-cad-suite M696_PYTHON=/tmp/m695-py/bin/python \
 *     npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m696-ecp5-fmax.ts
 *   ... scripts/run-m696-ecp5-fmax.ts --dry-run --seed=123   (development only; never writes the receipt)
 */
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { randomInt, createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { mulberry32 } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M696_ARMS, M696_BUDGET_WALL_S, M696_MAX_FULL_TRIALS_SAFETY, M696_DESIGN, M696_PROTOCOL_BODY, M696_PROTOCOL_REL_PATH, M696_PROTOCOL_SHA256,
  M696_RECEIPT_REL_PATH, M696_REPETITIONS, M696_SHIYAN, M696_SPACE, M696_TIMEOUTS_S, M696_TOOLCHAIN,
  type M696Arm, type M696Config,
} from "../src/lib/ecp5-fmax-search/m696-protocol";

const root = resolve(join(import.meta.dirname, ".."));
const OSS = process.env.OSS_CAD_SUITE ?? "/opt/eda/oss-cad-suite";
const PY = process.env.M696_PYTHON ?? "/tmp/m695-py/bin/python";
const env = { ...process.env, PATH: `${OSS}/bin:${process.env.PATH ?? ""}` };
const dryRun = process.argv.includes("--dry-run");
const seedArg = process.argv.find((a) => a.startsWith("--seed="));
const workRoot = dryRun ? "/tmp/m696-dry" : "/tmp/m696-eval";

type Cost = { wallS: number; coreS: number };
type ProcResult = Cost & { exitCode: number | null; timedOut: boolean; stdout: string; stderr: string };

const TIMER = `
import json, os, subprocess, sys, time
spec = json.loads(sys.argv[1])
t0 = time.monotonic()
c0 = os.times()
timed_out = False
try:
    p = subprocess.run(spec["cmd"], cwd=spec["cwd"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=spec["timeout"], text=True, errors="replace")
    code = p.returncode
    out, err = p.stdout, p.stderr
except subprocess.TimeoutExpired as e:
    timed_out = True
    code = None
    out = (e.stdout or b"").decode(errors="replace") if isinstance(e.stdout, bytes) else (e.stdout or "")
    err = (e.stderr or b"").decode(errors="replace") if isinstance(e.stderr, bytes) else (e.stderr or "")
c1 = os.times()
wall = time.monotonic() - t0
core = (c1.children_user - c0.children_user) + (c1.children_system - c0.children_system)
print("__M696_TIMING__" + json.dumps({"wallS": wall, "coreS": core, "exitCode": code, "timedOut": timed_out}))
sys.stdout.write("\\n__M696_STDOUT__\\n" + out + "\\n__M696_STDERR__\\n" + err)
`;

function runTimed(cmd: string[], cwd: string, timeoutS: number): ProcResult {
  const r = spawnSync("python3", ["-c", TIMER, JSON.stringify({ cmd, cwd, timeout: timeoutS })], {
    encoding: "utf8", env, maxBuffer: 256 * 1024 * 1024,
  });
  const text = r.stdout ?? "";
  const tLine = text.split("\n").find((l) => l.startsWith("__M696_TIMING__"));
  if (!tLine) throw new Error(`timing wrapper failed: ${r.stderr ?? ""}`);
  const t = JSON.parse(tLine.slice("__M696_TIMING__".length)) as { wallS: number; coreS: number; exitCode: number | null; timedOut: boolean };
  const so = text.indexOf("__M696_STDOUT__\n");
  const se = text.indexOf("\n__M696_STDERR__\n");
  return {
    wallS: t.wallS, coreS: t.coreS, exitCode: t.exitCode, timedOut: t.timedOut,
    stdout: text.slice(so + "__M696_STDOUT__\n".length, se),
    stderr: text.slice(se + "\n__M696_STDERR__\n".length),
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000;
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
function git(args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function synthArgs(s: M696Config["synth"]): string {
  if (s === "noflatten") return " -noflatten";
  if (s === "dff") return " -dff";
  if (s === "noflatten_dff") return " -noflatten -dff";
  return "";
}

function configId(c: M696Config): string {
  return `${c.synth}|${c.placer}|${c.router}|f${c.freq}|s${c.seed}`;
}

function seedFor(S: number, rep: number, slot: number): number {
  return 1 + ((S + 7919 * rep + 104729 * slot) % 100000);
}

function parseFmax(log: string, last: boolean): number | null {
  const ms = [...log.matchAll(/Max frequency for clock '[^']+': ([0-9.]+) MHz/g)].map((m) => Number(m[1]));
  if (ms.length === 0) return null;
  return last ? ms[ms.length - 1]! : ms[0]!;
}

type SynthRec = Cost & { synth: string; ok: boolean; json: string; sha256: string | null };
type TrialRec = {
  arm: M696Arm; rep: number; trial: number; phase: string; config: M696Config; configId: string;
  routed: boolean; fmaxMhz: number | null; exitCode: number | null; timedOut: boolean;
  synthCharged: boolean; synthWallS: number; synthCoreS: number; pnrWallS: number; pnrCoreS: number;
  chargedWallBeforeS: number; chargedWallAfterS: number;
  error: string | null;
};
type ProxyRec = {
  arm: M696Arm; rep: number; synth: string; seedSlot: number; seed: number; ok: boolean; placementFmaxMhz: number | null;
  synthCharged: boolean; synthWallS: number; synthCoreS: number; wallS: number; coreS: number;
  chargedWallBeforeS: number; chargedWallAfterS: number;
};

class ArmLedger {
  synthCache = new Map<string, SynthRec>();
  cost: Cost = { wallS: 0, coreS: 0 };
  synthCost: Cost = { wallS: 0, coreS: 0 };
  proxyCost: Cost = { wallS: 0, coreS: 0 };
  fullCost: Cost = { wallS: 0, coreS: 0 };
  trials: TrialRec[] = [];
  proxies: ProxyRec[] = [];
  constructor(public arm: M696Arm, public rep: number, public dir: string) {
    mkdirSync(dir, { recursive: true });
  }
  synth(variant: M696Config["synth"]): { rec: SynthRec; charged: boolean } {
    const hit = this.synthCache.get(variant);
    if (hit) return { rec: hit, charged: false };
    const json = join(this.dir, `${variant}.json`);
    const files = M696_DESIGN.files.map((f) => join(root, f)).join(" ");
    const script = `read_verilog ${files}; hierarchy -top ${M696_DESIGN.top}; synth_ecp5 -top ${M696_DESIGN.top}${synthArgs(variant)} -json ${json}`;
    const r = runTimed(["yosys", "-q", "-p", script], this.dir, M696_TIMEOUTS_S.synth);
    const ok = r.exitCode === 0 && existsSync(json);
    const rec: SynthRec = { synth: variant, ok, json, sha256: ok ? sha(readFileSync(json)) : null, wallS: r.wallS, coreS: r.coreS };
    this.synthCache.set(variant, rec);
    this.cost.wallS += r.wallS; this.cost.coreS += r.coreS;
    this.synthCost.wallS += r.wallS; this.synthCost.coreS += r.coreS;
    return { rec, charged: true };
  }
  proxy(synth: M696Config["synth"], seedSlot: number, seed: number): ProxyRec {
    const before = this.cost.wallS;
    const { rec, charged } = this.synth(synth);
    let ok = false; let fmax: number | null = null; let wallS = 0; let coreS = 0;
    if (rec.ok) {
      const args = ["nextpnr-ecp5", M696_DESIGN.deviceFlag, "--package", M696_DESIGN.package, "--json", rec.json,
        "--lpf", join(root, M696_DESIGN.lpf), "--placer", M696_SHIYAN.proxyPlacer, "--freq", "100", "--seed", String(seed),
        "--timing-allow-fail", "--no-route"];
      const r = runTimed(args, this.dir, M696_TIMEOUTS_S.proxy);
      wallS = r.wallS; coreS = r.coreS;
      fmax = parseFmax(`${r.stdout}\n${r.stderr}`, false);
      ok = r.exitCode === 0 && fmax !== null;
    }
    this.cost.wallS += wallS; this.cost.coreS += coreS;
    this.proxyCost.wallS += wallS; this.proxyCost.coreS += coreS;
    const p: ProxyRec = { arm: this.arm, rep: this.rep, synth, seedSlot, seed, ok, placementFmaxMhz: ok ? fmax : null,
      synthCharged: charged, synthWallS: charged ? rec.wallS : 0, synthCoreS: charged ? rec.coreS : 0, wallS, coreS,
      chargedWallBeforeS: before, chargedWallAfterS: this.cost.wallS };
    this.proxies.push(p);
    return p;
  }
  underBudget(limitS: number = M696_BUDGET_WALL_S): boolean {
    return this.cost.wallS < limitS;
  }
  full(config: M696Config, phase: string): TrialRec {
    const before = this.cost.wallS;
    const { rec, charged } = this.synth(config.synth);
    let routed = false; let fmax: number | null = null; let wallS = 0; let coreS = 0; let exitCode: number | null = null; let timedOut = false; let error: string | null = null;
    if (rec.ok) {
      const report = join(this.dir, `trial${this.trials.length + 1}.report.json`);
      rmSync(report, { force: true });
      const args = ["nextpnr-ecp5", M696_DESIGN.deviceFlag, "--package", M696_DESIGN.package, "--json", rec.json,
        "--lpf", join(root, M696_DESIGN.lpf), "--placer", config.placer, "--router", config.router, "--freq", String(config.freq),
        "--seed", String(config.seed), "--timing-allow-fail", "--report", report];
      const r = runTimed(args, this.dir, M696_TIMEOUTS_S.full);
      wallS = r.wallS; coreS = r.coreS; exitCode = r.exitCode; timedOut = r.timedOut;
      if (existsSync(report)) {
        const rep = JSON.parse(readFileSync(report, "utf8")) as { fmax?: Record<string, { achieved?: number }> };
        const vals = Object.values(rep.fmax ?? {}).map((c) => c.achieved).filter((n): n is number => typeof n === "number" && n > 0);
        fmax = vals.length ? Math.min(...vals) : null;
      }
      routed = r.exitCode === 0 && fmax !== null;
      if (!routed) error = (`${r.stdout}\n${r.stderr}`.match(/ERROR: [^\n]+/) ?? [timedOut ? "timeout" : `exit ${r.exitCode}`])[0];
    } else {
      error = "synthesis failed";
    }
    this.cost.wallS += wallS; this.cost.coreS += coreS;
    this.fullCost.wallS += wallS; this.fullCost.coreS += coreS;
    const t: TrialRec = {
      arm: this.arm, rep: this.rep, trial: this.trials.length + 1, phase, config, configId: configId(config),
      routed, fmaxMhz: routed ? fmax : null, exitCode, timedOut,
      synthCharged: charged, synthWallS: charged ? rec.wallS : 0, synthCoreS: charged ? rec.coreS : 0,
      pnrWallS: wallS, pnrCoreS: coreS, chargedWallBeforeS: before, chargedWallAfterS: this.cost.wallS, error,
    };
    this.trials.push(t);
    console.error(`[M696] rep ${this.rep} ${this.arm} trial ${t.trial} (${phase}) ${t.configId} routed=${routed} fmax=${t.fmaxMhz ?? "-"} pnr=${round(wallS)}s`);
    return t;
  }
}

function enumerateSpace(S: number, rep: number): M696Config[] {
  const out: M696Config[] = [];
  for (const synth of M696_SPACE.synth) for (const placer of M696_SPACE.placer) for (const router of M696_SPACE.router)
    for (const freq of M696_SPACE.freq) for (let slot = 0; slot < M696_SPACE.seedCount; slot++)
      out.push({ synth, placer, router, freq, seed: seedFor(S, rep, slot) });
  return out;
}

function runRandom(S: number, rep: number, dir: string): ArmLedger {
  const led = new ArmLedger("RANDOM", rep, dir);
  const space = enumerateSpace(S, rep);
  const rng = mulberry32((S + 1000 * rep + 1) >>> 0);
  for (let i = space.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [space[i], space[j]] = [space[j]!, space[i]!];
  }
  let k = 0;
  while (led.underBudget() && k < space.length && k < M696_MAX_FULL_TRIALS_SAFETY) {
    led.full(space[k]!, "random");
    k++;
  }
  return led;
}

class OptunaProc {
  proc = spawn(PY, [join(root, "scripts/m696-optuna-helper.py")], { stdio: ["pipe", "pipe", "inherit"] });
  buf = "";
  queue: string[] = [];
  waiters: ((l: string) => void)[] = [];
  overhead: Cost = { wallS: 0, coreS: 0 };
  constructor() {
    this.proc.stdout!.on("data", (d: Buffer) => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1);
        const w = this.waiters.shift();
        if (w) w(line); else this.queue.push(line);
      }
    });
  }
  async send(msg: unknown): Promise<Record<string, unknown>> {
    const t0 = performance.now();
    this.proc.stdin!.write(JSON.stringify(msg) + "\n");
    const line = this.queue.length ? this.queue.shift()! : await new Promise<string>((res) => this.waiters.push(res));
    this.overhead.wallS += (performance.now() - t0) / 1000;
    return JSON.parse(line) as Record<string, unknown>;
  }
  close(): void { this.proc.stdin!.end(); }
}

async function runOptuna(S: number, rep: number, dir: string): Promise<{ led: ArmLedger; optunaVersion: string; overheadS: number }> {
  const led = new ArmLedger("OPTUNA", rep, dir);
  const op = new OptunaProc();
  const init = await op.send({ cmd: "init", seed: S + 1000 * rep + 2 });
  let k = 0;
  while (led.underBudget() && k < M696_MAX_FULL_TRIALS_SAFETY) {
    k++;
    const a = await op.send({ cmd: "ask" });
    const p = a.params as { synth: M696Config["synth"]; placer: M696Config["placer"]; router: M696Config["router"]; freq: number; seedSlot: number };
    const t = led.full({ synth: p.synth, placer: p.placer, router: p.router, freq: p.freq, seed: seedFor(S, rep, p.seedSlot) }, "optuna");
    await op.send({ cmd: "tell", value: t.routed ? t.fmaxMhz : 0 });
  }
  op.close();
  return { led, optunaVersion: String(init.optuna), overheadS: op.overhead.wallS };
}

async function runShiyan(S: number, rep: number, dir: string): Promise<ArmLedger> {
  const led = new ArmLedger("SHIYAN", rep, dir);
  const done = new Set<string>();
  const expertPairs = new Set<string>();
  for (const e of M696_SHIYAN.expertSeeds) {
    const c: M696Config = { synth: e.synth, placer: e.placer, router: e.router, freq: e.freq, seed: seedFor(S, rep, e.seedSlot) };
    led.full(c, "expert_seed");
    done.add(configId(c));
    expertPairs.add(`${e.synth}|${e.seedSlot}`);
  }
  // Proxy pool: distinct (synth, seed slot) pairs, excluding expert-seed pairs.
  const allPairs: { synth: M696Config["synth"]; seedSlot: number }[] = [];
  for (const synth of M696_SPACE.synth) for (let slot = 0; slot < M696_SPACE.seedCount; slot++)
    if (!expertPairs.has(`${synth}|${slot}`)) allPairs.push({ synth, seedSlot: slot });
  const rng = mulberry32((S + 1000 * rep + 3) >>> 0);
  for (let i = allPairs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [allPairs[i], allPairs[j]] = [allPairs[j]!, allPairs[i]!];
  }
  const pool = allPairs.slice(0, M696_SHIYAN.proxyPoolSize);
  const scored = pool.map((p, idx) => {
    if (!led.underBudget(0.5 * M696_BUDGET_WALL_S)) return { ...p, idx, proxy: null };
    return { ...p, idx, proxy: led.proxy(p.synth, p.seedSlot, seedFor(S, rep, p.seedSlot)) };
  });
  const ranked = scored.filter((s) => s.proxy !== null && s.proxy.ok).sort((a, b) => (b.proxy!.placementFmaxMhz! - a.proxy!.placementFmaxMhz!) || (a.idx - b.idx));

  const promotedQueue: M696Config[] = [];
  for (const p of ranked) for (const router of ["router2", "router1"] as const)
    promotedQueue.push({ synth: p.synth, placer: "heap", router, freq: 100, seed: seedFor(S, rep, p.seedSlot) });
  for (const c of promotedQueue) {
    if (!led.underBudget(0.75 * M696_BUDGET_WALL_S)) break;
    if (done.has(configId(c))) continue;
    led.full(c, "promoted_from_proxy");
    done.add(configId(c));
  }
  let sa = 0;
  for (const p of ranked) {
    if (sa >= M696_SHIYAN.saReserveFullTrials || !led.underBudget()) break;
    const c: M696Config = { synth: p.synth, placer: "sa", router: "router2", freq: 100, seed: seedFor(S, rep, p.seedSlot) };
    if (done.has(configId(c))) continue;
    led.full(c, "sa_reserve");
    done.add(configId(c));
    sa++;
  }
  for (const c of promotedQueue) {
    if (!led.underBudget()) break;
    if (done.has(configId(c))) continue;
    led.full(c, "fill");
    done.add(configId(c));
  }
  for (const synth of M696_SPACE.synth) for (let slot = 0; slot < M696_SPACE.seedCount; slot++) {
    if (!led.underBudget()) break;
    const c: M696Config = { synth, placer: "heap", router: "router2", freq: 100, seed: seedFor(S, rep, slot) };
    if (done.has(configId(c))) continue;
    led.full(c, "fill");
    done.add(configId(c));
  }
  return led;
}

function summarise(led: ArmLedger) {
  let best = -Infinity; let trialsToBest: number | null = null; let wallAtBestS: number | null = null;
  const curve: (number | null)[] = [];
  for (const t of led.trials) {
    if (t.routed && t.fmaxMhz! > best) { best = t.fmaxMhz!; trialsToBest = t.trial; wallAtBestS = t.chargedWallAfterS; }
    curve.push(best === -Infinity ? null : best);
  }
  const bestTrial = led.trials.find((t) => t.trial === trialsToBest) ?? null;
  return {
    arm: led.arm, rep: led.rep,
    fullTrials: led.trials.length,
    routedTrials: led.trials.filter((t) => t.routed).length,
    proxyRuns: led.proxies.length,
    bestFmaxMhz: best === -Infinity ? null : best,
    bestConfigId: bestTrial?.configId ?? null,
    trialsToBest,
    chargedWallAtBestS: wallAtBestS === null ? null : round(wallAtBestS),
    budgetWallS: M696_BUDGET_WALL_S,
    budgetReached: led.cost.wallS >= M696_BUDGET_WALL_S,
    bestSoFarMhz: curve,
    cost: {
      fullCostWallS: round(led.cost.wallS), fullCostCoreS: round(led.cost.coreS),
      synthWallS: round(led.synthCost.wallS), synthCoreS: round(led.synthCost.coreS),
      proxyWallS: round(led.proxyCost.wallS), proxyCoreS: round(led.proxyCost.coreS),
      fullPnrWallS: round(led.fullCost.wallS), fullPnrCoreS: round(led.fullCost.coreS),
      synthRuns: led.synthCache.size,
    },
  };
}

function spearman(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3) return null;
  const rank = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(n);
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && idx[j + 1]![0] === idx[i]![0]) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k]![1]] = avg;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs); const ry = rank(ys);
  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const mx = mean(rx); const my = mean(ry);
  let num = 0; let dx = 0; let dy = 0;
  for (let i = 0; i < n; i++) { num += (rx[i]! - mx) * (ry[i]! - my); dx += (rx[i]! - mx) ** 2; dy += (ry[i]! - my) ** 2; }
  return dx === 0 || dy === 0 ? null : num / Math.sqrt(dx * dy);
}

async function verifyCleanCommittedFreeze(): Promise<{ frozenCodeCommit: string; freezeCommitTimeUtc: string }> {
  const status = git(["status", "--porcelain"]);
  if (status.length > 0) throw new Error(`Refusing to draw M696 seed: working tree not clean.\n${status}`);
  const head = git(["rev-parse", "HEAD"]);
  for (const ref of ["origin/main", "main"]) {
    let v: string | null = null;
    try { v = git(["rev-parse", "--verify", ref]); } catch { v = null; }
    if (v === head) throw new Error(`Refusing: HEAD equals ${ref}; commit the M696 freeze first.`);
  }
  for (const rel of [M696_PROTOCOL_REL_PATH, "scripts/run-m696-ecp5-fmax.ts", "scripts/m696-optuna-helper.py", "src/lib/ecp5-fmax-search/m696-protocol.ts", "scripts/check-m696-ecp5-fmax.ts"]) {
    try { git(["cat-file", "-e", `${head}:${rel}`]); } catch { throw new Error(`Refusing: freeze commit ${head} is missing committed ${rel}`); }
  }
  const committed = JSON.parse(git(["show", `${head}:${M696_PROTOCOL_REL_PATH}`])) as { protocolSha256?: string; frozenBeforeEvaluationSeed?: boolean };
  if (committed.protocolSha256 !== M696_PROTOCOL_SHA256 || committed.frozenBeforeEvaluationSeed !== true) {
    throw new Error("Refusing: committed m696-protocol.json does not match the code's protocol hash");
  }
  const commitTimeMs = Date.parse(git(["show", "-s", "--format=%cI", head]));
  if (!Number.isFinite(commitTimeMs)) throw new Error("invalid freeze commit time");
  while (Date.now() <= commitTimeMs + 1000) await new Promise((r) => setTimeout(r, 250));
  return { frozenCodeCommit: head, freezeCommitTimeUtc: new Date(commitTimeMs).toISOString() };
}

function toolVersions() {
  const version = existsSync(join(OSS, "VERSION")) ? readFileSync(join(OSS, "VERSION"), "utf8").trim() : "";
  const first = (bin: string, args: string[]) => {
    const r = spawnSync(bin, args, { encoding: "utf8", env });
    return `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n")[0] ?? "";
  };
  const yosys = first("yosys", ["-V"]);
  const nextpnr = first("nextpnr-ecp5", ["--version"]);
  const iverilog = first("iverilog", ["-V"]);
  if (version !== M696_TOOLCHAIN.ossCadSuite || !yosys.includes(M696_TOOLCHAIN.yosysSha) || !nextpnr.includes(M696_TOOLCHAIN.nextpnrSha)) {
    throw new Error(`REFUSE toolchain. Need OSS CAD Suite ${M696_TOOLCHAIN.ossCadSuite}, Yosys ${M696_TOOLCHAIN.yosysSha}, nextpnr ${M696_TOOLCHAIN.nextpnrSha}. got version=${version} yosys=${yosys} nextpnr=${nextpnr}`);
  }
  return { ossCadSuiteDir: OSS, ossCadSuite: version, yosys, nextpnrEcp5: nextpnr, iverilog };
}

function designGate() {
  const t0 = performance.now();
  const r = spawnSync("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/check-scp-v0131.ts"], {
    cwd: root, encoding: "utf8", env, maxBuffer: 64 * 1024 * 1024,
  });
  const text = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  const passLines = text.split("\n").filter((l) => /seed (9|13) prefix/.test(l));
  return {
    command: "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-scp-v0131.ts",
    exitCode: r.status,
    passed: r.status === 0 && /PASS check-scp-v0131/.test(text),
    prefixChecks: passLines,
    wallS: round((performance.now() - t0) / 1000),
  };
}

async function main() {
  const tools = toolVersions();
  let frozenCodeCommit = "dry-run"; let freezeCommitTimeUtc = ""; let S: number; let seedDrawnAtUtc = "";
  if (dryRun) {
    if (!seedArg) throw new Error("--dry-run needs --seed=");
    S = Number(seedArg.split("=")[1]);
  } else {
    if (existsSync(join(root, M696_RECEIPT_REL_PATH))) throw new Error("Refusing: M696 receipt already exists; the evaluation runs once.");
    const frozen = JSON.parse(readFileSync(join(root, M696_PROTOCOL_REL_PATH), "utf8")) as { protocolSha256: string; frozenBeforeEvaluationSeed: boolean };
    if (frozen.protocolSha256 !== M696_PROTOCOL_SHA256 || frozen.frozenBeforeEvaluationSeed !== true) throw new Error("M696 protocol not frozen or hash mismatch");
    ({ frozenCodeCommit, freezeCommitTimeUtc } = await verifyCleanCommittedFreeze());
    S = randomInt(1, 2 ** 31 - 1);
    seedDrawnAtUtc = new Date().toISOString();
    if (Date.parse(seedDrawnAtUtc) <= Date.parse(freezeCommitTimeUtc)) throw new Error("seed must be drawn strictly after the freeze commit");
  }
  const loadStart = [...(readFileSync("/proc/loadavg", "utf8").split(" ").slice(0, 3).map(Number))];
  console.error(`[M696] dryRun=${dryRun} frozen=${frozenCodeCommit} commitTime=${freezeCommitTimeUtc} seed=${S} drawnAt=${seedDrawnAtUtc}`);
  rmSync(workRoot, { recursive: true, force: true });
  mkdirSync(workRoot, { recursive: true });

  const gate = designGate();
  console.error(`[M696] design gate passed=${gate.passed}`);
  if (!gate.passed) throw new Error("design simulation gate failed");

  const reps: unknown[] = [];
  const allTrials: TrialRec[] = [];
  const allProxies: ProxyRec[] = [];
  let optunaVersion = ""; let optunaOverhead = 0;
  const startedAtUtc = new Date().toISOString();
  for (let rep = 0; rep < M696_REPETITIONS; rep++) {
    const order = [...M696_ARMS];
    const rng = mulberry32((S + 31 * rep + 7) >>> 0);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
    const ledgers: ArmLedger[] = [];
    for (const arm of order) {
      const dir = join(workRoot, `rep${rep}-${arm}`);
      if (arm === "RANDOM") ledgers.push(runRandom(S, rep, dir));
      else if (arm === "OPTUNA") { const o = await runOptuna(S, rep, dir); ledgers.push(o.led); optunaVersion = o.optunaVersion; optunaOverhead += o.overheadS; }
      else ledgers.push(await runShiyan(S, rep, dir));
    }
    const sums = M696_ARMS.map((a) => summarise(ledgers.find((l) => l.arm === a)!));
    const sh = sums.find((s) => s.arm === "SHIYAN")!.bestFmaxMhz;
    const free = Math.max(...sums.filter((s) => s.arm !== "SHIYAN").map((s) => s.bestFmaxMhz ?? -Infinity));
    const label = sh === null ? "FREE_HIGHER" : sh > free ? "SHIYAN_HIGHER" : sh === free ? "TIE" : "FREE_HIGHER";
    reps.push({ rep, armOrder: order, seedSlots: Array.from({ length: 16 }, (_, j) => seedFor(S, rep, j)), arms: sums, bestFreeFmaxMhz: free, label });
    for (const l of ledgers) { allTrials.push(...l.trials); allProxies.push(...l.proxies); }
    console.error(`[M696] rep ${rep} done: ${sums.map((s) => `${s.arm}=${s.bestFmaxMhz}`).join(" ")} -> ${label}`);
  }
  const finishedAtUtc = new Date().toISOString();

  const labels = (reps as { label: string }[]).map((r) => r.label);
  const higher = labels.filter((l) => l === "SHIYAN_HIGHER").length;
  const freeHigher = labels.filter((l) => l === "FREE_HIGHER").length;
  const overall = higher === M696_REPETITIONS ? "SHIYAN_FMAX_WIN" : freeHigher > M696_REPETITIONS / 2 ? "FREE_TOOLS_HIGHER" : "INCONCLUSIVE";

  // Proxy fidelity: placement-only Fmax vs routed Fmax for the same (rep, synth, seed) at heap placer.
  const px: number[] = []; const fy: number[] = [];
  for (const p of allProxies) {
    if (!p.ok) continue;
    const match = allTrials.find((t) => t.rep === p.rep && t.routed && t.config.synth === p.synth && t.config.seed === p.seed && t.config.placer === "heap");
    if (match) { px.push(p.placementFmaxMhz!); fy.push(match.fmaxMhz!); }
  }

  const totals = Object.fromEntries(M696_ARMS.map((a) => {
    const ss = (reps as { arms: ReturnType<typeof summarise>[] }[]).flatMap((r) => r.arms.filter((s) => s.arm === a));
    return [a, {
      bestFmaxMhzPerRep: ss.map((s) => s.bestFmaxMhz),
      trialsToBestPerRep: ss.map((s) => s.trialsToBest),
      fullCostWallS: round(ss.reduce((x, s) => x + s.cost.fullCostWallS, 0)),
      fullCostCoreS: round(ss.reduce((x, s) => x + s.cost.fullCostCoreS, 0)),
      fullTrials: ss.reduce((x, s) => x + s.fullTrials, 0),
      proxyRuns: ss.reduce((x, s) => x + s.proxyRuns, 0),
    }];
  }));

  const body = {
    milestone: "M696",
    dryRun,
    evidenceLabel: "TOOLCHAIN_TIMING_ESTIMATE",
    evidenceClass: "SIMULATION_ONLY",
    notCpuLive: true,
    protocolSha256: M696_PROTOCOL_SHA256,
    protocol: M696_PROTOCOL_BODY,
    codeCommit: frozenCodeCommit,
    freezeCommitTimeUtc,
    evaluationSeed: S,
    seedDrawnAtUtc,
    seedDrawnAfterFreezeCommit: dryRun ? null : Date.parse(seedDrawnAtUtc) > Date.parse(freezeCommitTimeUtc),
    tools: { ...tools, optuna: optunaVersion, node: process.version },
    designSourcesSha256: Object.fromEntries([...M696_DESIGN.files, M696_DESIGN.lpf].map((f) => [f, sha(readFileSync(join(root, f)))])),
    designGate: gate,
    host: { cpus: (readFileSync("/proc/cpuinfo", "utf8").match(/^processor/gm) ?? []).length, loadAvgStart: loadStart, loadAvgEnd: readFileSync("/proc/loadavg", "utf8").split(" ").slice(0, 3).map(Number), note: "shared VM, serial runs" },
    startedAtUtc, finishedAtUtc,
    repetitions: reps,
    totals,
    verdict: { perRepetition: labels, shiyanHigher: higher, freeHigher, overall },
    proxyFidelity: { pairs: px.length, spearman: spearman(px, fy) },
    optunaOverheadWallS: round(optunaOverhead),
    trials: allTrials,
    proxies: allProxies,
    ecp5BoardReadiness: "0 of 5",
    physicalBoardStatus: "needs real board",
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const out = dryRun ? join(workRoot, "dry-receipt.json") : join(root, M696_RECEIPT_REL_PATH);
  writeFileSync(out, JSON.stringify(receipt, null, 2) + "\n");
  console.log(JSON.stringify({ out, evaluationSeed: S, verdict: body.verdict, totals, proxyFidelity: body.proxyFidelity }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
