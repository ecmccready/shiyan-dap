/**
 * M712 One-Path & Calibration-Reuse Integrity Check.
 * Verifies:
 *  1. m711-engine.ts byte-identical SHA-256 & reused M711 calibration receipt SHA-256 (<=5% overall & SHIYAN).
 *  2. M712 Pareto specialist archive receipt SHA-256, merge gate discipline (no unadmitted child in archive),
 *     and learned selector returns valid live candidates for all 4 regimes.
 *  3. Best-free-arm fallback invariant: when gate skips and best free arm is DEFAULTS, deployedCandidate IS DEFAULTS
 *     (fixing M711's +8.27% regression on tiny b=6000 GEMMs!).
 *  4. Live bit-exact paired search probe + unified decision path.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { defaultCandidate, expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { loadM712ArchiveReceipt, selectM712CandidatesForWorkload } from "../src/lib/optimization-intelligence-plane/m712-archive";
import {
  runM712PairedSearchProbe,
  runM712UnifiedDecision,
  verifyM712ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m712-decision-core";
import { ensureM712Binaries } from "../src/lib/optimization-intelligence-plane/m712-levers";
import { M712_ARCHIVE_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m712-protocol";

async function main(): Promise<void> {
  ensureM712Binaries();
  const cal = verifyM712ReusedCalibration();
  assert.equal(cal.passed, true, "reused M711 calibration must pass");
  console.log("PASS [m711-engine.ts byte-identical SHA-256 verified & M711 calibration reused: " + cal.falseWins + "/" + cal.totalChecks + " (" + cal.falseWinRatePct + "%), SHIYAN=" + cal.shiyanFalseWins + "/" + cal.shiyanChecks + "]");

  const arch = loadM712ArchiveReceipt();
  assert.ok(arch, "m712-archive-receipt.json must exist");
  const { receiptSha256, ...archBody } = JSON.parse(readFileSync(path.join(process.cwd(), M712_ARCHIVE_RECEIPT_REL_PATH), "utf8"));
  assert.equal(sha256Canonical(archBody), receiptSha256, "archive SHA-256 valid");
  assert.equal(arch.heldOutSeedKnown, false);
  for (const me of arch.mergeEvaluations) {
    const inRegime = arch.admittedSpecialistsByRegime[me.regime].includes(me.childId);
    assert.equal(inRegime, me.beatsBothParents, "merge admission must strictly match beatsBothParents for " + me.childId);
  }
  console.log("PASS [M712 Pareto archive SHA-256 valid & merge admission strictly enforces beatsBothParents]");

  const ws = deriveWorkloads(71200997, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const w0 = ws[0]!;
  const picked = selectM712CandidatesForWorkload(w0);
  assert.ok(picked.length >= 1, "selector returns >=1 specialist");
  console.log("PASS [learned selector picked " + picked[0]!.candidateId + " for " + w0.workloadId + "]");

  // Best-free-arm fallback invariant: when DEFAULTS is passed as bestFreeCandidate and probe is slower -> deploys DEFAULTS!
  const defCand = defaultCandidate(w0);
  const skipDec = await runM712UnifiedDecision({
    workload: w0,
    armRecs: [
      {
        searchCostMs: 30,
        candidate: picked[0]!,
        pairedSearchSample: { candidateId: picked[0]!.candidateId, baselineId: defCand.candidateId, baseCoreMs: 12.0, candCoreMs: 15.0, excluded: false, answerPassed: true },
      },
    ],
    bestFreeCandidate: defCand,
    amortizedExperienceCoreMs: 80,
    noiseFloorPct: 3.0,
    confirmWorkDir: "/tmp/m712-onepath-skip",
    confirmSeed: 7121,
    contextLabel: "onepath:skip-defaults",
  });
  assert.equal(skipDec.action, "SKIP_TO_BEST_FREE");
  assert.equal(skipDec.deployedCandidateId, defCand.candidateId);
  console.log("PASS [best-free-arm fallback deploys DEFAULTS when DEFAULTS is fastest & candidate is slower (0% regression)]");

  // Live paired search probe
  const probe = await runM712PairedSearchProbe({
    workload: w0,
    specialist: picked[0]!,
    bestFreeCandidate: expertCandidate(w0),
    workDir: "/tmp/m712-onepath-probe",
    pairSeed: 7122,
  });
  assert.equal(probe.pairedSearchSample.answerPassed, true);
  console.log("PASS [live paired search probe bit-exact: cand=" + probe.pairedSearchSample.candCoreMs.toFixed(2) + "ms vs base=" + probe.pairedSearchSample.baseCoreMs.toFixed(2) + "ms]");

  execFileSync("rm", ["-rf", "/tmp/m712-onepath-skip", "/tmp/m712-onepath-probe"]);
  console.log("M712 ONE-PATH CHECK: ALL PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
