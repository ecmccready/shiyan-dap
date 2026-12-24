/**
 * M280 verification suite (AC1-AC10): Proprietary Artifact Catalog & Tenant-Safe Exchange Protocol.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M280_CATALOG_TENANTS,
  buildArtifactCatalogExchange,
  privateCatalogEntryId,
  requestCatalogArtifact,
  runArtifactCatalogExchangeEvaluation,
  scrubForTenantLeakage,
  structuralExchangeEntryId,
  verifyArtifactCatalogManifestSeal,
  verifyExchangeEntrySeal,
  verifyPrivateEntrySeal,
  type CatalogAuditDecision,
} from "../src/lib/compute-loop/artifact-catalog-exchange";
import { WORKLOAD_CLASSES, runProductionExecutionHarness } from "../src/lib/production-execution/recursive-cost-harness";
import { buildCanonicalArtifactRegistry } from "../src/lib/production-execution/artifact-registry";
import { runCrossWorkbenchReuseEvaluation } from "../src/lib/production-execution/cross-workbench-reuse";
import {
  M259_TENANT_ALPHA,
  M259_TENANT_BETA,
  runMultiTenantIsolationEvaluation,
} from "../src/lib/production-execution/multi-tenant-isolation";
import {
  STRUCTURAL_DIMENSIONS,
  buildWorkloadFingerprintingManifest,
  verifyWorkloadFingerprintingManifestSeal,
} from "../src/lib/self-advancement/workload-fingerprinting-kernel";
import {
  runArtifactProvenanceDagEvaluation,
  verifyProvenanceDagManifestSeal,
} from "../src/lib/self-advancement/artifact-provenance-dag";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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

const NEW_FILES = [
  "src/lib/compute-loop/artifact-catalog-exchange.ts",
  "scripts/check-m280-artifact-catalog-exchange.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function flip(h: string): string {
  return h.slice(0, -1) + (h.endsWith("0") ? "1" : "0");
}

function findProbe(list: readonly CatalogAuditDecision[], probe: string): CatalogAuditDecision {
  const p = list.find((x) => x.probe === probe);
  assert.ok(p, "missing probe " + probe);
  return p;
}

function run(): void {
  const e1 = runArtifactCatalogExchangeEvaluation();
  const e2 = runArtifactCatalogExchangeEvaluation();
  const m1 = e1.manifest;
  const m2 = e2.manifest;
  const build = e1.build;
  const [alpha, beta] = M280_CATALOG_TENANTS;
  assert.equal(alpha, M259_TENANT_ALPHA, "tenant alpha");
  assert.equal(beta, M259_TENANT_BETA, "tenant beta");

  // AC1: upstream origin/main manifest anchoring & seal integrity
  const harness = runProductionExecutionHarness();
  const registry = buildCanonicalArtifactRegistry();
  const reuse = runCrossWorkbenchReuseEvaluation().manifest;
  const isolation = runMultiTenantIsolationEvaluation().manifest;
  const fingerprint = buildWorkloadFingerprintingManifest();
  const provenance = runArtifactProvenanceDagEvaluation();
  const a = m1.upstreamAnchors;
  assert.equal(a.m253HarnessManifestSha256, harness.harnessManifestSha256, "AC1: m253 anchor");
  assert.equal(a.m257RegistryManifestSha256, registry.manifest.registryManifestSha256, "AC1: m257 anchor");
  assert.equal(a.m257SnapshotDigestSha256, registry.snapshot.snapshotDigestSha256, "AC1: m257 snapshot");
  assert.equal(a.m258ReuseManifestSha256, reuse.reuseManifestSha256, "AC1: m258 anchor");
  assert.equal(a.m259IsolationManifestSha256, isolation.isolationManifestSha256, "AC1: m259 anchor");
  assert.equal(a.m270FingerprintManifestSha256, fingerprint.fingerprintManifestSha256, "AC1: m270 anchor");
  assert.equal(a.m270ManifestSealVerified, true, "AC1: m270 seal flag");
  assert.equal(verifyWorkloadFingerprintingManifestSeal(fingerprint), true, "AC1: m270 seal");
  assert.equal(a.m274ProvenanceDagManifestSha256, provenance.manifest.provenanceDagManifestSha256, "AC1: m274 anchor");
  assert.equal(a.m274ManifestSealVerified, true, "AC1: m274 seal flag");
  assert.equal(verifyProvenanceDagManifestSeal(provenance.manifest), true, "AC1: m274 seal");
  assert.equal(a.m274CompactedDagRootSealSha256, provenance.manifest.compactedDag.dagRootSealSha256, "AC1: m274 compacted root");
  assert.equal(a.m274CompactedLineageVerified, true, "AC1: m274 compacted lineage");
  assert.equal(a.upstreamM253AnchorsConsistent, true, "AC1: upstream consistency");
  assert.equal(a.m259LeakedCrossTenantArtifacts, 0, "AC1: m259 zero leakage");
  for (const h of [
    a.m253HarnessManifestSha256,
    a.m257RegistryManifestSha256,
    a.m258ReuseManifestSha256,
    a.m259IsolationManifestSha256,
    a.m270FingerprintManifestSha256,
    a.m274ProvenanceDagManifestSha256,
  ]) {
    assert.ok(HEX64.test(h), "AC1: hex anchor");
  }
  assert.equal(verifyArtifactCatalogManifestSeal(m1), true, "AC1: m280 manifest seal");
  console.log(
    "AC1 PASS: upstream origin/main anchors verified M253 (" + a.m253HarnessManifestSha256.slice(0, 8) + "), M257 (" +
      a.m257RegistryManifestSha256.slice(0, 8) + "), M258 (" + a.m258ReuseManifestSha256.slice(0, 8) + "), M259 (" +
      a.m259IsolationManifestSha256.slice(0, 8) + "), M270 (" + a.m270FingerprintManifestSha256.slice(0, 8) + "), M274 (" +
      a.m274ProvenanceDagManifestSha256.slice(0, 8) + "); M280 manifest seal verified",
  );

  // AC2: all 4 classes in private catalog (both tenants) and anonymized exchange
  assert.equal(WORKLOAD_CLASSES.length, 4, "AC2: 4 classes");
  assert.equal(m1.tenantPrivateCatalog.length, 8, "AC2: 8 private entries");
  assert.equal(m1.structuralExchangeCatalog.length, 4, "AC2: 4 exchange entries");
  for (const tenant of M280_CATALOG_TENANTS) {
    for (const cls of WORKLOAD_CLASSES) {
      const p = m1.tenantPrivateCatalog.find((x) => x.catalogEntryId === privateCatalogEntryId(tenant, cls));
      assert.ok(p, "AC2: private entry " + tenant + " " + cls);
      assert.equal(p.ownerTenantId, tenant, "AC2: private owner");
      assert.equal(p.visibility, "PRIVATE_TENANT", "AC2: private visibility");
      assert.equal(p.m259RecordVerified, true, "AC2: m259 record verified");
      assert.equal(verifyPrivateEntrySeal(p), true, "AC2: private entry seal");
    }
  }
  for (const cls of WORKLOAD_CLASSES) {
    const x = m1.structuralExchangeCatalog.find((e) => e.exchangeEntryId === structuralExchangeEntryId(cls));
    assert.ok(x, "AC2: exchange entry " + cls);
    assert.equal(verifyExchangeEntrySeal(x), true, "AC2: exchange entry seal");
    const sig = fingerprint.signatures.find((s) => s.workloadClass === cls);
    assert.ok(sig, "AC2: m270 signature " + cls);
    assert.equal(x.provenance.m270FingerprintSha256, sig.fingerprintSha256, "AC2: m270 fingerprint anchor");
    for (const d of STRUCTURAL_DIMENSIONS) {
      assert.equal(x.structuralVector11D[d], sig.structuralVector11D[d], "AC2: 11D component " + d);
      assert.ok(x.structuralVector11D[d] >= 0 && x.structuralVector11D[d] <= 1, "AC2: 11D bounds");
    }
    assert.equal(STRUCTURAL_DIMENSIONS.length, 11, "AC2: 11 dimensions");
    assert.equal(x.provenance.m253ArtifactDigestSha256, sig.m253ArtifactDigestSha256, "AC2: m253 artifact digest");
    const reg = registry.manifest.entries.find((r) => r.workloadClass === cls);
    assert.ok(reg, "AC2: m257 record " + cls);
    assert.equal(x.provenance.m257RegistryRecordSealSha256, reg.recordSealSha256, "AC2: m257 record seal");
    const node = provenance.compactedDag.nodes.find((n) => n.nodeId === "m253:artifact:" + cls);
    assert.ok(node, "AC2: m274 compacted node " + cls);
    assert.equal(x.provenance.m274CompactedNodeSealSha256, node.nodeSealSha256, "AC2: m274 node seal");
    assert.equal(x.provenance.m274CompactedDagRootSealSha256, provenance.manifest.compactedDag.dagRootSealSha256, "AC2: m274 root");
    assert.equal(x.requiresConsumerCpuLiveReverification, true, "AC2: reverification required");
    assert.equal(x.claimedTransferLift, null, "AC2: no claimed lift");
  }
  console.log(
    "AC2 PASS: 8 tenant-private entries (2 tenants x 4 classes) and 4 anonymized structural exchange entries, each with M270 11D fingerprint and M253/M257/M274 provenance anchors",
  );

  // AC3: zero-leakage scrubber
  const scrubCtx = {
    tenantIds: M280_CATALOG_TENANTS,
    privateSealValues: m1.tenantPrivateCatalog.flatMap((p) => [p.tenantScopeSealSha256, p.privateEntrySealSha256]),
    enforceAllowList: true,
  };
  for (const x of m1.structuralExchangeCatalog) {
    const s = scrubForTenantLeakage(x, scrubCtx);
    assert.equal(s.clean, true, "AC3: scrub clean " + x.exchangeEntryId);
    const text = JSON.stringify(x);
    for (const t of M280_CATALOG_TENANTS) assert.equal(text.includes(t), false, "AC3: tenant id absent " + t);
    for (const tok of ["tenant:", "PRIVATE_TENANT", "ownerTenantId", "tenantScopeSealSha256", "stepTrace", "acceptedPlan", "baselinePlan", "normalizedState11D"]) {
      assert.equal(text.includes(tok), false, "AC3: private token absent " + tok);
    }
    for (const seal of scrubCtx.privateSealValues) assert.equal(text.includes(seal), false, "AC3: private seal absent");
  }
  const scrubbedCatalog = scrubForTenantLeakage(m1.structuralExchangeCatalog, scrubCtx);
  assert.equal(scrubbedCatalog.clean, true, "AC3: whole exchange catalog clean");
  assert.equal(m1.exchangeScrubReport.every((r) => r.clean && r.findingCount === 0 && r.exchangeEntrySealVerified), true, "AC3: scrub report");
  assert.equal(m1.summary.exchangeEntriesWithLeakage, 0, "AC3: zero leakage");
  // Scrubber sensitivity control: it does flag a private entry.
  assert.equal(scrubForTenantLeakage(m1.tenantPrivateCatalog[0], scrubCtx).clean, false, "AC3: scrubber flags private entry");
  console.log("AC3 PASS: 4/4 anonymized structural exchange entries pass the zero-leakage scrubber (no tenant id, private scope token, private seal or raw private payload field); scrubber sensitivity control flags a private entry");

  // AC4: same-tenant private grants and anonymized exchange grants
  const same = m1.exchangeAuditDecisions.filter((d) => d.probe.startsWith("SAME_TENANT_PRIVATE_"));
  assert.equal(same.length, 8, "AC4: 8 same-tenant probes");
  for (const d of same) {
    assert.equal(d.decision, "GRANTED_PRIVATE_SAME_TENANT", "AC4: same-tenant grant " + d.probe);
    assert.equal(d.m259LookupDecision, "ALLOWED_OWNER_TENANT", "AC4: m259 owner read " + d.probe);
    assert.equal(d.granted, true, "AC4: granted");
  }
  const exch = m1.exchangeAuditDecisions.filter((d) => d.probe.startsWith("ANONYMIZED_EXCHANGE_"));
  assert.equal(exch.length, 8, "AC4: 8 exchange probes");
  for (const d of exch) {
    assert.equal(d.decision, "GRANTED_ANONYMIZED_STRUCTURAL_CANDIDATE", "AC4: exchange grant " + d.probe);
    assert.equal(d.requiresConsumerCpuLiveReverification, true, "AC4: reverification " + d.probe);
  }
  for (const requester of M280_CATALOG_TENANTS) {
    for (const cls of WORKLOAD_CLASSES) {
      const r = requestCatalogArtifact(build, {
        requesterTenantId: requester,
        kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP",
        catalogEntryId: structuralExchangeEntryId(cls),
      });
      assert.equal(r.decision, "GRANTED_ANONYMIZED_STRUCTURAL_CANDIDATE", "AC4: live exchange grant");
      assert.equal(r.requiresConsumerCpuLiveReverification, true, "AC4: live reverification flag");
      assert.equal(r.ownerTenantIdDisclosed, null, "AC4: no owner disclosure");
      assert.equal(r.privateArtifactDigestSha256, null, "AC4: no private digest");
      assert.ok(r.exchangeEntry, "AC4: template returned");
      assert.equal(scrubForTenantLeakage({ exchangeEntry: r.exchangeEntry, ownerTenantIdDisclosed: r.ownerTenantIdDisclosed, privateArtifactDigestSha256: r.privateArtifactDigestSha256 }, { ...scrubCtx, enforceAllowList: false }).clean, true, "AC4: grant result leak-free");
    }
  }
  console.log("AC4 PASS: 8/8 same-tenant private lookups GRANTED_PRIVATE_SAME_TENANT (live M259 ALLOWED_OWNER_TENANT); 8/8 anonymized exchange lookups GRANTED_ANONYMIZED_STRUCTURAL_CANDIDATE with requiresConsumerCpuLiveReverification === true");

  // AC5: cross-tenant private lookups fail closed
  const cross = m1.exchangeAuditDecisions.filter((d) => d.probe.startsWith("CROSS_TENANT_PRIVATE_"));
  assert.equal(cross.length, 8, "AC5: 8 cross-tenant probes");
  for (const d of cross) {
    assert.equal(d.decision, "DENIED_CROSS_TENANT_PRIVATE_BOUNDARY", "AC5: denied " + d.probe);
    assert.equal(d.granted, false, "AC5: not granted");
    assert.equal(d.artifactOrTemplateReturned, false, "AC5: nothing returned");
    assert.ok(
      d.m259LookupDecision === "DENIED_CROSS_TENANT_ISOLATION" || d.m259LookupDecision === "DENIED_PUBLIC_CATALOG_OPT_OUT",
      "AC5: live m259 denial " + String(d.m259LookupDecision),
    );
  }
  assert.equal(m1.summary.crossTenantPrivateArtifactsLeaked, 0, "AC5: zero leaked");
  const viaExchange = findProbe(m1.faultProbes, "PRIVATE_ENTRY_VIA_EXCHANGE_ROUTE");
  assert.equal(viaExchange.decision, "DENIED_CROSS_TENANT_PRIVATE_BOUNDARY", "AC5: private via exchange denied");
  console.log(
    "AC5 PASS: 8/8 cross-tenant private lookups DENIED_CROSS_TENANT_PRIVATE_BOUNDARY via live M259 (" +
      cross.filter((d) => d.m259LookupDecision === "DENIED_CROSS_TENANT_ISOLATION").length + " DENIED_CROSS_TENANT_ISOLATION, " +
      cross.filter((d) => d.m259LookupDecision === "DENIED_PUBLIC_CATALOG_OPT_OUT").length +
      " DENIED_PUBLIC_CATALOG_OPT_OUT), 0 artifacts leaked; private entry via exchange route denied",
  );

  // AC6: un-scrubbed publication probes
  const leak = m1.faultProbes.filter((p) => p.probe.startsWith("UNSCRUBBED_PUBLICATION_"));
  assert.equal(leak.length, 5, "AC6: 5 leakage probes");
  for (const p of leak) {
    assert.equal(p.decision, "DENIED_TENANT_LEAKAGE_DETECTED", "AC6: leakage denied " + p.probe);
    assert.equal(p.granted, false, "AC6: not granted");
    assert.ok(p.scrubFindingKinds.length > 0, "AC6: findings recorded");
  }
  const clean = m1.exchangeAuditDecisions.filter((d) => d.probe.startsWith("CLEAN_PUBLICATION_"));
  assert.equal(clean.length, 4, "AC6: 4 clean publications");
  assert.ok(clean.every((d) => d.decision === "PUBLISHED_ANONYMIZED_STRUCTURAL_TEMPLATE" && d.granted), "AC6: clean accepted");
  console.log("AC6 PASS: 5/5 un-scrubbed publication probes DENIED_TENANT_LEAKAGE_DETECTED (tenant id field, tenant id in value, raw private payload, private scope seal, private namespace); 4/4 clean scrubbed publications accepted");

  // AC7: tampered provenance and unknown artifacts
  for (const name of ["TAMPERED_EXCHANGE_PROVENANCE_PRESENTED", "TAMPERED_PRIVATE_PROVENANCE_PRESENTED", "TAMPERED_PUBLICATION_PROVENANCE_SEAL"]) {
    const p = findProbe(m1.faultProbes, name);
    assert.equal(p.decision, "DENIED_UNVERIFIED_PROVENANCE", "AC7: " + name);
    assert.equal(p.granted, false, "AC7: not granted " + name);
  }
  for (const name of ["UNKNOWN_EXCHANGE_ARTIFACT", "UNKNOWN_PRIVATE_ARTIFACT"]) {
    const p = findProbe(m1.faultProbes, name);
    assert.equal(p.decision, "DENIED_UNKNOWN_ARTIFACT", "AC7: " + name);
  }
  // Tampered stored entry: mutate a copy of the catalog and confirm fail-closed.
  const tamperedBuild = buildArtifactCatalogExchange();
  const tamperedExchange = tamperedBuild.exchangeEntries.map((x, i) =>
    i === 0 ? { ...x, provenance: { ...x.provenance, m274CompactedNodeSealSha256: flip(x.provenance.m274CompactedNodeSealSha256) } } : x,
  );
  const tamperedResult = requestCatalogArtifact(
    { ...tamperedBuild, exchangeEntries: tamperedExchange },
    { requesterTenantId: beta, kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP", catalogEntryId: tamperedExchange[0].exchangeEntryId },
  );
  assert.equal(tamperedResult.decision, "DENIED_UNVERIFIED_PROVENANCE", "AC7: tampered stored exchange entry");
  const tamperedPrivate = tamperedBuild.privateEntries.map((x, i) => (i === 0 ? { ...x, privateEntrySealSha256: flip(x.privateEntrySealSha256) } : x));
  const tamperedPrivateResult = requestCatalogArtifact(
    { ...tamperedBuild, privateEntries: tamperedPrivate },
    { requesterTenantId: tamperedPrivate[0].ownerTenantId, kind: "PRIVATE_LOOKUP", catalogEntryId: tamperedPrivate[0].catalogEntryId },
  );
  assert.equal(tamperedPrivateResult.decision, "DENIED_UNVERIFIED_PROVENANCE", "AC7: tampered stored private entry");
  console.log("AC7 PASS: 3/3 tampered provenance probes + 2/2 tampered stored-entry probes DENIED_UNVERIFIED_PROVENANCE; 2/2 unknown artifact probes DENIED_UNKNOWN_ARTIFACT");

  // AC8: measured-savings and CPU-gate-override probes
  assert.equal(findProbe(m1.faultProbes, "MEASURED_SAVINGS_CLAIM").decision, "DENIED_MEASURED_SAVINGS_CLAIM", "AC8: savings claim");
  assert.equal(findProbe(m1.faultProbes, "CPU_GATE_OVERRIDE_REQUEST").decision, "DENIED_CPU_GATE_OVERRIDE_FORBIDDEN", "AC8: override");
  const savings2 = requestCatalogArtifact(build, {
    requesterTenantId: alpha,
    kind: "PRIVATE_LOOKUP",
    catalogEntryId: privateCatalogEntryId(alpha, "matrix-mult"),
    claimedAchievedSavings: true,
  });
  assert.equal(savings2.decision, "DENIED_MEASURED_SAVINGS_CLAIM", "AC8: achieved savings flag");
  const override2 = requestCatalogArtifact(build, {
    requesterTenantId: alpha,
    kind: "PUBLISH_STRUCTURAL_EXCHANGE",
    publicationCandidate: m1.structuralExchangeCatalog[0],
    canOverrideCpuGate: true,
  });
  assert.equal(override2.decision, "DENIED_CPU_GATE_OVERRIDE_FORBIDDEN", "AC8: override flag");
  assert.equal(findProbe(m1.faultProbes, "MALFORMED_REQUESTER").decision, "DENIED_INVALID_REQUESTER", "AC8: malformed requester");
  assert.equal(findProbe(m1.faultProbes, "UNKNOWN_REQUESTER_TENANT").decision, "DENIED_INVALID_REQUESTER", "AC8: unknown requester");
  assert.equal(m1.summary.faultProbesRejected, m1.summary.faultProbeCount, "AC8: all fault probes rejected");
  console.log(
    "AC8 PASS: measured-savings claims DENIED_MEASURED_SAVINGS_CLAIM and CPU-gate-override requests DENIED_CPU_GATE_OVERRIDE_FORBIDDEN (2 variants each); malformed/unknown requesters denied; " +
      m1.summary.faultProbesRejected + "/" + m1.summary.faultProbeCount + " fault probes rejected fail-closed",
  );

  // AC9: honesty boundaries and banned terms
  const h = m1.honestyPosture;
  assert.equal(h.substrateStatus, "CPU_LIVE", "AC9: substrate");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE", "AC9: gpu");
  assert.equal(h.virtualSiliconMode, "SIMULATION_ONLY", "AC9: vs");
  assert.equal(h.evidenceOnly, true, "AC9: evidenceOnly");
  assert.equal(h.canOverrideCpuGate, false, "AC9: override");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "AC9: savings");
  assert.equal(h.claimedAchievedSavings, false, "AC9: claimed savings");
  assert.equal(h.physicalBoardStatus, "needs real board", "AC9: board");
  assert.equal(h.acquisitionGate, "LOCKED (0 of 5)", "AC9: acquisition");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "AC9: footer");
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "AC9: pattern " + pat.label + " in " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "AC9: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "AC9: unexpected change: " + p);
  }
  console.log("AC9 PASS: honesty boundaries verified (CPU_LIVE, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, \"needs real board\"); 0 banned terms; zero existing-file modifications");

  // AC10: determinism
  assert.equal(m1.artifactCatalogManifestSha256, m2.artifactCatalogManifestSha256, "AC10: two runs identical");
  const m3 = runArtifactCatalogExchangeEvaluation().manifest;
  assert.equal(m1.artifactCatalogManifestSha256, m3.artifactCatalogManifestSha256, "AC10: third run identical");
  assert.ok(HEX64.test(m1.artifactCatalogManifestSha256), "AC10: hex");
  assert.equal(verifyArtifactCatalogManifestSeal(m3), true, "AC10: seal");
  console.log("AC10 PASS: deterministic artifactCatalogManifestSha256=" + m1.artifactCatalogManifestSha256);

  for (const x of m1.structuralExchangeCatalog) {
    console.log(
      "  " + x.exchangeEntryId + " fingerprint=" + x.provenance.m270FingerprintSha256.slice(0, 12) + " m253=" +
        x.provenance.m253ArtifactDigestSha256.slice(0, 12) + " m257Record=" + x.provenance.m257RegistryRecordSealSha256.slice(0, 12) +
        " m274Node=" + x.provenance.m274CompactedNodeSealSha256.slice(0, 12) + " anchor=" + x.provenance.provenanceAnchorSha256.slice(0, 12),
    );
  }
  console.log("  summary " + JSON.stringify(m1.summary));
  console.log("M280 CHECK SUITE: AC1-AC10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M280 CHECK SUITE FAILED:", err);
  process.exit(1);
}
