/**
 * M201 - Verification Gate for Unified Recursive self() Commercial Core
 * & Cross-Workbench Synthesis (aethel.recursive-self-core/1).
 *
 * Assertions S1..S8:
 *   S1: Compute/Silicon vertical separation enforced; non-Compute verticals rejected fail-closed.
 *   S2: Multi-generation (2+) live CPU_LIVE self(state) -> nextState synthesis with real
 *       Verified useful outcomes / Total compute cost, M188 coordination, M195 dossier anchor,
 *       and bit-exact M172 parity.
 *   S3: Recursive lineage & hash-chain integrity (gen[1].prevSelfStateDigest === gen[0].selfStateDigest)
 *       and measured CPU_LIVE prior ranking carried forward into generation 2.
 *   S4: Full 7-stage Shiyan commercial pipeline trace returning cleanly to WORKSPACE_A_ACTIVE_LOOP
 *       in every generation.
 *   S5: Optional M194 Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true only in
 *       PROOF_EVIDENCE and ACCEPTANCE_REVIEW, plus clean CPU-only mode.
 *   S6: Fail-closed human commitment & acquisition gate invariants (outboundExecuted: false,
 *       humanApprovalExecuted: false, Acquisition gate LOCKED (0 of 5)).
 *   S7: SHA-256 + HMAC-SHA256 snapshot signing, deterministic Markdown render, and 1-byte tamper
 *       detection fail-closed.
 *   S8: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 403, 400, 200 + GET manifest)
 *       and honest boundary invariants.
 */
import { AgentIdentityRegistry } from "../src/lib/agent-orchestrator-api";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  PILOT_PIPELINE_STAGES,
  RECURSIVE_SELF_CORE_CONTRACT,
  RECURSIVE_SELF_STATE_GENESIS,
  RecursiveSelfCoreError,
  RecursiveSelfCoreService,
  createRecursiveSelfCoreRuntime,
  renderRecursiveSelfMarkdown,
  type RecursiveSelfSnapshot,
} from "../src/lib/recursive-self-core";

interface AssertionOutcome {
  readonly id: string;
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: AssertionOutcome[] = [];

function record(id: string, name: string, condition: boolean, detail: string): void {
  results.push({ id, name, passed: condition, detail });
  const tag = condition ? "PASS" : "FAIL";
  console.log("[" + tag + "] " + id + " " + name + " — " + detail);
}

function flipOneChar(hex: string): string {
  const first = hex[0];
  const flipped = first === "a" ? "b" : "a";
  return flipped + hex.slice(1);
}

async function main(): Promise<void> {
  const secret = "m201-test-signing-secret-0123456789abcdef";
  const tenantId = "tenant-m201-compute-silicon";
  const organizationHandle = "shiyan-compute-pilot-org";
  const service = new RecursiveSelfCoreService();

  // S1: Compute/Silicon vertical separation enforced; non-Compute verticals rejected fail-closed.
  {
    const nonComputeVerticals = ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE", "MEDICARE_INTELLIGENCE", "UNKNOWN_VERTICAL"];
    let rejectedCount = 0;
    for (const vertical of nonComputeVerticals) {
      try {
        await service.runRecursiveGenerations({
          tenantId,
          organizationHandle,
          vertical,
          generations: 1,
          signingSecret: secret,
        });
      } catch (err) {
        if (err instanceof RecursiveSelfCoreError && err.code === "VERTICAL_SEPARATION_VIOLATION" && err.httpStatus === 400) {
          rejectedCount += 1;
        }
      }
    }
    record(
      "S1",
      "Vertical separation fail-closed",
      rejectedCount === nonComputeVerticals.length,
      "rejected " + String(rejectedCount) + "/" + String(nonComputeVerticals.length) + " non-Compute verticals with 400 VERTICAL_SEPARATION_VIOLATION"
    );
  }

  // Primary multi-generation live CPU_LIVE run (with M194 VS annex + M195 dossier anchor)
  const primaryRun = await service.runRecursiveGenerations({
    tenantId,
    organizationHandle,
    vertical: "COMPUTE_SILICON",
    workloadFamilies: ["int-matmul", "int-sort", "modp-convolution"],
    generations: 2,
    repeats: 1,
    seed: 2026,
    includeVirtualSiliconAnnex: true,
    includeDossierAnchor: true,
    signingSecret: secret,
  });
  const snap = primaryRun.snapshot;

  // S2: Multi-generation (2+) live CPU_LIVE self(state) -> nextState synthesis
  {
    const g0 = snap.generations[0];
    const g1 = snap.generations[1];
    const ok =
      snap.generations.length === 2 &&
      snap.aggregate.substrate === "CPU_LIVE" &&
      snap.aggregate.metricName === CORE_VALUE_METRIC &&
      snap.aggregate.allGenerationsBitExact === true &&
      snap.aggregate.totalVerifiedOutcomes > 0 &&
      snap.aggregate.totalComputeCostCpuMs > 0 &&
      snap.aggregate.cumulativeOutcomesPerSec > 0 &&
      g0.interWorkbench.milestone === "M188" &&
      g0.interWorkbench.loopsVerifiedBitExact === g0.interWorkbench.loopsExecuted &&
      g1.interWorkbench.loopsVerifiedBitExact === g1.interWorkbench.loopsExecuted &&
      snap.dossierAnchor.included === true &&
      typeof snap.dossierAnchor.dossierSha256 === "string" &&
      snap.dossierAnchor.dossierSha256.length === 64;

    record(
      "S2",
      "Multi-generation live CPU_LIVE self() synthesis",
      ok,
      "gen1=" +
        String(g0.generationBaselineOutcomesPerSec) +
        "->" +
        String(g0.generationOptimizedOutcomesPerSec) +
        " outcomes/s (" +
        String(g0.generationEfficiencyRatio) +
        "x), gen2=" +
        String(g1.generationBaselineOutcomesPerSec) +
        "->" +
        String(g1.generationOptimizedOutcomesPerSec) +
        " outcomes/s (" +
        String(g1.generationEfficiencyRatio) +
        "x), cumulative=" +
        String(snap.aggregate.cumulativeOutcomesPerSec) +
        " outcomes/s, M195=" +
        String(snap.dossierAnchor.dossierSha256?.slice(0, 12))
    );
  }

  // S3: Recursive lineage & hash-chain integrity + prior carryover into generation 2
  {
    const g0 = snap.generations[0];
    const g1 = snap.generations[1];
    const expectedGen2Order = g0.updatedWorkspaceAPriors.map((p) => p.familyId).join(">");
    const actualGen2Order = g1.priorOrderApplied.join(">");
    const priorSourceValid =
      g0.updatedWorkspaceAPriors.every((p) => p.source === "MEASURED_CPU_LIVE_FEEDBACK") &&
      g1.updatedWorkspaceAPriors.every((p) => p.source === "MEASURED_CPU_LIVE_FEEDBACK");

    // Also verify broken-lineage detection
    const brokenLineage = service.verifyGenerationLineage([
      g0,
      { ...g1, prevSelfStateDigest: flipOneChar(g1.prevSelfStateDigest) },
    ]);

    const ok =
      snap.lineageVerified === true &&
      g0.prevSelfStateDigest === RECURSIVE_SELF_STATE_GENESIS &&
      g1.prevSelfStateDigest === g0.selfStateDigest &&
      snap.finalState.selfStateDigest === g1.selfStateDigest &&
      expectedGen2Order === actualGen2Order &&
      priorSourceValid &&
      brokenLineage === false;

    record(
      "S3",
      "Recursive lineage & prior carryover",
      ok,
      "gen0->gen1 hash-chain verified (" +
        g0.selfStateDigest.slice(0, 12) +
        " -> " +
        g1.selfStateDigest.slice(0, 12) +
        "), gen2 prior order=" +
        actualGen2Order +
        ", brokenLineageRejected=" +
        String(!brokenLineage)
    );
  }

  // S4: Full 7-stage Shiyan commercial pipeline trace returning to WORKSPACE_A_ACTIVE_LOOP in every generation
  {
    const expectedStages = PILOT_PIPELINE_STAGES.join(">");
    const allSevenStages = snap.generations.every(
      (g) =>
        g.pipelineTrace.map((t) => t.stage).join(">") === expectedStages &&
        g.returnedToWorkspaceALoop === true &&
        g.stateAfterGeneration.activeStage === "WORKSPACE_A_ACTIVE_LOOP"
    );
    record(
      "S4",
      "7-stage commercial pipeline trace",
      allSevenStages && snap.allGenerationsReturnedToWorkspaceA === true,
      "all " + String(snap.generations.length) + " generations traversed all 7 stages and returned to WORKSPACE_A_ACTIVE_LOOP"
    );
  }

  // S5: Optional M194 Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true + clean CPU-only mode
  {
    const vsOnlyAllowedStages = snap.generations.every((g) => {
      if (
        !g.virtualSiliconAnnex.included ||
        g.virtualSiliconAnnex.substrate !== "SIMULATION_ONLY" ||
        g.virtualSiliconAnnex.evidenceOnly !== true ||
        g.virtualSiliconAnnex.gatesCpuLiveExecution !== false ||
        g.virtualSiliconAnnex.gatesAcceptanceDecision !== false ||
        g.virtualSiliconAnnex.substitutesForCpuLiveProof !== false ||
        g.virtualSiliconAnnex.annex === null
      ) {
        return false;
      }
      return g.pipelineTrace.every((row) => {
        const isAllowed = row.stage === "PROOF_EVIDENCE" || row.stage === "ACCEPTANCE_REVIEW";
        return isAllowed ? row.virtualSiliconAnnexAttached === true : row.virtualSiliconAnnexAttached === false;
      });
    });

    const cpuOnlyRun = await service.runRecursiveGenerations({
      tenantId,
      organizationHandle,
      vertical: "COMPUTE_SILICON",
      workloadFamilies: ["int-matmul", "int-sort"],
      generations: 1,
      repeats: 1,
      seed: 2027,
      includeVirtualSiliconAnnex: false,
      includeDossierAnchor: false,
      signingSecret: secret,
    });
    const cpuOnlyClean =
      cpuOnlyRun.snapshot.generations[0].virtualSiliconAnnex.included === false &&
      cpuOnlyRun.snapshot.generations[0].virtualSiliconAnnex.annex === null &&
      cpuOnlyRun.snapshot.generations[0].pipelineTrace.every((r) => r.virtualSiliconAnnexAttached === false) &&
      cpuOnlyRun.snapshot.aggregate.allGenerationsBitExact === true;

    record(
      "S5",
      "Virtual Silicon SIMULATION_ONLY boundary + CPU-only mode",
      vsOnlyAllowedStages && cpuOnlyClean,
      "VS annex strictly SIMULATION_ONLY + evidenceOnly in PROOF_EVIDENCE/ACCEPTANCE_REVIEW; CPU-only mode clean (" +
        String(cpuOnlyRun.snapshot.aggregate.cumulativeOutcomesPerSec) +
        " outcomes/s)"
    );
  }

  // S6: Fail-closed human commitment & acquisition gate invariants
  {
    const gov = snap.governance;
    const ok =
      gov.outboundExecuted === false &&
      gov.humanApprovalExecuted === false &&
      gov.externalCommsSent === 0 &&
      gov.invoicesIssued === 0 &&
      gov.billingWrites === 0 &&
      gov.stripeCalls === 0 &&
      gov.acquisitionGate.gateState === "LOCKED" &&
      gov.acquisitionGate.verifiedExternalCustomerProofs === 0 &&
      gov.acquisitionGate.requiredExternalCustomerProofs === 5 &&
      gov.acquisitionGate.note === ACQUISITION_GATE_NOTE &&
      snap.workbenchNetworkScope.activeFirstVertical === "COMPUTE_SILICON" &&
      snap.workbenchNetworkScope.coreTrio.length === 3 &&
      snap.workbenchNetworkScope.additionalVerticals.some((v) => v.verticalId === "MEDICARE_INTELLIGENCE" && !v.executionAllowedInSelfLoop) &&
      snap.workbenchNetworkScope.partnerWorkbenchOnboarding.milestone === "M189" &&
      snap.workbenchNetworkScope.multiscaleHardwareTrajectory.milestone === "M194" &&
      snap.workbenchNetworkScope.multiscaleHardwareTrajectory.substrate === "SIMULATION_ONLY" &&
      snap.workbenchNetworkScope.multiscaleHardwareTrajectory.evidenceOnly === true &&
      snap.workbenchNetworkScope.multiscaleHardwareTrajectory.physicalChip === "NOT_ESTABLISHED";

    record(
      "S6",
      "Fail-closed commitment & acquisition gate invariants",
      ok,
      "outboundExecuted=false, humanApprovalExecuted=false, externalComms=0, billingWrites=0, " + gov.acquisitionGate.note
    );
  }

  // S7: SHA-256 + HMAC-SHA256 snapshot signing, deterministic Markdown render, and 1-byte tamper fail-closed
  {
    const validCheck = service.verifySnapshot(snap, secret);
    const md1 = renderRecursiveSelfMarkdown(snap);
    const md2 = renderRecursiveSelfMarkdown(snap);
    const deterministicMd = md1 === md2 && md1 === primaryRun.markdown && md1.includes(snap.snapshotSha256);

    const tamperedPayload: RecursiveSelfSnapshot = {
      ...snap,
      synthesisId: snap.synthesisId.slice(0, -1) + (snap.synthesisId.endsWith("0") ? "1" : "0"),
    };
    const tamperPayloadCheck = service.verifySnapshot(tamperedPayload, secret);

    const tamperedSig: RecursiveSelfSnapshot = {
      ...snap,
      signature: flipOneChar(snap.signature),
    };
    const tamperSigCheck = service.verifySnapshot(tamperedSig, secret);

    const ok =
      validCheck.valid === true &&
      validCheck.code === "VERIFIED" &&
      deterministicMd &&
      tamperPayloadCheck.valid === false &&
      tamperPayloadCheck.code === "SNAPSHOT_TAMPER_DETECTED" &&
      tamperSigCheck.valid === false &&
      tamperSigCheck.code === "INVALID_SNAPSHOT_SIGNATURE";

    record(
      "S7",
      "Snapshot signing, deterministic Markdown & 1-byte tamper fail-closed",
      ok,
      "sha256=" +
        snap.snapshotSha256.slice(0, 16) +
        ", payloadTamper=" +
        tamperPayloadCheck.code +
        ", sigTamper=" +
        tamperSigCheck.code
    );
  }

  // S8: HTTP route fail-closed checks (503, 401, 403, 400, 200 + GET manifest) & honest boundaries
  {
    // 1. Unconfigured runtime -> 503 AUTH_NOT_CONFIGURED on POST, 200 manifest on GET
    const unconfiguredRuntime = createRecursiveSelfCoreRuntime({ signingSecret: null });
    const getRes = await unconfiguredRuntime.handleGet();
    const getJson = (await getRes.json()) as Record<string, unknown>;
    const post503Res = await unconfiguredRuntime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/self-loop", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationHandle }),
      })
    );
    const post503Json = (await post503Res.json()) as { error?: { code?: string } };

    // 2. Configured runtime -> 401 missing auth, 403 cross-tenant, 400 non-Compute vertical, 200 valid
    const runtime = createRecursiveSelfCoreRuntime({ signingSecret: secret });
    const registry = new AgentIdentityRegistry({ signingSecret: secret });
    const issued = registry.issueToken({
      agentId: "agent-m201-operator",
      tenantId,
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
      ttlSeconds: 300,
    });

    const post401Res = await runtime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/self-loop", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationHandle }),
      })
    );

    const post403Res = await runtime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/self-loop", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + issued.token,
        },
        body: JSON.stringify({ tenantId: "other-tenant-forbidden", organizationHandle }),
      })
    );

    const post400Res = await runtime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/self-loop", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + issued.token,
        },
        body: JSON.stringify({
          tenantId,
          organizationHandle,
          vertical: "PHYSICAL_AI_ROBOTICS",
        }),
      })
    );

    const post200Res = await runtime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/self-loop", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + issued.token,
        },
        body: JSON.stringify({
          tenantId,
          organizationHandle,
          vertical: "COMPUTE_SILICON",
          workloadFamilies: ["int-matmul", "modp-convolution"],
          generations: 2,
          repeats: 1,
          seed: 3030,
          includeVirtualSiliconAnnex: true,
          includeDossierAnchor: false,
        }),
      })
    );
    const post200Json = (await post200Res.json()) as {
      ok?: boolean;
      contract?: string;
      snapshotSha256?: string;
      verification?: { valid?: boolean; code?: string };
    };

    const ok =
      getRes.status === 200 &&
      getJson.contract === RECURSIVE_SELF_CORE_CONTRACT &&
      getJson.boundaryStrip === BOUNDARY_STRIP &&
      post503Res.status === 503 &&
      post503Json.error?.code === "AUTH_NOT_CONFIGURED" &&
      post401Res.status === 401 &&
      post403Res.status === 403 &&
      post400Res.status === 400 &&
      post200Res.status === 200 &&
      post200Json.ok === true &&
      post200Json.contract === RECURSIVE_SELF_CORE_CONTRACT &&
      post200Json.verification?.valid === true &&
      post200Res.headers.get("X-Aethel-Contract") === RECURSIVE_SELF_CORE_CONTRACT &&
      post200Res.headers.get("X-Aethel-Snapshot-Sha256") === post200Json.snapshotSha256;

    record(
      "S8",
      "HTTP route fail-closed checks & honest manifest",
      ok,
      "GET=200, unconfiguredPOST=" +
        String(post503Res.status) +
        " (" +
        String(post503Json.error?.code) +
        "), unauth=" +
        String(post401Res.status) +
        ", crossTenant=" +
        String(post403Res.status) +
        ", nonCompute=" +
        String(post400Res.status) +
        ", validPOST=" +
        String(post200Res.status)
    );
  }

  const passed = results.filter((r) => r.passed).length;
  console.log("\nM201 Summary: " + String(passed) + "/" + String(results.length) + " PASS");
  if (passed !== results.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("M201 check failed:", err);
  process.exitCode = 1;
});
