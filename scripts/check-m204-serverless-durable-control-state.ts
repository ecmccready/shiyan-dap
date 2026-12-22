/**
 * M204 Verification Suite (S1-S8):
 * Serverless-Durable Predictive Control State Across Independent Requests & Cold Starts
 * Contract: aethel.serverless-durable-control-state/1
 *
 * Runs deterministically offline by default using InMemoryNeonTableSqlEmulator
 * across completely independent HTTP runtime instances (zero shared JS memory).
 *
 * Optional live production probe mode:
 *   When AETHEL_PROD_URL and AETHEL_PROD_BEARER_TOKEN are explicitly provided
 *   in the operator environment, executes two independent HTTP POST requests
 *   against live Vercel Production /api/v1/orchestrator/durable-control-state
 *   and verifies durable cross-request sequence progression (seq N -> N+1) on
 *   live Neon Postgres.
 */
import fs from "node:fs";
import path from "node:path";
import {
  EXISTING_NEON_FALLBACK_TABLE,
  InMemoryNeonTableSqlEmulator,
  M204_DEDICATED_TABLE,
  M204_SCHEMA_REL_PATH,
  PRIOR_STATE_GENESIS_DIGEST,
  SERVERLESS_DURABLE_CONTROL_CONTRACT,
  ServerlessDurableControlError,
  ServerlessDurableControlHttpRuntime,
  ServerlessDurableControlService,
  ServerlessDurableControlStore,
  round3,
  type ServerlessDurableControlCertificate,
} from "../src/lib/serverless-durable-control-state";

interface CheckResult {
  readonly id: string;
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

const TEST_SECRET = "m204-deterministic-verification-signing-secret-v1";
const REPO_ROOT = process.cwd();

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error("Assertion failed: " + message);
  }
}

function makePostRequest(
  body: Record<string, unknown>,
  bearerToken?: string
): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (bearerToken) {
    headers["Authorization"] = "Bearer " + bearerToken;
  }
  return new Request("http://localhost:3000/api/v1/orchestrator/durable-control-state", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function runOptionalLiveProdProbe(): Promise<void> {
  const prodUrl = process.env.AETHEL_PROD_URL?.trim();
  const prodToken = process.env.AETHEL_PROD_BEARER_TOKEN?.trim();
  if (!prodUrl || !prodToken) return;

  const endpoint = prodUrl.replace(/\/+$/, "") + "/api/v1/orchestrator/durable-control-state";
  const tenantId = process.env.AETHEL_PROD_TENANT_ID?.trim() || "tenant-prod-probe";

  const sendOnce = async (): Promise<ServerlessDurableControlCertificate> => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + prodToken,
      },
      body: JSON.stringify({
        tenantId,
        families: ["int-matmul", "int-sort"],
        repeats: 3,
      }),
    });
    assert(res.status === 200, "Live prod probe expected 200, got " + String(res.status));
    const json = (await res.json()) as { ok?: boolean; certificate?: ServerlessDurableControlCertificate };
    assert(json.ok === true && Boolean(json.certificate), "Live prod probe missing certificate");
    return json.certificate as ServerlessDurableControlCertificate;
  };

  const first = await sendOnce();
  const second = await sendOnce();
  assert(
    second.payload.coldStartHandoff.updatedSequence ===
      first.payload.coldStartHandoff.updatedSequence + 1,
    "Live prod probe sequence did not advance by 1"
  );
  assert(
    second.payload.coldStartHandoff.loadedPriorDigest ===
      first.payload.coldStartHandoff.updatedPriorDigest,
    "Live prod probe digest handoff mismatch"
  );
  console.log(
    "[PROD_PROBE] PASS: seq " +
      String(first.payload.coldStartHandoff.updatedSequence) +
      " -> " +
      String(second.payload.coldStartHandoff.updatedSequence) +
      " (region " +
      first.payload.coldStartHandoff.vercelRegion +
      " -> " +
      second.payload.coldStartHandoff.vercelRegion +
      ")"
  );
}

async function main(): Promise<void> {
  const results: CheckResult[] = [];
  const sharedSql = new InMemoryNeonTableSqlEmulator();

  // S1: Concurrent cold-start schema auto-bootstrap + existing Neon fallback + vertical separation
  try {
    const ddlPath = path.join(REPO_ROOT, M204_SCHEMA_REL_PATH);
    assert(fs.existsSync(ddlPath), "Canonical M204 SQL DDL file missing");
    const ddlText = fs.readFileSync(ddlPath, "utf8");
    assert(
      ddlText.includes("CREATE TABLE IF NOT EXISTS " + M204_DEDICATED_TABLE),
      "DDL missing idempotent CREATE TABLE IF NOT EXISTS"
    );
    assert(
      ddlText.includes("CREATE INDEX IF NOT EXISTS idx_aethel_m204_control_prior_state_tenant_seq"),
      "DDL missing idempotent CREATE INDEX IF NOT EXISTS"
    );

    // Parallel cold-start ensureSchema() from two independent stores (iad1 and sfo1)
    const bootStoreA = new ServerlessDurableControlStore(sharedSql);
    const bootStoreB = new ServerlessDurableControlStore(sharedSql);
    const [bootA, bootB] = await Promise.all([
      bootStoreA.ensureSchema(),
      bootStoreB.ensureSchema(),
    ]);
    assert(bootA.autoApplied && bootA.idempotent && bootA.concurrentSafe, "bootA invalid");
    assert(bootB.autoApplied && bootB.idempotent && bootB.concurrentSafe, "bootB invalid");
    assert(bootA.ddlTable === M204_DEDICATED_TABLE, "bootA wrong table");
    assert(sharedSql.isDedicatedTableBootstrapped(), "SQL emulator table not bootstrapped");
    assert(sharedSql.getAdvisoryLockAcquisitions() >= 2, "Advisory lock not acquired");

    // Verify optional fallback mode targeting already-applied aethel_m185_workspace_a_module_stores
    const fallbackStore = new ServerlessDurableControlStore(sharedSql, {
      targetMode: "NEON_EXISTING_TABLE",
    });
    const fallbackBoot = await fallbackStore.ensureSchema();
    assert(
      fallbackBoot.ddlTable === EXISTING_NEON_FALLBACK_TABLE && fallbackBoot.autoApplied === false,
      "Fallback mode should target existing Neon table without auto-applying DDL"
    );

    // Verify Compute/Silicon vertical separation
    const runtimeCheck = new ServerlessDurableControlHttpRuntime({
      signingSecret: TEST_SECRET,
      harnessStore: bootStoreA,
      runtimeMetadata: { instanceId: "vercel-inst-vert", vercelRegion: "iad1" },
    });
    const tok = runtimeCheck.identity.issueToken({
      agentId: "agent-s1",
      tenantId: "tenant-s1",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
    });
    for (const nonCompute of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE_INTELLIGENCE"]) {
      const resp = await runtimeCheck.handlePost(
        makePostRequest({ tenantId: "tenant-s1", verticalId: nonCompute }, tok.token)
      );
      assert(resp.status === 400, "Expected 400 for non-Compute vertical " + nonCompute);
      const errJson = (await resp.json()) as { error?: { code?: string } };
      assert(
        errJson.error?.code === "VERTICAL_SEPARATION_VIOLATION",
        "Expected VERTICAL_SEPARATION_VIOLATION"
      );
    }

    results.push({
      id: "S1",
      name: "Concurrent cold-start schema auto-bootstrap + existing-table fallback + vertical separation",
      passed: true,
      detail:
        "Parallel iad1+sfo1 ensureSchema() converged cleanly (advisoryLocks=" +
        String(sharedSql.getAdvisoryLockAcquisitions()) +
        "), fallback=" +
        EXISTING_NEON_FALLBACK_TABLE +
        ", 3 non-Compute verticals rejected 400",
    });
  } catch (err) {
    results.push({
      id: "S1",
      name: "Concurrent cold-start schema auto-bootstrap + existing-table fallback + vertical separation",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // S2: True Serverless Cold-Start Survival Across Independent Vercel Instances (iad1 -> sfo1)
  let req1Cert: ServerlessDurableControlCertificate | null = null;
  let req2Cert: ServerlessDurableControlCertificate | null = null;
  try {
    // Instance A (iad1) — independent store + independent HTTP runtime
    const storeA = new ServerlessDurableControlStore(sharedSql);
    const runtimeA = new ServerlessDurableControlHttpRuntime({
      signingSecret: TEST_SECRET,
      harnessStore: storeA,
      runtimeMetadata: {
        instanceId: "vercel-inst-A",
        vercelRegion: "iad1",
        vercelDeploymentId: "dpl_m204_prod_a",
        vercelEnv: "production",
      },
    });
    const tokenA = runtimeA.identity.issueToken({
      agentId: "agent-alpha",
      tenantId: "tenant-alpha",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
    });
    const res1 = await runtimeA.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-alpha",
          families: ["int-matmul", "int-sort", "modp-convolution"],
          repeats: 4,
        },
        tokenA.token
      )
    );
    assert(res1.status === 200, "Instance A POST expected 200, got " + String(res1.status));
    const json1 = (await res1.json()) as {
      ok: boolean;
      certificate: ServerlessDurableControlCertificate;
    };
    req1Cert = json1.certificate;
    assert(req1Cert.payload.coldStartHandoff.persistedPriorSequence === 0, "Req1 prior seq != 0");
    assert(req1Cert.payload.coldStartHandoff.updatedSequence === 1, "Req1 updated seq != 1");
    assert(req1Cert.payload.coldStartHandoff.survivedColdStart === false, "Req1 should be genesis");
    assert(req1Cert.payload.coldStartHandoff.crossInstanceVerified === false, "Req1 crossInstance should be false");
    assert(req1Cert.payload.coldStartHandoff.instanceId === "vercel-inst-A", "Req1 instanceId mismatch");
    assert(req1Cert.payload.coldStartHandoff.vercelRegion === "iad1", "Req1 region mismatch");

    // Discard Instance A completely; instantiate brand-new Instance B (sfo1, zero shared JS memory)
    const storeB = new ServerlessDurableControlStore(sharedSql);
    const runtimeB = new ServerlessDurableControlHttpRuntime({
      signingSecret: TEST_SECRET,
      harnessStore: storeB,
      runtimeMetadata: {
        instanceId: "vercel-inst-B",
        vercelRegion: "sfo1",
        vercelDeploymentId: "dpl_m204_prod_b",
        vercelEnv: "production",
      },
    });
    const res2 = await runtimeB.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-alpha",
          families: ["int-matmul", "int-sort", "modp-convolution"],
          repeats: 4,
        },
        tokenA.token
      )
    );
    assert(res2.status === 200, "Instance B POST expected 200, got " + String(res2.status));
    const json2 = (await res2.json()) as {
      ok: boolean;
      certificate: ServerlessDurableControlCertificate;
    };
    req2Cert = json2.certificate;
    const h2 = req2Cert.payload.coldStartHandoff;
    assert(h2.persistedPriorSequence === 1, "Req2 prior seq != 1");
    assert(h2.updatedSequence === 2, "Req2 updated seq != 2");
    assert(h2.survivedColdStart === true, "Req2 survivedColdStart must be true");
    assert(h2.crossInstanceVerified === true, "Req2 crossInstanceVerified must be true");
    assert(h2.previousInstanceId === "vercel-inst-A", "Req2 previousInstanceId mismatch");
    assert(h2.previousVercelRegion === "iad1", "Req2 previousVercelRegion mismatch");
    assert(h2.instanceId === "vercel-inst-B", "Req2 instanceId mismatch");
    assert(h2.vercelRegion === "sfo1", "Req2 region mismatch");
    assert(
      h2.loadedPriorDigest === req1Cert.payload.coldStartHandoff.updatedPriorDigest,
      "Req2 loadedPriorDigest != Req1 updatedPriorDigest"
    );
    assert(req2Cert.payload.priorsAppliedFromColdStart === true, "Req2 priorsAppliedFromColdStart must be true");

    results.push({
      id: "S2",
      name: "True serverless cold-start survival across independent Vercel instances (iad1 -> sfo1)",
      passed: true,
      detail:
        "Instance A (iad1, seq 0->1, net=" +
        String(req1Cert.payload.benchmark.netSelectedOutcomesPerTotalComputeSecond) +
        " out/s, ratio=" +
        String(req1Cert.payload.benchmark.netSelectionRatio) +
        "x) -> SQL -> Instance B (sfo1, seq 1->2, crossInstanceVerified=true, net=" +
        String(req2Cert.payload.benchmark.netSelectedOutcomesPerTotalComputeSecond) +
        " out/s, ratio=" +
        String(req2Cert.payload.benchmark.netSelectionRatio) +
        "x)",
    });
  } catch (err) {
    results.push({
      id: "S2",
      name: "True serverless cold-start survival across independent Vercel instances (iad1 -> sfo1)",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // S3: Strict tenant isolation across cold starts
  try {
    const storeB = new ServerlessDurableControlStore(sharedSql);
    const runtimeB = new ServerlessDurableControlHttpRuntime({
      signingSecret: TEST_SECRET,
      harnessStore: storeB,
      runtimeMetadata: { instanceId: "vercel-inst-B", vercelRegion: "sfo1" },
    });
    const tokenB = runtimeB.identity.issueToken({
      agentId: "agent-beta",
      tenantId: "tenant-beta",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
    });
    const resB = await runtimeB.handlePost(
      makePostRequest({ tenantId: "tenant-beta", families: ["int-matmul"], repeats: 3 }, tokenB.token)
    );
    assert(resB.status === 200, "Tenant B POST expected 200");
    const jsonB = (await resB.json()) as { certificate: ServerlessDurableControlCertificate };
    const hB = jsonB.certificate.payload.coldStartHandoff;
    assert(hB.persistedPriorSequence === 0, "Tenant B should start at seq 0");
    assert(hB.loadedPriorDigest === PRIOR_STATE_GENESIS_DIGEST, "Tenant B must start at GENESIS");
    assert(hB.previousInstanceId === null, "Tenant B must not see Tenant A instance");

    // Also verify cross-tenant bearer rejection (403)
    const crossResp = await runtimeB.handlePost(
      makePostRequest({ tenantId: "tenant-alpha", families: ["int-matmul"], repeats: 3 }, tokenB.token)
    );
    assert(crossResp.status === 403, "Cross-tenant request must be rejected 403");

    results.push({
      id: "S3",
      name: "Strict tenant isolation across cold starts",
      passed: true,
      detail: "Tenant B started at seq 0 / GENESIS on Instance B; cross-tenant access rejected 403",
    });
  } catch (err) {
    results.push({
      id: "S3",
      name: "Strict tenant isolation across cold starts",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // S4: Optimistic concurrency fencing (409 OPTIMISTIC_SEQUENCE_CONFLICT)
  try {
    const storeC = new ServerlessDurableControlStore(sharedSql);
    const runtimeC = new ServerlessDurableControlHttpRuntime({
      signingSecret: TEST_SECRET,
      harnessStore: storeC,
      runtimeMetadata: { instanceId: "vercel-inst-C", vercelRegion: "fra1" },
    });
    const tokenAlpha = runtimeC.identity.issueToken({
      agentId: "agent-alpha-stale",
      tenantId: "tenant-alpha",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
    });
    const staleResp = await runtimeC.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-alpha",
          families: ["int-matmul"],
          repeats: 3,
          expectedSequence: 0, // stale; persisted is 2
        },
        tokenAlpha.token
      )
    );
    assert(staleResp.status === 409, "Expected 409 OPTIMISTIC_SEQUENCE_CONFLICT");
    const staleJson = (await staleResp.json()) as { error?: { code?: string } };
    assert(
      staleJson.error?.code === "OPTIMISTIC_SEQUENCE_CONFLICT",
      "Expected OPTIMISTIC_SEQUENCE_CONFLICT error code"
    );

    results.push({
      id: "S4",
      name: "Optimistic concurrency fencing (409 OPTIMISTIC_SEQUENCE_CONFLICT)",
      passed: true,
      detail: "Stale expectedSequence=0 against persisted seq=2 failed closed with HTTP 409",
    });
  } catch (err) {
    results.push({
      id: "S4",
      name: "Optimistic concurrency fencing (409 OPTIMISTIC_SEQUENCE_CONFLICT)",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // S5: Fail-closed 1-byte tamper detection (SQL reload + signed certificate)
  try {
    assert(req2Cert !== null, "req2Cert required for S5");
    const svc = new ServerlessDurableControlService();
    const validCheck = svc.verifyCertificate(req2Cert as ServerlessDurableControlCertificate, TEST_SECRET);
    assert(validCheck.valid, "Untampered certificate failed verification");

    // 1-byte tamper on certificate signature
    const tamperedSig =
      (req2Cert as ServerlessDurableControlCertificate).signatureHmacSha256.slice(0, -1) +
      ((req2Cert as ServerlessDurableControlCertificate).signatureHmacSha256.endsWith("0") ? "1" : "0");
    const tamperedCert: ServerlessDurableControlCertificate = {
      ...(req2Cert as ServerlessDurableControlCertificate),
      signatureHmacSha256: tamperedSig,
    };
    const invalidCertCheck = svc.verifyCertificate(tamperedCert, TEST_SECRET);
    assert(!invalidCertCheck.valid && !invalidCertCheck.signatureMatches, "Tampered cert should fail");

    // 1-byte tamper on persisted SQL row
    const tampered = sharedSql.tamperDedicatedRowJson("tenant-beta");
    assert(tampered, "Failed to inject 1-byte SQL tamper on tenant-beta");
    const storeTamper = new ServerlessDurableControlStore(sharedSql);
    let caughtTamper = false;
    try {
      await storeTamper.loadTenantState("tenant-beta");
    } catch (err) {
      if (err instanceof ServerlessDurableControlError && err.code === "STATE_TAMPER_DETECTED") {
        caughtTamper = true;
      }
    }
    assert(caughtTamper, "Expected STATE_TAMPER_DETECTED on 1-byte SQL tamper");

    results.push({
      id: "S5",
      name: "Fail-closed 1-byte tamper detection (SQL reload + signed certificate)",
      passed: true,
      detail: "1-byte SQL row tamper -> STATE_TAMPER_DETECTED (409); 1-byte cert tamper rejected",
    });
  } catch (err) {
    results.push({
      id: "S5",
      name: "Fail-closed 1-byte tamper detection (SQL reload + signed certificate)",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // S6: Net-costed CPU_LIVE selection benchmark math + bit-exact parity + low-confidence fallback
  try {
    assert(req2Cert !== null, "req2Cert required for S6");
    const b = (req2Cert as ServerlessDurableControlCertificate).payload.benchmark;
    const expectedTotalMs = round3(
      b.executionWallMs +
        b.workloadGenerationWallMs +
        b.alternateExecutionWallMs +
        b.oracleVerificationWallMs +
        b.predictorSelectionOverheadMs +
        b.coordinationOverheadMs +
        b.stateReloadOverheadMs +
        b.statePersistOverheadMs
    );
    assert(
      Math.abs(b.totalComputeCostMs - expectedTotalMs) < 0.002,
      "totalComputeCostMs math mismatch: " + String(b.totalComputeCostMs) + " vs " + String(expectedTotalMs)
    );
    const expectedNetRate = round3((b.totalVerifiedOutcomes * 1000) / Math.max(b.totalComputeCostMs, 0.001));
    assert(
      Math.abs(b.netSelectedOutcomesPerTotalComputeSecond - expectedNetRate) < 0.02,
      "netSelectedOutcomesPerTotalComputeSecond mismatch"
    );
    assert(b.allBitExactParity === true, "Expected allBitExactParity === true");
    assert(b.substrate === "CPU_LIVE", "Expected substrate === CPU_LIVE");

    // Deterministic low-confidence fallback check
    const fbSql = new InMemoryNeonTableSqlEmulator();
    const fbStore = new ServerlessDurableControlStore(fbSql);
    const svc = new ServerlessDurableControlService();
    const fbRes = await svc.runServerlessControlCycle(
      {
        tenantId: "tenant-fallback",
        families: ["int-matmul"],
        repeats: 3,
        minConfidenceThreshold: 0.995, // guarantees fallback
        signingSecret: TEST_SECRET,
      },
      fbStore
    );
    assert(
      fbRes.certificate.payload.chosenExecutionMode === "BASELINE_SAFE_FALLBACK" &&
        fbRes.certificate.payload.fallbackTriggered === true,
      "Expected deterministic BASELINE_SAFE_FALLBACK when confidence < threshold"
    );

    results.push({
      id: "S6",
      name: "Net-costed CPU_LIVE benchmark math + M172 bit-exact parity + low-confidence fallback",
      passed: true,
      detail:
        "totalComputeCostMs=" +
        String(b.totalComputeCostMs) +
        " ms (exec=" +
        String(b.executionWallMs) +
        " + gen=" +
        String(b.workloadGenerationWallMs) +
        " + alternate=" +
        String(b.alternateExecutionWallMs) +
        " + oracle=" +
        String(b.oracleVerificationWallMs) +
        " + sel=" +
        String(b.predictorSelectionOverheadMs) +
        " + coord=" +
        String(b.coordinationOverheadMs) +
        " + reload=" +
        String(b.stateReloadOverheadMs) +
        " + persist=" +
        String(b.statePersistOverheadMs) +
        "), bitExact=true, low-confidence fallback verified",
    });
  } catch (err) {
    results.push({
      id: "S6",
      name: "Net-costed CPU_LIVE benchmark math + M172 bit-exact parity + low-confidence fallback",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // S7: HTTP route fail-closed checks + Virtual Silicon CELL -> CLUSTER -> GLOBAL hierarchy assertion
  try {
    // 503 AUTH_NOT_CONFIGURED when signingSecret unset
    const unauthRuntime = new ServerlessDurableControlHttpRuntime({ signingSecret: null });
    const res503 = await unauthRuntime.handlePost(makePostRequest({ tenantId: "t" }));
    assert(res503.status === 503, "Expected 503 AUTH_NOT_CONFIGURED");
    const json503 = (await res503.json()) as { error?: { code?: string } };
    assert(json503.error?.code === "AUTH_NOT_CONFIGURED", "Expected AUTH_NOT_CONFIGURED");

    // GET manifest
    const vsSql = new InMemoryNeonTableSqlEmulator();
    const vsStore = new ServerlessDurableControlStore(vsSql);
    const vsRuntime = new ServerlessDurableControlHttpRuntime({
      signingSecret: TEST_SECRET,
      harnessStore: vsStore,
      runtimeMetadata: { instanceId: "vercel-inst-vs", vercelRegion: "iad1" },
    });
    const getRes = vsRuntime.handleGet();
    assert(getRes.status === 200, "GET manifest expected 200");
    assert(
      getRes.headers.get("x-aethel-contract") === SERVERLESS_DURABLE_CONTROL_CONTRACT,
      "GET missing contract header"
    );

    // 401 when bearer missing
    const res401 = await vsRuntime.handlePost(makePostRequest({ tenantId: "tenant-vs" }));
    assert(res401.status === 401, "Expected 401 without bearer token");

    // 200 with optional Virtual Silicon annex -> assert exact CELL -> CLUSTER -> GLOBAL hierarchy
    const tokVs = vsRuntime.identity.issueToken({
      agentId: "agent-vs",
      tenantId: "tenant-vs",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
    });
    const res200 = await vsRuntime.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-vs",
          families: ["int-matmul"],
          repeats: 3,
          includeVirtualSiliconAnnex: true,
        },
        tokVs.token
      )
    );
    assert(res200.status === 200, "Expected 200 with Virtual Silicon annex");
    const json200 = (await res200.json()) as {
      certificate: ServerlessDurableControlCertificate;
    };
    const vsAnnex = json200.certificate.payload.virtualSiliconAnnex;
    assert(vsAnnex.included === true, "VS annex must be included");
    assert(
      JSON.stringify(vsAnnex.hierarchyOrder) === JSON.stringify(["CELL", "CLUSTER", "GLOBAL"]),
      "VS annex hierarchyOrder must be ['CELL','CLUSTER','GLOBAL']"
    );
    assert(vsAnnex.substrateStatus === "SIMULATION_ONLY", "VS substrateStatus must be SIMULATION_ONLY");
    assert(vsAnnex.evidenceOnly === true, "VS evidenceOnly must be true");
    assert(
      JSON.stringify(vsAnnex.allowedStages) ===
        JSON.stringify(["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"]),
      "VS allowedStages must be PROOF_EVIDENCE / ACCEPTANCE_REVIEW only"
    );
    assert(vsAnnex.annex !== null, "VS annex payload must be populated");

    results.push({
      id: "S7",
      name: "HTTP fail-closed checks + Virtual Silicon CELL->CLUSTER->GLOBAL hierarchy (SIMULATION_ONLY)",
      passed: true,
      detail:
        "503/401/200/GET verified; VS annex hierarchyOrder=['CELL','CLUSTER','GLOBAL'], substrateStatus=SIMULATION_ONLY, evidenceOnly=true",
    });
  } catch (err) {
    results.push({
      id: "S7",
      name: "HTTP fail-closed checks + Virtual Silicon CELL->CLUSTER->GLOBAL hierarchy (SIMULATION_ONLY)",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // S8: Zero forbidden imports & honest boundaries verification
  try {
    const m204Dir = path.join(REPO_ROOT, "src/lib/serverless-durable-control-state");
    const filesToCheck = [
      path.join(m204Dir, "contract.ts"),
      path.join(m204Dir, "store.ts"),
      path.join(m204Dir, "service.ts"),
      path.join(m204Dir, "http.ts"),
      path.join(m204Dir, "index.ts"),
      path.join(REPO_ROOT, "src/app/api/v1/orchestrator/durable-control-state/route.ts"),
    ];
    const forbiddenPatterns = [
      /from\s+["'][^"']*\/acv\b/,
      /from\s+["'][^"']*\/scp\b/,
      /from\s+["'][^"']*hw\/scp4d/,
      /from\s+["'][^"']*reports\//,
    ];
    for (const file of filesToCheck) {
      const content = fs.readFileSync(file, "utf8");
      for (const pat of forbiddenPatterns) {
        assert(!pat.test(content), "Forbidden import pattern matched in " + file);
      }
    }
    assert(req2Cert !== null, "req2Cert required for S8");
    const hb = (req2Cert as ServerlessDurableControlCertificate).payload.honestBoundaries;
    assert(hb.liveExecutionSubstrate === "CPU_LIVE", "liveExecutionSubstrate != CPU_LIVE");
    assert(hb.gpuTpuStatus === "NOT_AVAILABLE", "gpuTpuStatus != NOT_AVAILABLE");
    assert(hb.virtualSiliconStatus === "SIMULATION_ONLY", "virtualSiliconStatus != SIMULATION_ONLY");
    assert(hb.scp4dStatus === "STUB_ONLY", "scp4dStatus != STUB_ONLY");
    assert(hb.physicalChipStatus === "NOT_ESTABLISHED", "physicalChipStatus != NOT_ESTABLISHED");
    assert(hb.acquisitionGateStatus === "LOCKED (0 of 5)", "acquisitionGateStatus != LOCKED (0 of 5)");
    assert(hb.outboundExecuted === false, "outboundExecuted != false");
    assert(hb.humanApprovalExecuted === false, "humanApprovalExecuted != false");

    results.push({
      id: "S8",
      name: "Zero forbidden imports + honest boundaries verified",
      passed: true,
      detail:
        "0 imports from src/acv, src/scp, hw/scp4d, reports; 4D-SCP STUB_ONLY, Physical chip NOT_ESTABLISHED, Acquisition gate LOCKED (0 of 5)",
    });
  } catch (err) {
    results.push({
      id: "S8",
      name: "Zero forbidden imports + honest boundaries verified",
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  for (const r of results) {
    console.log((r.passed ? "[PASS] " : "[FAIL] ") + r.id + " — " + r.name + ": " + r.detail);
  }
  const passCount = results.filter((r) => r.passed).length;
  console.log("M204 SUMMARY: " + String(passCount) + "/" + String(results.length) + " PASS");

  await runOptionalLiveProdProbe();

  if (passCount !== results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("M204 verification crashed:", err);
  process.exit(1);
});
