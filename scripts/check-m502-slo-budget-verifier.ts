/**
 * M502 verification gate: Deterministic Evaluation Latency, Memory & Reproducibility SLO Budget Verifier.
 *
 * Reproduce:
 *   npx tsx scripts/check-m502-slo-budget-verifier.ts
 */
import {
  buildM502SloBudgetManifest,
  M502_CONTRACT,
  verifyM502SloBudgetManifest,
} from "../src/lib/production-launch/m502-slo-budget-verifier";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const m = await buildM502SloBudgetManifest();
  assert(m.contract === M502_CONTRACT, "unexpected contract");
  assert(m.evaluatorCount === 3, "expected 3 evaluators");
  assert(m.evaluators.map((e) => e.evaluatorId).join(",") === "M434,M474,M478", "unexpected evaluator set");
  for (const e of m.evaluators) {
    assert(e.deterministicReplayMatch, e.evaluatorId + " double-run replay must be byte-identical");
    assert(e.sealedDigestMatch, e.evaluatorId + " sealed digest mismatch");
    assert(e.canonicalReplayMatch, e.evaluatorId + " canonical replay mismatch");
  }
  assert(m.deterministicReplayMatch === true, "deterministicReplayMatch must be true");
  assert(m.sloVerdict === "SLO_BUDGETS_MET", "SLO budgets must be met: " + m.sloVerdict);

  const v = await verifyM502SloBudgetManifest(m);
  assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));

  const m2 = await buildM502SloBudgetManifest();
  assert(m2.m502SloBudgetManifestSha256 === m.m502SloBudgetManifestSha256, "manifest digest not reproducible");

  const tampered = {
    ...m,
    evaluators: m.evaluators.map((e, i) => (i === 0 ? { ...e, sealedDigestRun2Sha256: "0".repeat(64) } : e)),
  };
  assert(!(await verifyM502SloBudgetManifest(tampered)).accepted, "tampered replay digest must be rejected");

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m.milestone,
        manifestSha256: m.m502SloBudgetManifestSha256,
        m501ContinuityRootSha256: m.m501ContinuityRootSha256,
        deterministicReplayMatch: m.deterministicReplayMatch,
        sloVerdict: m.sloVerdict,
        evaluators: m.evaluators.map((e) => ({
          id: e.evaluatorId,
          deterministicReplayMatch: e.deterministicReplayMatch,
          sealedDigestSha256: e.sealedDigestRun1Sha256,
          maxLatencyMs: e.observed.maxLatencyMs,
          heapDeltaBytes: e.observed.heapDeltaBytes,
          sloStatus: e.sloStatus,
        })),
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
