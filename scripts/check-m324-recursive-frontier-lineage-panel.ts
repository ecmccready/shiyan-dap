/**
 * M324 verification suite (FL1-FL10): Calm Recursive self() Frontier & Cryptographic Proof Lineage Explorer UI.
 * PR 17 of 20 in the M308-M327 sequential additive rollout (Pass 4: End-to-End Premium Product UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import RecursiveFrontierLineagePanel, {
  FAIL_CLOSED_STATUS,
  FRONTIER_LINEAGE_HEADLINE,
  FRONTIER_LINEAGE_HONESTY_FOOTER,
  RecursiveFrontierLineagePanel as NamedPanel,
  UNAVAILABLE_TITLE,
  VERIFIED_STATUS,
  deriveFrontierLineageState,
  type FrontierLineageInput,
  type RecursiveFrontierLineageProps,
} from "../src/components/product-studio/RecursiveFrontierLineagePanel";
import {
  runM313PolicyDiscovery,
  verifyM313ManifestSeal,
} from "../src/lib/multiscale-chip/recursive-policy-discovery-engine";
import {
  buildM316ArtifactLineageReport,
  verifyArtifactLineageChain,
  verifyM316ArtifactLineageReportSeal,
} from "../src/lib/multiscale-chip/artifact-lineage-proof-chain";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/RecursiveFrontierLineagePanel.tsx";
const CHECK = "scripts/check-m324-recursive-frontier-lineage-panel.ts";
const NEW_FILES = [COMPONENT, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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

function render(props: RecursiveFrontierLineageProps): string {
  return renderToStaticMarkup(createElement(RecursiveFrontierLineagePanel, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x2026;/g, "…")
    .replace(/\s+/g, " ")
    .trim();
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function countRows(html: string): number {
  return (html.match(/data-m324-lineage-row="/g) ?? []).length;
}

function countSteps(html: string): number {
  return (html.match(/data-m324-step="/g) ?? []).length;
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};

  // FL1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "FL1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l) || /\brequire\(/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.length, 1, "FL1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "FL1: the only import is from react");
  assert.equal(/node:/.test(src), false, "FL1: zero node:* imports");
  assert.equal(new RegExp('from "\\.\\.?/').test(src), false, "FL1: zero relative (server/lib) imports");
  assert.equal(RecursiveFrontierLineagePanel, NamedPanel, "FL1: default and named export agree");
  assert.equal(typeof deriveFrontierLineageState, "function", "FL1: deriveFrontierLineageState exported");
  assert.ok(src.includes("export function deriveFrontierLineageState"), "FL1: pure helper declared");
  manifestParts.fl1 = { directive: lines[0], imports: importLines };
  console.log('FL1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports');

  // Live M313 + M316 data
  const m313 = runM313PolicyDiscovery();
  const m316 = buildM316ArtifactLineageReport();
  assert.equal(verifyM313ManifestSeal(m313), true, "live M313 manifest seal valid");
  assert.equal(verifyM316ArtifactLineageReportSeal(m316), true, "live M316 manifest seal valid");
  const liveVerification = verifyArtifactLineageChain(m316.chain);

  const liveProps: RecursiveFrontierLineageProps = {
    monotoneVcVerified: m313.strictlyMonotoneAcceptedChain,
    rollbackVerified: m313.rollbackVerified,
    chainValid: liveVerification.valid,
    merkleRootSha256: m316.merkleRootSha256,
    acceptedSteps: m313.trajectory.map((s) => ({
      label: s.label,
      stepIndex: s.stepIndex,
      vc: s.vc,
      substrate: s.substrate,
      exactOutputParity: s.exactOutputParity,
      deterministicWorkCost: s.deterministicWorkCost,
      policyKey: s.policyKey,
    })),
    lineageLinks: m316.chain.links.map((l) => ({
      index: l.index,
      kind: l.kind,
      substrate: l.substrate,
      evidenceOnly: l.evidenceOnly,
      canOverrideCpuGate: l.canOverrideCpuGate,
      artifactId: l.artifactId,
      policyId: l.policyId,
      linkSha256: l.linkSha256,
    })),
    rollbackProbes: m313.rollbackProbes.map((p) => ({ probeId: p.probeId, decision: p.decision, rolledBack: p.rolledBack })),
    noExternalCeilingAssumed: m313.openEndedDiscovery.noExternalCeilingAssumed,
    unexploredNeighborhoodCount: m313.openEndedDiscovery.unexploredNeighborhoodCount,
  };

  // FL2: live data feeds the derivation cleanly
  const live = deriveFrontierLineageState(liveProps);
  assert.equal(live.verified, true, "FL2: live verified");
  assert.equal(live.status, VERIFIED_STATUS, "FL2: verified status");
  assert.equal(live.failureReasons.length, 0, "FL2: no failure reasons");
  assert.deepEqual(live.acceptedSteps.map((s) => s.label), ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"], "FL2: S_0 -> S_5");
  assert.equal(live.baselineVcLabel, "0.00182674", "FL2: baseline VC label");
  assert.equal(live.frontierVcLabel, "0.07361370", "FL2: frontier VC label");
  for (let i = 1; i < live.acceptedSteps.length; i++) {
    assert.ok(live.acceptedSteps[i].vc > live.acceptedSteps[i - 1].vc, "FL2: strictly increasing VC at " + i);
    assert.equal(live.acceptedSteps[i].substrate, "CPU_LIVE");
  }
  assert.equal(live.lineageLinkCount, 14, "FL2: 14 lineage links");
  assert.equal(m316.chain.links.length, 14, "FL2: live M316 has 14 links");
  assert.equal(live.merkleRootSha256, m316.merkleRootSha256, "FL2: merkle root from live M316");
  assert.match(live.merkleRootSha256 ?? "", HEX64, "FL2: merkle root 64-hex");
  assert.equal(live.merkleRootSha256, liveVerification.recomputedMerkleRootSha256, "FL2: merkle root recomputes");
  assert.equal(live.cpuLiveLinkCount, 9, "FL2: 9 CPU_LIVE links (genesis + 4 runs + 4 accepted)");
  assert.equal(live.simulationOnlyLinkCount, 4, "FL2: 4 optional SIMULATION_ONLY VS links");
  assert.equal(live.metadataLinkCount, 1, "FL2: 1 lineage metadata checkpoint");
  for (const l of live.lineageLinks.filter((x) => x.evidenceClass === "SIMULATION_ONLY")) {
    assert.equal(l.evidenceOnly, true, "FL2: VS link evidence-only");
    assert.equal(l.canOverrideCpuGate, false, "FL2: VS link cannot override CPU gate");
  }
  assert.equal(live.rollbackProbeCount, 3, "FL2: 3 rollback probes");
  assert.equal(live.rollbackProbesRolledBack, 3, "FL2: 3/3 rolled back");
  assert.equal(live.noExternalCeilingAssumed, true);
  assert.equal(live.unexploredNeighborhoodCount, 102, "FL2: 102 unexplored neighborhoods");
  assert.equal(live.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(live.claimedAchievedSavings, false);
  const collapsedHtml = render(liveProps);
  const collapsedText = visibleText(collapsedHtml);
  assert.ok(collapsedHtml.includes('data-m324-status="' + VERIFIED_STATUS + '"'), "FL2: rendered verified status");
  assert.ok(collapsedText.includes(FRONTIER_LINEAGE_HEADLINE), "FL2: headline rendered");
  assert.ok(collapsedText.includes("S_0 → S_5"), "FL2: frontier tile S_0 -> S_5");
  assert.ok(collapsedText.includes("0.00182674 → 0.07361370"), "FL2: VC progression rendered");
  assert.equal(countSteps(collapsedHtml), 6, "FL2: six progression steps rendered");
  for (const tile of ["accepted-frontier", "rollback-protection", "cryptographic-lineage"]) {
    assert.ok(collapsedHtml.includes('data-m324-tile="' + tile + '"'), "FL2: tile " + tile);
  }
  for (const tile of ["Accepted Frontier", "Rollback Protection", "Cryptographic Lineage"]) {
    assert.ok(collapsedText.includes(tile), "FL2: tile label " + tile);
  }
  manifestParts.fl2 = {
    status: live.status,
    labels: live.acceptedSteps.map((s) => s.label),
    vc: live.acceptedSteps.map((s) => s.vcLabel),
    lineageLinkCount: live.lineageLinkCount,
    merkleRootSha256: live.merkleRootSha256,
    linkClasses: [live.cpuLiveLinkCount, live.simulationOnlyLinkCount, live.metadataLinkCount],
    m313: m313.m313PolicyDiscoveryManifestSha256,
    m316: m316.m316ArtifactLineageManifestSha256,
  };
  console.log(
    "FL2 PASS: live M313 + M316 -> verified=true, " + live.acceptedSteps.map((s) => s.label).join(" -> ") +
      ", VC " + live.baselineVcLabel + " -> " + live.frontierVcLabel + ", " + live.lineageLinkCount +
      " lineage links, merkleRootSha256 " + live.merkleRootSha256 + ", rollback probes " +
      live.rollbackProbesRolledBack + "/" + live.rollbackProbeCount,
  );

  // FL3: fail-closed checks
  const nonBooleans: unknown[] = [undefined, null, "true", 1, 0, "false", {}, [], "TRUE"];
  let failClosedCases = 0;
  const assertFailsClosed = (input: FrontierLineageInput, why: string): void => {
    const s = deriveFrontierLineageState(input);
    assert.equal(s.verified, false, "FL3: " + why + " never verifies");
    assert.equal(s.status, FAIL_CLOSED_STATUS, "FL3: " + why + " status fail closed");
    assert.ok(s.failureReasons.length > 0, "FL3: " + why + " records a reason");
    assert.equal(s.acceptedSteps.length, 0, "FL3: " + why + " exposes no steps");
    assert.equal(s.lineageLinks.length, 0, "FL3: " + why + " exposes no links");
    const html = render(input as RecursiveFrontierLineageProps);
    assert.ok(html.includes('data-m324-state="unavailable"'), "FL3: " + why + " renders unavailable");
    assert.equal(html.includes('data-m324-verified="true"'), false, "FL3: " + why + " no verified marker");
    failClosedCases += 1;
  };
  for (const field of ["chainValid", "rollbackVerified", "monotoneVcVerified"] as const) {
    assertFailsClosed({ ...liveProps, [field]: false }, field + "=false");
    for (const v of nonBooleans) assertFailsClosed({ ...liveProps, [field]: v }, field + "=" + String(v));
    const omitted: Record<string, unknown> = { ...liveProps };
    delete omitted[field];
    assertFailsClosed(omitted as FrontierLineageInput, field + " omitted");
  }
  const badRoots: unknown[] = [undefined, null, "", "abc", "B0DFA4F89CA5D6EBFECEF36520097D4049C730F693629342CFFEBBD04B6A0F57", "g".repeat(64), "0".repeat(63), "0".repeat(65), 123, {}];
  for (const r of badRoots) assertFailsClosed({ ...liveProps, merkleRootSha256: r }, "merkleRootSha256=" + String(r));
  assertFailsClosed({}, "empty input");
  assert.equal(deriveFrontierLineageState(null).verified, false, "FL3: null input");
  assert.equal(deriveFrontierLineageState(undefined).status, FAIL_CLOSED_STATUS, "FL3: undefined input");
  const steps = liveProps.acceptedSteps ?? [];
  assertFailsClosed({ ...liveProps, acceptedSteps: steps.slice(0, 1) }, "single accepted step");
  assertFailsClosed({ ...liveProps, acceptedSteps: [] }, "no accepted steps");
  assertFailsClosed({ ...liveProps, acceptedSteps: undefined }, "accepted steps omitted");
  assertFailsClosed({ ...liveProps, acceptedSteps: [...steps].reverse() }, "decreasing VC");
  assertFailsClosed({ ...liveProps, acceptedSteps: steps.map((s, i) => (i === 2 ? { ...s, vc: Number.NaN } : s)) }, "NaN VC");
  assertFailsClosed({ ...liveProps, acceptedSteps: steps.map((s, i) => (i === 3 ? { ...s, substrate: "SIMULATION_ONLY" } : s)) }, "SIMULATION_ONLY accepted step");
  assertFailsClosed({ ...liveProps, acceptedSteps: steps.map((s, i) => (i === 3 ? { ...s, exactOutputParity: false } : s)) }, "parity failure step");
  const links = liveProps.lineageLinks ?? [];
  assertFailsClosed({ ...liveProps, lineageLinks: undefined }, "lineage links omitted");
  assertFailsClosed({ ...liveProps, lineageLinks: links.slice(0, 13) }, "13 lineage links");
  assertFailsClosed({ ...liveProps, lineageLinks: links.map((l, i) => (i === 5 ? { ...l, linkSha256: "zz" } : l)) }, "malformed link digest");
  assertFailsClosed({ ...liveProps, lineageLinks: links.map((l, i) => (i === 5 ? { ...l, index: 6 } : l)) }, "index mismatch");
  assertFailsClosed({ ...liveProps, lineageLinks: links.map((l, i) => (i === 9 ? { ...l, canOverrideCpuGate: true } : l)) }, "VS claims CPU gate override");
  assertFailsClosed({ ...liveProps, lineageLinks: links.map((l, i) => (i === 10 ? { ...l, evidenceOnly: false } : l)) }, "VS not evidence-only");
  assertFailsClosed({ ...liveProps, lineageLinks: links.map((l, i) => (i === 11 ? { ...l, substrate: "CPU_LIVE" } : l)) }, "VS masquerading as CPU_LIVE");
  assertFailsClosed({ ...liveProps, rollbackProbes: [{ probeId: "X", decision: "ACCEPT", rolledBack: false }] }, "probe not rolled back");
  assertFailsClosed({ ...liveProps, noExternalCeilingAssumed: false }, "external ceiling claimed");
  // Tampered live M316 chain: verification.valid becomes false and the panel fails closed.
  const tamperedLinks = m316.chain.links.map((l, i) => (i === 4 ? { ...l, payloadDigestSha256: "f".repeat(64) } : l));
  const tamperedVerification = verifyArtifactLineageChain({ ...m316.chain, links: tamperedLinks });
  assert.equal(tamperedVerification.valid, false, "FL3: tampered chain invalid");
  assertFailsClosed({ ...liveProps, chainValid: tamperedVerification.valid }, "tampered M316 chain");
  manifestParts.fl3 = { failClosedCases };
  console.log("FL3 PASS: " + failClosedCases + " omitted/false/non-boolean/invalid cases (chainValid, rollbackVerified, monotoneVcVerified, merkleRootSha256, steps, links, VS boundary, rollback probes) never verify and render the fail-closed banner");

  // FL4: SSR collapsed, expanded, error
  assert.ok(collapsedHtml.includes('aria-expanded="false"'), "FL4: collapsed by default");
  assert.equal(collapsedHtml.includes('aria-expanded="true"'), false);
  assert.equal(countRows(collapsedHtml), 0, "FL4: zero lineage rows when collapsed");
  assert.equal(collapsedHtml.includes("data-m324-merkle-root"), false, "FL4: full merkle root hidden when collapsed");
  assert.ok(collapsedText.includes("Inspect 14-link proof lineage"), "FL4: disclosure label");
  const expandedHtml = render({ ...liveProps, defaultExpanded: true });
  assert.ok(expandedHtml.includes('aria-expanded="true"'), "FL4: expanded");
  assert.equal(countRows(expandedHtml), 14, "FL4: 14 lineage rows when expanded");
  for (let i = 0; i < 14; i++) assert.ok(expandedHtml.includes('data-m324-lineage-row="' + i + '"'), "FL4: row " + i);
  for (const l of m316.chain.links) assert.ok(expandedHtml.includes(l.artifactId), "FL4: artifact " + l.artifactId);
  assert.ok(visibleText(expandedHtml).includes("merkleRootSha256: " + m316.merkleRootSha256), "FL4: full merkle root rendered");
  assert.equal((expandedHtml.match(/data-m324-lineage-class="SIMULATION_ONLY"/g) ?? []).length, 4, "FL4: 4 VS rows");
  assert.equal((expandedHtml.match(/data-m324-lineage-class="CPU_LIVE"/g) ?? []).length, 9, "FL4: 9 CPU_LIVE rows");
  const errorHtml = render({ ...liveProps, error: "Frontier service did not respond" });
  assert.ok(errorHtml.includes('data-m324-state="unavailable"'), "FL4: error state");
  const invalidHtml = render({ ...liveProps, chainValid: undefined });
  assert.ok(invalidHtml.includes('data-m324-state="unavailable"'), "FL4: invalid payload state");
  manifestParts.fl4 = { collapsed: sha256(collapsedHtml), expanded: sha256(expandedHtml), error: sha256(errorHtml), invalid: sha256(invalidHtml) };
  console.log('FL4 PASS: SSR collapsed (aria-expanded="false", 0 lineage link rows), expanded (defaultExpanded=true, all 14 links + merkleRootSha256), error and fail-closed states render');

  // FL5: error state has zero numbers and zero passing verdicts
  const errorCases = [
    errorHtml,
    invalidHtml,
    render({ error: "x" }),
    render({}),
    render({ ...liveProps, error: "code 503 at 12:00" }),
    render({ ...liveProps, rollbackVerified: false, defaultExpanded: true, showHonestyFooter: true }),
    render({ ...liveProps, merkleRootSha256: "bad" }),
  ];
  for (const html of errorCases) {
    const text = visibleText(html);
    assert.ok(text.includes(UNAVAILABLE_TITLE), "FL5: unavailable banner");
    assert.equal(/\d/.test(text), false, "FL5: zero digits in visible error text: " + text);
    const markupOutsideClasses = html
      .replace(/class="[^"]*"/g, "")
      .replace(/style="[^"]*"/g, "")
      .replace(/data-m324-[a-z-]*="[^"]*"/g, "")
      .replace(/aria-labelledby="[^"]*"/g, "");
    assert.equal(/\d/.test(markupOutsideClasses), false, "FL5: zero digits in error markup outside styling classes");
    for (const verdict of ["PASS", "Passed", "Verified", "verified", VERIFIED_STATUS, "intact", "S_0", "S_5", "Merkle", "rolled back", "CPU_LIVE ·"]) {
      assert.equal(text.includes(verdict), false, "FL5: no passing verdict " + verdict);
    }
    assert.equal(html.includes("data-m324-tile"), false, "FL5: no metric tiles");
    assert.equal(countRows(html), 0, "FL5: no lineage rows");
    assert.equal(countSteps(html), 0, "FL5: no progression steps");
  }
  manifestParts.fl5 = errorCases.map((h) => sha256(h));
  console.log("FL5 PASS: error/unavailable states render a calm banner with zero digits and zero passing verdicts (" + errorCases.length + " cases)");

  // FL6: honesty footer toggle
  assert.equal(FRONTIER_LINEAGE_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "FL6: verbatim footer constant");
  const footerDefault = render(liveProps);
  const footerTrue = render({ ...liveProps, showHonestyFooter: true });
  const footerFalse = render({ ...liveProps, showHonestyFooter: false });
  assert.ok(visibleText(footerDefault).includes(EXPECTED_HONESTY_FOOTER), "FL6: default shows footer");
  assert.ok(visibleText(footerTrue).includes(EXPECTED_HONESTY_FOOTER), "FL6: true shows footer");
  assert.equal(footerDefault, footerTrue, "FL6: default equals true");
  assert.equal(visibleText(footerFalse).includes("Physical board remains"), false, "FL6: false omits footer");
  assert.equal(footerFalse.includes("data-m324-honesty-footer"), false);
  assert.ok(visibleText(footerFalse).includes("S_0 → S_5"), "FL6: content preserved without footer");
  manifestParts.fl6 = { withFooter: sha256(footerTrue), withoutFooter: sha256(footerFalse) };
  console.log("FL6 PASS: showHonestyFooter default/true renders the verbatim honesty footer; false omits it cleanly for shell composition");

  // FL7: open-ended discovery, CPU_LIVE vs SIMULATION_ONLY separation, customer-run honesty
  for (const html of [collapsedHtml, expandedHtml]) {
    const text = visibleText(html);
    assert.ok(text.includes("noExternalCeilingAssumed: true"), "FL7: noExternalCeilingAssumed stated");
    assert.ok(text.includes("open-ended"), "FL7: open-ended discovery stated");
    assert.ok(text.includes("Unexplored policy neighborhoods: 102"), "FL7: 102 unexplored neighborhoods");
    assert.ok(text.includes("Unmeasured until customer run"), "FL7: unmeasured badge");
    assert.ok(html.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "FL7: unmeasured code");
    assert.ok(text.includes("SIMULATION_ONLY"), "FL7: SIMULATION_ONLY separation visible");
    assert.ok(text.includes("CPU_LIVE"), "FL7: CPU_LIVE visible");
    assert.ok(text.includes("can never override the CPU_LIVE gate"), "FL7: VS cannot override CPU gate");
    for (const claim of [/achieved savings/i, /savings achieved/i, /Blackwell/i, /customer validated/i, /GPU speedup/i, /runs on GPU/i]) {
      assert.equal(claim.test(text), false, "FL7: forbidden claim " + String(claim));
    }
  }
  assert.ok(visibleText(expandedHtml).includes("SIMULATION_ONLY · evidence only"), "FL7: VS rows labeled evidence only");
  manifestParts.fl7 = true;
  console.log('FL7 PASS: noExternalCeilingAssumed / open-ended discovery (102 unexplored neighborhoods) stated; CPU_LIVE separated from SIMULATION_ONLY evidence-only VS links; "Unmeasured until customer run"; zero achieved-savings or GPU/Blackwell claims');

  // FL8: honesty boundaries
  const footerText = visibleText(footerTrue);
  for (const phrase of [
    "CPU is the sole live customer execution substrate",
    "GPU/TPU NOT_AVAILABLE",
    "Virtual Silicon SIMULATION_ONLY",
    "4D-SCP STUB_ONLY",
    "Physical chip NOT_ESTABLISHED",
    "Acquisition gate LOCKED (0 of 5)",
    'Physical board remains "needs real board"',
  ]) {
    assert.ok(footerText.includes(phrase), "FL8: " + phrase);
  }
  assert.equal(m313.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m313.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(m313.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m316.honestyBoundary.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(live.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(live.virtualSiliconEvidenceOnly, true);
  manifestParts.fl8 = { footer: EXPECTED_HONESTY_FOOTER };
  console.log('FL8 PASS: honesty boundaries intact (CPU_LIVE sole live substrate, Virtual Silicon SIMULATION_ONLY, physical board "needs real board")');

  // FL9: banned terms, escape types, protected paths, scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "FL9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FL9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "FL9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "FL9: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "FL9: expected new file missing " + f);
  }
  manifestParts.fl9 = { files: NEW_FILES };
  console.log(
    "FL9 PASS: zero banned terms, zero escape-types, zero protected paths, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M324 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // FL10: determinism
  const secondLive = deriveFrontierLineageState(liveProps);
  assert.equal(canonicalJson(secondLive), canonicalJson(live), "FL10: derivation deterministic");
  assert.equal(render(liveProps), collapsedHtml, "FL10: SSR deterministic");
  assert.equal(render({ ...liveProps, defaultExpanded: true }), expandedHtml, "FL10: expanded SSR deterministic");
  const m313Again = runM313PolicyDiscovery();
  const m316Again = buildM316ArtifactLineageReport();
  assert.equal(m313Again.m313PolicyDiscoveryManifestSha256, m313.m313PolicyDiscoveryManifestSha256, "FL10: M313 deterministic");
  assert.equal(m316Again.m316ArtifactLineageManifestSha256, m316.m316ArtifactLineageManifestSha256, "FL10: M316 deterministic");
  const m324FrontierLineageUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m324FrontierLineageUiManifestSha256, HEX64);
  console.log("FL10 PASS: repeated derivation, SSR renders, and live M313/M316 manifests byte-identical");
  console.log("m324FrontierLineageUiManifestSha256: " + m324FrontierLineageUiManifestSha256);
  console.log("RESULT: FL1-FL10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
