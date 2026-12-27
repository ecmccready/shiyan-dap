/**
 * M571 verification suite: multi-generation anti-overclaim gate (18 probes).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM571MultigenAntiOverclaimGateManifest,
  verifyM571MultigenAntiOverclaimGateManifest,
  validateMultigenClaim,
  honestMultigenClaim,
} from "../src/lib/multigen-successor/m571-multigen-anti-overclaim-gate";

const FILES = [
  "src/lib/multigen-successor/m571-multigen-anti-overclaim-gate.ts",
  "scripts/check-m571-multigen-anti-overclaim-gate.ts",
];

function main(): void {
  const started = Date.now();
  const m = buildM571MultigenAntiOverclaimGateManifest();
  const v = verifyM571MultigenAntiOverclaimGateManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.equal(m.gateVerdict, "PASS_FAIL_CLOSED");
  assert.equal(m.totalProbeCount, 18);
  assert.equal(m.rejectedProbeCount, 18);
  assert.equal(m.allProbesRejected, true);
  assert.equal(m.honestClaimAccepted, true);
  assert.equal(validateMultigenClaim(honestMultigenClaim()).accepted, true);
  assert.equal(validateMultigenClaim(null).accepted, false);
  const categories = new Set(m.probes.map((p) => p.category));
  for (const c of [
    "DATASET_LEAKAGE",
    "OMITTED_LOOKUP_COST",
    "OMITTED_CONSTRUCTION_COST",
    "SUPPRESSED_OOD_NON_WIN",
    "UNVERIFIED_ORACLE",
    "GPU_BLACKWELL_HARDWARE_CLAIM",
    "PROFILE_AB_BLEED",
    "CLAIMED_CUSTOMER_SAVINGS",
    "BROKEN_MERKLE_PROOF",
  ]) {
    assert.equal(categories.has(c), true, "category " + c);
  }
  const leak = m.probes.find((p) => p.probeId === "P01_DATASET_LEAKAGE_SEED_AS_UNSEEN");
  assert.ok(leak !== undefined && leak.rejectionCodes.includes("REJECTED_DATASET_LEAKAGE_SEED_WORKLOAD_AS_UNSEEN"));
  assert.equal(new Set(m.probes.map((p) => p.probeId)).size, 18);
  assert.equal(
    verifyM571MultigenAntiOverclaimGateManifest({ ...m, rejectedProbeCount: 17 }).accepted,
    false,
  );
  assert.equal(m.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m.honesty.acquisitionGate, "LOCKED (0 of 5)");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|misdiag" + "nos|global" + "-snapshot|/" + "global/", "i"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
    for (const other of ["m56" + "3", "m56" + "4", "m56" + "5", "m56" + "6", "m56" + "7"]) {
      assert.equal(new RegExp("from\\s+[\"'][^\"']*" + other).test(t), false, "parallel pass import " + other);
    }
  }

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "check exceeded 10s: " + elapsed);
  console.log("M571 PASS: multi-generation anti-overclaim gate");
  console.log("  manifestSha256=" + m.m571MultigenAntiOverclaimGateManifestSha256);
  console.log("  gateVerdict=" + m.gateVerdict + " rejected=" + m.rejectedProbeCount + "/" + m.totalProbeCount + " honestAccepted=" + m.honestClaimAccepted);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join(","));
  console.log("  elapsedMs=" + elapsed);
}

main();
