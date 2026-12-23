/**
 * M209 Verification Script — Multi-Family Repeatable Proof & Pilot Conversion Readiness
 * Contract: aethel.multi-family-repeatable-proof/1
 *
 * Verifies P1-P8 end-to-end on real host CPU_LIVE with independent M172 bit-exact
 * verification, 6-component full cost accounting, honest per-family verdicts,
 * 7-point Pilot-to-Paid Conversion Readiness Gate, M202 cold-restart durability,
 * 1-byte tamper detection, Virtual Silicon SIMULATION_ONLY annex isolation,
 * HTTP route fail-closed auth/validation, and zero banned terms / forbidden imports.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GET, POST } from "../src/app/api/v1/orchestrator/multi-family-proof/route";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  BUNDLE_GENESIS_DIGEST,
  CORE_VALUE_METRIC,
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
  MultiFamilyRepeatableProofRuntime,
  MultiFamilyRepeatableProofService,
  resetActiveMultiFamilyRepeatableProofRuntime,
  resetDefaultMultiFamilyRepeatableProofRuntime,
  round3,
  type MultiFamilyBundleVerificationResult,
  type MultiFamilyPilotProofBundle,
} from "../src/lib/multi-family-repeatable-proof";

const TEST_SECRET = "m209-test-signing-secret-0123456789abcdef0123456789abcdef";

interface CheckResult {
  readonly id: string;
  readonly status: "PASS" | "FAIL";
  readonly detail: string;
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "0" ? "1" : "0");
}

function makeAuthedRequest(
  runtime: MultiFamilyRepeatableProofRuntime,
  tenantId: string,
  body: Record<string, unknown>
): Request {
  const issued = runtime.identity.issueToken({
    agentId: `agent-${tenantId}`,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
    ttlSeconds: 300,
  });
  return new Request("http://localhost/api/v1/orchestrator/multi-family-proof", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${issued.token}`,
    },
    body: JSON.stringify(body),
  });
}

async function main(): Promise<void> {
  const results: CheckResult[] = [];
  let liveBundle: MultiFamilyPilotProofBundle | null = null;

  // ---------------------------------------------------------------------------
  // P1: GET manifest + vertical separation (400 VERTICAL_SEPARATION_VIOLATION)
  // ---------------------------------------------------------------------------
  {
    const runtime = resetActiveMultiFamilyRepeatableProofRuntime({
      signingSecret: TEST_SECRET,
      instanceId: "m209-p1-instance",
    });

    const getRes = await GET();
    assert.equal(getRes.status, 200);
    const getBody = (await getRes.json()) as {
      ok: boolean;
      contract: string;
      verticalId: string;
      coreValueMetric: string;
      defaultPortfolioFamilies: string[];
      pilotConversionCheckIds: string[];
      boundaryStrip: string;
    };
    assert.equal(getBody.ok, true);
    assert.equal(getBody.contract, MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT);
    assert.equal(getBody.verticalId, "COMPUTE_SILICON");
    assert.equal(getBody.coreValueMetric, CORE_VALUE_METRIC);
    assert.ok(getBody.defaultPortfolioFamilies.length >= 3);
    assert.equal(getBody.pilotConversionCheckIds.length, 7);
    assert.equal(getBody.boundaryStrip, BOUNDARY_STRIP);

    const badVertRes = await POST(
      makeAuthedRequest(runtime, "tenant-p1", {
        verticalId: "PHYSICAL_AI_ROBOTICS",
      })
    );
    assert.equal(badVertRes.status, 400);
    const badVertErr = (await badVertRes.json()) as { error: { code: string } };
    assert.equal(badVertErr.error.code, "VERTICAL_SEPARATION_VIOLATION");

    const medVertRes = await POST(
      makeAuthedRequest(runtime, "tenant-p1", {
        vertical: "MEDICARE_INTELLIGENCE",
      })
    );
    assert.equal(medVertRes.status, 400);
    const medVertErr = (await medVertRes.json()) as { error: { code: string } };
    assert.equal(medVertErr.error.code, "VERTICAL_SEPARATION_VIOLATION");

    results.push({
      id: "P1",
      status: "PASS",
      detail:
        "GET manifest returned 200 with 7 checklist IDs & honest boundary strip; non-COMPUTE_SILICON POSTs rejected with 400 VERTICAL_SEPARATION_VIOLATION",
    });
  }

  // ---------------------------------------------------------------------------
  // P2: Multi-family paired CPU_LIVE repeatable proof (>=3 families, >=3 trials)
  // ---------------------------------------------------------------------------
  {
    const runtime = resetActiveMultiFamilyRepeatableProofRuntime({
      signingSecret: TEST_SECRET,
      instanceId: "m209-p2-instance",
    });

    const postRes = await POST(
      makeAuthedRequest(runtime, "tenant-p2", {
        workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
        trialsPerFamily: 3,
        seedBase: 20921,
        includeVirtualSiliconAnnex: false,
      })
    );
    assert.equal(postRes.status, 200);
    const body = (await postRes.json()) as {
      ok: boolean;
      bundle: MultiFamilyPilotProofBundle;
      verification: MultiFamilyBundleVerificationResult;
      markdown: string;
    };
    assert.equal(body.ok, true);
    assert.equal(body.verification.valid, true);
    assert.ok(body.markdown.includes("M209 Multi-Family Repeatable Proof"));

    const bundle = body.bundle;
    liveBundle = bundle;
    const p = bundle.payload;

    assert.equal(p.verticalId, "COMPUTE_SILICON");
    assert.equal(p.executionSubstrate, "CPU_LIVE");
    assert.equal(p.coreValueMetric, CORE_VALUE_METRIC);
    assert.equal(p.familyResults.length, 3);
    assert.equal(p.portfolio.evaluatedFamilyCount, 3);
    assert.equal(p.portfolio.totalPairedTrials, 9);
    assert.equal(p.portfolio.totalTrialsPassingParity, 9);
    assert.equal(p.portfolio.portfolioAllBitExactParity, true);
    assert.equal(p.portfolio.allTrialsFullCostVerified, true);
    assert.ok(p.portfolio.verifiedImprovedFamilyCount >= 1);
    assert.equal(p.portfolio.parityBlockedFamilyCount, 0);
    assert.equal(p.portfolio.repeatablePortfolioProofPassed, true);

    const famSummaries: string[] = [];
    for (const fam of p.familyResults) {
      assert.equal(fam.trialCount, 3);
      assert.equal(fam.allBitExactParity, true);
      assert.equal(fam.allTrialsFullCostVerified, true);

      for (const trial of fam.trials) {
        assert.equal(trial.bitExactParity, true);
        assert.equal(trial.outputsMatchBitExact, true);
        assert.equal(trial.baselineOracleVerified, true);
        assert.equal(trial.candidateOracleVerified, true);
        const c = trial.candidateCostBreakdown;
        const recomputedSum = round3(
          c.workloadGenerationWallMs +
            c.executionWallMs +
            c.oracleVerificationWallMs +
            c.durableStoreIoWallMs +
            c.controlSelectionOverheadMs +
            c.coordinationOverheadMs
        );
        assert.ok(Math.abs(recomputedSum - c.totalComputeCostMs) <= 0.002);
        assert.equal(c.exactAccountingVerified, true);
      }

      if (fam.medianNetImprovementRatio > 1.0) {
        assert.equal(fam.familyVerdict, "NET_IMPROVEMENT_VERIFIED");
        assert.equal(fam.selectedExecutionMode, "OPTIMIZED_CANDIDATE");
        assert.equal(fam.netRegretProtected, false);
      } else {
        assert.equal(fam.familyVerdict, "BASELINE_RETAINED_FAIL_CLOSED");
        assert.equal(fam.selectedExecutionMode, "BASELINE_SAFE_FALLBACK");
        assert.equal(fam.netRegretProtected, true);
      }

      famSummaries.push(
        `${fam.familyId}=${fam.familyVerdict} (med=${fam.medianNetImprovementRatio.toFixed(3)}x, min=${fam.minNetImprovementRatio.toFixed(3)}x, max=${fam.maxNetImprovementRatio.toFixed(3)}x, base=${fam.medianBaselineNetOutcomesPerSec.toFixed(1)} out/s, cand=${fam.medianCandidateNetOutcomesPerSec.toFixed(1)} out/s, fullCost=${fam.medianFullCostMs.toFixed(3)}ms)`
      );
    }

    results.push({
      id: "P2",
      status: "PASS",
      detail: `3 families x 3 paired CPU_LIVE trials (9/9 M172 bit-exact, 9/9 6-component full cost exact); improved=${p.portfolio.verifiedImprovedFamilyCount}, baselineRetained=${p.portfolio.baselineRetainedFamilyCount}; ${famSummaries.join(" | ")}`,
    });
  }

  // ---------------------------------------------------------------------------
  // P3: Pilot-to-Paid Conversion Readiness Gate (7/7 PASS, zero unapproved writes)
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveBundle !== null);
    const gate = liveBundle.payload.readinessGate;
    assert.equal(gate.conversionReadinessStatus, "READY_FOR_PILOT_CONVERSION_REVIEW");
    assert.equal(gate.passedCount, 7);
    assert.equal(gate.totalCount, 7);
    assert.equal(gate.checks.length, 7);
    assert.ok(gate.checks.every((c) => c.passed));
    assert.equal(gate.billingMutationExecuted, false);
    assert.equal(gate.stripeWriteExecuted, false);
    assert.equal(gate.outboundExecuted, false);
    assert.equal(gate.humanApprovalExecuted, false);
    assert.equal(gate.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);

    results.push({
      id: "P3",
      status: "PASS",
      detail: `READY_FOR_PILOT_CONVERSION_REVIEW (7/7 checks PASS); billingMutationExecuted=false, stripeWriteExecuted=false, outboundExecuted=false, acquisitionGate=${gate.acquisitionGate}`,
    });
  }

  // ---------------------------------------------------------------------------
  // P4: Cold-restart durability Instance A -> M202 SQL -> Instance B + Tenant B isolation
  // ---------------------------------------------------------------------------
  {
    const sharedSql = new M202InMemorySqlExecutor();

    const runtimeA = resetActiveMultiFamilyRepeatableProofRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m209-cold-instance-A",
    });
    const resA = await POST(
      makeAuthedRequest(runtimeA, "tenant-alpha", {
        workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
        trialsPerFamily: 3,
        seedBase: 20941,
      })
    );
    assert.equal(resA.status, 200);
    const bodyA = (await resA.json()) as {
      bundle: MultiFamilyPilotProofBundle;
      verification: MultiFamilyBundleVerificationResult;
    };
    assert.equal(bodyA.verification.valid, true);
    assert.equal(bodyA.bundle.payload.durableLoopback.priorEpoch, 0);
    assert.equal(bodyA.bundle.payload.durableLoopback.currentEpoch, 1);
    assert.equal(bodyA.bundle.prevBundleDigest, BUNDLE_GENESIS_DIGEST);

    const runtimeB = resetActiveMultiFamilyRepeatableProofRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m209-cold-instance-B",
    });
    const resB = await POST(
      makeAuthedRequest(runtimeB, "tenant-alpha", {
        workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
        trialsPerFamily: 3,
        seedBase: 20942,
      })
    );
    assert.equal(resB.status, 200);
    const bodyB = (await resB.json()) as {
      bundle: MultiFamilyPilotProofBundle;
      verification: MultiFamilyBundleVerificationResult;
    };
    assert.equal(bodyB.verification.valid, true);
    assert.equal(bodyB.bundle.payload.durableLoopback.priorEpoch, 1);
    assert.equal(bodyB.bundle.payload.durableLoopback.currentEpoch, 2);
    assert.equal(bodyB.bundle.payload.durableLoopback.coldRestartHydrated, true);
    assert.ok(
      bodyB.bundle.payload.durableLoopback.priorInstancesObserved.includes("m209-cold-instance-A")
    );
    assert.equal(
      bodyB.bundle.prevBundleDigest,
      bodyA.bundle.payload.durableLoopback.latestDecisionDigest
    );

    // Tenant B isolated at GENESIS epoch 0 -> 1
    const resTenantB = await POST(
      makeAuthedRequest(runtimeB, "tenant-beta", {
        workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
        trialsPerFamily: 3,
        seedBase: 20943,
      })
    );
    assert.equal(resTenantB.status, 200);
    const bodyTenantB = (await resTenantB.json()) as { bundle: MultiFamilyPilotProofBundle };
    assert.equal(bodyTenantB.bundle.payload.durableLoopback.priorEpoch, 0);
    assert.equal(bodyTenantB.bundle.payload.durableLoopback.currentEpoch, 1);
    assert.equal(bodyTenantB.bundle.prevBundleDigest, BUNDLE_GENESIS_DIGEST);

    // Cross-tenant POST rejected with 403
    const crossTenantRes = await POST(
      makeAuthedRequest(runtimeB, "tenant-beta", {
        tenantId: "tenant-alpha",
      })
    );
    assert.equal(crossTenantRes.status, 403);

    results.push({
      id: "P4",
      status: "PASS",
      detail: `Cold-restart durability Instance A -> M202 SQL -> Instance B (epoch 1 -> 2, prevBundleDigest=${bodyB.bundle.prevBundleDigest.slice(0, 16)} chained); Tenant B isolated at GENESIS & cross-tenant POST blocked with 403`,
    });
  }

  // ---------------------------------------------------------------------------
  // P5: Fail-closed 1-byte tamper detection (payload, HMAC signature, M202 SQL)
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveBundle !== null);
    const sharedSql = new M202InMemorySqlExecutor();
    const store = new DurableFeedbackDecisionStore(sharedSql);
    const service = new MultiFamilyRepeatableProofService(store, "m209-p5-instance");

    const tamperedPayload: MultiFamilyPilotProofBundle = {
      ...liveBundle,
      payload: {
        ...liveBundle.payload,
        tenantId: `${liveBundle.payload.tenantId}!`,
      },
    };
    const payloadCheck = service.verifyBundle(tamperedPayload, TEST_SECRET);
    assert.equal(payloadCheck.valid, false);
    assert.equal(payloadCheck.digestValid, false);

    const tamperedSig: MultiFamilyPilotProofBundle = {
      ...liveBundle,
      signature: flipLastHexChar(liveBundle.signature),
    };
    const sigCheck = service.verifyBundle(tamperedSig, TEST_SECRET);
    assert.equal(sigCheck.valid, false);
    assert.equal(sigCheck.signatureValid, false);

    // Seed M202 SQL, then flip 1 byte in feedback entry digest -> 409 LEDGER_TAMPER_DETECTED
    await service.runMultiFamilyProof({
      tenantId: "tenant-p5",
      workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
      trialsPerFamily: 3,
      seedBase: 20951,
      signingSecret: TEST_SECRET,
    });
    sharedSql.tamperFeedbackEntryForTest("tenant-p5", 1, (row) => {
      row.entry_digest = flipLastHexChar(row.entry_digest);
    });

    const runtimeTampered = resetActiveMultiFamilyRepeatableProofRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m209-p5-after-tamper",
    });
    const tamperRes = await POST(
      makeAuthedRequest(runtimeTampered, "tenant-p5", {
        workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
        trialsPerFamily: 3,
        seedBase: 20952,
      })
    );
    assert.equal(tamperRes.status, 409);
    const tamperErr = (await tamperRes.json()) as { error: { code: string } };
    assert.equal(tamperErr.error.code, "LEDGER_TAMPER_DETECTED");

    results.push({
      id: "P5",
      status: "PASS",
      detail:
        "1-byte bundle payload tamper rejected; 1-byte HMAC signature tamper rejected; M202 SQL feedback tamper rejected with 409 LEDGER_TAMPER_DETECTED",
    });
  }

  // ---------------------------------------------------------------------------
  // P6: Optional Virtual Silicon CELL -> CLUSTER -> GLOBAL SIMULATION_ONLY annex
  // ---------------------------------------------------------------------------
  {
    const service = new MultiFamilyRepeatableProofService(
      new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      "m209-p6-instance"
    );

    const cpuOnly = await service.runMultiFamilyProof({
      tenantId: "tenant-p6-cpu",
      workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
      trialsPerFamily: 3,
      seedBase: 20961,
      includeVirtualSiliconAnnex: false,
      signingSecret: TEST_SECRET,
    });
    assert.equal(cpuOnly.bundle.payload.virtualSiliconAnnex, null);
    assert.equal(service.verifyBundle(cpuOnly.bundle, TEST_SECRET).valid, true);

    const withVs = await service.runMultiFamilyProof({
      tenantId: "tenant-p6-vs",
      workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
      trialsPerFamily: 3,
      seedBase: 20962,
      includeVirtualSiliconAnnex: true,
      signingSecret: TEST_SECRET,
    });
    const annex = withVs.bundle.payload.virtualSiliconAnnex;
    assert.ok(annex !== null);
    assert.equal(annex.included, true);
    assert.equal(annex.substrateStatus, "SIMULATION_ONLY");
    assert.equal(annex.evidenceOnly, true);
    assert.equal(annex.mixedIntoCpuLiveMetrics, false);
    assert.deepEqual(annex.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(annex.entries.length, 3);
    assert.ok(annex.entries.every((e) => e.substrateStatus === "SIMULATION_ONLY" && e.evidenceOnly === true));
    assert.equal(service.verifyBundle(withVs.bundle, TEST_SECRET).valid, true);

    results.push({
      id: "P6",
      status: "PASS",
      detail:
        "CPU-only mode sets virtualSiliconAnnex=null; VS annex mode isolates CELL->CLUSTER->GLOBAL SIMULATION_ONLY (evidenceOnly=true, mixedIntoCpuLiveMetrics=false) in Proof/Acceptance only",
    });
  }

  // ---------------------------------------------------------------------------
  // P7: HTTP route fail-closed checks (503, 401, 400, 200)
  // ---------------------------------------------------------------------------
  {
    const prevSecret = process.env.AETHEL_AGENT_TOKEN_SECRET;
    try {
      delete process.env.AETHEL_AGENT_TOKEN_SECRET;
      resetDefaultMultiFamilyRepeatableProofRuntime();

      const res503 = await POST(
        new Request("http://localhost/api/v1/orchestrator/multi-family-proof", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
      );
      assert.equal(res503.status, 503);
      const err503 = (await res503.json()) as { error: { code: string } };
      assert.equal(err503.error.code, "AUTH_NOT_CONFIGURED");

      const rt = resetActiveMultiFamilyRepeatableProofRuntime({
        signingSecret: TEST_SECRET,
        instanceId: "m209-p7-instance",
      });

      const res401 = await POST(
        new Request("http://localhost/api/v1/orchestrator/multi-family-proof", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
      );
      assert.equal(res401.status, 401);

      const res400BadTrials = await POST(
        makeAuthedRequest(rt, "tenant-p7", {
          trialsPerFamily: 1,
        })
      );
      assert.equal(res400BadTrials.status, 400);

      const res200Get = await GET();
      assert.equal(res200Get.status, 200);

      const res200Post = await POST(
        makeAuthedRequest(rt, "tenant-p7", {
          workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
          trialsPerFamily: 3,
          seedBase: 20971,
        })
      );
      assert.equal(res200Post.status, 200);

      results.push({
        id: "P7",
        status: "PASS",
        detail:
          "HTTP route fail-closed checks passed: 503 AUTH_NOT_CONFIGURED (unset secret), 401 (missing token), 400 (invalid trialsPerFamily), 200 on GET and authenticated POST",
      });
    } finally {
      if (prevSecret !== undefined) {
        process.env.AETHEL_AGENT_TOKEN_SECRET = prevSecret;
      } else {
        delete process.env.AETHEL_AGENT_TOKEN_SECRET;
      }
      resetDefaultMultiFamilyRepeatableProofRuntime();
    }
  }

  // ---------------------------------------------------------------------------
  // P8: Static hygiene — zero forbidden imports, zero banned terms, honest boundaries
  // ---------------------------------------------------------------------------
  {
    const root = process.cwd();
    const filesToScan = [
      "src/lib/multi-family-repeatable-proof/contract.ts",
      "src/lib/multi-family-repeatable-proof/service.ts",
      "src/lib/multi-family-repeatable-proof/http.ts",
      "src/lib/multi-family-repeatable-proof/index.ts",
      "src/app/api/v1/orchestrator/multi-family-proof/route.ts",
    ];
    const forbiddenImportPatterns = [
      /level4/,
      /hw\/scp4d/,
      /src\/scp/,
      /customer-execution/,
      /unified-proof-evidence/,
    ];
    const bannedPatterns = [
      { label: "banned-word-l*yer", re: /\blayer\b/i },
      { label: "banned-word-d*agnos", re: /diagnos/i },
      { label: "ts-any-type", re: /(:\s*any\b|\bas\s+any\b|<any>)/ },
      { label: "achieved-savings-claim", re: /achieved\s+savings/i },
    ];

    for (const rel of filesToScan) {
      const content = fs.readFileSync(path.join(root, rel), "utf8");
      for (const imp of forbiddenImportPatterns) {
        assert.equal(imp.test(content), false, `Forbidden import ${imp} found in ${rel}`);
      }
      for (const b of bannedPatterns) {
        assert.equal(b.re.test(content), false, `Banned pattern ${b.label} found in ${rel}`);
      }
    }

    assert.ok(liveBundle !== null);
    assert.equal(liveBundle.payload.scopeLimits.cpuLiveSoleExecutionSubstrate, true);
    assert.equal(liveBundle.payload.scopeLimits.gpuTpuStatus, "NOT_AVAILABLE");
    assert.equal(liveBundle.payload.scopeLimits.virtualSiliconStatus, "SIMULATION_ONLY");
    assert.equal(liveBundle.payload.scopeLimits.scp4dHardwareStatus, "STUB_ONLY");
    assert.equal(liveBundle.payload.scopeLimits.physicalChipStatus, "NOT_ESTABLISHED");
    assert.equal(liveBundle.payload.scopeLimits.physicalBoardStatus, "needs real board");
    assert.equal(liveBundle.payload.scopeLimits.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);

    results.push({
      id: "P8",
      status: "PASS",
      detail: `Scanned ${filesToScan.length} files: 0 forbidden imports, 0 banned terms / any hits, all honest substrate boundaries verified`,
    });
  }

  for (const r of results) {
    console.log(`[${r.status}] ${r.id}: ${r.detail}`);
  }
  console.log(`M209_SUMMARY: ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS`);
}

main().catch((err: unknown) => {
  console.error("M209 verification failed:", err);
  process.exit(1);
});
