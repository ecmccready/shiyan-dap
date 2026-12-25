/**
 * M319 verification suite (AD1-AD10): Verifiable Acceptance Dossier & Customer
 * Proof Exporter. PR 12 of 20 in the M308-M327 rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M319_ACCEPTANCE_CRITERION,
  M319_CONTRACT,
  M319_CORE_METRIC,
  M319_HONESTY_FOOTER,
  buildM319AcceptanceDossierReport,
  computeDossierSealSha256,
  exportAcceptanceDossier,
  sha256Text,
  verifyAcceptanceDossier,
} from "../src/lib/product-studio/verifiable-acceptance-dossier-exporter";
import { buildComputeProductViewModel } from "../src/lib/product-studio/compute-product-view-model";

const ROOT = process.cwd();
const M319_FILES = [
  "src/lib/product-studio/verifiable-acceptance-dossier-exporter.ts",
  "scripts/check-m319-verifiable-acceptance-dossier-exporter.ts",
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
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
];
const HEX64 = /^[0-9a-f]{64}$/;
const CRITERION = "demonstrate repeatable, independently verified net compute improvement";
const CORE_METRIC = "Verified useful outcomes / Total compute cost";
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  assert.equal(M319_CONTRACT, "aethel.product-studio.verifiable-acceptance-dossier-exporter/1");
  assert.equal(M319_ACCEPTANCE_CRITERION, CRITERION);
  assert.equal(M319_CORE_METRIC, CORE_METRIC);
  assert.equal(M319_HONESTY_FOOTER, FOOTER);
  const report = buildM319AcceptanceDossierReport();
  const withVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: true });
  const withoutVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: false });
  const defaulted = exportAcceptanceDossier();
  const vm = buildComputeProductViewModel();

  // AD1
  for (const [label, ex] of [["with VS", withVs], ["without VS", withoutVs]] as const) {
    assert.equal(typeof ex.jsonDossier, "object", "AD1: json " + label);
    assert.equal(typeof ex.markdownDossier, "string", "AD1: markdown " + label);
    assert.ok(ex.markdownDossier.startsWith("# Shiyan Compute Studio"), "AD1: markdown title " + label);
    assert.match(ex.jsonDossier.dossierSealSha256, HEX64, "AD1: seal hex " + label);
    assert.match(ex.markdownSha256, HEX64, "AD1: markdown hex " + label);
    assert.equal(computeDossierSealSha256(ex.jsonDossier), ex.jsonDossier.dossierSealSha256, "AD1: seal recomputes " + label);
    assert.equal(sha256Text(ex.markdownDossier), ex.markdownSha256, "AD1: markdown hash recomputes " + label);
    const v = verifyAcceptanceDossier(ex);
    assert.equal(v.valid, true, "AD1: verifies " + label + " " + JSON.stringify(v.failures));
    assert.equal(v.primaryFailure, null);
  }
  assert.equal(defaulted.includeOptionalVirtualSilicon, false, "AD1: default omits optional VS");
  assert.equal(defaulted.jsonDossier.optionalVirtualSiliconEvidence, null);
  assert.equal(report.withVirtualSilicon.verification.valid, true);
  assert.equal(report.withoutVirtualSilicon.verification.valid, true);
  assert.notEqual(withVs.jsonDossier.dossierSealSha256, withoutVs.jsonDossier.dossierSealSha256, "AD1: variants sealed distinctly");
  console.log(
    "AD1 PASS: dossier with optional VS (seal " + withVs.jsonDossier.dossierSealSha256.slice(0, 12) + ", markdown " +
      withVs.markdownSha256.slice(0, 12) + ") and without optional VS (seal " + withoutVs.jsonDossier.dossierSealSha256.slice(0, 12) +
      ", markdown " + withoutVs.markdownSha256.slice(0, 12) + ") both export JSON + Markdown and pass verifyAcceptanceDossier",
  );

  // AD2
  assert.equal(vm.cpuLiveGatePassed, true, "AD2: live view-model gate true");
  for (const ex of [withVs, withoutVs]) {
    const p = ex.jsonDossier.cpuLivePlatformProof;
    assert.equal(p.substrate, "CPU_LIVE");
    assert.equal(p.cpuLiveGatePassed, vm.cpuLiveGatePassed, "AD2: gate propagated");
    assert.equal(p.cpuLiveGatePassed, true);
    assert.equal(p.cpuLiveGateReason, vm.cpuLiveGateReason, "AD2: reason propagated");
    assert.deepEqual(p.cpuLiveGateChecks, vm.cpuLiveGateChecks, "AD2: checks propagated");
    assert.equal(Object.keys(p.cpuLiveGateChecks).length, 7, "AD2: 7 M308 checks");
    assert.equal(p.cpuLiveGateChecksPassedCount, 7);
    assert.equal(p.viewModelManifestSha256, vm.productViewModelManifestSha256, "AD2: view-model digest propagated");
    assert.equal(p.pass1Digests.length, vm.proofDrawer.pass1Digests.length);
    p.pass1Digests.forEach((d, i) => {
      assert.equal(d.sha256, vm.proofDrawer.pass1Digests[i].sha256);
      assert.equal(d.matchesExpected, true);
    });
    assert.equal(p.allDigestsMatchExpected, true);
  }
  const exporterSource = readFileSync(path.join(ROOT, M319_FILES[0]), "utf8");
  assert.ok(exporterSource.includes("cpuLiveGatePassed: vm.cpuLiveGatePassed"), "AD2: gate read from live view-model");
  assert.equal(/cpuLiveGatePassed:\s*true/.test(exporterSource), false, "AD2: no hardcoded gate true");
  assert.equal(/cpuLiveGatePassed\s*!==\s*false/.test(exporterSource), false, "AD2: no fail-open default");
  assert.equal(/cpuLiveGatePassed\s*\?\?/.test(exporterSource), false, "AD2: no nullish default");
  // Omitted gate fails closed in the verifier.
  const omitted = JSON.parse(JSON.stringify(withVs)) as { jsonDossier: { cpuLivePlatformProof: Record<string, unknown> } };
  delete omitted.jsonDossier.cpuLivePlatformProof.cpuLiveGatePassed;
  const omittedJson = omitted.jsonDossier as unknown as Record<string, unknown>;
  omittedJson.dossierSealSha256 = computeDossierSealSha256(omittedJson);
  const omittedVerdict = verifyAcceptanceDossier(omitted);
  assert.equal(omittedVerdict.valid, false, "AD2: omitted gate rejected");
  assert.ok(omittedVerdict.failures.includes("CPU_LIVE_GATE_NOT_PASSED"), "AD2: omitted gate code");
  console.log(
    "AD2 PASS: live M298/M308 cpuLiveGatePassed === true, cpuLiveGateReason, and all 7 cpuLiveGateChecks propagated explicitly from buildComputeProductViewModel (view-model digest " +
      vm.productViewModelManifestSha256.slice(0, 12) + "); no hardcoded/fail-open default; omitted gate rejected fail-closed (CPU_LIVE_GATE_NOT_PASSED)",
  );

  // AD3
  const vs = withVs.jsonDossier.optionalVirtualSiliconEvidence;
  assert.ok(vs !== null, "AD3: VS present when included");
  assert.equal(vs.substrate, "SIMULATION_ONLY");
  assert.equal(vs.evidenceOnly, true);
  assert.equal(vs.canOverrideCpuGate, false);
  assert.equal(vs.scaleTiers.length, 3);
  for (const s of vs.scaleTiers) {
    assert.equal(s.executionSubstrate, "SIMULATION_ONLY");
    assert.equal(s.evidenceOnly, true);
    assert.equal(s.canOverrideCpuGate, false);
  }
  assert.equal(withoutVs.jsonDossier.optionalVirtualSiliconEvidence, null, "AD3: VS null when excluded");
  assert.ok(withoutVs.markdownDossier.includes("Not included in this dossier."));
  assert.ok(withVs.markdownDossier.includes("- Substrate: SIMULATION_ONLY"));
  assert.ok(withVs.markdownDossier.includes("- Can override CPU_LIVE gate: no"));
  console.log("AD3 PASS: optional VS section strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false when included (CELL/CLUSTER/GLOBAL); null when excluded");

  // AD4
  for (const ex of [withVs, withoutVs]) {
    const g = ex.jsonDossier.customerAcceptanceGate;
    assert.equal(g.verbatimCriterion, CRITERION);
    assert.equal(g.coreMetric, CORE_METRIC);
    assert.equal(g.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(g.realCustomerRunCount, 0);
    assert.equal(g.achievedSavingsClaimed, false);
    assert.ok(ex.markdownDossier.includes('"' + CRITERION + '"'), "AD4: criterion in markdown");
    assert.ok(ex.markdownDossier.includes(CORE_METRIC), "AD4: metric in markdown");
    assert.ok(ex.markdownDossier.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "AD4: status in markdown");
  }
  console.log('AD4 PASS: verbatim criterion "' + CRITERION + '", core metric "' + CORE_METRIC + '", and UNMEASURED_UNTIL_CUSTOMER_RUN present in both JSON and Markdown (both variants)');

  // AD5
  for (const ex of [withVs, withoutVs]) {
    assert.ok(ex.markdownDossier.includes(FOOTER), "AD5: footer");
    assert.ok(ex.markdownDossier.trimEnd().endsWith(FOOTER), "AD5: footer at end");
  }
  console.log("AD5 PASS: verbatim honesty footer present at the end of markdownDossier (both variants)");

  // AD6
  const probes = report.tamperProbes;
  assert.equal(probes.length, 4);
  const expected: Record<string, string> = {
    AD_PROBE_1_MUTATED_JSON: "DOSSIER_SEAL_MISMATCH",
    AD_PROBE_2_MUTATED_MARKDOWN: "MARKDOWN_HASH_MISMATCH",
    AD_PROBE_3_VS_OVERRIDE: "VS_BOUNDARY_VIOLATION",
    AD_PROBE_4_CPU_GATE_FALSE: "CPU_LIVE_GATE_NOT_PASSED",
  };
  for (const p of probes) {
    assert.equal(p.expectedFailure, expected[p.probeId], "AD6: expected code " + p.probeId);
    assert.equal(p.rejected, true, "AD6: rejected " + p.probeId);
    assert.ok(p.observedFailures.includes(p.expectedFailure), "AD6: observed code " + p.probeId);
    assert.equal(p.passed, true);
  }
  assert.equal(report.allTamperProbesRejected, true);
  assert.equal(verifyAcceptanceDossier(null).valid, false, "AD6: null input fails closed");
  assert.equal(verifyAcceptanceDossier({}).primaryFailure, "DOSSIER_MALFORMED");
  console.log(
    "AD6 PASS: 4/4 adversarial tamper probes fail closed with exact codes (" +
      probes.map((p) => p.probeId + " -> " + p.observedFailures.join("+")).join("; ") +
      "); null/empty input -> DOSSIER_MALFORMED",
  );

  // AD7
  for (const ex of [withVs, withoutVs]) {
    const md = ex.markdownDossier;
    const lower = md.toLowerCase();
    for (const bad of ["blackwell", "gpu available", "gpu_live", "tpu available", "physical chip established", "physical chip verified", "savings achieved", "achieved savings:", "guaranteed savings", "you will save", "customer savings verified"]) {
      assert.equal(lower.includes(bad), false, "AD7: fabricated claim " + bad);
    }
    assert.equal(/achieved savings claimed: yes/i.test(md), false);
    assert.equal(JSON.stringify(ex.jsonDossier).includes('"achievedSavingsClaimed":true'), false);
    assert.ok(md.includes("GPU/TPU: NOT_AVAILABLE"));
    assert.ok(md.includes("Physical chip: NOT_ESTABLISHED"));
  }
  console.log("AD7 PASS: Markdown contains zero fabricated GPU/Blackwell/physical-chip claims and zero achieved-savings claims (GPU/TPU NOT_AVAILABLE and Physical chip NOT_ESTABLISHED stated honestly)");

  // AD8
  for (const ex of [withVs, withoutVs]) {
    const h = ex.jsonDossier.honestyBoundaries;
    assert.equal(h.liveCustomerSubstrate, "CPU_LIVE");
    assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
    assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
    assert.equal(h.virtualSiliconEvidenceOnly, true);
    assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
    assert.equal(h.scp4dStatus, "STUB_ONLY");
    assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
    assert.equal(h.acquisitionGate, "LOCKED (0 of 5)");
    assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(h.physicalBoardStatus, "needs real board");
    assert.equal(h.honestyFooter, FOOTER);
  }
  assert.deepEqual(report.honestyBoundaries, withVs.jsonDossier.honestyBoundaries);
  assert.equal(report.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.realCustomerRunCount, 0);
  console.log('AD8 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // AD9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M319_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "AD9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "AD9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "AD9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M319_FILES.includes(p), "AD9: unexpected change " + p);
    for (const f of M319_FILES) assert.ok(changed.has(f), "AD9: expected new file " + f);
  }
  console.log(
    "AD9 PASS: banned-term, escape-type, and protected-path scans clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M319 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // AD10
  const second = buildM319AcceptanceDossierReport();
  assert.equal(JSON.stringify(report), JSON.stringify(second), "AD10: byte-identical report");
  assert.equal(report.m319AcceptanceDossierManifestSha256, second.m319AcceptanceDossierManifestSha256, "AD10: stable");
  assert.match(report.m319AcceptanceDossierManifestSha256, HEX64);
  console.log("AD10 PASS: two builds byte-identical m319AcceptanceDossierManifestSha256=" + report.m319AcceptanceDossierManifestSha256);
  console.log("m319AcceptanceDossierManifestSha256: " + report.m319AcceptanceDossierManifestSha256);
  console.log("RESULT: AD1-AD10 completed");
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
