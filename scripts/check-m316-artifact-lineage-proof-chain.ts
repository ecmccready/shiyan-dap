/**
 * M316 verification suite (AL1-AL10): Proprietary Artifact Lineage & Cryptographic
 * Proof Chain. PR 9 of 20 in the M308-M327 sequential additive rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M291_EXPECTED_RECURSIVE_SELF_SHA256,
  M294_EXPECTED_ARTIFACT_REUSE_SHA256,
  M316_CONTRACT,
  M316_HONESTY_BOUNDARY,
  M316_NEW_FILES,
  buildM316ArtifactLineageReport,
  computeLineageLinkSha256,
  computeLineageMerkleRootSha256,
  verifyArtifactLineageChain,
  verifyM316ArtifactLineageReportSeal,
  type LineageLink,
} from "../src/lib/multiscale-chip/artifact-lineage-proof-chain";
import { canonicalJson, canonicalSha256 } from "../src/lib/multiscale-chip/tesseract-topology";
import {
  buildRecursiveMultiscaleSelfSnapshot,
  verifyRecursiveSelfSeal,
} from "../src/lib/multiscale-chip/recursive-multiscale-self";
import {
  buildMultiscaleArtifactReuseSnapshot,
  verifyMultiscaleArtifactReuseSeal,
} from "../src/lib/multiscale-chip/multiscale-artifact-reuse";

const ROOT = path.resolve(__dirname, "..");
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

function main(): void {
  const results: Record<string, string> = {};
  const first = buildM316ArtifactLineageReport();
  const second = buildM316ArtifactLineageReport();
  assert.equal(first.contract, M316_CONTRACT);
  assert.equal(first.milestone, "M316");
  const chain = first.chain;
  const links = chain.links;

  // AL1
  const v = verifyArtifactLineageChain(chain);
  assert.equal(v.valid, true, "AL1: chain valid: " + v.detail);
  assert.equal(first.verification.valid, true);
  assert.match(chain.merkleRootSha256, HEX64, "AL1: merkle root 64-hex");
  assert.match(chain.headLinkSha256, HEX64, "AL1: head 64-hex");
  assert.equal(chain.merkleRootSha256, computeLineageMerkleRootSha256(links));
  assert.equal(chain.headLinkSha256, links[links.length - 1].linkSha256);
  assert.equal(verifyM316ArtifactLineageReportSeal(first), true, "AL1: report seal");
  for (const kind of ["GENESIS_POLICY_SEED", "CPU_LIVE_VERIFICATION_RUN", "ACCEPTED_SELF_POLICY", "OPTIONAL_VS_SIMULATION_EVIDENCE", "LINEAGE_CHECKPOINT"]) {
    assert.ok(links.some((l) => l.kind === kind), "AL1: chain contains " + kind);
  }
  results.AL1 = "PASS";
  console.log("AL1 PASS: verified lineage chain of " + links.length + " links passes verifyArtifactLineageChain (merkleRootSha256=" + chain.merkleRootSha256 + ", headLinkSha256=" + chain.headLinkSha256 + ")");

  // AL2
  const m291 = buildRecursiveMultiscaleSelfSnapshot();
  const m294 = buildMultiscaleArtifactReuseSnapshot();
  assert.equal(verifyRecursiveSelfSeal(m291).valid, true, "AL2: M291 seal");
  assert.equal(verifyMultiscaleArtifactReuseSeal(m294).valid, true, "AL2: M294 seal");
  assert.equal(m291.recursiveSelfManifestSha256, M291_EXPECTED_RECURSIVE_SELF_SHA256, "AL2: M291 expected seal");
  assert.equal(m294.multiscaleArtifactReuseManifestSha256, M294_EXPECTED_ARTIFACT_REUSE_SHA256, "AL2: M294 expected seal");
  assert.equal(first.anchors.m291RecursiveSelfManifestSha256, m291.recursiveSelfManifestSha256);
  assert.equal(first.anchors.m294MultiscaleArtifactReuseManifestSha256, m294.multiscaleArtifactReuseManifestSha256);
  assert.equal(first.anchors.m291SealValid && first.anchors.m291MatchesExpected, true);
  assert.equal(first.anchors.m294SealValid && first.anchors.m294MatchesExpected, true);
  assert.equal(first.anchors.anchorMode, "READ_ONLY_LIVE_RECOMPUTE");
  const genesis = links[0];
  assert.equal(genesis.kind, "GENESIS_POLICY_SEED");
  assert.equal(genesis.previousLinkSha256, "0".repeat(64));
  assert.equal(
    genesis.payloadDigestSha256,
    canonicalSha256({
      schema: "m316-genesis-seed-v1",
      m291RecursiveSelfManifestSha256: m291.recursiveSelfManifestSha256,
      m294MultiscaleArtifactReuseManifestSha256: m294.multiscaleArtifactReuseManifestSha256,
      seedStateSha256: m291.states[0].stateSha256,
    }),
    "AL2: genesis binds both anchors",
  );
  const runDigests = new Set(links.filter((l) => l.kind === "CPU_LIVE_VERIFICATION_RUN").map((l) => l.payloadDigestSha256));
  for (const s of m291.steps) assert.ok(runDigests.has(s.m268VerifiedDeltaSha256), "AL2: run anchored to M291 delta " + s.classId);
  const vsDigests = new Set(links.filter((l) => l.kind === "OPTIONAL_VS_SIMULATION_EVIDENCE").map((l) => l.payloadDigestSha256));
  for (const a of m294.indexedArtifacts) assert.ok(vsDigests.has(a.artifactIndexSha256), "AL2: VS evidence anchored to M294 artifact " + a.artifactId);
  results.AL2 = "PASS";
  console.log("AL2 PASS: anchored read-only to live M291 recursiveSelfManifestSha256=" + m291.recursiveSelfManifestSha256 + " and M294 multiscaleArtifactReuseManifestSha256=" + m294.multiscaleArtifactReuseManifestSha256);

  // AL3
  let seenRun = 0;
  let accepted = 0;
  for (const l of links) {
    if (l.kind === "CPU_LIVE_VERIFICATION_RUN") {
      assert.equal(l.substrate, "CPU_LIVE", "AL3: run substrate");
      seenRun += 1;
    }
    if (l.kind === "ACCEPTED_SELF_POLICY") {
      accepted += 1;
      assert.equal(l.substrate, "CPU_LIVE", "AL3: accepted policy substrate");
      assert.ok(seenRun >= 1, "AL3: accepted policy at " + l.index + " preceded by CPU_LIVE run");
      const priorRun = links.slice(0, l.index).some((p) => p.kind === "CPU_LIVE_VERIFICATION_RUN" && p.substrate === "CPU_LIVE");
      assert.equal(priorRun, true, "AL3: prior CPU_LIVE run exists");
    }
  }
  assert.ok(accepted >= 1 && seenRun >= 1);
  assert.equal(v.checks.everyAcceptedPolicyPrecededByCpuLiveRun, true);
  assert.equal(v.checks.cpuLiveKindsOnCpuLiveSubstrate, true);
  results.AL3 = "PASS";
  console.log("AL3 PASS: all " + accepted + " ACCEPTED_SELF_POLICY links are substrate CPU_LIVE and preceded by one of " + seenRun + " CPU_LIVE_VERIFICATION_RUN links");

  // AL4
  const vs = links.filter((l) => l.kind === "OPTIONAL_VS_SIMULATION_EVIDENCE");
  assert.ok(vs.length >= 1);
  for (const l of vs) {
    assert.equal(l.substrate, "SIMULATION_ONLY", "AL4: VS substrate");
    assert.equal(l.evidenceOnly, true, "AL4: VS evidenceOnly");
    assert.equal(l.canOverrideCpuGate, false, "AL4: VS canOverrideCpuGate");
  }
  for (const l of links) if (l.kind !== "OPTIONAL_VS_SIMULATION_EVIDENCE") assert.equal(l.canOverrideCpuGate, false);
  assert.equal(v.checks.vsEvidenceBoundaryIntact, true);
  results.AL4 = "PASS";
  console.log("AL4 PASS: all " + vs.length + " OPTIONAL_VS_SIMULATION_EVIDENCE links enforce substrate SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false");

  // AL5
  const p = first.tamperProbes;
  for (const id of ["TAMPER_1_MUTATED_PAYLOAD_DIGEST", "TAMPER_2_BROKEN_PARENT_POINTER", "TAMPER_3_REORDERED_LINKS"]) {
    const t = p.find((x) => x.probeId === id);
    assert.ok(t, "AL5: probe present " + id);
    assert.equal(t.valid, false, "AL5: " + id + " rejected");
    assert.equal(t.failedClosed, true, "AL5: " + id + " expected " + t.expectedFailureCode + " got " + String(t.observedFailureCode));
  }
  assert.equal(p.find((x) => x.probeId === "TAMPER_1_MUTATED_PAYLOAD_DIGEST")?.observedFailureCode, "LINK_HASH_MISMATCH");
  assert.equal(p.find((x) => x.probeId === "TAMPER_2_BROKEN_PARENT_POINTER")?.observedFailureCode, "PARENT_LINK_MISMATCH");
  assert.equal(p.find((x) => x.probeId === "TAMPER_3_REORDERED_LINKS")?.observedFailureCode, "INDEX_OR_PARENT_MISMATCH");
  results.AL5 = "PASS";
  console.log("AL5 PASS: tamper probes 1-3 fail closed (mutated payload -> LINK_HASH_MISMATCH, broken parent -> PARENT_LINK_MISMATCH, reordered links -> INDEX_OR_PARENT_MISMATCH)");

  // AL6
  const four = p.filter((x) => x.probeId.startsWith("TAMPER_4"));
  assert.equal(four.length, 4, "AL6: four probe-4 variants");
  for (const t of four) {
    assert.equal(t.valid, false, "AL6: " + t.probeId + " rejected");
    assert.equal(t.failedClosed, true, "AL6: " + t.probeId + " expected " + t.expectedFailureCode + " got " + String(t.observedFailureCode));
  }
  for (const t of four.filter((x) => !x.probeId.startsWith("TAMPER_4D"))) assert.equal(t.observedFailureCode, "SUBSTRATE_OR_VS_BOUNDARY_VIOLATION");
  assert.equal(four.find((x) => x.probeId.startsWith("TAMPER_4D"))?.observedFailureCode, "POLICY_ACCEPTED_WITHOUT_PRIOR_CPU_LIVE_VERIFICATION");
  assert.equal(first.allTamperProbesFailedClosed, true);
  results.AL6 = "PASS";
  console.log("AL6 PASS: probe 4 fails closed - VS masquerading as CPU_LIVE run, VS canOverrideCpuGate=true, VS evidence claiming CPU_LIVE -> SUBSTRATE_OR_VS_BOUNDARY_VIOLATION; policy accepted without prior CPU_LIVE run -> POLICY_ACCEPTED_WITHOUT_PRIOR_CPU_LIVE_VERIFICATION");

  // AL7
  const baseRoot = chain.merkleRootSha256;
  let mutations = 0;
  const fields: (keyof LineageLink)[] = ["previousLinkSha256", "payloadDigestSha256", "linkSha256", "artifactId", "policyId", "substrate", "kind"];
  for (let i = 0; i < links.length; i++) {
    for (const f of fields) {
      const copy: LineageLink[] = links.map((l) => ({ ...l }));
      const cur = copy[i][f];
      let next: unknown;
      if (typeof cur === "string" && HEX64.test(cur)) next = cur.slice(0, -1) + (parseInt(cur.slice(-1), 16) ^ 1).toString(16);
      else if (f === "substrate") next = cur === "SIMULATION_ONLY" ? "CPU_LIVE" : "SIMULATION_ONLY";
      else if (f === "kind") next = cur === "LINEAGE_CHECKPOINT" ? "GENESIS_POLICY_SEED" : "LINEAGE_CHECKPOINT";
      else next = String(cur) + "x";
      (copy[i] as unknown as Record<string, unknown>)[f] = next;
      // Recompute the mutated link's own hash from its body so the root is tested against content, then propagate nothing else.
      // A mutated stored linkSha256 is hashed as stored; any other mutated field re-seals the link hash from its body.
      const relinked = f === "linkSha256" ? copy : copy.map((l) => ({ ...l, linkSha256: computeLineageLinkSha256(l) }));
      const root = computeLineageMerkleRootSha256(relinked);
      assert.notEqual(root, baseRoot, "AL7: merkle root unchanged after mutating link " + i + " field " + String(f));
      mutations += 1;
    }
    for (const bf of ["evidenceOnly", "canOverrideCpuGate"] as const) {
      const copy = links.map((l) => ({ ...l }));
      (copy[i] as unknown as Record<string, unknown>)[bf] = !copy[i][bf];
      const relinked = copy.map((l) => ({ ...l, linkSha256: computeLineageLinkSha256(l) }));
      assert.notEqual(computeLineageMerkleRootSha256(relinked), baseRoot, "AL7: merkle root unchanged after flipping " + bf + " on link " + i);
      mutations += 1;
    }
  }
  // Dropping or duplicating a link also changes the root.
  assert.notEqual(computeLineageMerkleRootSha256(links.slice(0, -1)), baseRoot, "AL7: truncated chain root differs");
  assert.notEqual(computeLineageMerkleRootSha256([...links, links[links.length - 1]]), baseRoot, "AL7: duplicated tail root differs");
  results.AL7 = "PASS";
  console.log("AL7 PASS: Merkle root changed for all " + mutations + " single-field mutations across " + links.length + " links, plus truncation and tail duplication");

  // AL8
  const h = first.honestyBoundary;
  assert.deepEqual(h, M316_HONESTY_BOUNDARY);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.claimedAchievedSavings, false);
  assert.equal(h.physicalBoardStatus, "needs real board");
  for (const phrase of ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", 'Physical board remains "needs real board"']) {
    assert.ok(first.honestyFooter.includes(phrase), "AL8: footer phrase " + phrase);
  }
  assert.equal(/Blackwell|achieved savings|savings achieved|guaranteed savings/i.test(canonicalJson(first)), false, "AL8: no savings claims");
  results.AL8 = "PASS";
  console.log("AL8 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // AL9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M316_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "AL9: pattern " + pat.label + " in " + rel);
  }
  const regression = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changedAll = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((x) => x !== "tsconfig.tsbuildinfo" && !x.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((x) => !x.startsWith(".next/") && !x.startsWith("next-env") && x !== "tsconfig.tsbuildinfo" && !x.startsWith("reports/")),
  ]);
  if (!regression) {
    for (const x of changedAll) {
      assert.ok(M316_NEW_FILES.includes(x), "AL9: unexpected change " + x);
      for (const frozen of FROZEN_PREFIXES) assert.equal(x === frozen || x.startsWith(frozen), false, "AL9: frozen path " + x);
    }
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "AL9: zero deleted files");
  results.AL9 = "PASS";
  console.log("AL9 PASS: zero banned terms, zero escape-types, zero protected paths in M316 files; " + (regression ? "single-PR diff allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "changed vs origin/main: " + ([...changedAll].sort().join(", ") || "(none)")));

  // AL10
  const { m316ArtifactLineageManifestSha256: d1, ...body1 } = first;
  const { m316ArtifactLineageManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, canonicalSha256(body1), "AL10: digest is canonical hash of body");
  assert.equal(d1, d2, "AL10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "AL10: byte-identical bodies");
  results.AL10 = "PASS";
  console.log("AL10 PASS: builder run twice produced byte-identical m316ArtifactLineageManifestSha256");

  const passed = Object.values(results).filter((x) => x === "PASS").length;
  console.log("M316 merkleRootSha256=" + chain.merkleRootSha256);
  console.log("M316 m316ArtifactLineageManifestSha256=" + d1);
  console.log("RESULT: AL1-AL10 " + String(passed) + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (e: unknown) {
  console.error(e);
  process.exit(1);
}
