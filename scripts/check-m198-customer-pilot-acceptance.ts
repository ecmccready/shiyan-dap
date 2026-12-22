/**
 * M198 Verification Script (aethel.customer-pilot-acceptance/1)
 *
 * 8 deterministic assertions (H1-H8):
 *   H1: Bounded Compute/Silicon pilot intake validation & non-Compute vertical rejection
 *   H2: Live CPU_LIVE baseline-vs-optimized execution across all 5 families with real verified
 *       outcome parity & Verified useful outcomes / Total compute cost
 *   H3: Strict 7-stage pipeline progression returning cleanly to WORKSPACE_A_ACTIVE_LOOP
 *   H4: Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true only in
 *       PROOF_EVIDENCE and ACCEPTANCE_REVIEW, plus clean CPU-only mode when toggled off
 *   H5: Fail-closed HumanCommitmentApproval gate (executed: false without approval; explicit
 *       signed approval records acceptance without external sends; Acquisition gate LOCKED 0 of 5)
 *   H6: SHA-256 + HMAC-SHA256 certificate signing, deterministic Markdown render, and 1-byte
 *       tamper detection fail-closed
 *   H7: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401 invalid token, 400 invalid
 *       input, 200 authenticated run + GET manifest)
 *   H8: Honest boundary invariants (CPU_LIVE, GPU/TPU NOT_AVAILABLE, Virtual Silicon
 *       SIMULATION_ONLY, 4D-SCP STUB_ONLY, Physical chip NOT_ESTABLISHED, Acquisition gate LOCKED)
 */
import {
  ACQUISITION_GATE_NOTE,
  CORE_VALUE_METRIC,
  CUSTOMER_PILOT_ACCEPTANCE_CONTRACT,
  CustomerPilotAcceptanceError,
  CustomerPilotAcceptanceService,
  PILOT_HUMAN_COMMITMENT_APPROVAL_SCHEMA,
  PILOT_PIPELINE_STAGES,
  PILOT_VALID_FAMILIES,
  createCustomerPilotAcceptanceRuntime,
  renderPilotAcceptanceMarkdown,
  setActiveCustomerPilotAcceptanceRuntime,
  signPilotHumanCommitmentApproval,
} from "../src/lib/customer-pilot-acceptance";
import { GET as routeGet, POST as routePost } from "../src/app/api/v1/orchestrator/pilot-acceptance/route";

const TEST_SECRET = "m198-test-signing-secret-0123456789abcdef";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error("ASSERTION FAILED: " + msg);
}

async function main(): Promise<void> {
  const service = new CustomerPilotAcceptanceService();
  const results: { readonly id: string; readonly name: string; readonly pass: boolean; readonly detail: string }[] = [];

  // H1: Bounded Compute/Silicon intake validation & vertical separation
  {
    const valid = service.validateIntake({
      tenantId: "tenant-shiyan-pilot",
      organizationHandle: "acme-compute-pilot",
      vertical: "COMPUTE_SILICON",
      repeats: 3,
      signingSecret: TEST_SECRET,
    });
    assert(valid.vertical === "COMPUTE_SILICON", "H1 valid vertical");
    assert(valid.workloadFamilies.length === 5, "H1 defaults to all 5 CPU_LIVE families");

    let rejectedVertical = "";
    for (const badVertical of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE", "UNKNOWN"]) {
      try {
        service.validateIntake({
          tenantId: "tenant-shiyan-pilot",
          organizationHandle: "acme-compute-pilot",
          vertical: badVertical,
          signingSecret: TEST_SECRET,
        });
        throw new Error("Expected rejection for vertical " + badVertical);
      } catch (err) {
        assert(err instanceof CustomerPilotAcceptanceError, "H1 vertical error type");
        assert(err.code === "VERTICAL_SEPARATION_VIOLATION", "H1 vertical error code");
        assert(err.httpStatus === 400, "H1 vertical HTTP 400");
        rejectedVertical = err.code;
      }
    }

    let rejectedFamily = "";
    try {
      service.validateIntake({
        tenantId: "tenant-shiyan-pilot",
        organizationHandle: "acme-compute-pilot",
        workloadFamilies: ["gpu-gemm-fake"],
        signingSecret: TEST_SECRET,
      });
      throw new Error("Expected rejection for unsupported family");
    } catch (err) {
      assert(err instanceof CustomerPilotAcceptanceError && err.code === "UNSUPPORTED_FAMILY", "H1 unsupported family");
      rejectedFamily = err.code;
    }

    results.push({
      id: "H1",
      name: "Bounded Compute/Silicon pilot intake & vertical separation",
      pass: true,
      detail: "verticalRejected=" + rejectedVertical + " familyRejected=" + rejectedFamily,
    });
  }

  // H2: Live CPU_LIVE baseline-vs-optimized execution across all 5 families
  const runWithVs = await service.runPilotAcceptance({
    tenantId: "tenant-shiyan-pilot",
    organizationHandle: "acme-compute-pilot",
    vertical: "COMPUTE_SILICON",
    workloadFamilies: [...PILOT_VALID_FAMILIES],
    repeats: 3,
    seed: 19801,
    minVerifiedOutcomeRate: 1.0,
    minEfficiencyRatio: 0.5,
    includeVirtualSiliconAnnex: true,
    signingSecret: TEST_SECRET,
  });
  const cert = runWithVs.certificate;
  {
    assert(cert.familyComparisons.length === 5, "H2 all 5 families executed");
    for (const row of cert.familyComparisons) {
      assert(row.substrate === "CPU_LIVE", "H2 substrate CPU_LIVE for " + row.familyId);
      assert(row.parity.bothVerifiedBitExact, "H2 bit-exact verification for " + row.familyId);
      assert(row.parity.outputDigestEqual, "H2 output digest parity for " + row.familyId);
      assert(row.baseline.verifiedOutcomes === 3, "H2 baseline verified outcomes");
      assert(row.optimized.verifiedOutcomes === 3, "H2 optimized verified outcomes");
      assert(row.baseline.totalComputeCostCpuMs > 0, "H2 real baseline CPU cost > 0");
      assert(row.optimized.totalComputeCostCpuMs > 0, "H2 real optimized CPU cost > 0");
      assert(row.baseline.outcomesPerSec > 0 && row.optimized.outcomesPerSec > 0, "H2 real outcomes/s > 0");
    }
    assert(cert.acceptance.metricName === CORE_VALUE_METRIC, "H2 core value metric");
    assert(cert.acceptance.allFamiliesVerifiedBitExact, "H2 all families bit-exact");
    assert(cert.acceptance.allFamiliesOutputParity, "H2 all families output parity");
    assert(cert.acceptance.verifiedOutcomeRate === 1, "H2 verified outcome rate 1.0");
    assert(cert.acceptance.acceptancePassed, "H2 acceptance passed");

    results.push({
      id: "H2",
      name: "Live CPU_LIVE baseline-vs-optimized across 5 families",
      pass: true,
      detail:
        "baseline=" +
        cert.acceptance.baselineOutcomesPerSec.toFixed(2) +
        " outcomes/s optimized=" +
        cert.acceptance.optimizedOutcomesPerSec.toFixed(2) +
        " outcomes/s ratio=" +
        cert.acceptance.aggregateEfficiencyRatio.toFixed(4) +
        "x",
    });
  }

  // H3: Strict 7-stage pipeline progression returning cleanly to WORKSPACE_A_ACTIVE_LOOP
  {
    assert(cert.pipelineTrace.length === 7, "H3 exactly 7 stages");
    const observedStages = cert.pipelineTrace.map((s) => s.stage);
    assert(
      JSON.stringify(observedStages) === JSON.stringify(PILOT_PIPELINE_STAGES),
      "H3 exact 7-stage order"
    );
    assert(cert.returnedToWorkspaceALoop === true, "H3 returnedToWorkspaceALoop true");
    assert(cert.pipelineTrace[6].stage === "WORKSPACE_A_ACTIVE_LOOP", "H3 final stage WORKSPACE_A_ACTIVE_LOOP");
    assert(cert.pipelineTrace[6].status === "COMPLETED", "H3 final stage COMPLETED");

    results.push({
      id: "H3",
      name: "Strict 7-stage pipeline returning to WORKSPACE_A_ACTIVE_LOOP",
      pass: true,
      detail: observedStages.join(" -> "),
    });
  }

  // H4: Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true only in Proof/Acceptance + CPU-only mode
  {
    assert(cert.virtualSiliconAnnex.included === true, "H4 VS annex included");
    assert(cert.virtualSiliconAnnex.substrate === "SIMULATION_ONLY", "H4 VS substrate SIMULATION_ONLY");
    assert(cert.virtualSiliconAnnex.evidenceOnly === true, "H4 VS evidenceOnly true");
    assert(cert.virtualSiliconAnnex.gatesCpuLiveExecution === false, "H4 does not gate execution");
    assert(cert.virtualSiliconAnnex.gatesAcceptanceDecision === false, "H4 does not gate acceptance");
    assert(cert.virtualSiliconAnnex.substitutesForCpuLiveProof === false, "H4 never substitutes CPU_LIVE");
    assert(cert.virtualSiliconAnnex.annex !== null, "H4 annex sealed");
    assert(
      cert.virtualSiliconAnnex.annex.boundCpuLiveProofSha256 === cert.acceptance.proofBundleSha256,
      "H4 annex bound to CPU_LIVE proof digest"
    );
    for (const s of cert.pipelineTrace) {
      const allowed = s.stage === "PROOF_EVIDENCE" || s.stage === "ACCEPTANCE_REVIEW";
      assert(s.virtualSiliconAnnexAttached === allowed, "H4 VS stage placement for " + s.stage);
    }

    const cpuOnly = await service.runPilotAcceptance({
      tenantId: "tenant-shiyan-pilot",
      organizationHandle: "acme-compute-pilot",
      vertical: "COMPUTE_SILICON",
      workloadFamilies: ["int-matmul", "int-sort"],
      repeats: 2,
      minEfficiencyRatio: 0.5,
      includeVirtualSiliconAnnex: false,
      signingSecret: TEST_SECRET,
    });
    assert(cpuOnly.certificate.virtualSiliconAnnex.included === false, "H4 CPU-only included false");
    assert(cpuOnly.certificate.virtualSiliconAnnex.annex === null, "H4 CPU-only annex null");
    assert(
      cpuOnly.certificate.pipelineTrace.every((s) => s.virtualSiliconAnnexAttached === false),
      "H4 CPU-only zero VS attachments"
    );

    results.push({
      id: "H4",
      name: "Virtual Silicon annex SIMULATION_ONLY + evidenceOnly + CPU-only mode",
      pass: true,
      detail: "annexSha=" + cert.virtualSiliconAnnex.annex.annexSha256.slice(0, 16) + " cpuOnlyClean=true",
    });
  }

  // H5: Fail-closed HumanCommitmentApproval gate
  {
    assert(cert.conversionGate.decision === "BLOCKED_HUMAN_APPROVAL_REQUIRED", "H5 blocked without approval");
    assert(cert.conversionGate.executed === false, "H5 executed false without approval");
    assert(cert.conversionGate.externalCommsSent === 0, "H5 externalCommsSent 0");
    assert(cert.conversionGate.invoicesIssued === 0, "H5 invoicesIssued 0");
    assert(cert.conversionGate.billingWrites === 0, "H5 billingWrites 0");
    assert(cert.conversionGate.stripeCalls === 0, "H5 stripeCalls 0");
    assert(cert.conversionGate.acquisitionGate.note === ACQUISITION_GATE_NOTE, "H5 acquisition gate locked");

    const forgedApproval = signPilotHumanCommitmentApproval("wrong-secret-0123456789abcdef", {
      schema: PILOT_HUMAN_COMMITMENT_APPROVAL_SCHEMA,
      approvalId: "appr-forged-01",
      tenantId: "tenant-shiyan-pilot",
      organizationHandle: "acme-compute-pilot",
      vertical: "COMPUTE_SILICON",
      scope: "PAID_CONVERSION",
      approvedBy: "founder@shiyan",
      approvedAt: new Date().toISOString(),
    });
    const runForged = await service.runPilotAcceptance({
      tenantId: "tenant-shiyan-pilot",
      organizationHandle: "acme-compute-pilot",
      workloadFamilies: ["int-matmul"],
      repeats: 2,
      minEfficiencyRatio: 0.5,
      includeVirtualSiliconAnnex: false,
      humanApproval: forgedApproval,
      signingSecret: TEST_SECRET,
    });
    assert(runForged.certificate.conversionGate.decision === "BLOCKED_INVALID_APPROVAL", "H5 forged rejected");
    assert(runForged.certificate.conversionGate.executed === false, "H5 forged executed false");

    const validApproval = signPilotHumanCommitmentApproval(TEST_SECRET, {
      schema: PILOT_HUMAN_COMMITMENT_APPROVAL_SCHEMA,
      approvalId: "appr-valid-01",
      tenantId: "tenant-shiyan-pilot",
      organizationHandle: "acme-compute-pilot",
      vertical: "COMPUTE_SILICON",
      scope: "PAID_CONVERSION",
      approvedBy: "founder@shiyan",
      approvedAt: new Date().toISOString(),
    });
    const runApproved = await service.runPilotAcceptance({
      tenantId: "tenant-shiyan-pilot",
      organizationHandle: "acme-compute-pilot",
      workloadFamilies: ["int-matmul"],
      repeats: 2,
      minEfficiencyRatio: 0.5,
      includeVirtualSiliconAnnex: false,
      humanApproval: validApproval,
      signingSecret: TEST_SECRET,
    });
    assert(runApproved.certificate.conversionGate.decision === "ACCEPTED_RECORDED_NOT_EXECUTED", "H5 valid recorded");
    assert(runApproved.certificate.conversionGate.approvalVerified === true, "H5 approvalVerified true");
    assert(runApproved.certificate.conversionGate.executed === false, "H5 still executed false");
    assert(runApproved.certificate.conversionGate.externalCommsSent === 0, "H5 zero comms");
    assert(runApproved.certificate.conversionGate.invoicesIssued === 0, "H5 zero invoices");
    assert(runApproved.certificate.conversionGate.acquisitionGate.gateState === "LOCKED", "H5 gate still LOCKED");

    results.push({
      id: "H5",
      name: "Fail-closed HumanCommitmentApproval conversion gate",
      pass: true,
      detail: "missing=BLOCKED forged=BLOCKED valid=ACCEPTED_RECORDED_NOT_EXECUTED executed=false",
    });
  }

  // H6: SHA-256 + HMAC-SHA256 certificate signing, deterministic Markdown, and 1-byte tamper detection
  {
    const verOk = service.verifyCertificate(cert, TEST_SECRET);
    assert(verOk.valid && verOk.code === "VERIFIED", "H6 valid cert verified");

    const md1 = renderPilotAcceptanceMarkdown(cert);
    const md2 = renderPilotAcceptanceMarkdown(cert);
    assert(md1 === md2 && md1 === runWithVs.markdown, "H6 deterministic Markdown render");
    assert(md1.includes(cert.certificateSha256), "H6 Markdown contains cert SHA-256");

    // 1-byte tamper in payload
    const tamperedPayload = JSON.parse(JSON.stringify(cert)) as Record<string, unknown>;
    tamperedPayload.pilotId = String(tamperedPayload.pilotId).slice(0, -1) + (String(tamperedPayload.pilotId).endsWith("a") ? "b" : "a");
    const verTamper = service.verifyCertificate(tamperedPayload, TEST_SECRET);
    assert(!verTamper.valid && verTamper.code === "CERTIFICATE_TAMPER_DETECTED", "H6 1-byte payload tamper rejected");

    // 1-byte tamper in signature
    const tamperedSig = JSON.parse(JSON.stringify(cert)) as Record<string, unknown>;
    const origSig = String(tamperedSig.signature);
    tamperedSig.signature = origSig.slice(0, -1) + (origSig.endsWith("0") ? "1" : "0");
    const verSig = service.verifyCertificate(tamperedSig, TEST_SECRET);
    assert(!verSig.valid && verSig.code === "INVALID_CERTIFICATE_SIGNATURE", "H6 1-byte sig tamper rejected");

    results.push({
      id: "H6",
      name: "SHA-256 + HMAC-SHA256 signing, deterministic Markdown & 1-byte tamper detection",
      pass: true,
      detail: "certSha=" + cert.certificateSha256.slice(0, 16) + " tamperCode=" + verTamper.code + " sigCode=" + verSig.code,
    });
  }

  // H7: HTTP route fail-closed checks
  {
    // 503 AUTH_NOT_CONFIGURED when secret unset
    setActiveCustomerPilotAcceptanceRuntime(createCustomerPilotAcceptanceRuntime({ signingSecret: null }));
    const res503 = await routePost(
      new Request("https://shiyan-dap.local/api/v1/orchestrator/pilot-acceptance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationHandle: "acme-compute-pilot" }),
      })
    );
    const body503 = (await res503.json()) as { error?: { code?: string } };
    assert(res503.status === 503 && body503.error?.code === "AUTH_NOT_CONFIGURED", "H7 503 AUTH_NOT_CONFIGURED");

    // GET manifest works read-only with 200
    const resGet = await routeGet();
    const bodyGet = (await resGet.json()) as { ok?: boolean; contract?: string; catalog?: unknown[] };
    assert(resGet.status === 200 && bodyGet.ok === true, "H7 GET 200 manifest");
    assert(bodyGet.contract === CUSTOMER_PILOT_ACCEPTANCE_CONTRACT, "H7 GET contract matches");
    assert(Array.isArray(bodyGet.catalog) && bodyGet.catalog.length === 5, "H7 GET catalog has 5 families");

    // Configure runtime with test secret
    const runtime = createCustomerPilotAcceptanceRuntime({ signingSecret: TEST_SECRET });
    setActiveCustomerPilotAcceptanceRuntime(runtime);

    // 401 on invalid token
    const res401 = await routePost(
      new Request("https://shiyan-dap.local/api/v1/orchestrator/pilot-acceptance", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer invalid.token.here" },
        body: JSON.stringify({ organizationHandle: "acme-compute-pilot" }),
      })
    );
    assert(res401.status === 401, "H7 401 invalid token");

    // Issue valid token
    const issued = runtime.identity.issueToken({
      agentId: "agent-m198-verifier",
      tenantId: "tenant-shiyan-pilot",
      role: "OPERATOR",
      scopes: ["orchestrator:read", "orchestrator:evidence"],
    });

    // 400 on invalid input (non-Compute vertical)
    const res400 = await routePost(
      new Request("https://shiyan-dap.local/api/v1/orchestrator/pilot-acceptance", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + issued.token },
        body: JSON.stringify({ organizationHandle: "acme-compute-pilot", vertical: "MEDICARE" }),
      })
    );
    const body400 = (await res400.json()) as { error?: { code?: string } };
    assert(res400.status === 400 && body400.error?.code === "VERTICAL_SEPARATION_VIOLATION", "H7 400 non-Compute vertical");

    // 200 on valid authenticated POST
    const res200 = await routePost(
      new Request("https://shiyan-dap.local/api/v1/orchestrator/pilot-acceptance", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + issued.token },
        body: JSON.stringify({
          organizationHandle: "acme-compute-pilot",
          vertical: "COMPUTE_SILICON",
          workloadFamilies: ["int-matmul", "modp-convolution"],
          repeats: 2,
          minEfficiencyRatio: 0.5,
          includeVirtualSiliconAnnex: true,
        }),
      })
    );
    const body200 = (await res200.json()) as { ok?: boolean; verification?: { valid?: boolean } };
    assert(res200.status === 200 && body200.ok === true && body200.verification?.valid === true, "H7 200 authenticated run");

    setActiveCustomerPilotAcceptanceRuntime(null);

    results.push({
      id: "H7",
      name: "HTTP route fail-closed checks (503, 401, 400, 200 + GET manifest)",
      pass: true,
      detail: "GET=200 unset=503 invalidToken=401 badVertical=400 authPost=200",
    });
  }

  // H8: Honest boundary invariants
  {
    const b = cert.honestBoundaries;
    assert(b.liveCustomerExecutionSubstrate === "CPU_LIVE", "H8 CPU_LIVE");
    assert(b.gpuTpu === "NOT_AVAILABLE", "H8 GPU/TPU NOT_AVAILABLE");
    assert(b.virtualSilicon === "SIMULATION_ONLY", "H8 VS SIMULATION_ONLY");
    assert(b.virtualSiliconEvidenceOnly === true, "H8 VS evidenceOnly true");
    assert(b.scp4d === "STUB_ONLY", "H8 4D-SCP STUB_ONLY");
    assert(b.physicalChip === "NOT_ESTABLISHED", "H8 Physical chip NOT_ESTABLISHED");
    assert(b.acquisitionGate === ACQUISITION_GATE_NOTE, "H8 Acquisition gate LOCKED (0 of 5)");
    assert(b.physicalBoard === "needs real board", "H8 Physical board needs real board");

    results.push({
      id: "H8",
      name: "Honest boundary invariants",
      pass: true,
      detail: "CPU_LIVE · GPU/TPU NOT_AVAILABLE · VS SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Gate LOCKED (0 of 5)",
    });
  }

  console.log("=== M198 Customer Pilot Acceptance Verification (" + CUSTOMER_PILOT_ACCEPTANCE_CONTRACT + ") ===");
  for (const r of results) {
    console.log("[" + (r.pass ? "PASS" : "FAIL") + "] " + r.id + ": " + r.name + " :: " + r.detail);
  }
  console.log("SUMMARY: " + String(results.filter((r) => r.pass).length) + "/" + String(results.length) + " PASS");
}

main().catch((err) => {
  console.error("M198 verification failed:", err);
  process.exit(1);
});
