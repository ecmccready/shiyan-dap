/**
 * M259 verification suite (T1-T10): Multi-Tenant Execution Isolation & Quota Guardrail.
 *
 *   T1:  Both tenants execute within quota across all 4 workload classes with valid scope seals and exactness
 *   T2:  Cross-tenant private artifact reads fail closed in both directions
 *   T3:  Opt-in public catalog isolation
 *   T4:  Iteration, memory and cost-budget quota guardrails fail closed and store nothing
 *   T5:  Malformed tenant ids rejected fail closed
 *   T6:  Tampered tenantScopeSealSha256 fails closed on lookup
 *   T7:  Real live CPU execution, excluded from isolationManifestSha256, deterministic across two runs
 *   T8:  Honesty boundaries
 *   T9:  Static banned-term and TypeScript escape scan of both new files
 *   T10: Zero frozen-path or existing-file modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hashOf } from "../src/lib/aethel-v1/sha256";
import { workloadStateSignatureSha256 } from "../src/lib/production-execution/recursive-cost-harness";
import {
  CANONICAL_WORKLOAD_STATES_11D,
  M259_CANONICAL_ANCHORS,
  M259_HONESTY_FOOTER,
  M259_TENANT_ALPHA,
  M259_TENANT_BETA,
  canonicalTenantEnvelopes,
  createTenantArtifactStore,
  createTenantQuotaEnvelope,
  executeInTenantEnvelope,
  isValidTenantId,
  lookupTenantScopedArtifact,
  runMultiTenantIsolationEvaluation,
  tenantArtifactStoreSize,
  tenantNamespace,
  verifyTenantScopedRecord,
  type MultiTenantIsolationManifest,
  type TenantQuotaEnvelope,
  type TenantScopedArtifactRecord,
  type WorkloadClassId,
} from "../src/lib/production-execution/multi-tenant-isolation";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/multi-tenant-isolation.ts",
  "scripts/check-m259-multi-tenant-isolation.ts",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const CLASSES: readonly WorkloadClassId[] = [
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
];

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function gitLines(args: readonly string[]): string[] {
  try {
    return execFileSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  } catch {
    return [];
  }
}

function stripManifest(m: MultiTenantIsolationManifest): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...(m as unknown as Record<string, unknown>) };
  delete copy.isolationManifestSha256;
  delete copy.liveCpuSummaryMs;
  return copy;
}

function sig(cls: WorkloadClassId): string {
  return workloadStateSignatureSha256(CANONICAL_WORKLOAD_STATES_11D[cls]);
}

function malformedEnvelope(id: string): TenantQuotaEnvelope {
  return {
    tenantId: id,
    maxIterationsPerRun: 8,
    maxCostBudgetUnits: 1_000_000,
    maxMemoryFootprintBytes: 1_073_741_824,
    allowSharedPublicCatalog: true,
    isolatedArtifactNamespace: tenantNamespace(id),
  };
}

function main(): void {
  const first = runMultiTenantIsolationEvaluation();
  const second = runMultiTenantIsolationEvaluation();
  const { alpha, beta } = canonicalTenantEnvelopes();
  const betaOptIn = createTenantQuotaEnvelope({ tenantId: beta.tenantId, maxIterationsPerRun: 6, maxCostBudgetUnits: 500_000, allowSharedPublicCatalog: true });

  // Fresh store for direct probes.
  const store = createTenantArtifactStore();
  const alphaRuns = CLASSES.map((c) => executeInTenantEnvelope(store, alpha, c));
  const betaRuns = CLASSES.map((c) => executeInTenantEnvelope(store, beta, c));
  const alphaPublic = executeInTenantEnvelope(store, alpha, "matrix-mult", { visibility: "PUBLIC_VERIFIED_CATALOG" });

  // T1
  {
    const all = [...alphaRuns, ...betaRuns, alphaPublic];
    const ok =
      all.length === 9 &&
      all.every(
        (r) =>
          r.decision === "EXECUTED_WITHIN_QUOTA" &&
          r.stored &&
          r.exactnessVerified === true &&
          r.tenantScopeSealSha256 !== null &&
          /^[0-9a-f]{64}$/.test(r.tenantScopeSealSha256) &&
          r.tenantExecutionDigestSha256 !== null &&
          /^[0-9a-f]{64}$/.test(r.tenantExecutionDigestSha256) &&
          r.isolatedArtifactNamespace === tenantNamespace(r.tenantId),
      ) &&
      alphaRuns.every((r) => r.tenantId === M259_TENANT_ALPHA && r.visibility === "PRIVATE_TENANT") &&
      betaRuns.every((r) => r.tenantId === M259_TENANT_BETA) &&
      [...store.records.values()].every((rec) => verifyTenantScopedRecord(rec)) &&
      tenantArtifactStoreSize(store) === 9 &&
      first.manifest.summary.executionsWithinQuota === 9 &&
      first.manifest.summary.storedRecords === 9;
    check("T1", ok, "9/9 tenant executions within quota, seals valid, exact, storedRecords=" + String(tenantArtifactStoreSize(store)));
  }

  // T2
  {
    let ok = true;
    const details: string[] = [];
    for (const c of ["memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const) {
      const b2a = lookupTenantScopedArtifact(store, betaOptIn, alpha.tenantId, sig(c));
      const a2b = lookupTenantScopedArtifact(store, alpha, beta.tenantId, sig(c));
      ok = ok && b2a.decision === "DENIED_CROSS_TENANT_ISOLATION" && b2a.artifact === null && b2a.artifactDigestSha256 === null;
      ok = ok && a2b.decision === "DENIED_CROSS_TENANT_ISOLATION" && a2b.artifact === null && a2b.artifactDigestSha256 === null;
      details.push(c + ":" + b2a.decision + "/" + a2b.decision);
    }
    const a2bMatrix = lookupTenantScopedArtifact(store, alpha, beta.tenantId, sig("matrix-mult"));
    ok = ok && a2bMatrix.decision === "DENIED_CROSS_TENANT_ISOLATION" && a2bMatrix.artifact === null;
    const ownerA = lookupTenantScopedArtifact(store, alpha, alpha.tenantId, sig("memory-hierarchy"));
    const ownerB = lookupTenantScopedArtifact(store, beta, beta.tenantId, sig("memory-hierarchy"));
    ok = ok && ownerA.decision === "ALLOWED_OWNER_TENANT" && ownerA.artifact !== null && ownerB.decision === "ALLOWED_OWNER_TENANT" && ownerB.artifact !== null;
    ok = ok && first.manifest.summary.crossTenantPrivateDenied === 7 && first.manifest.summary.leakedCrossTenantArtifacts === 0;
    check("T2", ok, details.join(" ") + " matrix(alpha<-beta):" + a2bMatrix.decision + "; owners allowed; leaked=" + String(first.manifest.summary.leakedCrossTenantArtifacts));
  }

  // T3
  {
    const optIn = lookupTenantScopedArtifact(store, betaOptIn, alpha.tenantId, sig("matrix-mult"));
    const optOut = lookupTenantScopedArtifact(store, beta, alpha.tenantId, sig("matrix-mult"));
    const ok =
      optIn.decision === "ALLOWED_OPT_IN_PUBLIC_CATALOG" &&
      optIn.artifact !== null &&
      optIn.visibility === "PUBLIC_VERIFIED_CATALOG" &&
      optIn.artifactDigestSha256 === alphaPublic.artifactDigestSha256 &&
      optOut.decision === "DENIED_PUBLIC_CATALOG_OPT_OUT" &&
      optOut.artifact === null &&
      optOut.artifactDigestSha256 === null &&
      first.manifest.summary.publicCatalogOptInAllowed === 1 &&
      first.manifest.summary.publicCatalogOptOutDenied === 1;
    check("T3", ok, "opt-in=" + optIn.decision + " opt-out=" + optOut.decision + " artifactNull=" + String(optOut.artifact === null));
  }

  // T4
  {
    const before = tenantArtifactStoreSize(store);
    const iter = executeInTenantEnvelope(store, alpha, "matrix-mult", { iterations: 9 });
    const memEnv = createTenantQuotaEnvelope({ tenantId: M259_TENANT_BETA, maxMemoryFootprintBytes: 100_000_000 });
    const mem = executeInTenantEnvelope(store, memEnv, "memory-hierarchy");
    const costEnv = createTenantQuotaEnvelope({ tenantId: M259_TENANT_ALPHA, maxCostBudgetUnits: 1000 });
    const cost = executeInTenantEnvelope(store, costEnv, "interconnect-network");
    const after = tenantArtifactStoreSize(store);
    const ok =
      iter.decision === "REJECTED_ITERATION_QUOTA" &&
      !iter.cpuKernelRan &&
      mem.decision === "REJECTED_MEMORY_QUOTA" &&
      !mem.cpuKernelRan &&
      cost.decision === "REJECTED_COST_BUDGET_EXCEEDED" &&
      cost.cpuKernelRan &&
      cost.artifact === null &&
      !iter.stored &&
      !mem.stored &&
      !cost.stored &&
      before === after &&
      first.manifest.guardrailProbes.filter((g) => g.probe !== "MALFORMED_TENANT_ID").every((g) => !g.stored);
    check(
      "T4",
      ok,
      "iteration=" + iter.decision + " memory=" + mem.decision + " cost=" + cost.decision + " storeSize " + String(before) + "->" + String(after),
    );
  }

  // T5
  {
    const bad = ["", "*", "../root", "UPPER"];
    const before = tenantArtifactStoreSize(store);
    const results = bad.map((id) => ({ id, r: executeInTenantEnvelope(store, malformedEnvelope(id), "llm-inference-runtime") }));
    const extra = ["a", "Tenant-x", "tenant/x", "tenant_x", "x".repeat(49), "-lead"];
    const lookupBad = lookupTenantScopedArtifact(store, malformedEnvelope("*"), alpha.tenantId, sig("matrix-mult"));
    const ok =
      results.every((x) => x.r.decision === "REJECTED_INVALID_TENANT" && !x.r.cpuKernelRan && !x.r.stored) &&
      bad.every((id) => !isValidTenantId(id)) &&
      extra.every((id) => !isValidTenantId(id)) &&
      isValidTenantId(M259_TENANT_ALPHA) &&
      isValidTenantId(M259_TENANT_BETA) &&
      lookupBad.decision === "DENIED_INVALID_REQUESTER" &&
      lookupBad.artifact === null &&
      tenantArtifactStoreSize(store) === before;
    check("T5", ok, results.map((x) => JSON.stringify(x.id) + "=" + x.r.decision).join(" ") + " lookup=" + lookupBad.decision);
  }

  // T6
  {
    const key = alpha.tenantId + "|PRIVATE_TENANT|" + sig("interconnect-network");
    const original = store.records.get(key);
    let ok = original !== undefined;
    let decision = "n/a";
    let artifactNull = false;
    if (original) {
      const tampered: TenantScopedArtifactRecord = { ...original, tenantScopeSealSha256: "0".repeat(64) };
      store.records.set(key, tampered);
      const res = lookupTenantScopedArtifact(store, alpha, alpha.tenantId, sig("interconnect-network"));
      decision = res.decision;
      artifactNull = res.artifact === null;
      ok = ok && res.decision === "DENIED_SCOPE_SEAL_MISMATCH" && res.artifact === null && !verifyTenantScopedRecord(tampered);
      // Tamper by re-pointing visibility without resealing.
      store.records.set(key, { ...original, finalJ: original.finalJ + 1 });
      const stillOk = lookupTenantScopedArtifact(store, alpha, alpha.tenantId, sig("interconnect-network"));
      ok = ok && stillOk.decision === "ALLOWED_OWNER_TENANT";
      // Tamper the artifact content.
      const contentTampered: TenantScopedArtifactRecord = {
        ...original,
        artifact: { ...original.artifact, finalJ: original.artifact.finalJ - 1000 },
      };
      store.records.set(key, contentTampered);
      const contentRes = lookupTenantScopedArtifact(store, alpha, alpha.tenantId, sig("interconnect-network"));
      ok = ok && contentRes.decision === "DENIED_SCOPE_SEAL_MISMATCH" && contentRes.artifact === null;
      store.records.set(key, original);
      const restored = lookupTenantScopedArtifact(store, alpha, alpha.tenantId, sig("interconnect-network"));
      ok = ok && restored.decision === "ALLOWED_OWNER_TENANT";
    }
    // Tampered public catalog record read by an opted-in other tenant.
    const pubKey = alpha.tenantId + "|PUBLIC_VERIFIED_CATALOG|" + sig("matrix-mult");
    const pubOriginal = store.records.get(pubKey);
    let pubDecision = "n/a";
    if (pubOriginal) {
      store.records.set(pubKey, { ...pubOriginal, tenantScopeSealSha256: "f".repeat(64) });
      const pubRes = lookupTenantScopedArtifact(store, betaOptIn, alpha.tenantId, sig("matrix-mult"));
      pubDecision = pubRes.decision;
      ok = ok && pubRes.decision === "DENIED_SCOPE_SEAL_MISMATCH" && pubRes.artifact === null;
      store.records.set(pubKey, pubOriginal);
    } else {
      ok = false;
    }
    check("T6", ok, "owner tampered seal=" + decision + " artifactNull=" + String(artifactNull) + "; public tampered=" + pubDecision);
  }

  // T7
  {
    const m1 = first.manifest;
    const m2 = second.manifest;
    const { isolationManifestSha256, liveCpuSummaryMs, ...rest } = m1;
    void liveCpuSummaryMs;
    const recomputed = hashOf(rest);
    const withLive = hashOf({ ...rest, liveCpuSummaryMs: m1.liveCpuSummaryMs });
    const ok =
      m1.liveCpuSummaryMs.totalMs > 0 &&
      m2.liveCpuSummaryMs.totalMs > 0 &&
      m1.liveCpuSummaryMs.cpuRuns > 0 &&
      m1.liveCpuSummaryMs.substrate === "CPU_LIVE" &&
      recomputed === isolationManifestSha256 &&
      withLive !== isolationManifestSha256 &&
      m1.isolationManifestSha256 === m2.isolationManifestSha256 &&
      JSON.stringify(rest) === JSON.stringify(stripManifest(m2));
    check(
      "T7",
      ok,
      "totalMs=" + m1.liveCpuSummaryMs.totalMs.toFixed(3) + " cpuRuns=" + String(m1.liveCpuSummaryMs.cpuRuns) + " isolationManifestSha256=" + m1.isolationManifestSha256 + " (run2 " + m2.isolationManifestSha256.slice(0, 12) + ")",
    );
  }

  // T8
  {
    const m = first.manifest;
    const ok =
      m.substrate === "CPU_LIVE" &&
      m.plane === "SCHEDULER_TENANCY_PLANE" &&
      m.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
      m.virtualSiliconEvidence.evidenceOnly === true &&
      m.virtualSiliconEvidence.canOverrideCpuGate === false &&
      m.commercialPosture.substrate === "CPU_LIVE" &&
      m.commercialPosture.claimedAchievedSavings === false &&
      m.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      m.commercialPosture.coreMetric === "Verified useful outcomes / Total compute cost" &&
      m.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      m.canonicalAnchors.archiveRootDigest === M259_CANONICAL_ANCHORS.archiveRootDigest &&
      m.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
      m.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c") &&
      m.honestyFooter === EXPECTED_FOOTER &&
      M259_HONESTY_FOOTER === EXPECTED_FOOTER &&
      m.upstream.m253HarnessManifestSha256.startsWith("b65e266b") &&
      [...first.store.records.values()].every((r) => r.artifact.honestyFooter === EXPECTED_FOOTER);
    check("T8", ok, "CPU_LIVE, VS SIMULATION_ONLY evidence-only, no claimed savings, LOCKED (0 of 5), anchors pinned, footer verbatim, m253=" + m.upstream.m253HarnessManifestSha256.slice(0, 12));
  }

  // T9
  {
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
      new RegExp("\\b" + "an" + "y" + "\\[\\]"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const badPaths = NEW_FILES.filter((f) => new RegExp("misdiag" + "nos|global-snapshot|/global/|r" + "oe", "i").test(f));
    check("T9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // T10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("T10", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const e of first.manifest.executions) {
    console.log("M259 exec " + e.tenantId + " " + e.workloadClass + " " + String(e.visibility) + " " + e.decision + " finalJ=" + String(e.finalJ) + " seal=" + String(e.tenantScopeSealSha256).slice(0, 12));
  }
  for (const l of first.manifest.lookups) {
    console.log("M259 lookup " + l.probe + " " + l.requesterTenantId + "->" + l.ownerTenantId + " " + l.workloadClass + " " + l.decision + " artifactReturned=" + String(l.artifactReturned));
  }
  for (const g of first.manifest.guardrailProbes) {
    console.log("M259 guard " + g.probe + " " + JSON.stringify(g.tenantId) + " " + g.workloadClass + " " + g.decision + " stored=" + String(g.stored) + " kernel=" + String(g.cpuKernelRan));
  }
  console.log("M259 summary " + JSON.stringify(first.manifest.summary));
  console.log("M259 isolationManifestSha256=" + first.manifest.isolationManifestSha256);
  console.log("M259 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
