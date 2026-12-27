/**
 * M504 verification gate: Horizontal Telemetry & Governance Readiness Manifest.
 *
 * Reproduce:
 *   npx tsx scripts/check-m504-governance-manifest.ts
 */
import {
  buildM504GovernanceManifest,
  M504_CONTRACT,
  verifyM504GovernanceManifest,
  verifyM504GovernanceStructure,
} from "../src/lib/production-launch/m504-governance-manifest";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const m = await buildM504GovernanceManifest();
  assert(m.contract === M504_CONTRACT, "unexpected contract");
  assert(m.controlCount === 6, "expected 6 governance controls");
  assert(m.satisfiedControlCount === 6, "all governance controls must be satisfied");
  assert(m.governancePosture === "GOVERNANCE_POSTURE_READY_EVIDENCE_ONLY", "governance posture");
  assert(m.boundaries.liveExecutionSubstrate === "CPU_LIVE", "CPU_LIVE boundary");
  assert(m.boundaries.modelMode === "SIMULATION_ONLY", "SIMULATION_ONLY boundary");
  assert(m.boundaries.billingWritesEnabled === false, "zero billing writes");
  assert(m.horizontalScope.newVerticalsIntroduced === false, "no new verticals");

  assert(verifyM504GovernanceStructure(m).accepted, "structural verification failed");
  const v = await verifyM504GovernanceManifest(m);
  assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));

  const probes: readonly Readonly<{ probeId: string; candidate: unknown }>[] = [
    { probeId: "TAMPER_CPU_GATE_OVERRIDE", candidate: { ...m, boundaries: { ...m.boundaries, canOverrideCpuGate: true } } },
    { probeId: "TAMPER_BILLING_WRITES", candidate: { ...m, boundaries: { ...m.boundaries, billingWritesEnabled: true } } },
    { probeId: "OVERCLAIM_CUSTOMER_SAVINGS", candidate: { ...m, boundaries: { ...m.boundaries, customerSavingsStatus: "MEASURED" } } },
    { probeId: "OVERCLAIM_ACQUISITION_GATE", candidate: { ...m, boundaries: { ...m.boundaries, acquisitionGate: "UNLOCKED" } } },
    { probeId: "TAMPER_MODEL_MODE", candidate: { ...m, boundaries: { ...m.boundaries, modelMode: "LIVE" } } },
    { probeId: "TAMPER_CONTINUITY_ROOT", candidate: { ...m, sources: { ...m.sources, m501ContinuityRootSha256: "0".repeat(64) } } },
    { probeId: "TAMPER_CONTROL_STATUS", candidate: { ...m, controls: m.controls.map((c, i) => (i === 0 ? { ...c, status: "NOT_SATISFIED" } : c)) } },
    { probeId: "TAMPER_SEAL", candidate: { ...m, governanceSealSha256: "f".repeat(64) } },
    { probeId: "TAMPER_POSTURE", candidate: { ...m, governancePosture: "GOVERNANCE_POSTURE_NOT_READY" } },
    { probeId: "MALFORMED", candidate: null },
  ];
  const results = probes.map((p) => ({ probeId: p.probeId, rejected: !verifyM504GovernanceStructure(p.candidate).accepted }));
  const rejected = results.filter((r) => r.rejected).length;
  assert(rejected === probes.length, "all tamper probes must be rejected: " + JSON.stringify(results));

  const m2 = await buildM504GovernanceManifest();
  assert(m2.m504GovernanceManifestSha256 === m.m504GovernanceManifestSha256, "manifest digest not deterministic");

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m.milestone,
        manifestSha256: m.m504GovernanceManifestSha256,
        governanceSealSha256: m.governanceSealSha256,
        governancePosture: m.governancePosture,
        controls: m.controls.map((c) => ({ id: c.controlId, status: c.status, evidence: c.evidence })),
        sources: m.sources,
        tamperProbesRejected: rejected + "/" + probes.length,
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
