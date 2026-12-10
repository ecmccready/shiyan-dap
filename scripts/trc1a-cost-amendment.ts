/**
 * TRC-1 Amendment A launcher (each mode refuses to run out of order). Same phases as TRC-1's launcher.
 *   --smoke   pre-seal smoke: P1 -> P2a -> P2b -> P3 as fresh processes on the SMOKE streams (3250 seeds; no fixture)
 *   --seal    write and seal fixtures/capability/trc1a-cost-amendment-prereg.json (refuses if any declared seed is taken)
 *   --drive   after the seal commit: P1 (Environment A; development, key passes, induced sweep, tau, baseline, E′ retention;
 *             COMMITTED), P2a (Environment B, taskset -c 0-3), P2b (Environment B, NEW process: the restart; probes),
 *             P3 (Environment B, fresh process, no restart: reproduction), evaluation by TRC-1's evaluateTRC1; COMMITTED.
 *   --resume  continue an interrupted drive: never re-runs a phase whose raw output exists.
 * Run: npm run trc1a-cost-amendment -- --drive
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { machineBusySecondsAR5, processCpuSecondsAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { bigToMatTRC1, matHashTRC1, oracleProductTRC1, prngTRC1 } from "../src/lib/capability/engine/trc1/algebra-trc1";
import { generateTokensTRC1 } from "../src/lib/capability/engine/trc1/workloads-trc1";
import { WORKLOAD_CONTRACT_TRC1, validateWorkloadTRC1, type WorkloadTRC1 } from "../src/lib/capability/engine/trc1/contract-trc1";
import { SelfStoreTRC1A } from "../src/lib/capability/engine/trc1a/self-trc1a";
import { runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1, type RunTRC1 } from "../src/lib/capability/engine/trc1/arms-trc1";
import { keyPassTRC1A, runSelfTRC1A } from "../src/lib/capability/engine/trc1a/arms-trc1a";
import { inducedDepthsTRC1A, learnTauInducedTRC1A } from "../src/lib/capability/engine/trc1a/learn-trc1a";
import { BACKEND_A_TRC1, BACKEND_B_TRC1, ENV_B_TASKSET_TRC1, envOfProcessTRC1, priceTRC1, type EnvTRC1 } from "../src/lib/capability/engine/trc1/air2a-adapter-trc1";
import { P2A_POSITIONS_TRC1, TAU_GRID_TRC1, WARMUP_WORKLOADS_TRC1, type WorkloadSpecTRC1 } from "../src/lib/capability/engine/trc1/protocol-trc1";
import {
  RUN_DIR_TRC1A as RUN_DIR_TRC1, TRC1A_FIXTURE_PATH as TRC1_FIXTURE_PATH, TRC1A_JOURNAL_FINAL_PATH as TRC1_JOURNAL_FINAL_PATH, TRC1A_JOURNAL_P1_PATH as TRC1_JOURNAL_P1_PATH,
  TRC1A_P1_PATH as TRC1_P1_PATH, TRC1A_PREREG_PATH as TRC1_PREREG_PATH, heldOrderTRC1A as heldOrderTRC1, suiteTRC1A as suiteTRC1, TAKEN_NUMBERS_TRC1A_CHECK as TAKEN_NUMBERS_TRC1_CHECK, type SuiteTRC1A as SuiteTRC1,
} from "../src/lib/capability/engine/trc1a/protocol-trc1a";
import { SMOKE_DISCLOSURE_TRC1A as SMOKE_DISCLOSURE_TRC1 } from "../src/lib/capability/engine/trc1a/smoke-trc1a";
import { evaluateTRC1, deterministicOfTRC1, type P1RawTRC1, type P2RawTRC1, type P3RawTRC1, type ProbeTRC1, type RoundTRC1, type RunRecordTRC1 } from "../src/lib/capability/engine/trc1/evaluate-trc1";
import { contractAndDepthProbesTRC1 } from "../src/lib/capability/engine/trc1/probes-trc1";
import { admissionAndSelfProbesTRC1A } from "../src/lib/capability/engine/trc1a/probes-trc1a";
import { preregistrationCoreTRC1A as preregistrationCoreTRC1 } from "../src/lib/capability/engine/trc1a/prereg-trc1a";

const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
type Variant = "run" | "smoke";
const dirOf = (v: Variant) => (v === "run" ? RUN_DIR_TRC1 : `${RUN_DIR_TRC1}-smoke`);

function loadPrereg(): { text: string; hash: string } {
  const text = readFileSync(join(root, TRC1_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const h = body.preregistrationHash as string;
  delete body.preregistrationHash;
  if (seal(body, "preregistrationHash").hash !== h) throw new Error("the Amendment A preregistration does not re-hash");
  const core = preregistrationCoreTRC1(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the Amendment A preregistration field ${k} differs from the code`);
  return { text, hash: h };
}

const tokensOf = (s: WorkloadSpecTRC1): WorkloadTRC1 => ({ id: s.id, family: s.gen.family, L: s.gen.L, tokens: generateTokensTRC1(s.gen), contract: WORKLOAD_CONTRACT_TRC1 });
const oracleOf = (w: WorkloadTRC1) => matHashTRC1(bigToMatTRC1(oracleProductTRC1(w.tokens)));

function shuffled<T>(xs: readonly T[], seed: number): T[] {
  const r = prngTRC1(seed);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = r() % (i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

type ArmSpec = { arm: string; exec: () => RunTRC1 };
type SweepBase = { store: SelfStoreTRC1A; env: EnvTRC1; verifySeed: number; scratch: string; label: string };
function armSpecs(w: WorkloadTRC1, arms: readonly string[], tau: number | null, self: (() => RunTRC1) | null, sweep: SweepBase | null): ArmSpec[] {
  return arms.map((arm) => {
    if (arm === "A") return { arm, exec: () => runFlatTRC1(w.tokens) };
    if (arm === "B") return { arm, exec: () => runCellsTRC1(w.tokens) };
    if (arm === "C") return { arm, exec: () => runRecursiveTRC1(w.tokens) };
    if (arm === "D") return { arm, exec: () => runCompressedTRC1(w.tokens, { kind: "tau", tau: tau! }) };
    if (arm === "E") return { arm, exec: () => self!() };
    // E@d: the fixed-depth sweep of E on a snapshot view of the store taken now (before any arm of this workload runs)
    const d = Number(arm.slice(2));
    const sb = sweep!;
    const view = sb.store.view();
    return { arm, exec: () => runSelfTRC1A(w.tokens, { kind: "fixed", depth: d }, { store: view, env: sb.env, rng: prngTRC1(sb.verifySeed), journalPath: sb.scratch, label: `${sb.label}|${arm}` }) };
  });
}
const sweepArms = (L: number) => Array.from({ length: L + 1 }, (_, d) => `E@${d}`);

function measureWorkload(s: WorkloadSpecTRC1, w: WorkloadTRC1, oracle: string, specs: ArmSpec[], orderSeed: number, price: number, group: string): { runs: RunRecordTRC1[]; round: RoundTRC1 } {
  const order = shuffled(specs, orderSeed);
  const busy0 = machineBusySecondsAR5();
  const cpu0 = processCpuSecondsAR5();
  const t0 = process.hrtime.bigint();
  const runs: RunRecordTRC1[] = order.map((a, i) => {
    const r = a.exec();
    return { workload: s.id, stream: s.stream, position: s.position, unseen: s.unseen, L: s.gen.L, arm: a.arm, order: i, priced: (r.ledger.ns.total * price) / 1e9, ledger: r.ledger, correct: r.ledger.valueSha256 === oracle, oracleSha256: oracle };
  });
  const wallSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  const machineBusySeconds = machineBusySecondsAR5() - busy0;
  const processCpuSeconds = processCpuSecondsAR5() - cpu0;
  return { runs, round: { workload: s.id, group, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds } };
}

function warmup(suite: SuiteTRC1, env: EnvTRC1, dir: string) {
  const gens = [
    { family: "subst" as const, L: 6, k: 6 }, { family: "iid" as const, L: 6, k: 12 }, { family: "mutsubst" as const, L: 6, k: 6, mu: 0.02 },
  ].slice(0, WARMUP_WORKLOADS_TRC1);
  const store = new SelfStoreTRC1A(env);
  const t0 = Date.now();
  gens.forEach((g, i) => {
    const tokens = generateTokensTRC1({ ...g, seed: suite.warmupSeed + i });
    runFlatTRC1(tokens); runCellsTRC1(tokens); runRecursiveTRC1(tokens); runCompressedTRC1(tokens, { kind: "tau", tau: 0.5 });
    for (let d = 0; d <= g.L; d += 1) runSelfTRC1A(tokens, { kind: "fixed", depth: d }, { store: store.view(), env, rng: prngTRC1(suite.warmupSeed + 200 + d), journalPath: join(dir, `warmup-${process.pid}.jsonl`), label: `warmup-${i}-${d}` });
    runSelfTRC1A(tokens, 0.5, { store, env, rng: prngTRC1(suite.warmupSeed + 100 + i), journalPath: join(dir, `warmup-${process.pid}.jsonl`), label: `warmup-${i}` });
  });
  rmSync(join(dir, `warmup-${process.pid}.jsonl`), { force: true });
  return { workloads: gens.length, ms: Date.now() - t0, note: "discarded; JIT warm-up on 3241 warm-up seeds" };
}

const startEvidence = (phase: string) => ({ phase, pid: process.pid, ppid: process.ppid, startedAt: new Date().toISOString(), argv: process.argv.slice(2), node: process.version });

async function child(phase: "p1" | "p2a" | "p2b" | "p3", variant: Variant) {
  const start = startEvidence(phase);
  const suite = suiteTRC1(variant);
  const dir = dirOf(variant);
  const preregistrationHash = process.env.TRC1A_PREREG_HASH;
  if (!preregistrationHash) throw new Error("TRC1A_PREREG_HASH missing");
  const out = join(dir, `${phase}-raw.json`);
  if (existsSync(out)) throw new Error(`${out} exists; refusing to overwrite`);
  const journalP1 = variant === "run" ? join(root, TRC1_JOURNAL_P1_PATH) : join(dir, "journal-p1.jsonl");
  const p1RawPath = variant === "run" ? join(root, TRC1_P1_PATH) : join(dir, "p1-raw.json");

  if (phase === "p1") {
    const B = BACKEND_A_TRC1;
    const { env, fingerprint, asserted } = envOfProcessTRC1(B);
    const price = priceTRC1(B);
    if (existsSync(journalP1)) throw new Error(`${journalP1} exists (an interrupted P1 must be moved aside and disclosed)`);
    const wu = warmup(suite, env, dir);
    const runs: RunRecordTRC1[] = [];
    const rounds: RoundTRC1[] = [];
    const oracles = new Map<string, string>();
    const ws = new Map<string, WorkloadTRC1>();
    const keyPasses: { workload: string; ratios: number[]; ns: number; ops: number; priced: number; induced: number[] }[] = [];
    suite.dev.forEach((s, i) => {
      const w = tokensOf(s);
      if (!validateWorkloadTRC1(w).ok) throw new Error(`development workload ${s.id} violates the contract`);
      ws.set(s.id, w);
      const o = oracleOf(w);
      oracles.set(s.id, o);
      // M1: measured key-only pass (charged), then E′@d only at the depths the unchanged tau grid can induce
      const kp = keyPassTRC1A(w.tokens);
      const induced = inducedDepthsTRC1A(kp.ratios, TAU_GRID_TRC1);
      keyPasses.push({ workload: s.id, ratios: kp.ratios, ns: kp.ns, ops: kp.ops, priced: (kp.ns * price) / 1e9, induced });
      const scratch = join(dir, "scratch-p1.jsonl");
      const m = measureWorkload(s, w, o, armSpecs(w, ["A", "B", ...induced.map((d) => `E@${d}`)], null, null, { store: new SelfStoreTRC1A(env), env, verifySeed: suite.verifySeed + 3000 + i, scratch, label: s.id }), suite.orderSeed + 1000 + i, price, "p1-development");
      rmSync(scratch, { force: true });
      runs.push(...m.runs); rounds.push(m.round);
      log(`P1 dev ${s.id}: A ${m.runs.find((r) => r.arm === "A")!.priced.toExponential(3)} B ${m.runs.find((r) => r.arm === "B")!.priced.toExponential(3)} induced depths ${induced.join(",")} foreign ${m.round.foreignCores.toFixed(2)}`);
    });
    const tl = process.hrtime.bigint();
    const sweeps = suite.dev.map((s) => {
      const rs = runs.filter((r) => r.workload === s.id);
      const kp = keyPasses.find((k) => k.workload === s.id)!;
      return { id: s.id, L: s.gen.L, ratios: kp.ratios, measured: Object.fromEntries(kp.induced.map((d) => [d, rs.find((r) => r.arm === `E@${d}`)!.priced])) };
    });
    const tau = learnTauInducedTRC1A(sweeps, TAU_GRID_TRC1);
    const Cof = (arm: string) => { const rs = runs.filter((r) => r.arm === arm); return rs.reduce((x, r) => x + r.priced, 0) / rs.filter((r) => r.correct).length; };
    const C = { A: Cof("A"), B: Cof("B") };
    const baseline = { arm: C.B < C.A ? "B" : "A", C };
    const learnNs = Number(process.hrtime.bigint() - tl);
    log(`P1 learned tau ${tau.tau} (dev depths ${tau.depths.join(",")}); baseline ${baseline.arm} (C_A ${C.A.toExponential(4)}, C_B ${C.B.toExponential(4)})`);
    const store = new SelfStoreTRC1A(env);
    const eRuns: RunRecordTRC1[] = [];
    suite.dev.forEach((s, i) => {
      const w = ws.get(s.id)!;
      const self = () => runSelfTRC1A(w.tokens, tau.tau, { store, env, rng: prngTRC1(suite.verifySeed + 5000 + i), journalPath: journalP1, label: `p1|${s.id}` });
      const m = measureWorkload(s, w, oracles.get(s.id)!, armSpecs(w, ["E"], tau.tau, self, null), suite.orderSeed + 2000 + i, price, "p1-e-retention");
      eRuns.push(...m.runs); rounds.push(m.round);
    });
    const sweepPriced = runs.filter((r) => r.arm.startsWith("E@")).reduce((x, r) => x + r.priced, 0);
    const ePassPriced = eRuns.reduce((x, r) => x + r.priced, 0);
    const keyPassPriced = keyPasses.reduce((x, k) => x + k.priced, 0);
    const learning = { sweepPriced, ePassPriced, learnNs, keyPassPriced, total: keyPassPriced + sweepPriced + ePassPriced + (learnNs * price) / 1e9 };
    const jtext = readFileSync(journalP1, "utf8");
    const raw: P1RawTRC1 & Record<string, unknown> = {
      start, endedAt: new Date().toISOString(), preregistrationHash, env, fingerprint, asserted, warmup: wu, price, runs, eRuns, rounds, tau, baseline, learning, keyPasses,
      journal: { head: store.head, batches: store.seq, records: store.size, sha256: sha256Text(jtext) },
    };
    writeFileSync(out, JSON.stringify(raw));
    log(`P1 done: ${runs.length + eRuns.length} runs, learning ${learning.total.toExponential(4)}, store ${store.size} records`);
    return;
  }

  const B = BACKEND_B_TRC1;
  const { env, fingerprint, asserted } = envOfProcessTRC1(B);
  const price = priceTRC1(B);
  const p1 = readJson<P1RawTRC1 & { preregistrationHash: string }>(p1RawPath);
  if (variant === "run" && !(committedAtHead(TRC1_P1_PATH) && committedAtHead(TRC1_JOURNAL_P1_PATH))) throw new Error("P1 fixture and journal must be committed before P2");
  if (sha256Text(readFileSync(journalP1, "utf8")) !== p1.journal.sha256) throw new Error("the P1 journal differs from the one P1 recorded");
  const order = heldOrderTRC1(suite.held);
  const idx = new Map(order.map((s, i) => [s.id, i]));
  const journal = join(dir, phase === "p3" ? "journal-p3.jsonl" : "journal-p2.jsonl");
  if (phase === "p2a" || phase === "p3") { if (existsSync(journal)) throw new Error(`${journal} exists`); copyFileSync(journalP1, journal); }
  const loaded = SelfStoreTRC1A.load(journal, env);
  if (!loaded.ok) throw new Error(`journal refused: ${loaded.reasons.join("; ")}`);
  const store = loaded.store;
  const load = { ok: loaded.ok, reasons: loaded.reasons, records: loaded.records, batches: loaded.batches, head: loaded.head };
  log(`${phase} loaded journal: ${load.records} records, ${load.batches} batches, head ${load.head.slice(0, 12)}`);
  const tau = p1.tau.tau;
  const mine = order.filter((s) => (phase === "p2a" ? s.position < P2A_POSITIONS_TRC1 : phase === "p2b" ? s.position >= P2A_POSITIONS_TRC1 : true));
  const wu = phase === "p3" ? null : warmup(suite, env, dir);
  const runs: RunRecordTRC1[] = [];
  const rounds: RoundTRC1[] = [];
  for (const s of mine) {
    const i = idx.get(s.id)!;
    const w = tokensOf(s);
    if (!validateWorkloadTRC1(w).ok) throw new Error(`held-out workload ${s.id} violates the contract`);
    const o = phase === "p3" ? "not-recomputed-in-p3" : oracleOf(w);
    const self = () => runSelfTRC1A(w.tokens, tau, { store, env, rng: prngTRC1(suite.verifySeed + i), journalPath: journal, label: s.id });
    const scratch = join(dir, `scratch-${phase}.jsonl`);
    const m = measureWorkload(s, w, o, armSpecs(w, ["A", "B", "C", "D", "E", ...sweepArms(s.gen.L)], tau, self, { store, env, verifySeed: suite.verifySeed + 7000 + i, scratch, label: s.id }), suite.orderSeed + i, price, `held-round-${s.position + 1}`);
    rmSync(scratch, { force: true });
    runs.push(...m.runs); rounds.push(m.round);
    const e = m.runs.find((r) => r.arm === "E")!, bb = m.runs.find((r) => r.arm === p1.baseline.arm)!;
    log(`${phase} ${s.id}: base ${bb.priced.toExponential(3)} E ${e.priced.toExponential(3)} depth ${e.ledger.depth} reuse ${e.ledger.actions.REUSE} transfer ${e.ledger.actions.TRANSFER} correct ${m.runs.every((r) => r.correct) || phase === "p3"} foreign ${m.round.foreignCores.toFixed(2)}`);
  }
  if (phase === "p3") {
    const raw: P3RawTRC1 & Record<string, unknown> = { start, endedAt: new Date().toISOString(), env, fingerprint, asserted, runs: runs.map(deterministicOfTRC1), journalHeadEnd: store.head, load };
    writeFileSync(out, JSON.stringify(raw));
    log(`P3 done: ${runs.length} runs, head ${store.head.slice(0, 12)}`);
    return;
  }
  const probes: ProbeTRC1[] = phase === "p2a" ? contractAndDepthProbesTRC1(suite.probeSeeds) : admissionAndSelfProbesTRC1A(store, env, journal);
  const raw: P2RawTRC1 & Record<string, unknown> = { start, endedAt: new Date().toISOString(), preregistrationHash, env, fingerprint, asserted, warmup: wu, price, runs, rounds, load, journalHeadEnd: store.head, probes };
  writeFileSync(out, JSON.stringify(raw));
  log(`${phase} done: ${runs.length} runs, probes ${probes.filter((p) => p.pass).length}/${probes.length}`);
}

function launch(phase: string, variant: Variant, hash: string, pinB: boolean) {
  const cmd = [...(pinB ? ["taskset", "-c", ENV_B_TASKSET_TRC1] : []), "npx", "--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/trc1a-cost-amendment.ts", `--phase=${phase}`, `--variant=${variant}`];
  log(`launch ${cmd.join(" ")}`);
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd: root, stdio: "inherit", env: { ...process.env, TRC1A_PREREG_HASH: hash } });
  if (r.status !== 0) throw new Error(`${phase} exited ${r.status}`);
  return { command: cmd, exitCode: r.status };
}

function evaluateDir(variant: Variant, seedB: number) {
  const dir = dirOf(variant);
  const p1 = readJson<P1RawTRC1>(variant === "run" ? join(root, TRC1_P1_PATH) : join(dir, "p1-raw.json"));
  return evaluateTRC1(p1, readJson<P2RawTRC1>(join(dir, "p2a-raw.json")), readJson<P2RawTRC1>(join(dir, "p2b-raw.json")), readJson<P3RawTRC1>(join(dir, "p3-raw.json")), seedB);
}
const summary = (e: ReturnType<typeof evaluateTRC1>) => ({ verdict: e.verdict, gates: e.gates, baseline: e.baseline, tau: e.tau.tau, C: Object.fromEntries(Object.entries(e.perArm).map(([k, v]) => [k, v.C])), F: e.F.C, learning: e.learning.total, primary: e.primary, unseen: e.unseen, depth: { ...e.depth, perWorkload: undefined }, noise: e.noise, probes: e.probes, reproduction: { ...e.reproduction, mismatches: e.reproduction.mismatches.slice(0, 5) } });

async function main() {
  const phase = arg("phase");
  const variant = (arg("variant") ?? "run") as Variant;
  if (phase) return child(phase as "p1" | "p2a" | "p2b" | "p3", variant);
  if (flag("smoke")) {
    const dir = dirOf("smoke");
    if (existsSync(dir)) throw new Error(`${dir} exists (move it aside first)`);
    mkdirSync(dir, { recursive: true });
    const s = suiteTRC1("smoke");
    launch("p1", "smoke", "smoke", false); launch("p2a", "smoke", "smoke", true); launch("p2b", "smoke", "smoke", true); launch("p3", "smoke", "smoke", true);
    const e = evaluateDir("smoke", s.bootstrapSeed);
    writeFileSync(join(dir, "evaluation.json"), JSON.stringify(e, null, 1));
    console.log(JSON.stringify(summary(e), null, 1));
    return;
  }
  if (flag("seal")) {
    if (existsSync(join(root, TRC1_PREREG_PATH))) throw new Error("already sealed");
    if (SMOKE_DISCLOSURE_TRC1 === "PENDING") throw new Error("smoke disclosure not written");
    TAKEN_NUMBERS_TRC1_CHECK();
    const core = preregistrationCoreTRC1(root) as Record<string, unknown>;
    const bad = Object.entries(core.importedReadOnly as Record<string, { identicalToBase: boolean }>).filter(([, v]) => !v.identicalToBase);
    if (bad.length) throw new Error(`imported files differ from base: ${bad.map(([k]) => k).join(", ")}`);
    const s = seal({ ...core, smokeDisclosure: SMOKE_DISCLOSURE_TRC1, sealedAt: new Date().toISOString() }, "preregistrationHash");
    writeFileSync(join(root, TRC1_PREREG_PATH), s.text);
    log(`sealed ${s.hash}`);
    return;
  }
  if (flag("drive") || flag("resume")) {
    const pre = loadPrereg();
    if (!committedAtHead(TRC1_PREREG_PATH)) throw new Error("the preregistration must be committed (seal commit) before the drive");
    const sealCommit = git("log", "--diff-filter=A", "--format=%H", "--", TRC1_PREREG_PATH).trim().split("\n").pop()!;
    const dir = dirOf("run");
    if (flag("drive") && existsSync(dir)) throw new Error(`${dir} exists; use --resume`);
    mkdirSync(dir, { recursive: true });
    const s = suiteTRC1("run");
    const launches: Record<string, unknown> = existsSync(join(dir, "launches.json")) ? readJson<Record<string, unknown>>(join(dir, "launches.json")) : {};
    const saveL = () => writeFileSync(join(dir, "launches.json"), JSON.stringify(launches));
    if (!existsSync(join(root, TRC1_P1_PATH))) {
      if (!existsSync(join(dir, "p1-raw.json"))) { launches.p1 = launch("p1", "run", pre.hash, false); saveL(); }
      // P1 writes its journal into the fixture path directly (run variant); wrap and commit.
      const raw = readJson<Record<string, unknown>>(join(dir, "p1-raw.json"));
      writeFileSync(join(root, TRC1_P1_PATH), JSON.stringify({ ...raw, seal_commit: sealCommit, launch: launches.p1 ?? null }));
      git("add", TRC1_P1_PATH, TRC1_JOURNAL_P1_PATH);
      git("commit", "-q", "-m", "TRC-1 Amendment A: P1 (Environment A: development, key passes, induced sweep, learned stopping threshold, dev-selected baseline, E′ retention journal) fixture (seeds 3246)");
      log(`P1 committed ${git("rev-parse", "HEAD").trim()}`);
    }
    const p1Commit = git("log", "--diff-filter=A", "--format=%H", "--", TRC1_P1_PATH).trim().split("\n").pop()!;
    for (const ph of ["p2a", "p2b", "p3"] as const) if (!existsSync(join(dir, `${ph}-raw.json`))) { launches[ph] = launch(ph, "run", pre.hash, true); saveL(); }
    const e = evaluateDir("run", s.bootstrapSeed);
    const fx = { preregistrationHash: pre.hash, seal_commit: sealCommit, p1_commit: p1Commit, launches, p2a: readJson(join(dir, "p2a-raw.json")), p2b: readJson(join(dir, "p2b-raw.json")), p3: readJson(join(dir, "p3-raw.json")), evaluation: e };
    writeFileSync(join(root, TRC1_FIXTURE_PATH), JSON.stringify(fx));
    copyFileSync(join(dir, "journal-p2.jsonl"), join(root, TRC1_JOURNAL_FINAL_PATH));
    git("add", TRC1_FIXTURE_PATH, TRC1_JOURNAL_FINAL_PATH);
    git("commit", "-q", "-m", `TRC-1 Amendment A: P2a + P2b (restart) held-out in Environment B, P3 reproduction, evaluation by TRC-1's evaluateTRC1 (verdict ${e.verdict})`);
    log(`P2 committed ${git("rev-parse", "HEAD").trim()}`);
    console.log(JSON.stringify(summary(e), null, 1));
    return;
  }
  throw new Error("usage: --smoke | --seal | --drive | --resume");
}

main().catch((err: unknown) => { console.error(err); process.exit(1); });
