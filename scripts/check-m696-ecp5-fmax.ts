/**
 * CI-safe check for the M696 ECP5 Fmax search slice: frozen protocol, sealed receipt, freeze-before-seed ordering,
 * equal full-cost wall-time budgets, cost arithmetic, verdict arithmetic and honesty labels. Never runs the toolchain.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M696_ARMS, M696_BUDGET_WALL_S, M696_ORIGINAL_FREEZE_COMMIT, M696_ORIGINAL_PROTOCOL_REL_PATH, M696_PROTOCOL_REL_PATH, M696_PROTOCOL_SHA256, M696_RECEIPT_REL_PATH, M696_REPETITIONS,
} from "../src/lib/ecp5-fmax-search/m696-protocol";

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) console.log(`PASS [${name}]`);
  else {
    failures += 1;
    console.error(`FAIL [${name}]${detail ? `: ${detail}` : ""}`);
  }
}
function tryGit(args: string[]): string | null {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}
function sealOk(doc: Record<string, unknown>): boolean {
  const { receiptSha256, ...body } = doc;
  return typeof receiptSha256 === "string" && sha256Canonical(body) === receiptSha256;
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

const protoPath = path.join(process.cwd(), M696_PROTOCOL_REL_PATH);
check("protocol file exists", existsSync(protoPath));
const proto = existsSync(protoPath) ? (JSON.parse(readFileSync(protoPath, "utf8")) as { frozenBeforeEvaluationSeed?: boolean; protocolSha256?: string }) : {};
check("protocol frozen before evaluation seed", proto.frozenBeforeEvaluationSeed === true);
check("protocol sha256 matches code", proto.protocolSha256 === M696_PROTOCOL_SHA256, `${proto.protocolSha256} vs ${M696_PROTOCOL_SHA256}`);

const recPath = path.join(process.cwd(), M696_RECEIPT_REL_PATH);
check("receipt exists", existsSync(recPath));
if (existsSync(recPath)) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = JSON.parse(readFileSync(recPath, "utf8")) as any;
  check("receipt seal verifies", sealOk(r));
  check("receipt is not a dry run", r.dryRun === false);
  check("protocol sha in receipt matches", r.protocolSha256 === M696_PROTOCOL_SHA256);
  check("seed drawn after freeze commit time", Date.parse(r.seedDrawnAtUtc) > Date.parse(r.freezeCommitTimeUtc) && r.seedDrawnAfterFreezeCommit === true);
  const commitTime = tryGit(["show", "-s", "--format=%cI", r.codeCommit]);
  if (commitTime === null) console.log(`SKIP [freeze commit present in git history] (commit ${r.codeCommit} not in this clone)`);
  else {
    check("freeze commit time matches receipt", Date.parse(commitTime) === Date.parse(r.freezeCommitTimeUtc), `${commitTime} vs ${r.freezeCommitTimeUtc}`);
    check("receipt references the original freeze commit", r.codeCommit === M696_ORIGINAL_FREEZE_COMMIT, r.codeCommit);
    const frozenProto = tryGit(["show", `${M696_ORIGINAL_FREEZE_COMMIT}:${M696_ORIGINAL_PROTOCOL_REL_PATH}`]);
    const frozenDoc = frozenProto === null ? null : (JSON.parse(frozenProto) as { protocolSha256?: string; protocol?: unknown });
    check("protocol committed in freeze commit at original path", frozenDoc !== null && frozenDoc.protocolSha256 === M696_PROTOCOL_SHA256);
    check(
      "relocated protocol sha matches protocol in freeze commit",
      frozenDoc !== null && frozenDoc.protocolSha256 === proto.protocolSha256 && sha256Canonical(frozenDoc.protocol) === sha256Canonical((proto as { protocol?: unknown }).protocol) && sha256Canonical(frozenDoc) === sha256Canonical(proto),
    );
    const frozenRunner = tryGit(["show", `${r.codeCommit}:scripts/run-m696-ecp5-fmax.ts`]);
    check("runner committed in freeze commit", frozenRunner !== null);
  }
  check("evidence label TOOLCHAIN_TIMING_ESTIMATE", r.evidenceLabel === "TOOLCHAIN_TIMING_ESTIMATE");
  check("evidence class SIMULATION_ONLY", r.evidenceClass === "SIMULATION_ONLY");
  check("not labelled CPU_LIVE", r.notCpuLive === true && !JSON.stringify(r.evidenceLabel).includes("CPU_LIVE"));
  check("ECP5 board readiness 0 of 5", r.ecp5BoardReadiness === "0 of 5");
  check("physical board needs real board", r.physicalBoardStatus === "needs real board");
  check("design simulation gate passed", r.designGate?.passed === true);
  check("pinned toolchain", r.tools?.ossCadSuite === "20261118" && String(r.tools?.yosys).includes("583f380c6") && String(r.tools?.nextpnrEcp5).includes("e811ba48"));

  check(`${M696_REPETITIONS} repetitions`, Array.isArray(r.repetitions) && r.repetitions.length === M696_REPETITIONS);
  const trials = r.trials as Array<{ arm: string; rep: number; trial: number; routed: boolean; fmaxMhz: number | null; synthWallS: number; synthCoreS: number; pnrWallS: number; pnrCoreS: number; chargedWallBeforeS: number; chargedWallAfterS: number }>;
  const proxies = r.proxies as Array<{ arm: string; rep: number; synthWallS: number; synthCoreS: number; wallS: number; coreS: number; chargedWallBeforeS: number; chargedWallAfterS: number }>;
  const labels: string[] = [];
  for (const rep of r.repetitions as Array<{ rep: number; arms: Array<{ arm: string; fullTrials: number; bestFmaxMhz: number | null; trialsToBest: number | null; cost: { fullCostWallS: number; fullCostCoreS: number } }>; label: string }>) {
    const best: Record<string, number | null> = {};
    for (const arm of M696_ARMS) {
      const ts = trials.filter((t) => t.rep === rep.rep && t.arm === arm).sort((a, b) => a.trial - b.trial);
      const ps = proxies.filter((p) => p.rep === rep.rep && p.arm === arm);
      check(`rep ${rep.rep} ${arm} ran at least one full trial`, ts.length >= 1, String(ts.length));
      const steps = [...ts, ...ps].sort((a, b) => a.chargedWallBeforeS - b.chargedWallBeforeS);
      check(`rep ${rep.rep} ${arm} every step started below the ${M696_BUDGET_WALL_S} s wall budget`, steps.every((x) => x.chargedWallBeforeS < M696_BUDGET_WALL_S));
      const lastAfter = steps.length ? Math.max(...steps.map((x) => x.chargedWallAfterS)) : 0;
      check(`rep ${rep.rep} ${arm} reached the wall budget (or exhausted its candidates)`, lastAfter >= M696_BUDGET_WALL_S || arm === "RANDOM", `last=${lastAfter}`);
      const routed = ts.filter((t) => t.routed && typeof t.fmaxMhz === "number");
      const b = routed.length ? Math.max(...routed.map((t) => t.fmaxMhz!)) : null;
      const ttb = b === null ? null : routed.find((t) => t.fmaxMhz === b)!.trial;
      const s = rep.arms.find((a) => a.arm === arm)!;
      check(`rep ${rep.rep} ${arm} best Fmax arithmetic`, s.bestFmaxMhz === b, `${s.bestFmaxMhz} vs ${b}`);
      check(`rep ${rep.rep} ${arm} trials-to-best arithmetic`, s.trialsToBest === ttb, `${s.trialsToBest} vs ${ttb}`);
      const wall = ts.reduce((x, t) => x + t.synthWallS + t.pnrWallS, 0) + ps.reduce((x, p) => x + p.synthWallS + p.wallS, 0);
      const core = ts.reduce((x, t) => x + t.synthCoreS + t.pnrCoreS, 0) + ps.reduce((x, p) => x + p.synthCoreS + p.coreS, 0);
      check(`rep ${rep.rep} ${arm} full-cost wall arithmetic`, near(s.cost.fullCostWallS, wall), `${s.cost.fullCostWallS} vs ${wall}`);
      check(`rep ${rep.rep} ${arm} full-cost core arithmetic`, near(s.cost.fullCostCoreS, core), `${s.cost.fullCostCoreS} vs ${core}`);
      best[arm] = b;
    }
    check(`rep ${rep.rep} proxies only in SHIYAN`, proxies.filter((p) => p.rep === rep.rep && p.arm !== "SHIYAN").length === 0);
    const sh = best.SHIYAN;
    const free = Math.max(best.RANDOM ?? -Infinity, best.OPTUNA ?? -Infinity);
    const label = sh === null ? "FREE_HIGHER" : sh > free ? "SHIYAN_HIGHER" : sh === free ? "TIE" : "FREE_HIGHER";
    check(`rep ${rep.rep} label arithmetic`, rep.label === label, `${rep.label} vs ${label}`);
    labels.push(label);
  }
  const higher = labels.filter((l) => l === "SHIYAN_HIGHER").length;
  const freeHigher = labels.filter((l) => l === "FREE_HIGHER").length;
  const overall = higher === M696_REPETITIONS ? "SHIYAN_FMAX_WIN" : freeHigher > M696_REPETITIONS / 2 ? "FREE_TOOLS_HIGHER" : "INCONCLUSIVE";
  check("overall verdict arithmetic", r.verdict?.overall === overall, `${r.verdict?.overall} vs ${overall}`);
}

if (failures > 0) {
  console.error(`M696 check: ${failures} failure(s)`);
  process.exit(1);
}
console.log("M696 check: all passed");
