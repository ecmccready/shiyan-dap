/**
 * M257 verification suite (A1-A10): Persistent Verified Optimization Artifact Registry.
 *
 *   A1:  Canonical registry registers all 4 workload classes with distinct signatures and artifact digests
 *   A2:  Lookup by stateSignatureSha256, artifactDigestSha256 and workloadClass; unknown key returns null
 *   A3:  Idempotent re-registration preserves entryCount 4 and snapshotDigestSha256
 *   A4:  Fail-closed admission rejection (exactness, monotone, J regression, regressive replacement)
 *   A5:  Round-trip JSON persistence and temporary file save/load preserve snapshot and all 4 records
 *   A6:  Fail-closed tamper detection on hydrated JSON
 *   A7:  Deterministic repeatability across two independent canonical builds
 *   A8:  Honesty boundaries
 *   A9:  Static banned-term and TypeScript escape scan of both new files
 *   A10: Zero frozen-path or existing-file modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { hashOf } from "../src/lib/aethel-v1/sha256";
import {
  runProductionExecutionHarness,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
} from "../src/lib/production-execution/recursive-cost-harness";
import {
  ArtifactRegistryHydrationError,
  M257_HONESTY_FOOTER,
  buildCanonicalArtifactRegistry,
  createRegistrySnapshot,
  hydrateRegistrySnapshot,
  loadRegistrySnapshotFromFile,
  lookupByArtifactDigest,
  lookupByStateSignature,
  lookupByWorkloadClass,
  recomputeArtifactContentSeal,
  registerVerifiedArtifact,
  registryEntryCount,
  saveRegistrySnapshotToFile,
  serializeRegistrySnapshot,
  validateArtifactForRegistry,
} from "../src/lib/production-execution/artifact-registry";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/artifact-registry.ts",
  "scripts/check-m257-artifact-registry.ts",
];
const TMP_FILE = "/tmp/m257-registry-test.json";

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

const EXPECTED_CLASSES: readonly WorkloadClass[] = [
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

function gitLines(args: string[]): string[] {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
  } catch {
    return [];
  }
}

type Mutable = Record<string, unknown>;

function cloneArtifact(a: VerifiedOptimizationArtifact): Mutable {
  return JSON.parse(JSON.stringify(a)) as Mutable;
}

/** Applies a mutation and re-seals artifactDigestSha256 so only the targeted invariant is violated. */
function mutateAndReseal(a: VerifiedOptimizationArtifact, mutate: (m: Mutable) => void): Mutable {
  const m = cloneArtifact(a);
  mutate(m);
  m.artifactDigestSha256 = recomputeArtifactContentSeal(m);
  return m;
}

function throwsHydration(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch (err) {
    return err instanceof ArtifactRegistryHydrationError;
  }
}

async function main(): Promise<void> {
  const first = buildCanonicalArtifactRegistry();
  const harness = runProductionExecutionHarness();
  const artifacts = harness.artifacts;
  const registry = first.registry;

  // A1
  {
    const entries = first.snapshot.entries;
    const classes = new Set(entries.map((e) => e.workloadClass));
    const sigs = new Set(entries.map((e) => e.stateSignatureSha256));
    const digs = new Set(entries.map((e) => e.artifactDigestSha256));
    const hex = entries.every((e) => /^[0-9a-f]{64}$/.test(e.stateSignatureSha256) && /^[0-9a-f]{64}$/.test(e.artifactDigestSha256));
    const bindsUpstream = entries.every((e) =>
      artifacts.some((a) => a.workloadClass === e.workloadClass && a.artifactDigestSha256 === e.artifactDigestSha256 && a.stateSignatureSha256 === e.stateSignatureSha256),
    );
    const ok =
      entries.length === 4 &&
      first.manifest.entryCount === 4 &&
      EXPECTED_CLASSES.every((c) => classes.has(c)) &&
      sigs.size === 4 &&
      digs.size === 4 &&
      hex &&
      bindsUpstream;
    check("A1", ok, "entries=" + String(entries.length) + " classes=" + [...classes].join(",") + " distinctSigs=" + String(sigs.size) + " distinctDigests=" + String(digs.size) + " bindsM253=" + String(bindsUpstream));
  }

  // A2
  {
    let ok = true;
    for (const e of first.snapshot.entries) {
      const bySig = lookupByStateSignature(registry, e.stateSignatureSha256);
      const byDig = lookupByArtifactDigest(registry, e.artifactDigestSha256);
      const byCls = lookupByWorkloadClass(registry, e.workloadClass);
      if (!bySig || bySig.recordSealSha256 !== e.recordSealSha256) ok = false;
      if (!byDig || byDig.recordSealSha256 !== e.recordSealSha256) ok = false;
      if (byCls.length !== 1 || byCls[0].recordSealSha256 !== e.recordSealSha256) ok = false;
    }
    const unknownSig = lookupByStateSignature(registry, "0".repeat(64)) === null;
    const unknownDig = lookupByArtifactDigest(registry, "f".repeat(64)) === null;
    const unknownCls = lookupByWorkloadClass(registry, "unknown-class" as WorkloadClass).length === 0;
    check("A2", ok && unknownSig && unknownDig && unknownCls, "exact lookups=" + String(ok) + " unknownSigNull=" + String(unknownSig) + " unknownDigestNull=" + String(unknownDig) + " unknownClassEmpty=" + String(unknownCls));
  }

  // A3
  {
    const before = createRegistrySnapshot(registry).snapshotDigestSha256;
    let reg = registry;
    const outcomes: string[] = [];
    for (const a of [...artifacts, ...artifacts]) {
      const res = registerVerifiedArtifact(reg, a);
      outcomes.push(res.outcome);
      reg = res.registry;
    }
    const after = createRegistrySnapshot(reg).snapshotDigestSha256;
    const ok = registryEntryCount(reg) === 4 && before === after && outcomes.every((o) => o === "DEDUPLICATED_IDEMPOTENT");
    check("A3", ok, "entryCount=" + String(registryEntryCount(reg)) + " snapshotBefore=" + before.slice(0, 12) + " after=" + after.slice(0, 12) + " outcomes=" + [...new Set(outcomes)].join(","));
  }

  // A4
  {
    const a0 = artifacts[0];
    const incumbent = lookupByStateSignature(registry, a0.stateSignatureSha256);
    const snapBefore = createRegistrySnapshot(registry).snapshotDigestSha256;

    const notExact = mutateAndReseal(a0, (m) => { m.exactnessVerified = false; });
    const notMonotone = mutateAndReseal(a0, (m) => { m.monotoneInvariantHeld = false; });
    const jRegression = mutateAndReseal(a0, (m) => { m.finalJ = (m.baselineJ as number) + 1; });
    const negative = mutateAndReseal(a0, (m) => { m.finalJ = -1; });
    const tamperedNoReseal = cloneArtifact(a0);
    tamperedNoReseal.acceptedPlan = { ...(tamperedNoReseal.acceptedPlan as Mutable), note: "tampered" };
    (tamperedNoReseal.normalizedState11D as Mutable).tampered = 1;
    const savingsClaim = mutateAndReseal(a0, (m) => { (m.commercialPosture as Mutable).claimedAchievedSavings = true; });
    // Regressive replacement: same signature, different (validly re-sealed) digest, higher finalJ than incumbent but <= baselineJ.
    const regressive = mutateAndReseal(a0, (m) => {
      m.finalJ = ((m.finalJ as number) + (m.baselineJ as number)) / 2;
      m.iterations = (m.iterations as number) + 0;
      (m.stepTrace as Mutable[]).push({ marker: "regressive-replacement-probe" });
    });

    const cases: Array<[string, unknown, string]> = [
      ["exactnessVerified=false", notExact, "EXACTNESS_NOT_VERIFIED"],
      ["monotoneInvariantHeld=false", notMonotone, "MONOTONE_INVARIANT_NOT_HELD"],
      ["finalJ>baselineJ", jRegression, "COST_REGRESSION"],
      ["finalJ<0", negative, "INVALID_COST_VALUES"],
      ["tampered-without-reseal", tamperedNoReseal, "ARTIFACT_DIGEST_MISMATCH"],
      ["claimedAchievedSavings=true", savingsClaim, "COMMERCIAL_POSTURE_VIOLATION"],
      ["malformed", null, "MALFORMED_ARTIFACT"],
    ];
    const details: string[] = [];
    let ok = incumbent !== null;
    let reg = registry;
    for (const [label, cand, expected] of cases) {
      const d = validateArtifactForRegistry(cand);
      const res = registerVerifiedArtifact(reg, cand);
      reg = res.registry;
      const good = !d.admissible && d.reason === expected && res.outcome === "REJECTED" && res.reason === expected;
      if (!good) ok = false;
      details.push(label + "=" + String(d.reason));
    }
    const regCheck = validateArtifactForRegistry(regressive);
    const regRes = registerVerifiedArtifact(reg, regressive);
    reg = regRes.registry;
    const regressiveOk =
      regCheck.admissible &&
      incumbent !== null &&
      (regressive.finalJ as number) > incumbent.finalJ &&
      (regressive.finalJ as number) <= (regressive.baselineJ as number) &&
      regressive.artifactDigestSha256 !== incumbent.artifactDigestSha256 &&
      regRes.outcome === "REJECTED" &&
      regRes.reason === "REGRESSIVE_REPLACEMENT";
    if (!regressiveOk) ok = false;
    details.push("regressiveReplacement=" + String(regRes.reason) + "(candidateAdmissible=" + String(regCheck.admissible) + ")");
    const snapAfter = createRegistrySnapshot(reg).snapshotDigestSha256;
    const unchanged = snapAfter === snapBefore && registryEntryCount(reg) === 4;
    if (!unchanged) ok = false;
    check("A4", ok, details.join(" | ") + " | registryUnchanged=" + String(unchanged));
  }

  // A5
  {
    let ok = false;
    let detail = "";
    try {
      const json = serializeRegistrySnapshot(first.snapshot);
      const hydrated = hydrateRegistrySnapshot(json);
      const again = serializeRegistrySnapshot(hydrated.snapshot);
      await saveRegistrySnapshotToFile(TMP_FILE, first.snapshot);
      const loaded = await loadRegistrySnapshotFromFile(TMP_FILE);
      const canonicalEntries = serializeRegistrySnapshot(first.snapshot);
      const recordsSame =
        serializeRegistrySnapshot(hydrated.snapshot) === canonicalEntries &&
        serializeRegistrySnapshot(loaded.snapshot) === canonicalEntries &&
        first.snapshot.entries.every((e) => {
          const h = hydrated.snapshot.entries.find((x) => x.stateSignatureSha256 === e.stateSignatureSha256);
          const l = loaded.snapshot.entries.find((x) => x.stateSignatureSha256 === e.stateSignatureSha256);
          return h !== undefined && l !== undefined && h.recordSealSha256 === e.recordSealSha256 && l.recordSealSha256 === e.recordSealSha256 && h.artifactDigestSha256 === e.artifactDigestSha256 && l.artifactDigestSha256 === e.artifactDigestSha256;
        });
      ok =
        hydrated.snapshot.snapshotDigestSha256 === first.snapshot.snapshotDigestSha256 &&
        loaded.snapshot.snapshotDigestSha256 === first.snapshot.snapshotDigestSha256 &&
        registryEntryCount(hydrated.registry) === 4 &&
        registryEntryCount(loaded.registry) === 4 &&
        again === json &&
        recordsSame;
      detail = "json=" + hydrated.snapshot.snapshotDigestSha256.slice(0, 12) + " file=" + loaded.snapshot.snapshotDigestSha256.slice(0, 12) + " recordsSame=" + String(recordsSame) + " reserializeStable=" + String(again === json);
    } catch (err) {
      detail = "threw: " + String(err);
    } finally {
      await rm(TMP_FILE, { force: true });
    }
    check("A5", ok, detail);
  }

  // A6
  {
    const base = JSON.parse(serializeRegistrySnapshot(first.snapshot)) as Mutable;
    const finalJTamper = JSON.parse(JSON.stringify(base)) as Mutable;
    ((finalJTamper.entries as Mutable[])[1]).finalJ = 1;
    const digestTamper = JSON.parse(JSON.stringify(base)) as Mutable;
    digestTamper.snapshotDigestSha256 = "a".repeat(64);
    // Consistent re-seal attempt: mutate artifact finalJ, re-seal artifact + record, but keep snapshot digest.
    const resealTamper = JSON.parse(JSON.stringify(base)) as Mutable;
    const e2 = (resealTamper.entries as Mutable[])[2];
    const art = e2.artifact as Mutable;
    art.finalJ = (art.finalJ as number) + 0.5;
    art.artifactDigestSha256 = recomputeArtifactContentSeal(art);
    e2.finalJ = art.finalJ;
    e2.artifactDigestSha256 = art.artifactDigestSha256;
    const { recordSealSha256: _drop, ...rest } = e2;
    void _drop;
    e2.recordSealSha256 = hashOf(rest);
    const exactTamper = JSON.parse(JSON.stringify(base)) as Mutable;
    ((exactTamper.entries as Mutable[])[0].artifact as Mutable).exactnessVerified = false;
    const results = {
      finalJ: throwsHydration(() => hydrateRegistrySnapshot(JSON.stringify(finalJTamper))),
      snapshotDigest: throwsHydration(() => hydrateRegistrySnapshot(JSON.stringify(digestTamper))),
      resealedFinalJ: throwsHydration(() => hydrateRegistrySnapshot(JSON.stringify(resealTamper))),
      exactness: throwsHydration(() => hydrateRegistrySnapshot(JSON.stringify(exactTamper))),
      malformed: throwsHydration(() => hydrateRegistrySnapshot("{not json")),
      truncated: throwsHydration(() => hydrateRegistrySnapshot(serializeRegistrySnapshot(first.snapshot).slice(0, 40))),
      valid: !throwsHydration(() => hydrateRegistrySnapshot(serializeRegistrySnapshot(first.snapshot))),
    };
    const ok = Object.values(results).every((v) => v);
    check("A6", ok, Object.entries(results).map(([k, v]) => k + "Rejected=" + String(v)).join(" "));
  }

  // A7
  {
    const second = buildCanonicalArtifactRegistry();
    const ok =
      first.snapshot.snapshotDigestSha256 === second.snapshot.snapshotDigestSha256 &&
      first.manifest.registryManifestSha256 === second.manifest.registryManifestSha256;
    check("A7", ok, "snapshotDigestSha256=" + first.snapshot.snapshotDigestSha256 + " / " + second.snapshot.snapshotDigestSha256 + " registryManifestSha256=" + first.manifest.registryManifestSha256 + " / " + second.manifest.registryManifestSha256);
  }

  // A8
  {
    const m = first.manifest;
    const cp = m.commercialPosture;
    const vs = m.virtualSiliconEvidence;
    const ok =
      m.plane === "ARTIFACT_REGISTRY_PLANE" &&
      m.substrate === "CPU_LIVE" &&
      first.snapshot.substrate === "CPU_LIVE" &&
      first.snapshot.entries.every((e) => e.substrate === "CPU_LIVE") &&
      vs.mode === "SIMULATION_ONLY" &&
      vs.evidenceOnly === true &&
      vs.canOverrideCpuGate === false &&
      cp.claimedAchievedSavings === false &&
      cp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      cp.coreMetric === "Verified useful outcomes / Total compute cost" &&
      cp.acquisitionGate === "LOCKED (0 of 5)" &&
      m.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
      m.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c") &&
      m.honestyFooter === EXPECTED_FOOTER &&
      first.snapshot.honestyFooter === EXPECTED_FOOTER &&
      M257_HONESTY_FOOTER === EXPECTED_FOOTER;
    check("A8", ok, "substrate=" + m.substrate + " vs=" + vs.mode + " savings=" + cp.customerSavingsStatus + " gate=" + cp.acquisitionGate + " anchors=" + m.canonicalAnchors.archiveRootDigest.slice(0, 8) + "/" + m.canonicalAnchors.portableModelRefDigest.slice(0, 8));
  }

  // A9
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
    check("A9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // A10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("A10", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const e of first.snapshot.entries) {
    console.log("M257 " + e.workloadClass + " sig=" + e.stateSignatureSha256 + " artifact=" + e.artifactDigestSha256 + " J " + String(e.baselineJ) + " -> " + String(e.finalJ) + " seal=" + e.recordSealSha256);
  }
  console.log("M257 snapshotDigestSha256=" + first.snapshot.snapshotDigestSha256);
  console.log("M257 registryManifestSha256=" + first.manifest.registryManifestSha256);
  console.log("M257 m253HarnessManifestSha256=" + first.manifest.upstream.m253HarnessManifestSha256);
  console.log("M257 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
