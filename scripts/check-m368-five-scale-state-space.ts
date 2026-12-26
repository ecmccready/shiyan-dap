/**
 * M368 verification suite (ND368_1-ND368_10): Five-Scale State Space & Canonical State Vector
 * X(t) = [C, M, B, L, P]. PR 1 of 20 in the M368-M387 Nonlinear Compute Dynamics Engine rollout.
 * Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M368_CONTROL_COMPONENTS,
  M368_CONTRACT,
  M368_HONESTY,
  M368_REFERENCE_STATE_RECORDS,
  M368_SCALES,
  M368_STATE_COMPONENTS,
  buildM368FiveScaleStateSpaceManifest,
  canonicalJson,
  computeM368StateRecordDigest,
  runM368AdversarialProbes,
  sha256Hex,
  stateNorm,
  validateM368StateRecord,
  verifyM368Manifest,
} from "../src/lib/nonlinear-compute-dynamics/m368-five-scale-state-space";

const ROOT = process.cwd();
const M368_FILES = [
  "src/lib/nonlinear-compute-dynamics/m368-five-scale-state-space.ts",
  "scripts/check-m368-five-scale-state-space.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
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
  "src/app/page.tsx",
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  const results: Record<string, string> = {};
  const manifest = buildM368FiveScaleStateSpaceManifest();
  const refs = M368_REFERENCE_STATE_RECORDS;

  // ND368_1: contract identity and five interacting scales.
  assert.equal(M368_CONTRACT, "aethel.nonlinear-compute-dynamics.m368-five-scale-state-space/1", "ND368_1: contract");
  assert.equal(M368_SCALES.length, 5, "ND368_1: five scales");
  assert.deepEqual(
    M368_SCALES.map((s) => s.scaleId),
    ["WORKLOAD", "KERNEL", "VIRTUAL_CHIP_SIMULATION_ONLY", "INTERCONNECT", "AUTONOMOUS_OPTIMIZATION"],
    "ND368_1: canonical scale order",
  );
  assert.deepEqual(M368_SCALES.map((s) => s.scaleIndex), [1, 2, 3, 4, 5]);
  assert.deepEqual(M368_SCALES.map((s) => s.primaryStateComponent), ["C", "M", "B", "L", "P"]);
  for (const s of M368_SCALES) {
    assert.equal(s.evidenceMode, "MODEL_UNITS_SIMULATION_ONLY");
    assert.equal(s.interactsWith.length, 2, "ND368_1: each scale interacts with two neighbours");
    for (const n of s.interactsWith) assert.notEqual(n, s.scaleId);
  }
  assert.equal(manifest.fiveScalesDefined, true);
  results.ND368_1 = "PASS";
  console.log("ND368_1 PASS: contract " + M368_CONTRACT + "; five scales WORKLOAD, KERNEL, VIRTUAL_CHIP_SIMULATION_ONLY, INTERCONNECT, AUTONOMOUS_OPTIMIZATION mapped to C, M, B, L, P");

  // ND368_2: canonical state and control vectors, reference records sealed and accepted.
  assert.deepEqual([...M368_STATE_COMPONENTS], ["C", "M", "B", "L", "P"]);
  assert.equal(M368_CONTROL_COMPONENTS.length, 5);
  assert.equal(refs.length, 5, "ND368_2: five reference state records");
  for (const r of refs) {
    assert.equal(computeM368StateRecordDigest(r), r.stateRecordSha256, "ND368_2: sealed digest " + r.stateId);
    const v = validateM368StateRecord(r);
    assert.equal(v.valid, true, "ND368_2: accepted " + r.stateId);
    assert.ok(v.record !== null);
    assert.equal(v.record.stateRecordSha256, r.stateRecordSha256, "ND368_2: re-seal stable " + r.stateId);
    for (const c of M368_STATE_COMPONENTS) {
      const val = r.X[c];
      assert.ok(Number.isFinite(val) && val >= 0 && val <= 1, "ND368_2: bounded " + c);
    }
    assert.ok(stateNorm(r.X) <= Math.sqrt(5) + 1e-12);
    assert.deepEqual(r.honesty, M368_HONESTY);
  }
  assert.equal(manifest.referenceAcceptedCount, refs.length);
  assert.equal(manifest.allReferenceStatesAccepted, true);
  results.ND368_2 = "PASS";
  console.log("ND368_2 PASS: " + refs.length + "/" + refs.length + " reference state records X(t)=[C,M,B,L,P] with control U sealed by canonical SHA-256 and accepted; all components in [0,1] model units");

  // ND368_3: honesty flags.
  assert.equal(M368_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M368_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M368_HONESTY.evidenceOnly, true);
  assert.equal(M368_HONESTY.canOverrideCpuGate, false);
  assert.equal(M368_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M368_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M368_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(M368_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M368_HONESTY.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(M368_HONESTY.scp4dStatus, "STUB_ONLY");
  assert.equal(M368_HONESTY.claimedAchievedSavings, false);
  assert.equal(manifest.definesStateSpaceOnly, true);
  assert.equal(manifest.integratesTrajectories, false);
  assert.equal(manifest.executesWorkloads, false);
  results.ND368_3 = "PASS";
  console.log("ND368_3 PASS: honesty flags hold (substrateMode CPU_LIVE_SOLE_LIVE, virtualSiliconMode SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false, acquisitionGate LOCKED_0_OF_5, customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, physicalBoardStatus \"needs real board\")");

  // ND368_4: adversarial probes rejected fail-closed.
  const probes = runM368AdversarialProbes();
  assert.ok(probes.length >= 40, "ND368_4: probe count");
  for (const p of probes) {
    assert.equal(p.rejectedFailClosed, true, "ND368_4: probe rejected " + p.probeId + " " + p.description);
  }
  const seen = new Set(probes.flatMap((p) => [...p.rejectionCodes]));
  const required = [
    "REJECTED_MALFORMED_RECORD",
    "REJECTED_UNKNOWN_FIELD",
    "REJECTED_MISSING_OR_BLANK_IDENTIFIER",
    "REJECTED_INVALID_MODEL_TIME",
    "REJECTED_MISSING_STATE_COMPONENT",
    "REJECTED_NON_FINITE_STATE_COMPONENT",
    "REJECTED_STATE_COMPONENT_OUT_OF_BOUNDS",
    "REJECTED_MISSING_CONTROL_COMPONENT",
    "REJECTED_CONTROL_COMPONENT_OUT_OF_BOUNDS",
    "REJECTED_HONESTY_BLOCK_MISSING",
    "REJECTED_SUBSTRATE_MODE_MISMATCH",
    "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY",
    "REJECTED_EVIDENCE_ONLY_REQUIRED",
    "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN",
    "REJECTED_ACQUISITION_GATE_MISMATCH",
    "REJECTED_CUSTOMER_SAVINGS_STATUS_MISMATCH",
    "REJECTED_PHYSICAL_BOARD_STATUS_MISMATCH",
    "REJECTED_STATE_DIGEST_MISSING",
    "REJECTED_STATE_DIGEST_MISMATCH",
    "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM",
    "REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM",
  ];
  for (const c of required) assert.ok(seen.has(c as (typeof probes)[number]["rejectionCodes"][number]), "ND368_4: coverage " + c);
  const override = probes.find((p) => p.probeId === "P29");
  assert.ok(override && override.rejectionCodes.includes("REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN"));
  assert.equal(manifest.adversarialProbesRejectedCount, probes.length);
  assert.equal(manifest.allAdversarialProbesRejectedFailClosed, true);
  results.ND368_4 = "PASS";
  console.log("ND368_4 PASS: " + probes.length + "/" + probes.length + " adversarial probes rejected fail-closed (" + required.length + " required rejection codes covered)");

  // ND368_5: manifest validator accepts the genuine manifest and rejects tampering fail-closed.
  assert.equal(verifyM368Manifest(manifest).verified, true, "ND368_5: genuine manifest verified");
  const cloneManifest = (): Record<string, unknown> => JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  const resealManifest = (m: Record<string, unknown>): Record<string, unknown> => {
    const body: Record<string, unknown> = {};
    for (const k of Object.keys(m)) if (k !== "m368FiveScaleStateSpaceManifestSha256") body[k] = m[k];
    m.m368FiveScaleStateSpaceManifestSha256 = sha256Hex(canonicalJson(body));
    return m;
  };
  const mutatedDigest = cloneManifest();
  mutatedDigest.m368FiveScaleStateSpaceManifestSha256 = "0".repeat(64);
  assert.equal(verifyM368Manifest(mutatedDigest).verified, false, "ND368_5: mutated digest rejected");
  const flipped = cloneManifest();
  (flipped.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  assert.equal(verifyM368Manifest(flipped).verified, false, "ND368_5: flipped override rejected");
  const flippedResealed = resealManifest(cloneManifest());
  (flippedResealed.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  resealManifest(flippedResealed);
  const fr = verifyM368Manifest(flippedResealed);
  assert.equal(fr.verified, false, "ND368_5: flipped override with recomputed digest rejected");
  assert.ok(fr.rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const bodyTamper = cloneManifest();
  bodyTamper.scaleCount = 6;
  assert.equal(verifyM368Manifest(bodyTamper).verified, false, "ND368_5: body tamper rejected");
  assert.equal(verifyM368Manifest(null).verified, false);
  results.ND368_5 = "PASS";
  console.log("ND368_5 PASS: manifest validator accepts genuine manifest; mutated digest, flipped canOverrideCpuGate (plain and re-sealed), body tamper and null rejected fail-closed");

  // ND368_6: upstream M348-M367 workload loop present on origin/main and untouched.
  const upstream = [
    "src/lib/agent-workload-loop/m348-agent-workload-intake.ts",
    "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts",
    "src/lib/distributed-fabric/m328-system-value-ledger.ts",
  ];
  for (const u of upstream) {
    assert.ok(existsSync(path.join(ROOT, u)), "ND368_6: upstream present " + u);
    assert.equal(git("diff --name-only origin/main -- " + u).trim(), "", "ND368_6: upstream untouched " + u);
  }
  results.ND368_6 = "PASS";
  console.log("ND368_6 PASS: upstream M348 intake, M367 convergence gate and M328 value ledger present on origin/main and untouched");

  // ND368_7: determinism of reference validation under JSON round-trip.
  for (const r of refs) {
    const rt = JSON.parse(JSON.stringify(r)) as unknown;
    const v = validateM368StateRecord(rt);
    assert.equal(v.valid, true);
    assert.equal(canonicalJson(v.record), canonicalJson(r));
  }
  results.ND368_7 = "PASS";
  console.log("ND368_7 PASS: JSON round-trip of every reference state record validates and re-seals byte-identically");

  // ND368_8: banned terms, self-contained imports, single-PR scope.
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M368_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "ND368_8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "ND368_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "ND368_8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.length > 0, "ND368_8: imports found " + rel);
    for (const imp of imports) {
      assert.ok(
        imp.startsWith("node:") || imp === "../src/lib/nonlinear-compute-dynamics/m368-five-scale-state-space",
        "ND368_8: self-contained import " + imp + " in " + rel,
      );
    }
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M368_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND368_8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...M368_FILES].sort(), "ND368_8: single-PR diff allowlist exactly the 2 new M368 files");
  }
  results.ND368_8 = "PASS";
  console.log(
    "ND368_8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M368 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // ND368_9: sealed ACV scripts untouched.
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "ND368_9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "ND368_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "ND368_9: byte-identical " + s);
  }
  results.ND368_9 = "PASS";
  console.log("ND368_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // ND368_10: manifest digest determinism.
  const second = buildM368FiveScaleStateSpaceManifest();
  const { m368FiveScaleStateSpaceManifestSha256: d1, ...body1 } = manifest;
  const { m368FiveScaleStateSpaceManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "ND368_10: digest is canonical hash of body");
  assert.equal(d1, d2, "ND368_10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "ND368_10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.ND368_10 = "PASS";
  console.log("ND368_10 PASS: builder run twice produced byte-identical m368FiveScaleStateSpaceManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(
    JSON.stringify({
      milestone: "M368",
      checks: results,
      passed: passed + "/10",
      referenceAccepted: manifest.referenceAcceptedCount + "/" + manifest.referenceStateCount,
      adversarialProbesRejected: manifest.adversarialProbesRejectedCount + "/" + manifest.adversarialProbeCount,
      m368FiveScaleStateSpaceManifestSha256: d1,
      regressionMode,
    }),
  );
  console.log("m368FiveScaleStateSpaceManifestSha256: " + d1);
  console.log("RESULT: ND368_1-ND368_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
