/**
 * M689 independent verifier process.
 * Does not trust engine-reported scores. Rechecks answers and recomputes full cost.
 * A separate process on the same machine is not an outside party.
 *
 * Usage:
 *   npx tsx scripts/m689-independent-verifier.ts --request request.json --out verdict.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  bootstrapMedianCi,
  median,
  planCoreReservation,
  runPairedCommandComparison,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, CostBreakdown, PlaneWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { withTotal } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { llmCommand, matrixCommand, materializeCandidateForVerify } from "./m689-verify-helpers";

interface VerifyRequest {
  readonly workload: PlaneWorkload;
  readonly candidate: CandidateSpec;
  readonly baseline: CandidateSpec;
  readonly searchCostMs: number;
  readonly lookupMs: number;
  readonly compileMs: number;
  readonly modelOrSimulatorMs: number;
  readonly failedAttemptMs: number;
  readonly discardedAttemptMs: number;
  readonly noiseFloorPct: number;
  readonly pairs: number;
  readonly seed: number;
  readonly workDir: string;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const reqPath = args[args.indexOf("--request") + 1];
  const outPath = args[args.indexOf("--out") + 1];
  if (!reqPath || !outPath) {
    console.error("usage: --request request.json --out verdict.json");
    process.exit(2);
  }
  const req = JSON.parse(readFileSync(reqPath, "utf8")) as VerifyRequest;
  const candidate = materializeCandidateForVerify(req.workload, req.candidate);
  const baseline = materializeCandidateForVerify(req.workload, req.baseline);
  const candOut = path.join(req.workDir, "verify-cand.out");
  const baseOut = path.join(req.workDir, "verify-base.out");

  const specFor = (workload: PlaneWorkload, cand: CandidateSpec, outFile: string, id: string) => {
    if (workload.family === "small_matrix_kernel") {
      const cmd = matrixCommand(workload, cand, outFile);
      return {
        id,
        command: cmd.command,
        args: cmd.args,
        allocatedCores: 1,
        cacheState: "NEW_INPUT" as const,
        lifecyclePhase: "STEADY_STATE" as const,
        timeoutMs: 30000,
        outputChecker: { type: "stdout_contains" as const, substrings: ["CHECKSUM"] },
      };
    }
    const cmd = llmCommand(workload, cand, outFile);
    return {
      id,
      command: cmd.command,
      args: cmd.args,
      allocatedCores: 2,
      cacheState: "NEW_INPUT" as const,
      lifecyclePhase: "STEADY_STATE" as const,
      timeoutMs: 120000,
      outputChecker: { type: "exit_zero" as const },
    };
  };

  const t0 = Date.now();
  const comparison = await runPairedCommandComparison(
    specFor(req.workload, baseline, baseOut, "baseline"),
    specFor(req.workload, candidate, candOut, "candidate"),
    {
      comparisonId: `m689-${candidate.candidateId}`,
      pairs: req.pairs,
      seed: req.seed,
      noiseFloorPct: req.noiseFloorPct,
      corePlan: planCoreReservation(),
      waitForQuiet: true,
      searchOverheadCoreMs: req.searchCostMs,
    },
  );
  const verificationMs = Date.now() - t0;

  let answerCheckPassed = comparison.allOutputChecksPassed;
  if (req.workload.family === "small_matrix_kernel") {
    const { spawnSync } = await import("node:child_process");
    const oracle = spawnSync(
      "python3",
      [
        "hw/m686-intelligence-plane/oracle.py",
        "--family", req.workload.kernelFamily,
        "--m", String(req.workload.m),
        "--n", String(req.workload.n),
        "--k", String(req.workload.k),
        "--batch", String(req.workload.batchCount),
        "--seed", String(req.workload.inputSeed),
        "--out", candOut,
      ],
      { encoding: "utf8" },
    );
    answerCheckPassed = answerCheckPassed && oracle.status === 0;
  } else {
    const { existsSync, readFileSync: readOut } = await import("node:fs");
    if (!existsSync(candOut)) answerCheckPassed = false;
    else {
      try {
        const parsed = JSON.parse(readOut(candOut, "utf8")) as { combined?: string; stdout?: string };
        const raw = `${parsed.stdout ?? ""}`;
        const reply = raw.includes(req.workload.prompt) ? raw.slice(raw.indexOf(req.workload.prompt) + req.workload.prompt.length) : raw;
        const text = reply.toLowerCase();
        answerCheckPassed = req.workload.requiredSubstrings.every((s) => text.includes(s.toLowerCase()));
      } catch {
        answerCheckPassed = false;
      }
    }
  }

  const cost: CostBreakdown = withTotal({
    searchMs: req.searchCostMs,
    compileMs: req.compileMs,
    modelOrSimulatorMs: req.modelOrSimulatorMs,
    lookupMs: req.lookupMs,
    verificationMs,
    failedAttemptMs: req.failedAttemptMs,
    discardedAttemptMs: req.discardedAttemptMs,
    executionMs: comparison.fullCost.totalFullCostCoreMs,
  });

  const body = {
    processPid: process.pid,
    independentProcess: true,
    outsideParty: false,
    disclosure: "A separate verifier process on this same machine is not an outside party.",
    candidateId: candidate.candidateId,
    baselineId: baseline.candidateId,
    comparison,
    answerCheckPassed,
    cost,
    medianCandidateWallMs: median(comparison.attempts.filter((a) => !a.excluded).map((a) => a.trialB.wallMs)),
    medianBaselineWallMs: median(comparison.attempts.filter((a) => !a.excluded).map((a) => a.trialA.wallMs)),
    bootstrap: comparison.latencyBootstrap,
    verdict: comparison.verdict,
  };
  const sealed = { ...body, verdictSha256: sha256Canonical(body) };
  writeFileSync(outPath, JSON.stringify(sealed, null, 2));
  void bootstrapMedianCi;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
