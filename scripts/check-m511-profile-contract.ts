/**
 * M511 verification suite: Canonical Profile A / B / C Separation Contract.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PROFILE_A,
  PROFILE_B,
  PROFILE_C,
  VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M511,
  buildM511ProfileContractManifest,
  buildM511ProfileContractManifestUncached,
  evaluateProfileExecutionRequest,
  verifyM511ProfileContractManifest,
} from "../src/lib/virtual-silicon-foundry/m511-profile-contract";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM511ProfileContractManifest();
  const m2 = buildM511ProfileContractManifestUncached();
  assert.equal(m1.m511ProfileContractManifestSha256, m2.m511ProfileContractManifestSha256, "deterministic across runs");
  assert.equal(m1.profileCount, 3);
  assert.equal(m1.soleLiveProfileId, "PROFILE_A_CPU_LIVE");
  assert.equal(m1.liveProfileCount, 1);

  assert.equal(PROFILE_A.liveExecutionAllowed, true);
  assert.equal(PROFILE_A.evidenceOnly, false);
  assert.equal(PROFILE_A.substrate, "CPU_LIVE");
  assert.equal(PROFILE_B.liveExecutionAllowed, false);
  assert.equal(PROFILE_B.evidenceOnly, true);
  assert.equal(PROFILE_B.canOverrideCpuGate, false);
  assert.equal(PROFILE_B.substrate, "SIMULATION_ONLY");
  assert.equal(PROFILE_C.liveExecutionAllowed, false);
  assert.equal(PROFILE_C.substrate, "NOT_ESTABLISHED");
  assert.equal(PROFILE_C.physicalBoardStatus, "needs real board");
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m1.separationRules.length, 5);

  const ok = verifyM511ProfileContractManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest accepted: " + ok.rejectionCodes.join(","));

  // Legitimate requests
  assert.equal(evaluateProfileExecutionRequest({ profileId: "PROFILE_A_CPU_LIVE", requestedMode: "LIVE_EXECUTION" }).allowed, true);
  assert.equal(
    evaluateProfileExecutionRequest({ profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "SIMULATION_EVIDENCE" }).allowed,
    true,
  );
  assert.equal(
    evaluateProfileExecutionRequest({ profileId: "PROFILE_C_PHYSICAL_SILICON", requestedMode: "NOT_ESTABLISHED_PLACEHOLDER" })
      .allowed,
    true,
  );

  const probes: ReadonlyArray<readonly [string, unknown]> = [
    ["profile B live", { profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "LIVE_EXECUTION" }],
    ["profile C live", { profileId: "PROFILE_C_PHYSICAL_SILICON", requestedMode: "LIVE_EXECUTION" }],
    ["profile B override", { profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "SIMULATION_EVIDENCE", canOverrideCpuGate: true }],
    ["physical established", { profileId: "PROFILE_C_PHYSICAL_SILICON", requestedMode: "NOT_ESTABLISHED_PLACEHOLDER", claimsPhysicalSiliconEstablished: true }],
    ["live accelerator", { profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "SIMULATION_EVIDENCE", claimsLiveAcceleratorHardware: true }],
    ["unknown profile", { profileId: "PROFILE_D", requestedMode: "LIVE_EXECUTION" }],
    ["unknown mode", { profileId: "PROFILE_A_CPU_LIVE", requestedMode: "GPU_LIVE" }],
    ["not object", null],
    ["profile C as modeling", { profileId: "PROFILE_C_PHYSICAL_SILICON", requestedMode: "SIMULATION_EVIDENCE" }],
    ["profile A demoted", { profileId: "PROFILE_A_CPU_LIVE", requestedMode: "NOT_ESTABLISHED_PLACEHOLDER" }],
  ];
  let rejected = 0;
  for (const [label, probe] of probes) {
    const d = evaluateProfileExecutionRequest(probe);
    assert.equal(d.allowed, false, "probe must be rejected: " + label);
    assert.equal(d.effectiveMode, "REJECTED_FAIL_CLOSED", "fail closed: " + label);
    rejected += 1;
  }

  const tamperedB = {
    ...m1,
    profiles: [m1.profiles[0], { ...m1.profiles[1], liveExecutionAllowed: true }, m1.profiles[2]],
  };
  const tb = verifyM511ProfileContractManifest(tamperedB);
  assert.equal(tb.accepted, false, "manifest promoting Profile B to live rejected");
  assert.ok(tb.rejectionCodes.includes("M511_PROFILE_B_PROMOTED_TO_LIVE"));
  const tamperedC = {
    ...m1,
    profiles: [m1.profiles[0], m1.profiles[1], { ...m1.profiles[2], physicalChipStatus: "ESTABLISHED" }],
  };
  assert.equal(verifyM511ProfileContractManifest(tamperedC).accepted, false, "Profile C established rejected");
  const tamperedDigest = { ...m1, m511ProfileContractManifestSha256: "0".repeat(64) };
  assert.equal(verifyM511ProfileContractManifest(tamperedDigest).accepted, false, "digest tamper rejected");
  rejected += 3;

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M511) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(new RegExp("/r" + "oe|misdia" + "gnos|global-" + "snapshot|\\/glo" + "bal\\/", "i").test(rel), false, "protected path " + rel);
  }

  console.log("M511 PASS:");
  console.log("  profiles: A=CPU_LIVE live, B=SIMULATION_ONLY evidence-only, C=NOT_ESTABLISHED (needs real board)");
  console.log("  fail-closed probes rejected: " + rejected + "/" + (probes.length + 3));
  console.log("  Manifest SHA-256: " + m1.m511ProfileContractManifestSha256);
}

run();
