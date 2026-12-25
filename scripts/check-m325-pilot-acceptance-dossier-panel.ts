/**
 * M325 verification suite (PD325_1-PD325_10): Interactive Pilot Acceptance & Verifiable Dossier Studio UI.
 * PR 18 of 20 in the M308-M327 sequential additive rollout (Pass 4: End-to-End Premium Product UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PilotAcceptanceDossierPanel, {
  ACCEPTANCE_CRITERION,
  CORE_METRIC,
  DOSSIER_DRAWER_LABEL,
  FAIL_CLOSED_STATUS,
  PILOT_DOSSIER_HEADLINE,
  PILOT_DOSSIER_HONESTY_FOOTER,
  PIPELINE_STAGE_NAMES,
  PilotAcceptanceDossierPanel as NamedPanel,
  READY_STATUS,
  UNAVAILABLE_TITLE,
  VS_EVIDENCE_TAG,
  derivePilotDossierUiState,
  type DossierVariantInput,
  type PilotAcceptanceDossierPanelProps,
  type PilotDossierUiInput,
} from "../src/components/product-studio/PilotAcceptanceDossierPanel";
import {
  M318_ACCEPTANCE_CRITERION,
  M318_CORE_METRIC,
  buildM318CommercialPilotScopingReport,
  verifyPilotScopeContract,
} from "../src/lib/product-studio/commercial-pilot-scoping-engine";
import {
  buildM319AcceptanceDossierReport,
  exportAcceptanceDossier,
  verifyAcceptanceDossier,
} from "../src/lib/product-studio/verifiable-acceptance-dossier-exporter";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/PilotAcceptanceDossierPanel.tsx";
const CHECK = "scripts/check-m325-pilot-acceptance-dossier-panel.ts";
const NEW_FILES = [COMPONENT, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const EXPECTED_CRITERION = "demonstrate repeatable, independently verified net compute improvement";
const EXPECTED_CORE_METRIC = "Verified useful outcomes / Total compute cost";
const EXPECTED_STAGES = [
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A Re-entry",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
];

const HEX64 = /^[0-9a-f]{64}$/;

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: PilotAcceptanceDossierPanelProps): string {
  return renderToStaticMarkup(createElement(PilotAcceptanceDossierPanel, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&ldquo;/g, "\u201c")
    .replace(/&rdquo;/g, "\u201d")
    .replace(/&middot;/g, "\u00b7")
    .replace(/&rarr;/g, "\u2192")
    .replace(/&hellip;/g, "\u2026")
    .replace(/&#x2026;/g, "\u2026")
    .replace(/\s+/g, " ")
    .trim();
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function countPreviewBlocks(html: string): number {
  return (html.match(/data-m325-dossier-preview/g) ?? []).length;
}

function vsTagStages(html: string): string[] {
  return [...html.matchAll(/data-m325-vs-tag="([^"]+)"/g)].map((m) => m[1]);
}

function pipelineStagesInHtml(html: string): string[] {
  return [...html.matchAll(/data-m325-pipeline-stage="([^"]+)"/g)].map((m) => m[1]);
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};

  // PD325_1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "PD325_1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l) || /\brequire\(/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.length, 1, "PD325_1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "PD325_1: the only import is from react");
  assert.equal(/node:/.test(src), false, "PD325_1: zero node:* imports");
  assert.equal(/from "\.\.?\//.test(src), false, "PD325_1: zero relative (server/lib) imports");
  assert.equal(PilotAcceptanceDossierPanel, NamedPanel, "PD325_1: default and named export agree");
  assert.ok(src.includes("export function derivePilotDossierUiState"), "PD325_1: pure helper declared");
  assert.ok(src.includes("export interface PilotAcceptanceDossierPanelProps"), "PD325_1: typed props declared");
  manifestParts.pd1 = { directive: lines[0], imports: importLines };
  console.log('PD325_1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports');

  // Live M318 + M319 data
  const m318 = buildM318CommercialPilotScopingReport();
  const m319 = buildM319AcceptanceDossierReport();
  const withoutVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: false });
  const withVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: true });
  const vWithout = verifyAcceptanceDossier(withoutVs);
  const vWith = verifyAcceptanceDossier(withVs);
  assert.equal(vWithout.valid, true, "live M319 dossier without VS verifies");
  assert.equal(vWith.valid, true, "live M319 dossier with VS verifies");
  assert.equal(m318.acceptanceCriterion, EXPECTED_CRITERION);
  assert.equal(m318.coreMetric, EXPECTED_CORE_METRIC);
  assert.equal(M318_ACCEPTANCE_CRITERION, ACCEPTANCE_CRITERION);
  assert.equal(M318_CORE_METRIC, CORE_METRIC);

  const variantOf = (
    d: typeof withoutVs,
    verified: boolean,
  ): DossierVariantInput => ({
    includeOptionalVirtualSilicon: d.includeOptionalVirtualSilicon,
    dossierSealSha256: d.jsonDossier.dossierSealSha256,
    markdownSha256: d.markdownSha256,
    markdownDossier: d.markdownDossier,
    jsonText: JSON.stringify(d.jsonDossier, null, 2),
    dossierVerified: verified,
    cpuLiveGatePassed: d.jsonDossier.cpuLivePlatformProof.cpuLiveGatePassed,
    virtualSiliconEvidenceOnly: d.jsonDossier.optionalVirtualSiliconEvidence
      ? d.jsonDossier.optionalVirtualSiliconEvidence.evidenceOnly
      : true,
    virtualSiliconCanOverrideCpuGate: d.jsonDossier.optionalVirtualSiliconEvidence
      ? d.jsonDossier.optionalVirtualSiliconEvidence.canOverrideCpuGate
      : false,
  });

  const stage1 = m318.referencePilots[0].contract;
  assert.ok(stage1, "live M318 stage 1 contract present");
  const liveInput: PilotDossierUiInput = {
    cpuLiveGatePassed: m319.cpuLiveGatePassed,
    dossierWithoutVirtualSilicon: variantOf(withoutVs, vWithout.valid),
    dossierWithVirtualSilicon: variantOf(withVs, vWith.valid),
    pilots: m318.referencePilots.map((p) => {
      const c = p.contract;
      assert.ok(c, "live M318 pilot contract present for " + p.pilotId);
      assert.equal(verifyPilotScopeContract(c), true, "live M318 pilot contract seal valid for " + p.pilotId);
      return {
        accepted: p.accepted,
        pilotId: c.pilotId,
        vertical: c.vertical,
        verticalStage: c.verticalStage,
        verticalStageLabel: c.verticalStageLabel,
        workloadFamily: c.workloadFamily,
        acceptanceCriterion: c.acceptanceCriterion,
        coreMetric: c.coreMetric,
        minRepeatableRuns: c.thresholds.minRepeatableRuns,
        minNetVcImprovementPct: c.thresholds.minNetVcImprovementPct,
        exactOutputParityRequired: c.thresholds.exactOutputParityRequired,
        independentVerifierRequired: c.thresholds.independentVerifierRequired,
        pilotContractSha256: c.pilotContractSha256,
      };
    }),
    pipelineStages: stage1.pipelineStages.map((s) => ({
      order: s.order,
      stage: s.stage,
      virtualSiliconEvidenceAllowed: s.virtualSiliconEvidenceAllowed,
      virtualSiliconEvidenceOnly: s.virtualSiliconEvidenceOnly,
      virtualSiliconCanOverrideCpuGate: s.virtualSiliconCanOverrideCpuGate,
    })),
    acceptanceCriterion: m318.acceptanceCriterion,
    coreMetric: m318.coreMetric,
    realCustomerRunCount: m319.realCustomerRunCount,
    customerSavingsStatus: m319.customerSavingsStatus,
    achievedSavingsClaimed: false,
    virtualSiliconEvidenceOnly: true,
    virtualSiliconCanOverrideCpuGate: false,
  };
  assert.equal(liveInput.cpuLiveGatePassed, true, "live M319 CPU_LIVE gate passed");
  assert.equal(liveInput.realCustomerRunCount, 0, "live real customer run count is zero");

  // PD325_2: live data feeds derivation for both VS variants
  const off = derivePilotDossierUiState({ ...liveInput, includeVirtualSilicon: false });
  const on = derivePilotDossierUiState({ ...liveInput, includeVirtualSilicon: true });
  const dflt = derivePilotDossierUiState(liveInput);
  for (const [label, s] of [["off", off], ["on", on], ["default", dflt]] as const) {
    assert.equal(s.ready, true, "PD325_2: " + label + " ready");
    assert.equal(s.status, READY_STATUS, "PD325_2: " + label + " status ready");
    assert.equal(s.failureReasons.length, 0, "PD325_2: " + label + " no failure reasons");
    assert.equal(s.cpuLiveGatePassed, true, "PD325_2: " + label + " cpuLiveGatePassed === true");
    assert.equal(s.canOverrideCpuGate, false, "PD325_2: " + label + " canOverrideCpuGate === false");
    assert.equal(s.virtualSiliconEvidenceOnly, true, "PD325_2: " + label + " VS evidence only");
    assert.equal(s.virtualSiliconChangedCpuGate, false, "PD325_2: " + label + " VS never changes CPU gate");
    assert.equal(s.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(s.realCustomerRunCount, 0);
    assert.deepEqual(s.pilots.map((p) => p.verticalStage), [1, 2, 3], "PD325_2: stages 1-3");
    assert.deepEqual(s.pilots.map((p) => p.vertical), ["compute-silicon", "telemetry-governance", "physical-ai-robotics"]);
    assert.deepEqual(s.pipelineStages.map((p) => p.stage), EXPECTED_STAGES, "PD325_2: 7 pipeline stages");
    assert.deepEqual(
      s.pipelineStages.filter((p) => p.virtualSiliconEvidenceAllowed).map((p) => p.stage),
      ["Proof", "Acceptance"],
      "PD325_2: VS allowed only on Proof and Acceptance",
    );
  }
  assert.equal(dflt.includeVirtualSilicon, false, "PD325_2: VS off by default");
  assert.equal(off.activeVariant, "withoutVirtualSilicon");
  assert.equal(on.activeVariant, "withVirtualSilicon");
  assert.equal(off.activeDossier?.dossierSealSha256, withoutVs.jsonDossier.dossierSealSha256);
  assert.equal(off.activeDossier?.markdownSha256, withoutVs.markdownSha256);
  assert.equal(on.activeDossier?.dossierSealSha256, withVs.jsonDossier.dossierSealSha256);
  assert.equal(on.activeDossier?.markdownSha256, withVs.markdownSha256);
  assert.notEqual(off.activeDossier?.dossierSealSha256, on.activeDossier?.dossierSealSha256, "PD325_2: seals switch with VS toggle");
  assert.equal(off.activeDossier?.dossierSealSha256, m319.withoutVirtualSilicon.dossierSealSha256);
  assert.equal(on.activeDossier?.dossierSealSha256, m319.withVirtualSilicon.dossierSealSha256);
  // UI override (toggle) selects the variant identically
  assert.equal(derivePilotDossierUiState(liveInput, true).activeDossier?.dossierSealSha256, withVs.jsonDossier.dossierSealSha256);
  assert.equal(derivePilotDossierUiState({ ...liveInput, includeVirtualSilicon: true }, false).activeVariant, "withoutVirtualSilicon");
  manifestParts.pd2 = {
    off: { seal: off.activeDossier?.dossierSealSha256, md: off.activeDossier?.markdownSha256 },
    on: { seal: on.activeDossier?.dossierSealSha256, md: on.activeDossier?.markdownSha256 },
    pilots: off.pilots.map((p) => [p.verticalStage, p.vertical, p.pilotContractSha256]),
    m318: m318.m318PilotScopingManifestSha256,
    m319: m319.m319AcceptanceDossierManifestSha256,
  };
  console.log(
    "PD325_2 PASS: live M318 + M319 -> ready for includeVirtualSilicon false (seal " + off.activeDossier?.dossierSealSha256 +
      ") and true (seal " + on.activeDossier?.dossierSealSha256 + "); cpuLiveGatePassed === true and canOverrideCpuGate === false in both",
  );

  // PD325_3: strict fail-closed checks
  let failClosedCases = 0;
  const assertFailsClosed = (input: PilotDossierUiInput | null | undefined, why: string, override?: boolean): void => {
    const s = derivePilotDossierUiState(input, override);
    assert.equal(s.ready, false, "PD325_3: " + why + " never ready");
    assert.equal(s.status, FAIL_CLOSED_STATUS, "PD325_3: " + why + " status fail closed");
    assert.equal(s.cpuLiveGatePassed, false, "PD325_3: " + why + " cpu gate not passed");
    assert.ok(s.failureReasons.length > 0, "PD325_3: " + why + " records a reason");
    assert.equal(s.activeDossier, null, "PD325_3: " + why + " exposes no dossier");
    assert.equal(s.pilots.length, 0, "PD325_3: " + why + " exposes no pilots");
    if (input) {
      const html = render({
        ...(input as PilotAcceptanceDossierPanelProps),
        defaultIncludeVirtualSilicon: input.includeVirtualSilicon === true || override === true,
      });
      assert.ok(html.includes('data-m325-state="unavailable"'), "PD325_3: " + why + " renders unavailable");
      assert.equal(countPreviewBlocks(html), 0, "PD325_3: " + why + " renders no dossier preview");
    }
    failClosedCases += 1;
  };

  assertFailsClosed(null, "null input");
  assertFailsClosed(undefined, "undefined input");
  const omitted: Record<string, unknown> = { ...liveInput };
  delete omitted.cpuLiveGatePassed;
  assertFailsClosed(omitted as PilotDossierUiInput, "omitted cpuLiveGatePassed");
  assertFailsClosed({ ...omitted, includeVirtualSilicon: true } as PilotDossierUiInput, "omitted cpuLiveGatePassed + VS on");
  const badGates: unknown[] = [undefined, null, false, "true", "TRUE", 1, 0, "false", {}, [], "yes"];
  for (const g of badGates) {
    for (const vs of [undefined, false, true]) {
      const base: Record<string, unknown> = { ...liveInput, cpuLiveGatePassed: g };
      if (vs !== undefined) base.includeVirtualSilicon = vs;
      assertFailsClosed(base as PilotDossierUiInput, "cpuLiveGatePassed=" + JSON.stringify(g) + " vs=" + String(vs));
      if (vs !== undefined) {
        assertFailsClosed({ ...liveInput, cpuLiveGatePassed: g } as PilotDossierUiInput, "cpuLiveGatePassed=" + JSON.stringify(g) + " override vs=" + String(vs), vs);
      }
    }
    // VS toggle in the UI cannot rescue a failing gate either
    assertFailsClosed({ ...liveInput, cpuLiveGatePassed: g } as PilotDossierUiInput, "cpuLiveGatePassed=" + JSON.stringify(g) + " UI VS on", true);
  }
  const omittedGateUi = render({ ...(omitted as PilotAcceptanceDossierPanelProps), defaultIncludeVirtualSilicon: true });
  assert.ok(omittedGateUi.includes('data-m325-state="unavailable"'), "PD325_3: omitted gate + defaultIncludeVirtualSilicon renders unavailable");

  const badSeals: unknown[] = [undefined, null, "", "abc", "D07A9964D13F229A451215729F9AA7ED443FB9C6995A25BD62D6F8840AE6D69B", withoutVs.jsonDossier.dossierSealSha256 + "0", 12345];
  for (const seal of badSeals) {
    assertFailsClosed(
      { ...liveInput, includeVirtualSilicon: false, dossierWithoutVirtualSilicon: { ...liveInput.dossierWithoutVirtualSilicon, dossierSealSha256: seal } },
      "invalid active seal " + JSON.stringify(seal),
    );
    assertFailsClosed(
      { ...liveInput, includeVirtualSilicon: true, dossierWithVirtualSilicon: { ...liveInput.dossierWithVirtualSilicon, dossierSealSha256: seal } },
      "invalid active VS seal " + JSON.stringify(seal),
    );
  }
  for (const md of [undefined, null, "", "xyz", 42]) {
    assertFailsClosed(
      { ...liveInput, dossierWithoutVirtualSilicon: { ...liveInput.dossierWithoutVirtualSilicon, markdownSha256: md } },
      "invalid markdownSha256 " + JSON.stringify(md),
    );
  }
  assertFailsClosed({ ...liveInput, dossierWithoutVirtualSilicon: null }, "missing active (without VS) dossier");
  assertFailsClosed({ ...liveInput, includeVirtualSilicon: true, dossierWithVirtualSilicon: null }, "missing active (with VS) dossier");
  assertFailsClosed({ ...liveInput, dossierWithoutVirtualSilicon: null, dossierWithVirtualSilicon: null }, "no dossiers");
  assertFailsClosed(
    { ...liveInput, dossierWithoutVirtualSilicon: { ...liveInput.dossierWithoutVirtualSilicon, markdownDossier: "" } },
    "missing markdown preview",
  );
  assertFailsClosed(
    { ...liveInput, dossierWithoutVirtualSilicon: { ...liveInput.dossierWithoutVirtualSilicon, dossierVerified: false } },
    "dossier verification failed",
  );
  assertFailsClosed(
    { ...liveInput, dossierWithoutVirtualSilicon: { ...liveInput.dossierWithoutVirtualSilicon, cpuLiveGatePassed: false } },
    "dossier variant CPU gate false",
  );
  assertFailsClosed(
    { ...liveInput, includeVirtualSilicon: true, dossierWithVirtualSilicon: { ...liveInput.dossierWithVirtualSilicon, virtualSiliconCanOverrideCpuGate: true } },
    "VS variant claims override",
  );
  assertFailsClosed({ ...liveInput, virtualSiliconCanOverrideCpuGate: true }, "top-level VS override claim");
  assertFailsClosed(
    { ...liveInput, dossierWithVirtualSilicon: liveInput.dossierWithoutVirtualSilicon },
    "swapped VS variant",
  );
  assertFailsClosed({ ...liveInput, includeVirtualSilicon: "true" }, "non-boolean includeVirtualSilicon");
  assertFailsClosed({ ...liveInput, realCustomerRunCount: 0, customerSavingsStatus: "MEASURED" }, "savings status not unmeasured at zero runs");
  const noCount: Record<string, unknown> = { ...liveInput };
  delete noCount.realCustomerRunCount;
  assertFailsClosed(noCount as PilotDossierUiInput, "missing realCustomerRunCount");
  assertFailsClosed({ ...liveInput, achievedSavingsClaimed: true }, "achieved savings claimed");
  assertFailsClosed({ ...liveInput, pilots: [] }, "missing pilots");
  assertFailsClosed(
    { ...liveInput, pilots: (liveInput.pilots ?? []).map((p, i) => (i === 0 ? { ...p, acceptanceCriterion: "show improvement" } : p)) },
    "pilot criterion not verbatim",
  );
  assertFailsClosed({ ...liveInput, pipelineStages: (liveInput.pipelineStages ?? []).slice(0, 6) }, "pipeline missing a stage");
  assertFailsClosed(
    {
      ...liveInput,
      pipelineStages: (liveInput.pipelineStages ?? []).map((s) => (s.stage === "Paid Conversion" ? { ...s, virtualSiliconEvidenceAllowed: true } : s)),
    },
    "VS allowed outside Proof/Acceptance",
  );
  // Passing gate with valid data still passes (sanity for the negative suite)
  assert.equal(derivePilotDossierUiState(liveInput).ready, true);
  manifestParts.pd3 = { failClosedCases };
  console.log("PD325_3 PASS: " + failClosedCases + " fail-closed cases (omitted/undefined/false/non-boolean cpuLiveGatePassed with and without VS, invalid/missing seals and markdown digests, VS override claims, savings/pilot/pipeline violations) never pass");

  // PD325_4: SSR renders
  const liveProps: PilotAcceptanceDossierPanelProps = { ...liveInput };
  const collapsedHtml = render(liveProps);
  assert.ok(collapsedHtml.includes('data-m325-state="ready"'), "PD325_4: default ready");
  assert.ok(collapsedHtml.includes('aria-expanded="false"'), "PD325_4: drawer collapsed by default");
  assert.equal(collapsedHtml.includes('aria-expanded="true"'), false, "PD325_4: not expanded by default");
  assert.equal(countPreviewBlocks(collapsedHtml), 0, "PD325_4: zero dossier preview blocks when collapsed");
  assert.ok(visibleText(collapsedHtml).includes(DOSSIER_DRAWER_LABEL), "PD325_4: drawer label");
  assert.equal(collapsedHtml.includes(withoutVs.jsonDossier.dossierSealSha256), false, "PD325_4: seal hidden while collapsed");
  assert.ok(collapsedHtml.includes('data-m325-include-virtual-silicon="false"'), "PD325_4: VS off by default");
  assert.ok(collapsedHtml.includes('aria-checked="false"'), "PD325_4: switch off by default");

  const expandedHtml = render({ ...liveProps, defaultExpanded: true });
  assert.ok(expandedHtml.includes('aria-expanded="true"'), "PD325_4: expanded drawer");
  assert.equal(countPreviewBlocks(expandedHtml), 1, "PD325_4: one dossier preview block when expanded");
  assert.ok(expandedHtml.includes(withoutVs.jsonDossier.dossierSealSha256), "PD325_4: dossierSealSha256 rendered");
  assert.ok(expandedHtml.includes(withoutVs.markdownSha256), "PD325_4: markdownSha256 rendered");
  assert.ok(expandedHtml.includes("data-m325-markdown-preview"), "PD325_4: markdown preview rendered");
  assert.ok(visibleText(expandedHtml).includes("CPU_LIVE Verified Platform Proof"), "PD325_4: markdown content rendered");
  for (const action of ["copy-json", "copy-markdown", "download-json", "download-markdown"]) {
    assert.ok(expandedHtml.includes('data-m325-action="' + action + '"'), "PD325_4: action " + action);
  }

  const vsHtml = render({ ...liveProps, defaultIncludeVirtualSilicon: true });
  assert.ok(vsHtml.includes('data-m325-include-virtual-silicon="true"'), "PD325_4: VS toggled on");
  assert.ok(vsHtml.includes('data-m325-active-variant="withVirtualSilicon"'), "PD325_4: VS variant active");
  assert.ok(vsHtml.includes('aria-checked="true"'), "PD325_4: switch on");
  assert.ok(vsHtml.includes('aria-expanded="false"'), "PD325_4: VS-toggled drawer still collapsed");
  const vsExpandedHtml = render({ ...liveProps, defaultIncludeVirtualSilicon: true, defaultExpanded: true });
  assert.ok(vsExpandedHtml.includes(withVs.jsonDossier.dossierSealSha256), "PD325_4: VS variant seal rendered");
  assert.ok(vsExpandedHtml.includes(withVs.markdownSha256), "PD325_4: VS variant markdown digest rendered");
  assert.equal(vsExpandedHtml.includes(withoutVs.jsonDossier.dossierSealSha256), false, "PD325_4: non-VS seal not shown in VS variant");
  assert.ok(vsExpandedHtml.includes('data-m325-cpu-live-gate-passed="true"'), "PD325_4: CPU gate still passed with VS on");

  const errorHtml = render({ ...liveProps, error: "upstream dossier fetch failed" });
  assert.ok(errorHtml.includes('data-m325-state="unavailable"'), "PD325_4: error state unavailable");
  const missingHtml = render({});
  assert.ok(missingHtml.includes('data-m325-state="unavailable"'), "PD325_4: empty props unavailable");
  manifestParts.pd4 = {
    collapsedSha: sha256(collapsedHtml),
    expandedSha: sha256(expandedHtml),
    vsSha: sha256(vsHtml),
    vsExpandedSha: sha256(vsExpandedHtml),
    errorSha: sha256(errorHtml),
  };
  console.log("PD325_4 PASS: SSR renderToStaticMarkup succeeds for collapsed (aria-expanded=false, 0 preview blocks), expanded (seal + Markdown preview + copy/download actions), VS-toggled, and error states");

  // PD325_5: verbatim criterion, core metric, pipeline
  for (const html of [collapsedHtml, expandedHtml, vsHtml, vsExpandedHtml]) {
    const text = visibleText(html);
    assert.ok(text.includes(PILOT_DOSSIER_HEADLINE), "PD325_5: headline");
    assert.ok(text.includes(EXPECTED_CRITERION), "PD325_5: verbatim acceptance criterion");
    assert.ok(text.includes(EXPECTED_CORE_METRIC), "PD325_5: core metric");
    assert.deepEqual(pipelineStagesInHtml(html), EXPECTED_STAGES, "PD325_5: all 7 pipeline stages in order");
    for (const stage of EXPECTED_STAGES) assert.ok(text.includes(stage), "PD325_5: stage text " + stage);
    assert.deepEqual(vsTagStages(html), ["Proof", "Acceptance"], "PD325_5: VS tag only on Proof and Acceptance");
    assert.equal((html.match(new RegExp(VS_EVIDENCE_TAG, "g")) ?? []).length, 2, "PD325_5: exactly two VS Evidence tags");
    for (const label of ["Stage 1: Compute/Silicon (front-page owner)", "Stage 2: Telemetry/Governance", "Stage 3: Physical AI/Robotics"]) {
      assert.ok(text.includes(label), "PD325_5: pilot " + label);
    }
  }
  assert.deepEqual([...PIPELINE_STAGE_NAMES], EXPECTED_STAGES);
  manifestParts.pd5 = { stages: EXPECTED_STAGES, vsTags: vsTagStages(collapsedHtml) };
  console.log('PD325_5 PASS: verbatim "demonstrate repeatable, independently verified net compute improvement", core metric "Verified useful outcomes / Total compute cost", all 7 pipeline stages, VS Evidence tag only on Proof and Acceptance, Stage 1/2/3 pilot criteria rendered');

  // PD325_6: error / fail-closed banner has no digits and no passing verdicts
  const errorCases: { label: string; html: string }[] = [
    { label: "error prop", html: errorHtml },
    { label: "empty props", html: missingHtml },
    { label: "omitted gate", html: render(omitted as PilotAcceptanceDossierPanelProps) },
    { label: "gate false + VS on", html: render({ ...liveProps, cpuLiveGatePassed: false, defaultIncludeVirtualSilicon: true }) },
    { label: "gate omitted + VS on", html: render({ ...(omitted as PilotAcceptanceDossierPanelProps), defaultIncludeVirtualSilicon: true, defaultExpanded: true }) },
    {
      label: "invalid seal",
      html: render({ ...liveProps, dossierWithoutVirtualSilicon: { ...liveInput.dossierWithoutVirtualSilicon, dossierSealSha256: "bad" }, defaultExpanded: true }),
    },
    { label: "error with digits", html: render({ ...liveProps, error: "HTTP 503 after 3 retries" }) },
  ];
  for (const c of errorCases) {
    assert.ok(c.html.includes('data-m325-banner="unavailable"'), "PD325_6: " + c.label + " banner");
    const text = visibleText(c.html);
    assert.ok(text.includes(UNAVAILABLE_TITLE), "PD325_6: " + c.label + " calm title");
    assert.equal(/\d/.test(text), false, "PD325_6: " + c.label + " zero visible digits: " + text);
    // Visible text only: markup attributes (data-m325-*, ids) and CSS classes are not visible content.
    assert.equal(/\d/.test(c.html.replace(/<[^>]*>/g, " ")), false, "PD325_6: " + c.label + " zero digits outside CSS classes");
    for (const verdict of [/\bpassed\b/i, /\bPASS\b/, /verified/i, /\bready\b/i, /accepted/i, /READY_STATUS/, /PILOT_DOSSIER_READY/]) {
      assert.equal(verdict.test(text), false, "PD325_6: " + c.label + " passing verdict " + String(verdict));
    }
    assert.equal(c.html.includes(withoutVs.jsonDossier.dossierSealSha256), false, "PD325_6: " + c.label + " no seal leaked");
    assert.equal(countPreviewBlocks(c.html), 0, "PD325_6: " + c.label + " no preview");
    assert.equal(c.html.includes("data-m325-honesty-footer"), false, "PD325_6: " + c.label + " no footer digits");
  }
  manifestParts.pd6 = errorCases.map((c) => ({ label: c.label, sha: sha256(c.html) }));
  console.log("PD325_6 PASS: " + errorCases.length + " error/fail-closed renders show the calm unavailable banner with zero visible digits (outside CSS classes) and zero passing verdicts");

  // PD325_7: honesty footer toggle
  const footerDefault = render(liveProps);
  const footerTrue = render({ ...liveProps, showHonestyFooter: true });
  const footerFalse = render({ ...liveProps, showHonestyFooter: false });
  assert.equal(PILOT_DOSSIER_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "PD325_7: footer verbatim");
  assert.ok(visibleText(footerDefault).includes(EXPECTED_HONESTY_FOOTER), "PD325_7: footer shown by default");
  assert.ok(visibleText(footerTrue).includes(EXPECTED_HONESTY_FOOTER), "PD325_7: footer shown when true");
  assert.equal(footerDefault, footerTrue, "PD325_7: default equals explicit true");
  assert.equal(footerFalse.includes("data-m325-honesty-footer"), false, "PD325_7: footer omitted when false");
  assert.equal(visibleText(footerFalse).includes("needs real board"), false, "PD325_7: footer text omitted when false");
  assert.ok(visibleText(render({ ...liveProps, showHonestyFooter: false, defaultExpanded: true })).includes(EXPECTED_CRITERION));
  manifestParts.pd7 = { footerTrueSha: sha256(footerTrue), footerFalseSha: sha256(footerFalse) };
  console.log("PD325_7 PASS: showHonestyFooter default/true renders the verbatim honesty footer; false omits it cleanly");

  // PD325_8: honesty boundaries
  for (const html of [collapsedHtml, expandedHtml, vsExpandedHtml]) {
    const text = visibleText(html);
    assert.ok(text.includes("CPU is the sole live customer execution substrate"), "PD325_8: CPU sole live");
    assert.ok(text.includes("Virtual Silicon SIMULATION_ONLY"), "PD325_8: VS SIMULATION_ONLY");
    assert.ok(text.includes("SIMULATION_ONLY"), "PD325_8: SIMULATION_ONLY visible");
    assert.ok(text.includes("Unmeasured until customer run"), "PD325_8: unmeasured pill");
    assert.ok(html.includes('data-m325-savings-status="UNMEASURED_UNTIL_CUSTOMER_RUN"'), "PD325_8: unmeasured code");
    assert.ok(text.includes('Physical board remains "needs real board"'), "PD325_8: physical board");
    assert.ok(text.includes("never changes the CPU_LIVE acceptance gate"), "PD325_8: VS never changes CPU gate");
    assert.ok(html.includes('data-m325-can-override-cpu-gate="false"'), "PD325_8: canOverrideCpuGate false");
    // The sealed M319 Markdown states "Achieved savings claimed: No"; that denial is allowed, any positive claim is not.
    const withoutDenial = text.replace(/Achieved savings claimed: no\b/g, "");
    for (const claim of [/achieved savings/i, /savings achieved/i, /customer validated/i, /GPU speedup/i, /runs on GPU/i, /physical chip established/i]) {
      assert.equal(claim.test(withoutDenial), false, "PD325_8: forbidden claim (denial removed) " + String(claim));
    }
  }
  assert.equal(m318.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m318.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(m318.honesty.physicalBoardStatus, "needs real board");
  manifestParts.pd8 = true;
  console.log('PD325_8 PASS: honesty boundaries intact (CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY evidence only, UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // PD325_9: banned terms, escape types, protected paths, scope
  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\bl" + "ayer\\b") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "PD325_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PD325_9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "PD325_9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "PD325_9: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "PD325_9: expected new file missing " + f);
  }
  manifestParts.pd9 = { files: NEW_FILES };
  console.log(
    "PD325_9 PASS: zero banned terms, zero escape-types, zero protected paths, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M325 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // PD325_10: determinism
  assert.equal(canonicalJson(derivePilotDossierUiState(liveInput)), canonicalJson(off.includeVirtualSilicon ? on : off), "PD325_10: derivation deterministic");
  assert.equal(canonicalJson(derivePilotDossierUiState({ ...liveInput, includeVirtualSilicon: true })), canonicalJson(on), "PD325_10: VS derivation deterministic");
  assert.equal(render(liveProps), collapsedHtml, "PD325_10: SSR deterministic");
  assert.equal(render({ ...liveProps, defaultExpanded: true }), expandedHtml, "PD325_10: expanded SSR deterministic");
  assert.equal(render({ ...liveProps, defaultIncludeVirtualSilicon: true, defaultExpanded: true }), vsExpandedHtml, "PD325_10: VS SSR deterministic");
  const m318Again = buildM318CommercialPilotScopingReport();
  const m319Again = buildM319AcceptanceDossierReport();
  assert.equal(m318Again.m318PilotScopingManifestSha256, m318.m318PilotScopingManifestSha256, "PD325_10: M318 deterministic");
  assert.equal(m319Again.m319AcceptanceDossierManifestSha256, m319.m319AcceptanceDossierManifestSha256, "PD325_10: M319 deterministic");
  const m325PilotDossierUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m325PilotDossierUiManifestSha256, HEX64);
  console.log("PD325_10 PASS: repeated derivation, SSR renders, and live M318/M319 manifests byte-identical");
  console.log("m325PilotDossierUiManifestSha256: " + m325PilotDossierUiManifestSha256);
  console.log("RESULT: PD325_1-PD325_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
