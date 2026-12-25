/**
 * M359 verification suite (WL359_1-WL359_10): Compounding Verified Playbook & Artifact Reuse Registry.
 * PR 12 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M359_COMPOUNDING_FOLLOW_UPS,
  M359_CONTRACT,
  M359_EMPTY_REGISTRY,
  M359_FIFTH_ACQUIRED_WORKLOAD,
  M359_HONESTY,
  M359_NEW_FILES,
  M359_REFERENCE_WINNING_STRATEGIES,
  buildM359CanonicalPlaybookRegistry,
  buildM359VerifiedPlaybookRegistryManifest,
  buildVerifiedPlaybookEntry,
  canonicalJson,
  computeEntryDigest,
  computePlaybookId,
  computeRegistryRoot,
  computeWinningStrategyDigest,
  lookupPlaybookForAcquiredWorkload,
  recordVerifiedReuse,
  registerVerifiedPlaybook,
  sha256Hex,
  signatureKey,
  verifyRegistryIntegrity,
  type AcquiredWorkloadConstraintSignature,
  type M359RegistrationRejectionCode,
  type VerifiedPlaybookRegistry,
  type VerifiedStrategyPlaybookEntry,
} from "../src/lib/agent-workload-loop/m359-verified-playbook-registry";
import { admitAgentAcquiredWorkload } from "../src/lib/agent-workload-loop/m348-agent-workload-intake";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const HEX64 = /^[0-9a-f]{64}$/;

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
  "src/lib/distributed-fabric/",
  "src/lib/agent-workload-loop/m348-",
  "src/lib/agent-workload-loop/m349-",
  "src/lib/agent-workload-loop/m350-",
  "src/lib/agent-workload-loop/m351-",
  "src/app/page.tsx",
  ".github/workflows/",
];

type Mutable = Record<string, unknown>;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
function flipHex(d: string): string {
  return (d[0] === "0" ? "1" : "0") + d.slice(1);
}

/** Mutates an entry; re-seals entryDigestSha256 unless keepDigest is set. */
function mutate(base: VerifiedStrategyPlaybookEntry, patch: Mutable, keepDigest = false): Mutable {
  const m: Mutable = { ...clone(base), ...patch };
  if (!keepDigest) m.entryDigestSha256 = computeEntryDigest(m);
  return m;
}

/** Re-keys a mutated entry (strategy/signature change) and re-seals it. */
function rekey(m: Mutable): Mutable {
  m.winningStrategyDigestSha256 = computeWinningStrategyDigest(m.verifiedWinningStrategy);
  m.playbookId = computePlaybookId({
    constraintFamily: m.constraintFamily,
    dominantBottleneck: m.dominantBottleneck,
    regimeFamily: m.regimeFamily,
    winningStrategyDigestSha256: m.winningStrategyDigestSha256,
  });
  m.entryDigestSha256 = computeEntryDigest(m);
  return m;
}

interface Probe {
  readonly label: string;
  readonly registry?: VerifiedPlaybookRegistry;
  readonly input: unknown;
  readonly expectReason?: M359RegistrationRejectionCode;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};

  // WL359_1 contract + independent mergeability
  assert.equal(M359_CONTRACT, "aethel.agent-workload-loop.m359-verified-playbook-registry/1", "WL359_1: contract");
  for (const f of M359_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/from\s+["'][^"']*m3(5[2-8])/.test(text), false, "WL359_1: no import from open M352-M358 " + f);
    assert.equal(/import\(/.test(text), false, "WL359_1: no dynamic import " + f);
  }
  const libText = readFileSync(path.join(ROOT, M359_NEW_FILES[0]), "utf8");
  for (const dep of ["m328-system-value-ledger", "m348-agent-workload-intake", "m350-constraint-graph-classifier", "m351-workload-verification-oracle"]) {
    assert.ok(libText.includes(dep), "WL359_1: live import " + dep);
    assert.equal(git("ls-tree --name-only origin/main -- src/lib/").length >= 0, true);
  }
  for (const dep of [
    "src/lib/distributed-fabric/m328-system-value-ledger.ts",
    "src/lib/agent-workload-loop/m348-agent-workload-intake.ts",
    "src/lib/agent-workload-loop/m350-constraint-graph-classifier.ts",
    "src/lib/agent-workload-loop/m351-workload-verification-oracle.ts",
  ]) {
    assert.ok(git("ls-tree --name-only origin/main -- " + dep).trim() === dep, "WL359_1: dependency on origin/main " + dep);
  }
  results.WL359_1 = "PASS";
  console.log("WL359_1 PASS: contract identity; live-imports only merged M328/M348/M350/M351 from origin/main; open M352-M358 not imported");

  // WL359_2 live upstream linkage
  const build = await buildM359CanonicalPlaybookRegistry();
  const ctx = build.context;
  assert.equal(ctx.sources.length, 4, "WL359_2: four sources");
  for (const s of ctx.sources) {
    assert.equal(s.m348Admitted, true, "WL359_2: M348 admitted " + s.sourceWorkloadId);
    assert.equal(s.m348ReceiptVerified, true, "WL359_2: M348 receipt verified " + s.sourceWorkloadId);
    assert.equal(s.m350GraphAccepted, true, "WL359_2: M350 graph accepted " + s.sourceWorkloadId);
    assert.equal(s.m350ConservationResidual, 0, "WL359_2: M350 residual 0 " + s.sourceWorkloadId);
    assert.equal(s.m350LooCvGateStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "WL359_2: M331 guard " + s.sourceWorkloadId);
    assert.equal(s.m351Verdict, "VERIFIED_USEFUL_COMPUTATION", "WL359_2: M351 verified " + s.sourceWorkloadId);
    assert.equal(s.m351ConservationResidual, 0, "WL359_2: M351 residual 0 " + s.sourceWorkloadId);
    assert.equal(s.m328LedgerAccepted, true, "WL359_2: M328 ledger accepted " + s.sourceWorkloadId);
    assert.equal(s.m328ConservationResidual, 0, "WL359_2: M328 residual 0 " + s.sourceWorkloadId);
    assert.equal(s.fullyVerified, true, "WL359_2: fully verified " + s.sourceWorkloadId);
    assert.match(s.m351ReferenceOutputDigestSha256, HEX64);
    assert.match(s.m350GraphSha256, HEX64);
  }
  assert.equal(ctx.m331GlobalGuardPreserved, true, "WL359_2: M331 global guard preserved");
  assert.equal(new Set(ctx.sources.map((s) => s.dominantBottleneck)).size, 4, "WL359_2: four distinct dominant bottlenecks");
  results.WL359_2 = "PASS";
  console.log(
    "WL359_2 PASS: live M328/M348/M350/M351 linkage for 4/4 sources (admitted + receipt verified, graph accepted, oracle VERIFIED_USEFUL_COMPUTATION, residual 0, M331 LOO_CV_CRITERIA_NOT_PASSED_BLOCKED preserved): " +
      ctx.sources.map((s) => s.constraintFamily + "/" + s.dominantBottleneck + "/" + s.regimeFamily).join(", "),
  );

  // WL359_3 content-addressed registration of 4/4 canonical playbooks
  assert.equal(build.initialEntries.length, 4);
  assert.equal(build.registrationTrace.length, 4);
  for (const t of build.registrationTrace) assert.equal(t.outcome, "REGISTERED", "WL359_3: registered " + t.sourceWorkloadId);
  for (const e of build.initialEntries) {
    assert.match(e.playbookId, HEX64);
    assert.equal(e.winningStrategyDigestSha256, computeWinningStrategyDigest(e.verifiedWinningStrategy), "WL359_3: strategy digest");
    assert.equal(
      e.playbookId,
      computePlaybookId({
        constraintFamily: e.constraintFamily,
        dominantBottleneck: e.dominantBottleneck,
        regimeFamily: e.regimeFamily,
        winningStrategyDigestSha256: e.winningStrategyDigestSha256,
      }),
      "WL359_3: playbookId content-addressed",
    );
    assert.equal(e.entryDigestSha256, computeEntryDigest(e), "WL359_3: entry digest");
    const src = ctx.sources.find((s) => s.sourceWorkloadId === e.sourceWorkloadId);
    assert.ok(src);
    assert.equal(e.verifiedOracleDigestSha256, src?.m351ReferenceOutputDigestSha256, "WL359_3: oracle digest = live M351 reference digest");
    assert.equal(e.conservationResidual, 0);
    assert.equal(e.substrate, "CPU_LIVE");
    assert.deepEqual(e.reusePolicy, {
      requiresTargetCpuLiveReverification: true,
      autoPromoteWithoutLiveVerification: false,
      canOverrideCpuGate: false,
      virtualSiliconEvidenceOnly: true,
    });
    assert.equal(e.reuseCount, 0, "WL359_3: initial reuseCount 0");
    const st = e.verifiedWinningStrategy;
    for (const k of ["workers", "poolMode", "tileSize", "barrierCadence", "overlapSchedule"] as const) assert.ok(st[k] !== undefined, "WL359_3: strategy field " + k);
  }
  assert.equal(new Set(build.initialEntries.map((e) => e.playbookId)).size, 4, "WL359_3: distinct playbook ids");
  // idempotent duplicate
  const idem = registerVerifiedPlaybook(build.registry, build.initialEntries[0], ctx);
  assert.equal(idem.accepted, false, "WL359_3: re-registering the initial (reuseCount 0) entry after compounding is a conflicting digest");
  results.WL359_3 = "PASS";
  console.log(
    "WL359_3 PASS: 4/4 canonical verified playbooks registered with content-addressed SHA-256 playbookIds: " +
      build.initialEntries.map((e) => e.constraintFamily + "=" + e.playbookId.slice(0, 12) + "…").join(", "),
  );

  // WL359_4 compounding reuse trace
  assert.equal(build.compoundingTrace.length, M359_COMPOUNDING_FOLLOW_UPS.length, "WL359_4: all follow-ups recorded");
  for (const r of build.compoundingTrace) {
    assert.equal(r.targetCpuLiveReverified, true);
    assert.equal(r.reuseCountAfter, r.reuseCountBefore + 1, "WL359_4: monotone increment");
    assert.match(r.targetIntakeReceiptSha256, HEX64);
    assert.match(r.targetOracleVerificationSha256, HEX64);
  }
  const counts: Record<string, number> = {};
  for (const e of build.registry.entries) counts[e.sourceWorkloadId] = e.reuseCount;
  assert.deepEqual(counts, {
    "wl-agent-reduction-bucket-262144": 3,
    "wl-market-stride-gather-131072": 1,
    "wl-partner-barrier-stencil-65536": 1,
    "wl-workspace-a-pipeline-transform-98304": 1,
  });
  assert.equal(build.registry.entries.length, 4);
  assert.equal(verifyRegistryIntegrity(build.registry), true, "WL359_4: registry integrity");
  assert.equal(build.registry.registryRootSha256, computeRegistryRoot(build.registry.entries), "WL359_4: root recomputes");
  assert.match(build.registry.registryRootSha256, HEX64);
  for (const e of build.registry.entries) {
    assert.equal(e.entryDigestSha256, computeEntryDigest(e));
    assert.equal(e.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(e.claimedAchievedSavings, false);
  }
  results.WL359_4 = "PASS";
  console.log(
    "WL359_4 PASS: compounding trace of " + build.compoundingTrace.length + " sequential reference re-acquisitions, each M348-admitted and M351 CPU_LIVE re-verified; reuseCount " +
      JSON.stringify(counts) + "; registryRootSha256=" + build.registry.registryRootSha256,
  );

  // WL359_5 fifth newly acquired workload O(1) lookup + unknown family cold start
  assert.equal(build.fifthAdmission.admitted, true, "WL359_5: fifth workload admitted by M348");
  assert.equal(build.fifthAdmission.receiptVerified, true, "WL359_5: fifth receipt verified");
  assert.equal(admitAgentAcquiredWorkload(M359_FIFTH_ACQUIRED_WORKLOAD).admitted, true);
  const fifth = build.fifthLookup;
  assert.equal(fifth.lookupStatus, "REUSE_MATCH_FOUND", "WL359_5: fifth match");
  assert.equal(fifth.lookupComplexity, "O(1)_INDEXED");
  assert.equal(fifth.indexProbes, 2, "WL359_5: constant index probes");
  assert.equal(fifth.matches[0].matchKind, "EXACT_SIGNATURE_MATCH");
  assert.equal(fifth.matches[0].sourceWorkloadId, "wl-agent-reduction-bucket-262144");
  assert.equal(fifth.matches[0].reuseCount, 3);
  for (const m of fifth.matches) {
    assert.equal(m.requiresTargetCpuLiveReverification, true);
    assert.equal(m.autoPromoteWithoutLiveVerification, false);
    assert.equal(m.canOverrideCpuGate, false);
  }
  assert.equal(fifth.requiresTargetCpuLiveReverification, true);
  assert.equal(fifth.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(fifth.acquisitionGateStatus, "LOCKED_0_OF_5");
  const sealedEntry = build.registry.entries[build.registry.playbookIndex[fifth.matches[0].playbookId]];
  assert.equal(fifth.matches[0].entryDigestSha256, sealedEntry.entryDigestSha256, "WL359_5: match is the sealed entry");
  assert.ok(
    Object.prototype.hasOwnProperty.call(
      build.registry.signatureIndex,
      signatureKey(build.fifthSignature.constraintFamily, build.fifthSignature.dominantBottleneck, build.fifthSignature.regimeFamily),
    ),
  );
  const cold = build.unknownFamilyLookup;
  assert.equal(cold.lookupStatus, "COLD_START_NO_MATCH", "WL359_5: unknown family cold start");
  assert.equal(cold.matches.length, 0);
  assert.equal(cold.rejectionCodes.length, 0);
  // partial-signature family match ranks after exact
  const partialSig: AcquiredWorkloadConstraintSignature = { ...build.fifthSignature, dominantBottleneck: "MEMORY_STRIDE_BOUND" };
  const partial = lookupPlaybookForAcquiredWorkload(build.registry, partialSig);
  assert.equal(partial.lookupStatus, "REUSE_MATCH_FOUND");
  assert.equal(partial.matches[0].matchKind, "FAMILY_MATCH_PARTIAL_SIGNATURE");
  // malformed / fabricated signature rejected
  assert.equal(lookupPlaybookForAcquiredWorkload(build.registry, null).lookupStatus, "REJECTED_FAIL_CLOSED");
  assert.equal(lookupPlaybookForAcquiredWorkload(build.registry, { ...build.fifthSignature, substrate: "GPU_LIVE" }).lookupStatus, "REJECTED_FAIL_CLOSED");
  const tampered: VerifiedPlaybookRegistry = { ...build.registry, registryRootSha256: flipHex(build.registry.registryRootSha256) };
  assert.equal(lookupPlaybookForAcquiredWorkload(tampered, build.fifthSignature).lookupStatus, "REJECTED_FAIL_CLOSED");
  // determinism of lookup
  assert.equal(canonicalJson(lookupPlaybookForAcquiredWorkload(build.registry, build.fifthSignature)), canonicalJson(fifth));
  results.WL359_5 = "PASS";
  console.log(
    "WL359_5 PASS: 5th newly acquired workload " + M359_FIFTH_ACQUIRED_WORKLOAD.workloadId + " (M348 admitted) matched sealed playbook " +
      fifth.matches[0].playbookId.slice(0, 12) + "… via O(1) indexed lookup (" + fifth.indexProbes + " probes, reuseCount " + fifth.matches[0].reuseCount +
      ", requiresTargetCpuLiveReverification: true); unknown family -> COLD_START_NO_MATCH; customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN; acquisitionGateStatus LOCKED_0_OF_5",
  );

  // WL359_6 adversarial fail-closed registration probes
  const reg = build.registry;
  const fresh = build.initialEntries;
  const e0 = fresh[0];
  const e1 = fresh[1];
  const e2 = fresh[2];
  const e3 = fresh[3];
  const altStrategy = { ...e0.verifiedWinningStrategy, workers: 2, tileSize: 32_768 };
  const altEntry = rekey(mutate(e0, { verifiedWinningStrategy: altStrategy }));
  const probes: Probe[] = [
    { label: "unverified entry insertion (verdict REJECTED_UNVERIFIED)", input: mutate(e0, { verificationVerdict: "REJECTED_UNVERIFIED" }), expectReason: "REJECTED_UNVERIFIED_ENTRY" },
    { label: "unverified entry insertion (verdict missing)", input: mutate(e1, { verificationVerdict: undefined }), expectReason: "REJECTED_UNVERIFIED_ENTRY" },
    { label: "unverified entry insertion (oracle verification digest forged, re-sealed)", input: mutate(e2, { oracleVerificationSha256: flipHex(e2.oracleVerificationSha256) }), expectReason: "REJECTED_UNVERIFIED_ENTRY" },
    { label: "non-zero conservation residual (1)", input: mutate(e0, { conservationResidual: 1 }), expectReason: "REJECTED_NONZERO_CONSERVATION_RESIDUAL" },
    { label: "non-zero conservation residual (-3)", input: mutate(e3, { conservationResidual: -3 }), expectReason: "REJECTED_NONZERO_CONSERVATION_RESIDUAL" },
    { label: "non-finite conservation residual (NaN)", input: mutate(e1, { conservationResidual: "NaN" }), expectReason: "REJECTED_NONZERO_CONSERVATION_RESIDUAL" },
    { label: "GPU_LIVE substrate claim", input: mutate(e0, { substrate: "GPU_LIVE" }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "TPU_LIVE substrate claim", input: mutate(e1, { substrate: "TPU_LIVE" }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "HBM_LIVE substrate claim", input: mutate(e2, { substrate: "HBM_LIVE" }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "RDMA_LIVE substrate claim", input: mutate(e3, { substrate: "RDMA_LIVE" }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "SIMULATION_ONLY presented as live playbook", input: mutate(e0, { substrate: "SIMULATION_ONLY" }), expectReason: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { label: "GPU strategy identifier smuggled into strategy", input: rekey(mutate(e1, { verifiedWinningStrategy: { ...e1.verifiedWinningStrategy, strategyId: "gpu-offload-strategy" } })), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "requiresTargetCpuLiveReverification: false", input: mutate(e0, { reusePolicy: { ...e0.reusePolicy, requiresTargetCpuLiveReverification: false } }), expectReason: "REJECTED_TARGET_CPU_LIVE_REVERIFICATION_NOT_REQUIRED" },
    { label: "requiresTargetCpuLiveReverification missing", input: mutate(e2, { reusePolicy: { autoPromoteWithoutLiveVerification: false, canOverrideCpuGate: false, virtualSiliconEvidenceOnly: true } }), expectReason: "REJECTED_TARGET_CPU_LIVE_REVERIFICATION_NOT_REQUIRED" },
    { label: "autoPromoteWithoutLiveVerification: true", input: mutate(e1, { reusePolicy: { ...e1.reusePolicy, autoPromoteWithoutLiveVerification: true } }), expectReason: "REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION" },
    { label: "canOverrideCpuGate: true", input: mutate(e2, { reusePolicy: { ...e2.reusePolicy, canOverrideCpuGate: true } }), expectReason: "REJECTED_CPU_GATE_OVERRIDE_FORBIDDEN" },
    { label: "virtualSiliconEvidenceOnly: false", input: mutate(e3, { reusePolicy: { ...e3.reusePolicy, virtualSiliconEvidenceOnly: false } }), expectReason: "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY" },
    { label: "reuse policy missing", input: mutate(e0, { reusePolicy: undefined }), expectReason: "REJECTED_REUSE_POLICY_MISSING" },
    { label: "forged entryDigestSha256", input: mutate(e0, { entryDigestSha256: flipHex(e0.entryDigestSha256) }, true), expectReason: "REJECTED_FORGED_ENTRY_DIGEST" },
    { label: "stale entry digest after reuseCount edit", input: mutate(e1, { reuseCount: 99 }, true), expectReason: "REJECTED_FORGED_ENTRY_DIGEST" },
    { label: "forged playbookId", input: mutate(e2, { playbookId: flipHex(e2.playbookId) }), expectReason: "REJECTED_PLAYBOOK_ID_MISMATCH" },
    { label: "forged winning strategy digest", input: mutate(e3, { winningStrategyDigestSha256: flipHex(e3.winningStrategyDigestSha256) }), expectReason: "REJECTED_STRATEGY_DIGEST_MISMATCH" },
    { label: "conflicting playbook overwrite (same playbookId, different reuseCount, re-sealed)", input: mutate(reg.entries[reg.playbookIndex[e0.playbookId]], { reuseCount: 42 }), expectReason: "REJECTED_DUPLICATE_CONFLICTING_DIGEST" },
    { label: "conflicting playbook overwrite (compounded entry replaced by initial entry)", input: e3, expectReason: "REJECTED_DUPLICATE_CONFLICTING_DIGEST" },
    { label: "achieved-savings claim injection (claimedAchievedSavings: true)", input: mutate(e0, { claimedAchievedSavings: true }), expectReason: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { label: "achieved-savings claim injection (customerSavingsStatus MEASURED)", input: mutate(e1, { customerSavingsStatus: "MEASURED_CUSTOMER_SAVINGS" }), expectReason: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { label: "achieved-savings claim injection (extra achievedSavingsPercent field)", input: mutate(e2, { achievedSavingsPercent: 37 }), expectReason: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { label: "missing oracle digest", input: mutate(e0, { verifiedOracleDigestSha256: "" }), expectReason: "REJECTED_MISSING_ORACLE_DIGEST" },
    { label: "oracle digest deleted", input: mutate(e1, { verifiedOracleDigestSha256: undefined }), expectReason: "REJECTED_MISSING_ORACLE_DIGEST" },
    { label: "cross-workload oracle digest substitution", input: mutate(e0, { verifiedOracleDigestSha256: e1.verifiedOracleDigestSha256 }), expectReason: "REJECTED_ORACLE_DIGEST_MISMATCH" },
    { label: "malformed oracle digest", input: mutate(e2, { verifiedOracleDigestSha256: "not-a-digest" }), expectReason: "REJECTED_ORACLE_DIGEST_MISMATCH" },
    { label: "unknown source workload", input: mutate(e0, { sourceWorkloadId: "wl-unknown-source" }), expectReason: "REJECTED_UNKNOWN_SOURCE_WORKLOAD" },
    { label: "constraint signature mismatch (bottleneck relabelled)", input: rekey(mutate(e0, { dominantBottleneck: "MEMORY_STRIDE_BOUND" })), expectReason: "REJECTED_CONSTRAINT_SIGNATURE_MISMATCH" },
    { label: "unknown constraint family", input: rekey(mutate(e1, { constraintFamily: "sparse_graph_traversal_unseen_family" })), expectReason: "REJECTED_UNKNOWN_CONSTRAINT_FAMILY" },
    { label: "acquisition channel mismatch", input: mutate(e2, { acquisitionChannel: "agent_api" }), expectReason: "REJECTED_ACQUISITION_CHANNEL_MISMATCH" },
    { label: "malformed strategy (workers 0)", input: rekey(mutate(e3, { verifiedWinningStrategy: { ...e3.verifiedWinningStrategy, workers: 0 } })), expectReason: "REJECTED_MALFORMED_STRATEGY" },
    { label: "malformed strategy (unknown pool mode)", input: rekey(mutate(e0, { verifiedWinningStrategy: { ...e0.verifiedWinningStrategy, poolMode: "TURBO_POOL" } })), expectReason: "REJECTED_MALFORMED_STRATEGY" },
    { label: "negative reuseCount", input: mutate(e1, { reuseCount: -1 }), expectReason: "REJECTED_INVALID_REUSE_COUNT" },
    { label: "fractional reuseCount", input: mutate(e1, { reuseCount: 1.5 }), expectReason: "REJECTED_INVALID_REUSE_COUNT" },
    { label: "entry contract mismatch", input: mutate(e2, { entryContract: "forged/1" }), expectReason: "REJECTED_ENTRY_CONTRACT_MISMATCH" },
    { label: "unknown field injection", input: mutate(e3, { promotedToProduction: true }), expectReason: "REJECTED_UNKNOWN_FIELD" },
    { label: "malformed entry (null)", input: null, expectReason: "REJECTED_MALFORMED_ENTRY" },
    { label: "malformed entry (array)", input: [], expectReason: "REJECTED_MALFORMED_ENTRY" },
    { label: "registration into tampered registry", registry: tampered, input: altEntry, expectReason: "REJECTED_REGISTRY_INTEGRITY" },
  ];
  assert.ok(probes.length >= 32, "WL359_6: at least 32 probes");
  let rejected = 0;
  const rejectionSummary: string[] = [];
  for (const p of probes) {
    const target = p.registry ?? reg;
    const r = registerVerifiedPlaybook(target, p.input, ctx);
    assert.equal(r.accepted, false, "WL359_6: rejected " + p.label);
    assert.equal(r.outcome, "REJECTED_FAIL_CLOSED", "WL359_6: fail closed " + p.label);
    assert.ok(r.rejectionCodes.length > 0, "WL359_6: reason codes " + p.label);
    assert.equal(r.registry, target, "WL359_6: registry unchanged " + p.label);
    if (p.expectReason) assert.ok(r.rejectionCodes.includes(p.expectReason), "WL359_6: reason " + p.expectReason + " for " + p.label + " got " + r.rejectionCodes.join(","));
    rejected++;
    rejectionSummary.push(p.label + " -> " + r.rejectionCodes.join("|"));
  }
  assert.equal(rejected, probes.length);
  // positive control: a genuinely new verified strategy for a known source registers into an empty registry
  const freshReg = registerVerifiedPlaybook(M359_EMPTY_REGISTRY, altEntry, ctx);
  assert.equal(freshReg.accepted, true, "WL359_6: positive control accepted");
  const idemEmpty = registerVerifiedPlaybook(freshReg.registry, altEntry, ctx);
  assert.equal(idemEmpty.accepted && idemEmpty.outcome === "IDEMPOTENT_DUPLICATE", true, "WL359_6: identical duplicate idempotent");
  results.WL359_6 = "PASS";
  console.log("WL359_6 PASS: adversarial fail-closed registration probes " + rejected + "/" + probes.length + " rejected; registry unchanged on every rejection; positive control + idempotent duplicate accepted");
  for (const s of rejectionSummary) console.log("  - " + s);

  // WL359_7 compounding reuse is fail-closed without target admission / CPU_LIVE re-verification
  const topId = fifth.matches[0].playbookId;
  const follow = M359_COMPOUNDING_FOLLOW_UPS[0];
  const followSig: AcquiredWorkloadConstraintSignature = { ...build.fifthSignature, workloadId: follow.submission.workloadId };
  const reuseProbes: { label: string; req: Parameters<typeof recordVerifiedReuse>[1]; expect: string }[] = [
    { label: "target submission tampered (payload digest)", req: { sequence: 90, playbookId: topId, targetSubmission: { ...follow.submission, payloadDigestSha256: flipHex(follow.submission.payloadDigestSha256) }, targetSignature: followSig, executedStrategyId: fifth.matches[0].verifiedWinningStrategy.strategyId }, expect: "REJECTED_TARGET_NOT_ADMITTED_BY_M348" },
    { label: "target claims GPU substrate", req: { sequence: 91, playbookId: topId, targetSubmission: { ...follow.submission, claimedSubstrate: "GPU_LIVE" }, targetSignature: followSig, executedStrategyId: fifth.matches[0].verifiedWinningStrategy.strategyId }, expect: "REJECTED_TARGET_NOT_ADMITTED_BY_M348" },
    { label: "target signature family mismatch", req: { sequence: 92, playbookId: topId, targetSubmission: follow.submission, targetSignature: { ...followSig, constraintFamily: "memory_stride_kernel" }, executedStrategyId: fifth.matches[0].verifiedWinningStrategy.strategyId }, expect: "REJECTED_TARGET_SIGNATURE_MISMATCH" },
    { label: "unknown playbook", req: { sequence: 93, playbookId: "0".repeat(64), targetSubmission: follow.submission, targetSignature: followSig, executedStrategyId: fifth.matches[0].verifiedWinningStrategy.strategyId }, expect: "REJECTED_UNKNOWN_PLAYBOOK" },
    { label: "target is the source workload itself", req: { sequence: 94, playbookId: topId, targetSubmission: follow.submission, targetSignature: { ...followSig, workloadId: e0.sourceWorkloadId }, executedStrategyId: fifth.matches[0].verifiedWinningStrategy.strategyId }, expect: "REJECTED_TARGET_SIGNATURE_MISMATCH" },
    { label: "executed strategy id missing", req: { sequence: 95, playbookId: topId, targetSubmission: follow.submission, targetSignature: followSig, executedStrategyId: undefined as unknown as string }, expect: "REJECTED_TARGET_NOT_REVERIFIED_CPU_LIVE" },
  ];
  let reuseRejected = 0;
  for (const p of reuseProbes) {
    const r = recordVerifiedReuse(reg, p.req, ctx);
    assert.equal(r.accepted, false, "WL359_7: rejected " + p.label);
    assert.equal(r.registry, reg, "WL359_7: registry unchanged " + p.label);
    assert.ok((r.rejectionCodes as readonly string[]).includes(p.expect), "WL359_7: reason " + p.expect + " for " + p.label + " got " + r.rejectionCodes.join(","));
    reuseRejected++;
  }
  results.WL359_7 = "PASS";
  console.log("WL359_7 PASS: compounding reuse fail-closed probes " + reuseRejected + "/" + reuseProbes.length + " rejected (no reuseCount increment without M348 admission, signature match and CPU_LIVE oracle re-verification)");

  // WL359_8 manifest honesty + content
  const manifest = await buildM359VerifiedPlaybookRegistryManifest();
  assert.equal(manifest.registeredPlaybookCount, 4);
  assert.equal(manifest.registryRootSha256, reg.registryRootSha256);
  assert.equal(manifest.totalCompoundedReuses, 6);
  assert.equal(manifest.fifthAcquiredWorkload.lookup.lookupStatus, "REUSE_MATCH_FOUND");
  assert.equal(manifest.unknownFamilyLookup.lookupStatus, "COLD_START_NO_MATCH");
  assert.deepEqual(manifest.honesty, M359_HONESTY);
  assert.equal(manifest.honesty.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifest.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifest.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifest.honesty.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifest.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifest.honesty.physicalBoardStatus, "needs real board");
  assert.deepEqual([...manifest.newFiles], [...M359_NEW_FILES]);
  assert.equal(Object.keys(M359_REFERENCE_WINNING_STRATEGIES).length, 4);
  const rebuilt = buildVerifiedPlaybookEntry(ctx.sources[0], M359_REFERENCE_WINNING_STRATEGIES[ctx.sources[0].constraintFamily], 0);
  assert.equal(rebuilt.entryDigestSha256, e0.entryDigestSha256, "WL359_8: entry rebuild deterministic");
  results.WL359_8 = "PASS";
  console.log("WL359_8 PASS: manifest records 4 registered playbooks, 6 compounded reuses, 5th-acquisition O(1) match, unknown-family cold start, registryRootSha256 and the standard honesty block");

  // WL359_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M359_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL359_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL359_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL359_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M359_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL359_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL359_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL359_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M359_NEW_FILES.includes(p), "WL359_9: unexpected change " + p);
    for (const f of M359_NEW_FILES) assert.ok(changed.has(f), "WL359_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL359_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL359_9: byte-identical " + s);
  }
  results.WL359_9 = "PASS";
  console.log(
    "WL359_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " +
      ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M359 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL359_10 determinism
  const second = await buildM359VerifiedPlaybookRegistryManifest();
  const d1 = manifest.m359VerifiedPlaybookRegistryManifestSha256;
  const d2 = second.m359VerifiedPlaybookRegistryManifestSha256;
  const { m359VerifiedPlaybookRegistryManifestSha256: _a, ...body1 } = manifest;
  const { m359VerifiedPlaybookRegistryManifestSha256: _b, ...body2 } = second;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL359_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL359_10: deterministic manifest digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL359_10: byte-identical manifest bodies");
  assert.equal(second.registryRootSha256, manifest.registryRootSha256);
  results.WL359_10 = "PASS";
  console.log("WL359_10 PASS: two manifest builds produced byte-identical m359VerifiedPlaybookRegistryManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M359",
    prPosition: "PR 12 of 20",
    checks: results,
    passed: passed + "/10",
    registeredPlaybooks: reg.entries.map((e) => ({
      sourceWorkloadId: e.sourceWorkloadId,
      constraintFamily: e.constraintFamily,
      dominantBottleneck: e.dominantBottleneck,
      regimeFamily: e.regimeFamily,
      playbookId: e.playbookId,
      reuseCount: e.reuseCount,
    })),
    registryRootSha256: reg.registryRootSha256,
    fifthLookup: { status: fifth.lookupStatus, playbookId: fifth.matches[0].playbookId, indexProbes: fifth.indexProbes },
    unknownFamilyLookup: cold.lookupStatus,
    adversarialRejected: rejected + "/" + probes.length,
    reuseAdversarialRejected: reuseRejected + "/" + reuseProbes.length,
    m359VerifiedPlaybookRegistryManifestSha256: d1,
    honesty: M359_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m359VerifiedPlaybookRegistryManifestSha256: " + d1);
  console.log("registryRootSha256: " + reg.registryRootSha256);
  console.log("RESULT: WL359_1-WL359_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
