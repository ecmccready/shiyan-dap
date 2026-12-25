/**
 * M302 verification suite (AP1-AP10): Proof, Acceptance & Conversion Clarity Surface.
 * PR 15 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AcceptanceProofView, {
  ACCEPTANCE_CRITERION,
  ACCEPTANCE_PROOF_VIEW_HONESTY_FOOTER,
  ACQUISITION_GATE_BADGE,
  CUSTOMER_PIPELINE_STAGES,
  CUSTOMER_SAVINGS_PILL,
  OFFLINE_VERIFICATION_NOTE,
  PASS1_REFERENCE_DIGESTS,
  REFERENCE_M282_CERTIFICATE_DIGEST,
  VERDICT_READY,
  VERDICT_AWAITING,
  VERDICT_UNAVAILABLE,
  AcceptanceProofView as NamedAcceptanceProofView,
  evaluateAcceptanceReadinessView,
  type AcceptanceProofViewProps,
  type AcceptanceReadinessView,
} from "../src/components/product-studio/AcceptanceProofView";
import { buildTesseractTopologySnapshot } from "../src/lib/multiscale-chip/tesseract-topology";
import { buildCostConservingProjectionSnapshot } from "../src/lib/multiscale-chip/cost-conserving-projection";
import { buildLatentOpportunityFieldSnapshot } from "../src/lib/multiscale-chip/latent-opportunity-field";
import { buildRecursiveMultiscaleSelfSnapshot } from "../src/lib/multiscale-chip/recursive-multiscale-self";
import { buildBottleneckCouplingSnapshot } from "../src/lib/multiscale-chip/bottleneck-coupling-simulator";
import { buildMultiscaleArtifactReuseSnapshot } from "../src/lib/multiscale-chip/multiscale-artifact-reuse";
import { buildExpandedCalibrationBenchSnapshot } from "../src/lib/multiscale-chip/expanded-calibration-bench";
import { buildAdjacentDomainContractsSnapshot } from "../src/lib/multiscale-chip/adjacent-domain-contracts";
import { buildMultiscaleChipStudioSnapshot } from "../src/lib/multiscale-chip/multiscale-chip-studio-snapshot";
import {
  buildCanonicalAcceptanceCertificatePack,
  verifyAcceptanceCertificatePackSeal,
} from "../src/lib/compute-loop/proof-acceptance-certificate";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/AcceptanceProofView.tsx";
const CHECK = "scripts/check-m302-acceptance-proof-view.ts";
const NEW_FILES = [COMPONENT, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const EXPECTED_STAGE_LABELS = [
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A Re-entry",
];
const EXPECTED_STAGE_IDS = [
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A",
  "WORKBENCH_B",
  "PROOF",
  "ACCEPTANCE",
  "PAID_CONVERSION",
  "WORKSPACE_A_REENTRY",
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
];

const HEX64 = /[0-9a-f]{64}/;

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: AcceptanceProofViewProps): string {
  return renderToStaticMarkup(createElement(AcceptanceProofView, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&ldquo;/g, "\u201c")
    .replace(/&rdquo;/g, "\u201d")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/\s+/g, " ")
    .trim();
}

function run(): void {
  // AP1: 7 stages in exact order; VS evidence only on Proof and Acceptance
  assert.equal(CUSTOMER_PIPELINE_STAGES.length, 7, "AP1: 7 stages");
  assert.deepEqual(CUSTOMER_PIPELINE_STAGES.map((s) => s.label), EXPECTED_STAGE_LABELS, "AP1: labels in order");
  assert.deepEqual(CUSTOMER_PIPELINE_STAGES.map((s) => s.id), EXPECTED_STAGE_IDS, "AP1: ids in order");
  assert.deepEqual(CUSTOMER_PIPELINE_STAGES.map((s) => s.index), [0, 1, 2, 3, 4, 5, 6], "AP1: indices");
  const vsStages = CUSTOMER_PIPELINE_STAGES.filter((s) => s.acceptsOptionalVirtualSiliconEvidence).map((s) => s.id);
  assert.deepEqual(vsStages, ["PROOF", "ACCEPTANCE"], "AP1: VS evidence only on Proof and Acceptance");
  assert.ok(Object.isFrozen(CUSTOMER_PIPELINE_STAGES), "AP1: frozen");
  console.log("AP1 PASS: CUSTOMER_PIPELINE_STAGES has all 7 stages in exact order (" + EXPECTED_STAGE_LABELS.join(" -> ") + "); Virtual Silicon evidence allowed ONLY on Proof and Acceptance");

  // AP2: VS cannot override a failed CPU_LIVE gate
  const failedNoVs = evaluateAcceptanceReadinessView({
    cpuLiveGatePassed: false,
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    optionalVirtualSiliconAttached: false,
  });
  const failedWithVs = evaluateAcceptanceReadinessView({
    cpuLiveGatePassed: false,
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    optionalVirtualSiliconAttached: true,
  });
  assert.equal(failedNoVs.conversionReadiness, "AWAITING_CPU_LIVE_VERIFICATION", "AP2: failed gate awaits");
  assert.equal(failedWithVs.conversionReadiness, "AWAITING_CPU_LIVE_VERIFICATION", "AP2: VS cannot flip failed gate");
  assert.equal(failedWithVs.cpuLiveGatePassed, false, "AP2: gate stays failed");
  assert.equal(failedWithVs.canOverrideCpuGate, false, "AP2: canOverrideCpuGate false");
  assert.equal(failedWithVs.optionalVirtualSiliconAttached, true, "AP2: VS attached recorded");
  assert.equal(failedWithVs.virtualSiliconRole, "OPTIONAL_ADDED_EVIDENCE_ONLY");
  assert.deepEqual(
    { ...failedWithVs, optionalVirtualSiliconAttached: false, virtualSiliconEvidenceVisible: false },
    { ...failedNoVs },
    "AP2: attaching VS changes nothing except the attachment flags",
  );
  const failedVsHtml = render({
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    pass1Digests: PASS1_REFERENCE_DIGESTS,
    cpuLiveGatePassed: false,
    includeVirtualSilicon: true,
  });
  assert.ok(failedVsHtml.includes('data-m302-readiness="AWAITING_CPU_LIVE_VERIFICATION"'), "AP2: rendered awaiting");
  assert.equal(failedVsHtml.includes(VERDICT_READY), false, "AP2: no passing verdict rendered");
  console.log("AP2 PASS: optionalVirtualSiliconAttached=true CANNOT override cpuLiveGatePassed=false (readiness stays AWAITING_CPU_LIVE_VERIFICATION, canOverrideCpuGate=false)");

  // AP3: default readiness
  // M308 tightening: an omitted cpuLiveGatePassed no longer defaults to passed; it fails closed.
  const dflt = evaluateAcceptanceReadinessView({ m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST });
  assert.equal(dflt.conversionReadiness, "AWAITING_CPU_LIVE_VERIFICATION", "AP3: omitted gate fails closed");
  assert.equal(dflt.cpuLiveGatePassed, false, "AP3: omitted gate is not passed");
  assert.equal(dflt.verdict, VERDICT_AWAITING, "AP3: omitted gate awaiting verdict");
  const explicitReady = evaluateAcceptanceReadinessView({
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    cpuLiveGatePassed: true,
  });
  assert.equal(explicitReady.conversionReadiness, "READY_FOR_CUSTOMER_CPU_LIVE_RUN", "AP3: explicit true ready for customer run");
  assert.equal(explicitReady.verdict, VERDICT_READY, "AP3: explicit true verdict text");
  assert.equal(dflt.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "AP3: savings unmeasured");
  // M308 tightening: omitted gate verdict is the awaiting verdict, never the passing verdict.
  assert.equal(dflt.verdict, VERDICT_AWAITING, "AP3: verdict text");
  assert.notEqual(dflt.verdict, VERDICT_READY, "AP3: omitted gate never shows passing verdict");
  assert.equal(dflt.customerLiveRunCompleted, false);
  assert.equal(dflt.paidConversionRequiresCustomerRun, true);
  assert.equal(dflt.paidConversionUnlocked, false);
  assert.equal(dflt.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(dflt.virtualSiliconEvidenceOnly, true);
  const claimedRun = evaluateAcceptanceReadinessView({
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    customerLiveRunCompleted: true,
  });
  assert.equal(claimedRun.customerLiveRunCompleted, false, "AP3: customer run never assumed complete");
  assert.equal(claimedRun.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  const invalidDigest = evaluateAcceptanceReadinessView({ m282CertificateDigest: "not-a-digest", cpuLiveGatePassed: true });
  assert.equal(invalidDigest.conversionReadiness, "UNAVAILABLE", "AP3: invalid digest unavailable");
  const missingDigest = evaluateAcceptanceReadinessView({});
  assert.equal(missingDigest.conversionReadiness, "UNAVAILABLE", "AP3: missing digest unavailable");
  console.log("AP3 PASS: omitted cpuLiveGatePassed fails closed (AWAITING_CPU_LIVE_VERIFICATION); explicit cpuLiveGatePassed=true reports READY_FOR_CUSTOMER_CPU_LIVE_RUN; customerSavingsStatus=UNMEASURED_UNTIL_CUSTOMER_RUN; invalid/missing digest -> UNAVAILABLE");

  // Live anchors: M282 certificate pack and Pass 1 digests
  const pack = buildCanonicalAcceptanceCertificatePack();
  assert.equal(verifyAcceptanceCertificatePackSeal(pack), true, "AP5: M282 pack seal valid");
  assert.equal(pack.acceptanceCertificatePackSha256, REFERENCE_M282_CERTIFICATE_DIGEST, "AP5: M282 digest matches live pack");
  const live: Record<string, string> = {
    M288: buildTesseractTopologySnapshot().tesseractTopologyManifestSha256,
    M289: buildCostConservingProjectionSnapshot().costProjectionManifestSha256,
    M290: buildLatentOpportunityFieldSnapshot().opportunityFieldManifestSha256,
    M291: buildRecursiveMultiscaleSelfSnapshot().recursiveSelfManifestSha256,
    M293: buildBottleneckCouplingSnapshot().bottleneckCouplingManifestSha256,
    M294: buildMultiscaleArtifactReuseSnapshot().multiscaleArtifactReuseManifestSha256,
    M295: buildExpandedCalibrationBenchSnapshot().expandedCalibrationManifestSha256,
    M296: buildAdjacentDomainContractsSnapshot().adjacentDomainManifestSha256,
    M297: buildMultiscaleChipStudioSnapshot().multiscaleStudioManifestSha256,
  };
  assert.deepEqual(PASS1_REFERENCE_DIGESTS.map((d) => d.milestone), ["M288", "M289", "M290", "M291", "M292", "M293", "M294", "M295", "M296", "M297"]);
  for (const item of PASS1_REFERENCE_DIGESTS) {
    assert.ok(HEX64.test(item.digestSha256) && item.digestSha256.length === 64, "AP5: 64-hex " + item.milestone);
    if (item.milestone in live) assert.equal(item.digestSha256, live[item.milestone], "AP5: live digest " + item.milestone);
  }

  // AP4: SSR renders
  // M308 tightening: the verified rendering path passes the gate explicitly.
  const baseProps: AcceptanceProofViewProps = {
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    pass1Digests: PASS1_REFERENCE_DIGESTS,
    cpuLiveGatePassed: true,
  };
  const collapsedHtml = render(baseProps);
  const expandedHtml = render({ ...baseProps, defaultDrawerExpanded: true });
  const vsOffHtml = render({ ...baseProps, includeVirtualSilicon: false });
  const vsOffExpandedHtml = render({ ...baseProps, includeVirtualSilicon: false, defaultDrawerExpanded: true });
  const errorHtml = render({ ...baseProps, errorMessage: "Proof reference could not be confirmed." });
  const invalidHtml = render({ ...baseProps, m282CertificateDigest: "41e39d84" });
  const missingHtml = render({ ...baseProps, m282CertificateDigest: "" });
  const noFooterHtml = render({ ...baseProps, showHonestyFooter: false });
  for (const [label, html] of [
    ["collapsed", collapsedHtml],
    ["expanded", expandedHtml],
    ["vs-off", vsOffHtml],
    ["error", errorHtml],
  ] as const) {
    assert.ok(html.length > 200 && html.startsWith("<section"), "AP4: SSR " + label);
  }
  assert.equal(AcceptanceProofView, NamedAcceptanceProofView, "AP4: default and named export identical");
  assert.ok(collapsedHtml.includes('data-m302-state="ready"'));
  assert.ok(expandedHtml.includes('data-m302-state="ready"'));
  assert.ok(vsOffHtml.includes('data-m302-virtual-silicon="not-attached"'));
  assert.ok(errorHtml.includes('data-m302-state="unavailable"'));
  assert.equal((collapsedHtml.match(/data-m302-stage=/g) ?? []).length, 7, "AP4: 7 stage steps");
  assert.equal((collapsedHtml.match(/aria-current="step"/g) ?? []).length, 1, "AP4: one active stage");
  assert.ok(collapsedHtml.includes('data-m302-stage="ACCEPTANCE" data-m302-stage-state="active"'), "AP4: Acceptance active by default");
  const vsTags = [...collapsedHtml.matchAll(/data-m302-vs-evidence-tag="([A-Z_]+)"/g)].map((m) => m[1]);
  assert.deepEqual(vsTags, ["PROOF", "ACCEPTANCE"], "AP4: VS Evidence tag strictly on Proof and Acceptance");
  assert.equal(vsOffHtml.includes("data-m302-vs-evidence-tag"), false, "AP4: no VS tag when not attached");
  for (const label of EXPECTED_STAGE_LABELS) assert.ok(visibleText(collapsedHtml).includes(label), "AP4: stage label " + label);
  console.log("AP4 PASS: SSR renderToStaticMarkup succeeds for default collapsed drawer, expanded drawer, includeVirtualSilicon=false, and error state; 7-stage strip with VS Evidence tag only on Proof and Acceptance");

  // AP5: progressive disclosure
  assert.ok(collapsedHtml.includes('aria-expanded="false"'), "AP5: collapsed aria-expanded=false");
  assert.ok(/<button[^>]*data-m302-drawer-toggle/.test(collapsedHtml), "AP5: drawer toggle is a button");
  assert.equal(collapsedHtml.includes("data-m302-digest-row"), false, "AP5: no digest rows when collapsed");
  assert.equal(collapsedHtml.includes("data-m302-digest-value"), false, "AP5: no digest values when collapsed");
  assert.equal(HEX64.test(collapsedHtml), false, "AP5: no raw 64-hex digest when collapsed");
  assert.equal(collapsedHtml.includes(REFERENCE_M282_CERTIFICATE_DIGEST.slice(0, 8)), false, "AP5: no M282 prefix when collapsed");
  for (const item of PASS1_REFERENCE_DIGESTS) {
    assert.equal(collapsedHtml.includes(item.digestSha256.slice(0, 8)), false, "AP5: no " + item.milestone + " prefix when collapsed");
  }
  assert.ok(expandedHtml.includes('aria-expanded="true"'), "AP5: expanded aria-expanded=true");
  assert.equal((expandedHtml.match(/data-m302-digest-row=/g) ?? []).length, 11, "AP5: M282 + 10 Pass 1 rows");
  assert.ok(expandedHtml.includes('data-m302-digest-row="M282"'), "AP5: M282 row");
  assert.ok(expandedHtml.includes("41e39d84\u2026"), "AP5: M282 digest prefix rendered");
  assert.ok(expandedHtml.includes(REFERENCE_M282_CERTIFICATE_DIGEST), "AP5: full M282 digest present");
  for (const item of PASS1_REFERENCE_DIGESTS) {
    assert.ok(expandedHtml.includes('data-m302-digest-row="' + item.milestone + '"'), "AP5: row " + item.milestone);
    assert.ok(expandedHtml.includes(item.digestSha256), "AP5: digest " + item.milestone);
  }
  assert.ok(visibleText(expandedHtml).includes(OFFLINE_VERIFICATION_NOTE), "AP5: offline note");
  assert.ok(vsOffExpandedHtml.includes(REFERENCE_M282_CERTIFICATE_DIGEST), "AP5: digests independent of VS toggle");
  console.log("AP5 PASS: default collapsed SSR sets aria-expanded=\"false\" with zero digest rows; expanded SSR renders the M282 digest (41e39d84\u2026) and all 10 Pass 1 digests, each matching its live landed manifest (M292 checked by published value)");

  // AP6: verbatim acceptance criterion
  for (const [label, html] of [["collapsed", collapsedHtml], ["expanded", expandedHtml], ["vs-off", vsOffHtml]] as const) {
    assert.ok(visibleText(html).includes(ACCEPTANCE_CRITERION), "AP6: criterion in " + label);
  }
  assert.equal(ACCEPTANCE_CRITERION, "demonstrate repeatable, independently verified net compute improvement");
  console.log("AP6 PASS: verbatim acceptance criterion \"" + ACCEPTANCE_CRITERION + "\" appears in rendered HTML");

  // AP7: fail closed
  for (const [label, html] of [["error", errorHtml], ["invalid-digest", invalidHtml], ["missing-digest", missingHtml]] as const) {
    assert.ok(html.includes('data-m302-state="unavailable"'), "AP7: unavailable " + label);
    assert.ok(html.includes('data-m302-banner="unavailable"'), "AP7: banner " + label);
    assert.ok(visibleText(html).includes(VERDICT_UNAVAILABLE), "AP7: unavailable verdict " + label);
    assert.equal(html.includes("data-m302-digest-row"), false, "AP7: no digest rows " + label);
    assert.equal(html.includes("data-m302-drawer-toggle"), false, "AP7: no drawer " + label);
    assert.equal(HEX64.test(html), false, "AP7: no digest hash " + label);
    assert.equal(html.includes("41e39d84"), false, "AP7: no M282 prefix " + label);
    assert.equal(html.includes(VERDICT_READY), false, "AP7: no passing verdict " + label);
    assert.equal(html.includes("data-m302-acceptance-card"), false, "AP7: no acceptance card " + label);
    assert.equal(html.includes('data-m302-cpu-gate="verified"'), false, "AP7: no verified gate " + label);
    assert.equal(html.includes("data-m302-pipeline-strip"), false, "AP7: no pipeline strip " + label);
    assert.equal(/Verified on benchmark/.test(html), false, "AP7: no passing text " + label);
  }
  const invalidExpanded = render({ ...baseProps, m282CertificateDigest: "zz", defaultDrawerExpanded: true });
  assert.equal(invalidExpanded.includes("data-m302-digest-row"), false, "AP7: invalid digest expanded still sealed");
  const badPass1 = render({
    ...baseProps,
    pass1Digests: [{ milestone: "M288", label: "x", digestSha256: "bad" }],
    defaultDrawerExpanded: true,
  });
  assert.ok(badPass1.includes('data-m302-state="unavailable"'), "AP7: invalid Pass 1 digest fails closed");
  assert.ok(errorHtml.includes("Proof reference could not be confirmed."), "AP7: error message shown");
  console.log("AP7 PASS: error state and invalid/missing digest render a calm banner with zero digest hashes and zero passing verdicts");

  // AP8: browser-safe + honesty
  const componentSrc = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(/^"use client";/.test(componentSrc), "AP8: use client directive");
  const importSources = [...componentSrc.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  const bareImports = [...componentSrc.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  const dynamicImports = [...componentSrc.matchAll(/import\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const allImports = [...importSources, ...bareImports, ...dynamicImports];
  assert.ok(allImports.length >= 1, "AP8: has imports");
  for (const src of allImports) assert.equal(src, "react", "AP8: non-react import " + src);
  assert.equal(/node:/.test(componentSrc), false, "AP8: no node: reference");
  assert.equal(/require\s*\(/.test(componentSrc), false, "AP8: no require");
  assert.equal(ACCEPTANCE_PROOF_VIEW_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "AP8: verbatim footer constant");
  for (const [label, html] of [["collapsed", collapsedHtml], ["expanded", expandedHtml], ["vs-off", vsOffHtml], ["error", errorHtml]] as const) {
    assert.ok(visibleText(html).includes(EXPECTED_HONESTY_FOOTER), "AP8: footer in " + label);
    assert.ok(html.includes("data-m302-honesty-footer"), "AP8: footer node " + label);
  }
  assert.equal(noFooterHtml.includes("data-m302-honesty-footer"), false, "AP8: footer suppressed only when showHonestyFooter=false");
  const collapsedText = visibleText(collapsedHtml);
  for (const phrase of [CUSTOMER_SAVINGS_PILL, ACQUISITION_GATE_BADGE, VERDICT_READY, "SIMULATION_ONLY"]) {
    assert.ok(collapsedText.includes(phrase), "AP8: contains " + phrase);
  }
  assert.equal(/Blackwell|achieved savings|physical chip measured/i.test(collapsedText + visibleText(expandedHtml)), false, "AP8: no fabricated claims");
  console.log("AP8 PASS: AcceptanceProofView.tsx is \"use client\" and imports only react (" + allImports.length + " import statement, zero node:* imports); verbatim honesty footer rendered; \"" + CUSTOMER_SAVINGS_PILL + "\" and \"" + ACQUISITION_GATE_BADGE + "\" present");

  // AP9: deterministic manifest
  const helperOutputs: Record<string, AcceptanceReadinessView> = {
    default: dflt,
    failedNoVs,
    failedWithVs,
    claimedRun,
    invalidDigest,
    missingDigest,
    vsOff: evaluateAcceptanceReadinessView({ m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST, optionalVirtualSiliconAttached: false }),
    passedWithVs: evaluateAcceptanceReadinessView({
      m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
      cpuLiveGatePassed: true,
      optionalVirtualSiliconAttached: true,
    }),
  };
  const ssrHashes: Record<string, string> = {
    collapsed: sha256(collapsedHtml),
    expanded: sha256(expandedHtml),
    vsOff: sha256(vsOffHtml),
    vsOffExpanded: sha256(vsOffExpandedHtml),
    error: sha256(errorHtml),
    invalidDigest: sha256(invalidHtml),
    missingDigest: sha256(missingHtml),
    failedGateWithVs: sha256(failedVsHtml),
    proofActive: sha256(render({ ...baseProps, activeStageIndex: 3 })),
    reentryActive: sha256(render({ ...baseProps, activeStageIndex: 6 })),
  };
  const manifest = {
    contract: "aethel.product-studio.acceptance-proof-view/1",
    milestone: "M302",
    stages: CUSTOMER_PIPELINE_STAGES,
    m282CertificateDigest: pack.acceptanceCertificatePackSha256,
    pass1Digests: PASS1_REFERENCE_DIGESTS,
    helperOutputs,
    ssrHashes,
  };
  const acceptanceProofViewManifestSha256 = sha256(canonicalJson(manifest));
  assert.equal(sha256(canonicalJson(manifest)), acceptanceProofViewManifestSha256, "AP9: stable within run");
  assert.equal(sha256(render(baseProps)), ssrHashes.collapsed, "AP9: SSR deterministic");
  assert.equal(sha256(render({ ...baseProps, defaultDrawerExpanded: true })), ssrHashes.expanded, "AP9: expanded SSR deterministic");
  console.log("AP9 PASS: deterministic acceptanceProofViewManifestSha256 over " + Object.keys(helperOutputs).length + " helper outputs and " + Object.keys(ssrHashes).length + " SSR render hashes");

  // AP10: banned terms, escape types, protected paths, frozen files
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\bl" + "ayer\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\bpat" + "ients?\b", "i") },
    { label: "ts-colon", re: new RegExp(":\s*" + "an" + "y\b") },
    { label: "ts-as", re: new RegExp("\bas\s+" + "an" + "y\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\/global\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "AP10: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "AP10: protected path " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "AP10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "AP10: unexpected change: " + p);
  }
  const diffNames = execSync("git diff --name-only origin/main", { cwd: ROOT, encoding: "utf8" }).split("\n").filter((l) => l.trim().length > 0);
  for (const p of diffNames) assert.ok(NEW_FILES.includes(p), "AP10: modified tracked file " + p);
  console.log("AP10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M302 files)");
  console.log("M302 acceptanceProofViewManifestSha256=" + acceptanceProofViewManifestSha256);
  console.log("RESULT: AP1-AP10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
