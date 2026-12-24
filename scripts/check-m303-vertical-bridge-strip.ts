/**
 * M303 verification suite (VB1-VB10): Adjacent-Possible Vertical Switcher & Governance Badge Strip.
 * PR 16 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 * Read-only; no writes.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import VerticalBridgeStrip, {
  FRONT_PAGE_OWNER_ID,
  FRONT_PAGE_OWNER_PILL,
  GOVERNANCE_COMPLIANT_BADGE,
  REQUIRED_VERTICAL_IDS,
  ROBOTICS_READINESS_NOTE,
  SEPARATE_VERTICAL_BOUNDARY,
  VERTICAL_BRIDGE_STRIP_HONESTY_FOOTER,
  VERTICAL_STRIP_TITLE,
  VerticalBridgeStrip as NamedVerticalBridgeStrip,
  validateVerticalStripContracts,
  type VerticalBridgeItemInput,
  type VerticalBridgeStripProps,
} from "../src/components/product-studio/VerticalBridgeStrip";
import {
  M283_EXPECTED_GOVERNANCE_SHA256,
  buildAdjacentDomainContractsSnapshot,
  verifyAdjacentDomainSeal,
  type CommercialVerticalContract,
} from "../src/lib/multiscale-chip/adjacent-domain-contracts";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/VerticalBridgeStrip.tsx";
const CHECK = "scripts/check-m303-vertical-bridge-strip.ts";
const NEW_FILES = [COMPONENT, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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

const TITLES: Readonly<Record<string, string>> = {
  "compute-silicon": "Compute & Silicon",
  "telemetry-governance": "Telemetry & Governance",
  "physical-ai-robotics": "Physical AI & Robotics",
  "medicare-clinical": "Medicare & Clinical",
};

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

function render(props: VerticalBridgeStripProps): string {
  return renderToStaticMarkup(createElement(VerticalBridgeStrip, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&middot;/g, "·")
    .replace(/\s+/g, " ")
    .trim();
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

/** Map a landed M296 vertical contract into the self-contained client prop shape. */
function toStripItem(v: CommercialVerticalContract): VerticalBridgeItemInput {
  const base = {
    id: v.verticalId,
    title: TITLES[v.verticalId],
    reusedPrimitives: [...v.reusedPrimitives],
    frontPageOwner: v.frontPageOwner,
    canAlterFrontPageOwnership: v.canAlterFrontPageOwnership,
    deleted: v.deleted,
  };
  switch (v.verticalId) {
    case "compute-silicon":
      return {
        ...base,
        stageLabel: "Stage 1 · Front-Page Owner",
        statusBadge: "CPU_LIVE sole live execution substrate",
        roleSummary:
          "Compute & Silicon is the primary commercial vertical and the sole owner of the front page. Customers move through Commercial Entry, Workspace A, Workbench B, proof, acceptance and paid conversion, measured on the CPU_LIVE substrate. Virtual Silicon appears only as SIMULATION_ONLY added evidence in proof and acceptance.",
        boundaryLine: "Owns the front page · Front-page ownership stays with Compute & Silicon",
        readinessNote: "Live customer execution on CPU_LIVE · Customer savings unmeasured until customer run",
      };
    case "telemetry-governance":
      return {
        ...base,
        stageLabel: "Stage 2 · Horizontal Evidence",
        statusBadge: v.governanceStatus,
        roleSummary:
          "Telemetry & Governance supplies horizontal day-one evidence across verticals, anchored to the landed M283 governance record. It is read-only evidence and keeps its own separate vertical area.",
        boundaryLine: SEPARATE_VERTICAL_BOUNDARY,
        readinessNote: "Horizontal evidence · Read-only reuse",
      };
    case "physical-ai-robotics":
      return {
        ...base,
        stageLabel: "Stage 3 · Adjacent Reuse",
        statusBadge: "Contract Defined · Not Live Deployed",
        roleSummary:
          "Physical AI & Robotics is the adjacent-possible reuse path. It may reuse Compute & Silicon primitives read-only in its own vertical area, subject to its own verification.",
        boundaryLine: SEPARATE_VERTICAL_BOUNDARY,
        readinessNote: ROBOTICS_READINESS_NOTE,
      };
    case "medicare-clinical":
      return {
        ...base,
        stageLabel: "Retained Separate Vertical",
        statusBadge: "Never Deleted",
        roleSummary:
          "Medicare & Clinical is retained as its own separate vertical. Its content stays in its own vertical area and is never deleted or moved onto the Compute & Silicon front page.",
        boundaryLine: SEPARATE_VERTICAL_BOUNDARY,
        readinessNote: "Retained separate vertical · Never deleted",
      };
  }
}

function run(): void {
  assert.equal(VerticalBridgeStrip, NamedVerticalBridgeStrip, "default and named export are the same component");
  assert.equal(VERTICAL_BRIDGE_STRIP_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "verbatim honesty footer constant");

  const snapshot = buildAdjacentDomainContractsSnapshot();
  const seal = verifyAdjacentDomainSeal(snapshot);
  const items: VerticalBridgeItemInput[] = snapshot.verticals.map(toStripItem);
  const telemetryContract = snapshot.verticals.find((v) => v.verticalId === "telemetry-governance");
  const telemetryGovernanceStatus =
    telemetryContract && telemetryContract.verticalId === "telemetry-governance" ? telemetryContract.governanceStatus : "GOVERNANCE_NON_COMPLIANT";
  const manifestParts: Record<string, unknown> = {};

  // VB1
  assert.equal(seal.valid, true, "VB1: M296 seal valid");
  assert.equal(snapshot.m283GovernanceDigest, M283_EXPECTED_GOVERNANCE_SHA256, "VB1: M283 digest anchor");
  assert.equal(snapshot.m283GovernanceSealValid, true, "VB1: M283 seal valid");
  assert.equal(snapshot.deletedVerticalsCount, 0, "VB1: M296 deletedVerticalsCount 0");
  const v1 = validateVerticalStripContracts(items);
  assert.equal(v1.valid, true, "VB1: valid " + v1.violations.join(","));
  assert.equal(v1.frontPageOwner, "compute-silicon", "VB1: frontPageOwner");
  assert.equal(v1.violations.length, 0, "VB1: zero violations");
  assert.equal(v1.deletedVerticalsCount, 0, "VB1: deletedVerticalsCount");
  const telemetryItem = items.find((i) => i.id === "telemetry-governance");
  assert.ok(telemetryItem && telemetryItem.statusBadge === "GOVERNANCE_COMPLIANT", "VB1: telemetry governance compliant");
  manifestParts.vb1 = v1;
  console.log(
    "VB1 PASS: live M296 adjacent-domain contracts (seal valid) and M283 " + snapshot.m283GovernanceDigest.slice(0, 8) +
      "… feed validateVerticalStripContracts: valid true, frontPageOwner compute-silicon, 0 violations, deletedVerticalsCount 0",
  );

  // VB2
  const missingOne = items.filter((i) => i.id !== "medicare-clinical");
  const vMissing = validateVerticalStripContracts(missingOne);
  assert.equal(vMissing.valid, false, "VB2: deletion rejected");
  assert.ok(vMissing.violations.includes("MISSING_VERTICAL:medicare-clinical"), "VB2: missing reason");
  assert.equal(vMissing.deletedVerticalsCount, 1, "VB2: deletion counted");

  const flaggedDeleted = items.map((i) => (i.id === "physical-ai-robotics" ? { ...i, deleted: true } : i));
  const vFlagged = validateVerticalStripContracts(flaggedDeleted);
  assert.equal(vFlagged.valid, false, "VB2: flagged deletion rejected");

  const hijack = items.map((i) =>
    i.id === "physical-ai-robotics"
      ? { ...i, frontPageOwner: true }
      : i.id === "compute-silicon"
        ? { ...i, frontPageOwner: false }
        : i,
  );
  const vHijack = validateVerticalStripContracts(hijack);
  assert.equal(vHijack.valid, false, "VB2: hijack rejected");
  assert.ok(vHijack.violations.includes("FRONT_PAGE_HIJACK:physical-ai-robotics"), "VB2: hijack reason");
  assert.equal(vHijack.frontPageOwner, "physical-ai-robotics");

  const dualOwner = items.map((i) => (i.id === "telemetry-governance" ? { ...i, frontPageOwner: true } : i));
  const vDual = validateVerticalStripContracts(dualOwner);
  assert.equal(vDual.valid, false, "VB2: dual owner rejected");

  const alter = items.map((i) => (i.id === "telemetry-governance" ? { ...i, canAlterFrontPageOwnership: true } : i));
  const vAlter = validateVerticalStripContracts(alter);
  assert.equal(vAlter.valid, false, "VB2: ownership alteration rejected");
  assert.ok(vAlter.violations.includes("NON_FRONT_PAGE_VERTICAL_CAN_ALTER_OWNERSHIP:telemetry-governance"));

  const vEmpty = validateVerticalStripContracts([]);
  assert.equal(vEmpty.valid, false, "VB2: empty rejected");
  assert.equal(vEmpty.frontPageOwner, null);
  manifestParts.vb2 = { vMissing, vFlagged, vHijack, vDual, vAlter, vEmpty };
  console.log(
    "VB2 PASS: adversarial validation rejects missing vertical (deletion, deletedVerticalsCount 1), flagged deletion, front-page hijack, dual front-page owner, ownership alteration by a non-front-page vertical, and empty list",
  );

  // VB3
  const baseProps = {
    verticals: items,
    governanceCompliant: telemetryGovernanceStatus === "GOVERNANCE_COMPLIANT",
    m283Digest: snapshot.m283GovernanceDigest,
  };
  const renders: Record<string, string> = {};
  for (const id of REQUIRED_VERTICAL_IDS) {
    const html = render({ ...baseProps, initialSelectedId: id });
    assert.ok(html.includes('data-m303-state="ready"'), "VB3: ready state " + id);
    assert.ok(html.includes('data-m303-detail-panel="' + id + '"'), "VB3: detail panel for " + id);
    assert.ok(html.includes('data-m303-front-page-owner="compute-silicon"'), "VB3: owner invariant " + id);
    renders[id] = html;
  }
  const errorHtml = render({ ...baseProps, errorMessage: "Vertical contracts could not be loaded." });
  const invalidHtml = render({ ...baseProps, verticals: missingOne });
  assert.ok(errorHtml.includes('data-m303-state="fail-closed"'), "VB3: error fail-closed");
  assert.ok(invalidHtml.includes('data-m303-state="fail-closed"'), "VB3: invalid fail-closed");
  renders.error = errorHtml;
  renders.invalid = invalidHtml;
  const renderHashes: Record<string, string> = {};
  for (const k of Object.keys(renders).sort()) renderHashes[k] = sha256(renders[k]);
  manifestParts.vb3 = renderHashes;
  console.log("VB3 PASS: SSR renderToStaticMarkup succeeds for all 4 selected verticals and for error and invalid-list states");

  // VB4
  const defaultHtml = render(baseProps);
  const defaultText = visibleText(defaultHtml);
  assert.ok(defaultHtml.includes('data-m303-detail-panel="compute-silicon"'), "VB4: default selection compute-silicon");
  for (const id of REQUIRED_VERTICAL_IDS) {
    assert.ok(defaultText.includes(TITLES[id]), "VB4: title " + TITLES[id]);
    assert.ok(defaultHtml.includes('data-m303-vertical-card="' + id + '"'), "VB4: card " + id);
  }
  assert.equal(countOccurrences(defaultHtml, "<button"), 4, "VB4: four switcher buttons");
  assert.equal(countOccurrences(defaultHtml, 'aria-pressed="true"'), 1, "VB4: exactly one pressed");
  assert.ok(defaultText.includes(FRONT_PAGE_OWNER_PILL), "VB4: front-page owner pill");
  assert.ok(defaultText.includes(GOVERNANCE_COMPLIANT_BADGE), "VB4: governance badge");
  assert.ok(defaultText.includes(VERTICAL_STRIP_TITLE), "VB4: heading");
  for (const label of ["Stage 1 · Front-Page Owner", "Stage 2 · Horizontal Evidence", "Stage 3 · Adjacent Reuse", "Retained Separate Vertical"]) {
    assert.ok(defaultText.includes(label), "VB4: stage label " + label);
  }
  const noGovText = visibleText(render({ ...baseProps, governanceCompliant: false }));
  assert.equal(noGovText.includes(GOVERNANCE_COMPLIANT_BADGE), false, "VB4: badge hidden when not compliant");
  console.log(
    "VB4 PASS: rendered HTML contains all 4 vertical titles, 4 aria-pressed switcher buttons, \"" + FRONT_PAGE_OWNER_PILL +
      "\" and \"" + GOVERNANCE_COMPLIANT_BADGE + "\"; default detail is compute-silicon",
  );

  // VB5
  const roboticsHtml = renders["physical-ai-robotics"];
  const roboticsText = visibleText(roboticsHtml);
  assert.ok(roboticsText.includes("Contract defined"), "VB5: contract defined");
  assert.ok(roboticsText.includes("Not live deployed"), "VB5: not live deployed");
  assert.ok(roboticsText.includes(ROBOTICS_READINESS_NOTE), "VB5: robotics readiness note");
  assert.ok(roboticsText.includes(SEPARATE_VERTICAL_BOUNDARY), "VB5: separate vertical boundary");
  assert.ok(roboticsText.includes(FRONT_PAGE_OWNER_PILL), "VB5: owner pill unchanged");
  assert.ok(roboticsHtml.includes('data-m303-front-page-owner="compute-silicon"'), "VB5: owner attribute unchanged");
  assert.ok(roboticsHtml.includes('data-m303-detail-front-page-owner="compute-silicon"'), "VB5: detail owner unchanged");
  for (const id of REQUIRED_VERTICAL_IDS) {
    const t = visibleText(renders[id]);
    assert.ok(t.includes(FRONT_PAGE_OWNER_PILL), "VB5: owner pill present for " + id);
    assert.ok(renders[id].includes('data-m303-front-page-owner="' + FRONT_PAGE_OWNER_ID + '"'), "VB5: owner for " + id);
    if (id !== "compute-silicon") assert.ok(t.includes(SEPARATE_VERTICAL_BOUNDARY), "VB5: boundary for " + id);
  }
  const telemetryText = visibleText(renders["telemetry-governance"]);
  assert.ok(telemetryText.includes("Anchored to M283 governance digest"), "VB5: telemetry M283 anchor shown");
  console.log(
    "VB5 PASS: selecting physical-ai-robotics shows \"" + ROBOTICS_READINESS_NOTE +
      "\" and the separate-vertical boundary; front-page owner stays compute-silicon for every selection",
  );

  // VB6
  for (const [label, html] of [["error", errorHtml], ["invalid", invalidHtml]] as const) {
    assert.equal(html.includes("data-m303-vertical-card"), false, "VB6: zero vertical cards (" + label + ")");
    assert.equal(html.includes("<button"), false, "VB6: zero buttons (" + label + ")");
    assert.equal(html.includes("data-m303-compliance-badge"), false, "VB6: zero compliance badges (" + label + ")");
    assert.equal(html.includes("data-m303-front-page-owner-pill"), false, "VB6: zero owner pill (" + label + ")");
    assert.equal(html.includes("data-m303-detail-panel"), false, "VB6: zero detail panel (" + label + ")");
    const t = visibleText(html);
    assert.equal(t.includes(GOVERNANCE_COMPLIANT_BADGE), false, "VB6: no compliant badge text (" + label + ")");
    for (const id of REQUIRED_VERTICAL_IDS) assert.equal(t.includes(TITLES[id]), false, "VB6: no vertical title (" + label + ")");
    assert.ok(html.includes('data-m303-banner="fail-closed"'), "VB6: calm banner (" + label + ")");
    assert.ok(t.includes(EXPECTED_HONESTY_FOOTER), "VB6: honesty footer (" + label + ")");
  }
  assert.ok(visibleText(errorHtml).includes("Vertical contracts could not be loaded."), "VB6: error message shown");
  const hijackHtml = render({ ...baseProps, verticals: hijack });
  assert.ok(hijackHtml.includes('data-m303-state="fail-closed"'), "VB6: hijack list fails closed");
  assert.equal(hijackHtml.includes("data-m303-vertical-card"), false, "VB6: hijack list zero cards");
  console.log("VB6 PASS: error, invalid-vertical-list and hijacked-list states render a calm notice with zero vertical cards and zero compliance badges");

  // VB7
  const componentSrc = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(/^"use client";/.test(componentSrc), "VB7: use client directive");
  const importRe = /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;
  const specifiers: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(componentSrc)) !== null) specifiers.push(m[1] ?? m[2] ?? m[3]);
  assert.ok(specifiers.length > 0, "VB7: imports found");
  for (const s of specifiers) assert.equal(s, "react", "VB7: non-react import " + s);
  assert.equal(/["']node:/.test(componentSrc), false, "VB7: no node: specifier");
  console.log("VB7 PASS: VerticalBridgeStrip.tsx is \"use client\" and imports only react (" + specifiers.join(", ") + "); zero node:* imports");

  // VB8
  for (const id of REQUIRED_VERTICAL_IDS) {
    assert.ok(visibleText(renders[id]).includes(EXPECTED_HONESTY_FOOTER), "VB8: footer for " + id);
  }
  const noFooter = render({ ...baseProps, showHonestyFooter: false });
  assert.equal(noFooter.includes("data-m303-honesty-footer"), false, "VB8: footer hidden on request");
  assert.ok(visibleText(defaultHtml).includes("CPU_LIVE sole live execution substrate"), "VB8: CPU_LIVE label");
  assert.ok(visibleText(defaultHtml).includes("SIMULATION_ONLY"), "VB8: SIMULATION_ONLY label");
  assert.equal(snapshot.liveCustomerSubstrate, "CPU_LIVE", "VB8: M296 live substrate");
  assert.equal(snapshot.executionSubstrate, "SIMULATION_ONLY", "VB8: M296 execution substrate");
  assert.equal(snapshot.claimedAchievedSavings, false, "VB8: no achieved savings claim");
  const allText = Object.values(renders).map(visibleText).join(" ");
  for (const claim of [/\bBlackwell\b/i, /achieved savings/i, /physical chip (is )?(established|live)/i]) {
    assert.equal(claim.test(allText), false, "VB8: fabricated claim " + claim.source);
  }
  console.log("VB8 PASS: verbatim honesty footer rendered on ready and fail-closed states (hidden only when showHonestyFooter is false); CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY, no achieved-savings claim");

  // VB9
  const manifest = {
    contract: "aethel.product-studio.vertical-bridge-strip/1",
    milestone: "M303",
    m296Digest: snapshot.adjacentDomainManifestSha256,
    m283Digest: snapshot.m283GovernanceDigest,
    validations: manifestParts.vb1,
    adversarial: manifestParts.vb2,
    renderHashes: manifestParts.vb3,
    defaultRenderHash: sha256(defaultHtml),
  };
  const verticalBridgeStripManifestSha256 = sha256(canonicalJson(manifest));
  const rerender = render(baseProps);
  assert.equal(sha256(rerender), sha256(defaultHtml), "VB9: SSR deterministic within process");
  assert.equal(sha256(canonicalJson(validateVerticalStripContracts(items))), sha256(canonicalJson(v1)), "VB9: validation deterministic");
  console.log("VB9 PASS: deterministic verticalBridgeStripManifestSha256 over validation results and SSR render hashes");

  // VB10
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "VB10: pattern " + pat.label + " in " + rel);
    const lower = rel.toLowerCase();
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(lower.includes(frag), false, "VB10: protected path " + rel);
    }
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VB10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "VB10: unexpected change: " + p);
  }
  const diffNames = execSync("git diff --name-only origin/main", { cwd: ROOT, encoding: "utf8" }).split("\n").filter((l) => l.trim().length > 0);
  for (const p of diffNames) assert.ok(NEW_FILES.includes(p), "VB10: modified tracked file " + p);
  console.log("VB10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M303 files)");

  console.log("verticalBridgeStripManifestSha256: " + verticalBridgeStripManifestSha256);
  console.log("RESULT: VB1-VB10 10/10 PASS");
  console.log(EXPECTED_HONESTY_FOOTER);
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
