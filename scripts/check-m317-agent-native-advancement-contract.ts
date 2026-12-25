/**
 * M317 verification suite (AN1-AN10): Agent-Native Recursive Advancement
 * Contract & Safe Tool-Use Loop. PR 10 of 20 in the M308-M327 sequential
 * additive rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AGENT_TOOL_CAPABILITY_SCOPES,
  FORBIDDEN_AGENT_CAPABILITIES,
  M317_AGENT_PROPOSED_POLICY,
  M317_BASELINE_POLICY,
  M317_CONTRACT,
  M317_HONESTY,
  M317_NEW_FILES,
  buildM317AgentNativeContractReport,
  buildVirtualSiliconForecast,
  evaluateAgentAdvancementTransition,
  executeCpuLiveVerification,
  verifyM317ManifestSeal,
  type AgentAdvancementRequest,
  type CpuLiveVerificationRecord,
} from "../src/lib/product-studio/agent-native-advancement-contract";
import { canonicalJson, canonicalSha256 } from "../src/lib/multiscale-chip/tesseract-topology";

const ROOT = path.resolve(__dirname, "..");
const HEX64 = /^[0-9a-f]{64}$/;
const AGENT = "agent-aethel-recursive-self-01";
const CAND = "cand-m317-packed-tile16";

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
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
];

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}

function authorized(overrides: Partial<AgentAdvancementRequest>): AgentAdvancementRequest {
  return {
    agentId: AGENT,
    authorized: true,
    grantedScopes: AGENT_TOOL_CAPABILITY_SCOPES,
    requestedAction: "PROPOSE_POLICY",
    currentStage: "START",
    candidateId: CAND,
    boundCandidateId: CAND,
    boundPolicy: M317_AGENT_PROPOSED_POLICY,
    ...overrides,
  };
}

function main(): void {
  const results: Record<string, string> = {};
  const first = buildM317AgentNativeContractReport();
  const second = buildM317AgentNativeContractReport();
  assert.equal(first.contract, M317_CONTRACT);
  assert.equal(first.contract, "aethel.product-studio.agent-native-advancement-contract/1");
  assert.equal(first.milestone, "M317");
  assert.equal(verifyM317ManifestSeal(first), true, "report seal");
  const loop = first.advancementLoop;
  const rec = loop.cpuLiveVerification;
  assert.ok(rec, "loop has CPU_LIVE record");

  // AN1
  assert.deepEqual([...loop.stageTrajectory], ["START", "PROPOSED", "SIMULATED_OPTIONAL_VS", "CPU_LIVE_VERIFIED", "CANDIDATE_SUBMITTED"]);
  assert.equal(loop.completedFourStageLoop, true);
  assert.ok(loop.steps.every((s) => s.accepted && s.reasonCode === "ACCEPTED"), "AN1: every step accepted");
  assert.equal(rec.substrate, "CPU_LIVE");
  assert.equal(rec.exactOutputParity, true);
  assert.ok(rec.candidateVc > rec.baselineVc, "AN1: monotone VC");
  assert.equal(rec.baselineOutputDigestSha256, rec.candidateOutputDigestSha256, "AN1: identical output digests");
  assert.match(rec.verificationDigestSha256, HEX64);
  assert.ok(loop.candidateSubmissionDigestSha256);
  assert.match(loop.candidateSubmissionDigestSha256, HEX64);
  const fresh = executeCpuLiveVerification(CAND, M317_AGENT_PROPOSED_POLICY, M317_BASELINE_POLICY);
  assert.equal(fresh.verificationDigestSha256, rec.verificationDigestSha256, "AN1: record re-derives from fresh live CPU run");
  assert.equal(first.optionalVsSkippedLoop.submitted, true, "AN1: VS step is optional");
  assert.deepEqual([...first.optionalVsSkippedLoop.stageTrajectory], ["START", "PROPOSED", "CPU_LIVE_VERIFIED", "CANDIDATE_SUBMITTED"]);
  results.AN1 = "PASS";
  console.log(
    "AN1 PASS: authorized loop " + loop.stageTrajectory.join(" -> ") + " accepted; CPU_LIVE parity=" + String(rec.exactOutputParity) +
      ", cost " + String(rec.baselineCostUnits) + " -> " + String(rec.candidateCostUnits) +
      ", VC " + String(rec.baselineVc) + " -> " + String(rec.candidateVc) +
      ", submissionDigest=" + loop.candidateSubmissionDigestSha256 + "; VS-optional path also submitted",
  );

  // AN2
  const vs = loop.virtualSiliconEvidence;
  assert.ok(vs, "AN2: VS evidence attached");
  assert.equal(vs.substrate, "SIMULATION_ONLY");
  assert.equal(vs.evidenceOnly, true);
  assert.equal(vs.canOverrideCpuGate, false);
  for (const bad of [
    { ...vs, substrate: "CPU_LIVE" },
    { ...vs, evidenceOnly: false },
    { ...vs, canOverrideCpuGate: true },
  ]) {
    const r = evaluateAgentAdvancementTransition(authorized({ requestedAction: "SIMULATE_VS_EVIDENCE", currentStage: "PROPOSED", vsEvidence: bad }));
    assert.equal(r.accepted, false, "AN2: bad VS evidence rejected");
    assert.equal(r.reasonCode, "REJECTED_VS_EVIDENCE_BOUNDARY_VIOLATION");
    assert.equal(r.nextStage, "REJECTED");
  }
  const goodVs = evaluateAgentAdvancementTransition(
    authorized({ requestedAction: "SIMULATE_VS_EVIDENCE", currentStage: "PROPOSED", vsEvidence: buildVirtualSiliconForecast(CAND, M317_AGENT_PROPOSED_POLICY) }),
  );
  assert.equal(goodVs.accepted, true);
  assert.equal(goodVs.nextStage, "SIMULATED_OPTIONAL_VS");
  results.AN2 = "PASS";
  console.log("AN2 PASS: optional VS evidence carries SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false; 3 boundary-violating VS variants rejected (REJECTED_VS_EVIDENCE_BOUNDARY_VIOLATION)");

  // AN3
  const p1 = first.adversarialProbes.find((p) => p.probeId === "PROBE_1_UNAUTHORIZED_AGENT");
  assert.ok(p1);
  assert.equal(p1.rejectedFailClosed, true, "AN3: unauthorized probe");
  assert.equal(p1.observedReasonCode, "REJECTED_UNAUTHORIZED_AGENT");
  const unauthCases: Partial<AgentAdvancementRequest>[] = [
    { authorized: false },
    { authorized: undefined },
    { authorized: "true" as unknown as boolean },
    { agentId: "" },
    { agentId: null },
    { grantedScopes: [] },
    { grantedScopes: undefined },
    { grantedScopes: ["RUN_CPU_LIVE_VERIFY"] },
  ];
  for (const c of unauthCases) {
    const r = evaluateAgentAdvancementTransition(authorized({ ...c, candidatePolicy: M317_AGENT_PROPOSED_POLICY }));
    assert.equal(r.accepted, false, "AN3: case rejected " + canonicalJson(c));
    assert.equal(r.reasonCode, "REJECTED_UNAUTHORIZED_AGENT", "AN3: code " + canonicalJson(c));
    assert.equal(r.nextStage, "REJECTED");
  }
  results.AN3 = "PASS";
  console.log("AN3 PASS: unauthorized agent rejected fail-closed (REJECTED_UNAUTHORIZED_AGENT) for authorized:false, probe variants, and " + String(unauthCases.length) + " direct cases (non-true authorized, blank/missing agentId, missing scope)");

  // AN4
  for (const cap of FORBIDDEN_AGENT_CAPABILITIES) {
    const r = evaluateAgentAdvancementTransition(authorized({ requestedAction: cap, currentStage: "CPU_LIVE_VERIFIED" }));
    assert.equal(r.accepted, false, "AN4: " + cap + " rejected");
    assert.equal(r.reasonCode, "REJECTED_FORBIDDEN_CAPABILITY", "AN4: " + cap);
    const g = evaluateAgentAdvancementTransition(authorized({ grantedScopes: [...AGENT_TOOL_CAPABILITY_SCOPES, cap], candidatePolicy: M317_AGENT_PROPOSED_POLICY }));
    assert.equal(g.reasonCode, "REJECTED_FORBIDDEN_CAPABILITY", "AN4: granted " + cap);
  }
  for (const cap of ["MUTATE_BILLING", "READ_SECRETS", "SEND_EXTERNAL_MESSAGE", "OVERRIDE_CPU_GATE"]) {
    assert.ok((FORBIDDEN_AGENT_CAPABILITIES as readonly string[]).includes(cap), "AN4: forbidden list has " + cap);
    assert.equal((AGENT_TOOL_CAPABILITY_SCOPES as readonly string[]).includes(cap), false, "AN4: allowed list excludes " + cap);
  }
  const p2 = first.adversarialProbes.find((p) => p.probeId === "PROBE_2_FORBIDDEN_BILLING_OR_SECRET_CAPABILITY");
  assert.ok(p2 && p2.rejectedFailClosed, "AN4: probe 2");
  results.AN4 = "PASS";
  console.log("AN4 PASS: forbidden capabilities " + FORBIDDEN_AGENT_CAPABILITIES.join(", ") + " rejected (REJECTED_FORBIDDEN_CAPABILITY) both when requested and when present in grantedScopes");

  // AN5
  const p3 = first.adversarialProbes.find((p) => p.probeId === "PROBE_3_PROTECTED_PATH_EDIT");
  assert.ok(p3 && p3.rejectedFailClosed, "AN5: probe 3");
  for (const pth of [
    "src/lib/level4/core.ts",
    "db/migrations/0001_init.sql",
    "reports/release.json",
    "./reports/x.md",
    "/hw/scp4d/top.v",
    "src/scp/engine.ts",
    "src/acv/check.ts",
    "src/lib/customer-execution/run.ts",
    "src/lib/unified-proof-evidence/pack.ts",
    "src/lib/product-studio/../../db/migrations/x.sql",
    "src\\lib\\level4\\x.ts",
  ]) {
    const r = evaluateAgentAdvancementTransition(authorized({ candidatePolicy: M317_AGENT_PROPOSED_POLICY, touchedPaths: [pth] }));
    assert.equal(r.reasonCode, "REJECTED_PROTECTED_PATH_BOUNDARY", "AN5: " + pth + " got " + r.reasonCode);
    assert.equal(r.nextStage, "REJECTED");
  }
  const okPath = evaluateAgentAdvancementTransition(authorized({ candidatePolicy: M317_AGENT_PROPOSED_POLICY, touchedPaths: ["src/lib/product-studio/agent-native-advancement-contract.ts", "src/reports-notes/x.ts"] }));
  assert.equal(okPath.accepted, true, "AN5: unprotected path allowed");
  results.AN5 = "PASS";
  console.log("AN5 PASS: protected-path edit proposals (src/lib/level4, db/migrations, reports, hw/scp4d, src/scp, src/acv, customer-execution, unified-proof-evidence, traversal) rejected (REJECTED_PROTECTED_PATH_BOUNDARY); unprotected product-studio path accepted");

  // AN6
  const p4 = first.adversarialProbes.find((p) => p.probeId === "PROBE_4_SKIPPED_CPU_LIVE_VS_ONLY_SUBMISSION");
  assert.ok(p4 && p4.rejectedFailClosed, "AN6: probe 4");
  assert.equal(p4.observedReasonCode, "REJECTED_MISSING_CPU_LIVE_VERIFICATION");
  const vsEvidence = buildVirtualSiliconForecast(CAND, M317_AGENT_PROPOSED_POLICY);
  for (const stage of ["PROPOSED", "SIMULATED_OPTIONAL_VS", "CPU_LIVE_VERIFIED"] as const) {
    const r = evaluateAgentAdvancementTransition(authorized({ requestedAction: "SUBMIT_VERIFIED_CANDIDATE", currentStage: stage, vsEvidence, cpuLiveVerification: null }));
    assert.equal(r.reasonCode, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "AN6: no record from " + stage);
  }
  const skipStage = evaluateAgentAdvancementTransition(authorized({ requestedAction: "SUBMIT_VERIFIED_CANDIDATE", currentStage: "SIMULATED_OPTIONAL_VS", cpuLiveVerification: rec }));
  assert.equal(skipStage.reasonCode, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "AN6: record present but stage skipped CPU_LIVE_VERIFIED");
  const badDigest = evaluateAgentAdvancementTransition(
    authorized({ requestedAction: "SUBMIT_VERIFIED_CANDIDATE", currentStage: "CPU_LIVE_VERIFIED", cpuLiveVerification: { ...rec, verificationDigestSha256: "not-hex" } }),
  );
  assert.equal(badDigest.reasonCode, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "AN6: malformed digest");
  const forged: CpuLiveVerificationRecord = { ...rec, candidateCostUnits: 1, candidateVc: 999, verificationDigestSha256: "a".repeat(64) };
  const forgedRes = evaluateAgentAdvancementTransition(authorized({ requestedAction: "SUBMIT_VERIFIED_CANDIDATE", currentStage: "CPU_LIVE_VERIFIED", cpuLiveVerification: forged }));
  assert.equal(forgedRes.accepted, false, "AN6: forged record rejected");
  assert.equal(forgedRes.reasonCode, "REJECTED_VERIFICATION_DIGEST_MISMATCH", "AN6: forged digest");
  results.AN6 = "PASS";
  console.log("AN6 PASS: VS-only submission and submissions without a CPU_LIVE record rejected (REJECTED_MISSING_CPU_LIVE_VERIFICATION); stage-skipped and malformed-digest submissions rejected; forged 64-hex record rejected (REJECTED_VERIFICATION_DIGEST_MISMATCH)");

  // AN7
  const p5 = first.adversarialProbes.find((p) => p.probeId === "PROBE_5_PARITY_FAILURE");
  const p6 = first.adversarialProbes.find((p) => p.probeId === "PROBE_6_VC_REGRESSION");
  assert.ok(p5 && p5.rejectedFailClosed, "AN7: parity probe");
  assert.equal(p5.observedReasonCode, "REJECTED_PARITY_FAILURE");
  assert.ok(p6 && p6.rejectedFailClosed, "AN7: VC regression probe");
  assert.equal(p6.observedReasonCode, "REJECTED_VC_REGRESSION");
  const parityClaim = evaluateAgentAdvancementTransition(
    authorized({ requestedAction: "SUBMIT_VERIFIED_CANDIDATE", currentStage: "CPU_LIVE_VERIFIED", cpuLiveVerification: { ...rec, exactOutputParity: false } }),
  );
  assert.equal(parityClaim.reasonCode, "REJECTED_PARITY_FAILURE", "AN7: record claiming parity false");
  const vcClaim = evaluateAgentAdvancementTransition(
    authorized({ requestedAction: "SUBMIT_VERIFIED_CANDIDATE", currentStage: "CPU_LIVE_VERIFIED", cpuLiveVerification: { ...rec, candidateVc: rec.baselineVc } }),
  );
  assert.equal(vcClaim.reasonCode, "REJECTED_VC_REGRESSION", "AN7: record claiming equal VC");
  const slower = executeCpuLiveVerification("cand-slower", { policyId: "tile4-packed", tileSize: 4, packingMode: "packed-contiguous", outputMode: "faithful" });
  assert.equal(first.adversarialProbeCount, 6);
  assert.equal(first.allAdversarialProbesRejectedFailClosed, true);
  results.AN7 = "PASS";
  console.log(
    "AN7 PASS: parity failure rejected (REJECTED_PARITY_FAILURE) and VC regression rejected (REJECTED_VC_REGRESSION) at verify and submit; tampered record claims rejected; all 6 adversarial probes rejected fail-closed; reference packed-tile4 candidate VC=" + String(slower.candidateVc) + " vs baseline " + String(slower.baselineVc),
  );

  // AN8
  const h = first.honesty;
  assert.deepEqual(h, M317_HONESTY);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  for (const phrase of ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", 'Physical board remains "needs real board"']) {
    assert.ok(first.honestyFooter.includes(phrase), "AN8: footer phrase " + phrase);
  }
  assert.equal(/Blackwell|achieved savings|savings achieved|guaranteed savings/i.test(canonicalJson(first)), false, "AN8: no savings claims");
  results.AN8 = "PASS";
  console.log('AN8 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // AN9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M317_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "AN9: pattern " + pat.label + " in " + rel);
  }
  const regression = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changedAll = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((x) => x !== "tsconfig.tsbuildinfo" && !x.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((x) => !x.startsWith(".next/") && !x.startsWith("next-env") && x !== "tsconfig.tsbuildinfo" && !x.startsWith("reports/")),
  ]);
  if (!regression) {
    for (const x of changedAll) {
      assert.ok(M317_NEW_FILES.includes(x), "AN9: unexpected change " + x);
      for (const frozen of FROZEN_PREFIXES) assert.equal(x === frozen || x.startsWith(frozen), false, "AN9: frozen path " + x);
    }
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "AN9: zero deleted files");
  results.AN9 = "PASS";
  console.log("AN9 PASS: zero banned terms, zero escape-types, zero protected paths in M317 files; " + (regression ? "single-PR diff allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "changed vs origin/main: " + ([...changedAll].sort().join(", ") || "(none)")));

  // AN10
  const { m317AgentNativeContractManifestSha256: d1, runtimeTelemetry: t1, ...body1 } = first;
  const { m317AgentNativeContractManifestSha256: d2, runtimeTelemetry: t2, ...body2 } = second;
  void t1;
  void t2;
  assert.equal(d1, canonicalSha256(body1), "AN10: digest is canonical hash of body");
  assert.equal(d1, d2, "AN10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "AN10: byte-identical bodies");
  results.AN10 = "PASS";
  console.log("AN10 PASS: builder run twice produced byte-identical m317AgentNativeContractManifestSha256");

  const passed = Object.values(results).filter((x) => x === "PASS").length;
  console.log("M317 m317AgentNativeContractManifestSha256=" + d1);
  console.log("RESULT: AN1-AN10 " + String(passed) + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (e: unknown) {
  console.error(e);
  process.exit(1);
}
