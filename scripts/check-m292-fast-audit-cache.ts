/**
 * M292 check - First-Vertical Suture & Fast-Path Audit Cache (FC1-FC10).
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

import {
  buildSelfAdvancementAuditBundle,
  verifyAuditBundle,
} from "../src/lib/self-advancement/self-advancement-audit-verifier";
import {
  EXPECTED_M277_SOVEREIGN_AUDIT_MANIFEST_SHA256,
  EXPECTED_M278_WORKLOAD_INTAKE_MANIFEST_SHA256,
  EXPECTED_M279_DRY_RUN_ESTIMATOR_MANIFEST_SHA256,
  EXPECTED_M280_ARTIFACT_CATALOG_MANIFEST_SHA256,
  EXPECTED_M288_TESSERACT_TOPOLOGY_MANIFEST_SHA256,
  M292_HONESTY_FOOTER,
  REFERENCE_M281_PIPELINE_STATE_MACHINE_MANIFEST_SHA256,
  REFERENCE_M282_ACCEPTANCE_CERTIFICATE_PACK_SHA256,
  buildFastAuditCacheSnapshot,
  getCachedFirstVerticalPack,
  getCachedSovereignAudit,
  getFastAuditCacheCounters,
  isDeeplyFrozen,
  measureFastAuditCacheLatency,
  verifyFastAuditCacheSeal,
} from "../src/lib/multiscale-chip/fast-audit-cache";

const NEW_FILES = ["src/lib/multiscale-chip/fast-audit-cache.ts", "scripts/check-m292-fast-audit-cache.ts"];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const HEX64 = /^[0-9a-f]{64}$/;

const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

function main(): void {
  const root = process.cwd();

  // Latency telemetry first: resets the cache and leaves it warm.
  const latency = measureFastAuditCacheLatency();
  const snap = buildFastAuditCacheSnapshot();
  const packEntry = getCachedFirstVerticalPack();
  const pack = packEntry.payload;

  // FC1
  const cachedAudit = getCachedSovereignAudit();
  assert.equal(cachedAudit.payloadSha256, EXPECTED_M277_SOVEREIGN_AUDIT_MANIFEST_SHA256, "FC1 cached M277 digest");
  assert.equal(snap.sovereignAuditManifestSha256, EXPECTED_M277_SOVEREIGN_AUDIT_MANIFEST_SHA256, "FC1 manifest M277 digest");
  assert.equal(verifyAuditBundle(cachedAudit.payload).verdict, "AUDIT_VERIFIED", "FC1 AUDIT_VERIFIED");
  assert.equal(snap.sovereignAuditVerdict, "AUDIT_VERIFIED", "FC1 manifest verdict");
  pass("FC1 PASS: live M277 sovereign audit preserved " + snap.sovereignAuditManifestSha256 + " AUDIT_VERIFIED");

  // FC2
  const d = pack.digests;
  assert.equal(d.m278WorkloadIntakeManifestSha256, EXPECTED_M278_WORKLOAD_INTAKE_MANIFEST_SHA256, "FC2 M278");
  assert.equal(d.m279DryRunEstimatorManifestSha256, EXPECTED_M279_DRY_RUN_ESTIMATOR_MANIFEST_SHA256, "FC2 M279");
  assert.equal(d.m280ArtifactCatalogManifestSha256, EXPECTED_M280_ARTIFACT_CATALOG_MANIFEST_SHA256, "FC2 M280");
  assert.equal(d.m288TesseractTopologyManifestSha256, EXPECTED_M288_TESSERACT_TOPOLOGY_MANIFEST_SHA256, "FC2 M288");
  assert.equal(snap.allLiveDigestsMatchExpected, true, "FC2 all live digests match");
  assert.equal(snap.allLiveSealsVerified, true, "FC2 all live seals verified");
  const m283 = snap.liveDigests.find((r) => r.milestone === "M283");
  assert.ok(m283 && m283.matchesExpected && m283.sealVerified, "FC2 M283 live digest");
  const refs = snap.anchoredReferenceDigests;
  assert.equal(refs.find((r) => r.milestone === "M281")?.digestSha256, REFERENCE_M281_PIPELINE_STATE_MACHINE_MANIFEST_SHA256, "FC2 M281 ref");
  assert.equal(refs.find((r) => r.milestone === "M282")?.digestSha256, REFERENCE_M282_ACCEPTANCE_CERTIFICATE_PACK_SHA256, "FC2 M282 ref");
  pass(
    "FC2 PASS: live M278 " + d.m278WorkloadIntakeManifestSha256.slice(0, 8) + ", M279 " +
      d.m279DryRunEstimatorManifestSha256.slice(0, 8) + ", M280 " + d.m280ArtifactCatalogManifestSha256.slice(0, 8) +
      ", M283 " + m283.digestSha256.slice(0, 8) + " (live, fast), M288 " + d.m288TesseractTopologyManifestSha256.slice(0, 8) +
      " preserved; M281 " + REFERENCE_M281_PIPELINE_STATE_MACHINE_MANIFEST_SHA256.slice(0, 8) + " and M282 " +
      REFERENCE_M282_ACCEPTANCE_CERTIFICATE_PACK_SHA256.slice(0, 8) + " anchored as published references (not re-executed)",
  );

  // FC3
  const warmA = getCachedSovereignAudit();
  const warmB = getCachedSovereignAudit();
  assert.equal(warmA.cacheStatus, "WARM_HIT", "FC3 warm status");
  assert.ok(Object.is(warmA.payload, warmB.payload), "FC3 referential identity (audit)");
  assert.ok(Object.is(warmA.payload, pack.sovereignAudit), "FC3 pack shares the cached audit");
  const packB = getCachedFirstVerticalPack();
  assert.ok(Object.is(packEntry.payload, packB.payload), "FC3 referential identity (pack)");
  assert.equal(Object.isFrozen(warmA.payload), true, "FC3 frozen audit");
  assert.equal(isDeeplyFrozen(warmA.payload), true, "FC3 deeply frozen audit");
  assert.equal(isDeeplyFrozen(packB.payload), true, "FC3 deeply frozen pack");
  assert.equal(Object.isFrozen(snap), true, "FC3 frozen snapshot");
  assert.equal(isDeeplyFrozen(snap), true, "FC3 deeply frozen snapshot");
  let mutationThrew = false;
  try {
    (warmA.payload as { sovereignAuditManifestSha256: string }).sovereignAuditManifestSha256 = "0".repeat(64);
  } catch {
    mutationThrew = true;
  }
  assert.equal(mutationThrew, true, "FC3 top-level mutation throws");
  let nestedThrew = false;
  try {
    (packB.payload.digests as { m278WorkloadIntakeManifestSha256: string }).m278WorkloadIntakeManifestSha256 = "x";
  } catch {
    nestedThrew = true;
  }
  assert.equal(nestedThrew, true, "FC3 nested mutation throws");
  assert.equal(warmA.payload.sovereignAuditManifestSha256, EXPECTED_M277_SOVEREIGN_AUDIT_MANIFEST_SHA256, "FC3 unchanged");
  pass("FC3 PASS: warm hits return referentially identical, deeply frozen payloads; top-level and nested mutation throws in strict mode");

  // FC4
  console.log(
    "FC4 telemetry: coldBuildMs=" + latency.coldBuildMs + " warmHitMs=" + latency.warmHitMs +
      " speedupFactor=" + latency.speedupFactor + " packColdBuildMs=" + latency.packColdBuildMs +
      " packWarmHitMs=" + latency.packWarmHitMs + " packSpeedupFactor=" + latency.packSpeedupFactor,
  );
  const t0 = performance.now();
  getCachedSovereignAudit();
  const warmNow = performance.now() - t0;
  assert.ok(latency.warmHitMs < 1, "FC4 warm hit < 1ms, got " + latency.warmHitMs);
  assert.ok(warmNow < 1, "FC4 warm hit (repeat) < 1ms, got " + warmNow);
  assert.ok(latency.packWarmHitMs < 1, "FC4 pack warm hit < 1ms, got " + latency.packWarmHitMs);
  assert.ok(latency.speedupFactor >= 100, "FC4 speedup >= 100x, got " + latency.speedupFactor);
  pass(
    "FC4 PASS: warm hit " + latency.warmHitMs + " ms (< 1 ms), cold build " + latency.coldBuildMs +
      " ms, speedup " + latency.speedupFactor + "x (>= 100x); pack warm hit " + latency.packWarmHitMs + " ms",
  );

  // FC5
  const before = getFastAuditCacheCounters();
  const digestsSeen = new Set<string>();
  let prevHits = before.sovereignAuditWarmHits;
  for (let i = 0; i < 10; i++) {
    const e = getCachedSovereignAudit();
    assert.equal(e.cacheStatus, "WARM_HIT", "FC5 warm " + i);
    assert.equal(e.hitCount, prevHits + 1, "FC5 hitCount increments " + i);
    prevHits = e.hitCount;
    digestsSeen.add(e.payloadSha256);
    digestsSeen.add(getCachedFirstVerticalPack().payload.digests.m277SovereignAuditManifestSha256);
  }
  const after = getFastAuditCacheCounters();
  assert.equal(digestsSeen.size, 1, "FC5 identical digests");
  assert.ok(digestsSeen.has(EXPECTED_M277_SOVEREIGN_AUDIT_MANIFEST_SHA256), "FC5 expected digest");
  assert.equal(after.builderExecutions.M277, before.builderExecutions.M277, "FC5 zero M277 re-execution");
  assert.equal(after.builderExecutions.M277, 1, "FC5 M277 executed once");
  assert.equal(after.firstVerticalPackBuilds, 1, "FC5 pack built once");
  pass(
    "FC5 PASS: 10 consecutive warm hits returned one identical digest, hitCount " + before.sovereignAuditWarmHits +
      " -> " + after.sovereignAuditWarmHits + ", M277 executions stayed at " + after.builderExecutions.M277,
  );

  // FC6
  const raw = buildSelfAdvancementAuditBundle();
  const cached = getCachedSovereignAudit().payload;
  assert.equal(raw.sovereignAuditManifestSha256, cached.sovereignAuditManifestSha256, "FC6 digest transparency");
  assert.equal(JSON.stringify(raw), JSON.stringify(cached), "FC6 byte-for-byte transparency");
  assert.equal(verifyAuditBundle(raw).verdict, verifyAuditBundle(cached).verdict, "FC6 verdict transparency");
  pass("FC6 PASS: raw M277 digest " + raw.sovereignAuditManifestSha256.slice(0, 8) + " equals cached digest; serialized payloads identical; verdicts identical");

  // FC7
  const snap2 = buildFastAuditCacheSnapshot();
  assert.match(snap.fastAuditCacheManifestSha256, HEX64, "FC7 hex64");
  assert.equal(snap2.fastAuditCacheManifestSha256, snap.fastAuditCacheManifestSha256, "FC7 repeat deterministic");
  const serialized = JSON.stringify(snap);
  const keys = new Set<string>();
  const collectKeys = (v: unknown): void => {
    if (v === null || typeof v !== "object") return;
    if (Array.isArray(v)) {
      for (const item of v) collectKeys(item);
      return;
    }
    for (const [k, child] of Object.entries(v as Record<string, unknown>)) {
      keys.add(k);
      collectKeys(child);
    }
  };
  collectKeys(snap);
  for (const k of ["coldBuildMs", "warmHitMs", "speedupFactor", "packColdBuildMs", "packWarmHitMs", "hitCount", "cacheStatus"]) {
    assert.equal(keys.has(k), false, "FC7 runtime field " + k + " absent from manifest");
  }
  assert.equal(verifyFastAuditCacheSeal(snap).valid, true, "FC7 seal");
  pass("FC7 PASS: deterministic fastAuditCacheManifestSha256 " + snap.fastAuditCacheManifestSha256 + " (no wall-clock or hit metadata)");

  // FC8
  assert.equal(verifyFastAuditCacheSeal(snap).valid, true, "FC8 valid");
  const tamperedDigest = JSON.parse(serialized) as Record<string, unknown>;
  tamperedDigest.sovereignAuditManifestSha256 = "f".repeat(64);
  assert.equal(verifyFastAuditCacheSeal(tamperedDigest).valid, false, "FC8 tampered digest rejected");
  const tamperedFlag = JSON.parse(serialized) as Record<string, unknown>;
  tamperedFlag.canOverrideCpuGate = true;
  assert.equal(verifyFastAuditCacheSeal(tamperedFlag).valid, false, "FC8 tampered flag rejected");
  const tamperedSeal = JSON.parse(serialized) as Record<string, unknown>;
  tamperedSeal.fastAuditCacheManifestSha256 = "0".repeat(64);
  assert.equal(verifyFastAuditCacheSeal(tamperedSeal).valid, false, "FC8 tampered seal rejected");
  assert.equal(verifyFastAuditCacheSeal(null).valid, false, "FC8 null rejected");
  pass("FC8 PASS: seal verifies on the valid snapshot and rejects tampered digest, tampered honesty flag, tampered seal and null input");

  // FC9
  assert.equal(snap.milestone, "M292", "FC9 milestone");
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY", "FC9 substrate");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE", "FC9 live");
  assert.equal(snap.evidenceOnly, true, "FC9 evidenceOnly");
  assert.equal(snap.canOverrideCpuGate, false, "FC9 canOverrideCpuGate");
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "FC9 savings");
  assert.equal(snap.honestyFooter, FOOTER, "FC9 footer");
  assert.equal(M292_HONESTY_FOOTER, FOOTER, "FC9 footer const");
  pass("FC9 PASS: CPU_LIVE sole live customer substrate, SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer");

  // FC10
  const banned = [
    new RegExp("\\b" + "lay" + "er\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?\\b", "i"),
  ];
  const anyRe = new RegExp("(:\\s*|<|\\bas\\s+|\\|\\s*|&\\s*)" + "an" + "y\\b");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(root, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "FC10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "FC10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "FC10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "FC10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "FC10 no tracked-file edits vs origin/main");
  pass("FC10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");

  console.log("");
  console.log("M292 FC1-FC10: " + results.length + "/10 PASS");
  console.log("fastAuditCacheManifestSha256: " + snap.fastAuditCacheManifestSha256);
  console.log(FOOTER);
  if (results.length !== 10) process.exit(1);
}

main();
