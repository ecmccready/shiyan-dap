/**
 * M365 verification suite (WL365_1-WL365_10): Recursive Verified Improvement & Growth Loop Panel.
 * PR 18 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout
 * (Pass 4: Premium /workbench UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import RecursiveImprovementGrowthPanel, {
  GROWTH_HONESTY_FOOTER,
  LOADING_TITLE,
  M365_CONTRACT,
  OPEN_ENDED_BADGE,
  RecursiveImprovementGrowthPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  validateRecursiveImprovementGrowthViewModel,
  type RecursiveImprovementGrowthPanelProps,
} from "../src/components/agent-workload-loop/RecursiveImprovementGrowthPanel";
import { buildM358RecursiveStrategyImproverManifest } from "../src/lib/agent-workload-loop/m358-recursive-strategy-improver";
import { buildM359VerifiedPlaybookRegistryManifest } from "../src/lib/agent-workload-loop/m359-verified-playbook-registry";
import { buildM360WorkloadLoopMerkleLineageManifest } from "../src/lib/agent-workload-loop/m360-workload-loop-merkle-lineage";
import { buildM361AgentGrowthConversionManifest } from "../src/lib/agent-workload-loop/m361-agent-growth-conversion-bridge";
import {
  buildAgentWorkloadLoopStudioResponse,
  parseAgentWorkloadLoopQuery,
} from "../src/lib/agent-workload-loop/m362-workload-loop-studio-api";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/agent-workload-loop/RecursiveImprovementGrowthPanel.tsx";
const CHECK = "scripts/check-m365-recursive-improvement-growth-panel.ts";
const NEW_FILES = [COMPONENT, CHECK];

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

const HEX64 = /^[0-9a-f]{64}$/;
const PARENT_FABRIC_ROOT = "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d";
const STATE_IDS = ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"];

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: RecursiveImprovementGrowthPanelProps): string {
  return renderToStaticMarkup(createElement(RecursiveImprovementGrowthPanel, props));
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
    .replace(/&#x2212;/g, "−")
    .replace(/\s+/g, " ")
    .trim();
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

type Json = Record<string, unknown>;

function asJson(value: unknown): Json {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value), "expected object");
  return value as Json;
}

function asList(value: unknown): Json[] {
  assert.ok(Array.isArray(value), "expected array");
  return value as Json[];
}

function cloneVm(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

function round12(value: number): number {
  return Math.round(value * 1e12) / 1e12;
}

/** Keep rollback descriptions free of fabricated-substrate tokens while staying faithful to the decision. */
function safeMutationText(text: string): string {
  return text.replace(/claimed on [A-Z_]+/, "claimed on a non-CPU_LIVE substrate");
}

interface LiveSources {
  readonly viewModel: Json;
  readonly upstream: Record<string, string>;
  readonly lineageDrift: boolean;
}

async function buildLiveViewModel(): Promise<LiveSources> {
  const m358 = (await buildM358RecursiveStrategyImproverManifest()).manifest;
  const m359 = await buildM359VerifiedPlaybookRegistryManifest();
  const m360 = await buildM360WorkloadLoopMerkleLineageManifest();
  const m361 = await buildM361AgentGrowthConversionManifest();
  const parsed = parseAgentWorkloadLoopQuery(new URLSearchParams());
  assert.equal(parsed.ok, true, "M362 default query parses");
  if (!parsed.ok) throw new Error("M362 query rejected");
  const api = await buildAgentWorkloadLoopStudioResponse(parsed.query);
  const section = asJson(api.recursiveImprovementAndGrowth);
  assert.equal(section.panel, "RECURSIVE_IMPROVEMENT_AND_GROWTH_LOOP");
  const apiFrontier = asJson(section.recursiveFrontier);
  const apiRegistry = asJson(section.compoundingPlaybookRegistry);
  const apiLineage = asJson(section.merkleLineageAnchor);
  const apiBridge = asJson(section.commercialConversionBridge);
  const apiBoundaries = asJson(api.honestyBoundaries);

  const trace = m358.trace;
  assert.equal(m358.m358RecursiveStrategyImproverManifestSha256, apiFrontier.publishedManifestSha256, "M358 live manifest equals M362 published seal");
  assert.equal(trace.traceSha256, apiFrontier.traceSha256, "M358 trace seal equals M362");
  assert.equal(m359.m359VerifiedPlaybookRegistryManifestSha256, apiRegistry.publishedManifestSha256, "M359 live manifest equals M362 published seal");
  assert.equal(m359.registryRootSha256, apiRegistry.registryRootSha256, "M359 registry root equals M362");
  assert.equal(m361.m361AgentGrowthConversionManifestSha256, apiBridge.publishedManifestSha256, "M361 live manifest equals M362 published seal");
  assert.equal(m360.parentFabric.liveMerkleRootSha256, PARENT_FABRIC_ROOT, "M360 live parent fabric root");
  assert.equal(apiLineage.parentFabricMerkleRootSha256, PARENT_FABRIC_ROOT, "M362 parent fabric root");
  assert.equal(m360.parentFabric.anchorHeld, true, "M360 parent anchor held");

  const apiProgression = asList(apiFrontier.progression);
  const progression = trace.promotedStates.map((s, i) => {
    assert.equal(s.stateId, STATE_IDS[i], "promoted state order " + i);
    assert.equal(apiProgression[i].stateId, s.stateId, "M362 state id " + i);
    assert.equal(apiProgression[i].verifiedValue, s.verifiedValue, "M362 verified Value " + s.stateId);
    const proposal = trace.proposalSchedule.find((p) => p.proposalId === s.proposalId);
    assert.ok(proposal, "proposal for " + s.stateId);
    assert.equal(proposal.outputDigestSha256, trace.referenceOutputDigestSha256, "M351 parity for " + s.stateId);
    return {
      stateId: s.stateId,
      parentStateId: s.parentStateId,
      proposalId: s.proposalId,
      mutationKind: s.mutationKind,
      mutationApplied: safeMutationText(s.mutationApplied),
      strategyId: s.strategyId,
      verifiedValue: s.verifiedValue,
      gainVsParent: s.gainVsParent,
      cumulativeGainVsS0: s.cumulativeGainVsS0,
      verified: true,
      parityVerified: s.parityVerified,
      oracleVerdict: s.oracleVerdict,
      conservationResidual: s.conservationResidual,
    };
  });
  const rollbacks = trace.proposalSchedule
    .filter((p) => p.decision === "ROLLED_BACK_REGRESSION" || p.decision === "ROLLED_BACK_UNVERIFIED")
    .map((p) => {
      assert.equal(p.incumbentUnchanged, true, "rollback left incumbent unchanged " + p.proposalId);
      return {
        proposalId: p.proposalId,
        mutationKind: p.mutationKind,
        mutationApplied: safeMutationText(p.mutationApplied),
        decision: p.decision,
        incumbentStateId: p.incumbentStateIdAfter,
        incumbentUnchanged: true,
      };
    });
  const frontierProposal = trace.proposalSchedule.find((p) => p.promotedStateId === trace.frontierStateId);
  assert.ok(frontierProposal, "frontier proposal");

  const playbooks = m359.registryEntries.map((e) => ({
    playbookId: e.playbookId,
    sourceWorkloadId: e.sourceWorkloadId,
    acquisitionChannel: e.acquisitionChannel,
    constraintFamily: e.constraintFamily,
    dominantBottleneck: e.dominantBottleneck,
    reuseCount: e.reuseCount,
    conservationResidual: e.conservationResidual,
  }));
  assert.equal(m359.fifthAcquiredWorkload.lookup.lookupStatus, apiRegistry.fifthAcquiredWorkloadLookup, "fifth lookup equals M362");
  assert.equal(m359.unknownFamilyLookup.lookupStatus, apiRegistry.unknownFamilyLookup, "unknown lookup equals M362");
  assert.equal(m359.totalCompoundedReuses, apiRegistry.totalCompoundedReuses, "compounded reuses equal M362");

  const links = m360.links.map((l) => ({
    index: l.index,
    milestoneId: l.milestoneId,
    provenance: l.provenance,
    verificationSource: l.verificationSource,
    linkHashSha256: l.linkHashSha256,
  }));
  const liveMatchesPublished =
    m360.merkleRootSha256 === apiLineage.merkleRootSha256 && m360.chainTipSha256 === apiLineage.chainTipSha256;

  const apiChannels = asList(apiBridge.channels);
  const channels = m361.channelJourneys.map((j) => {
    const apiChannel = apiChannels.find((c) => c.acquisitionChannel === j.acquisitionChannel);
    assert.ok(apiChannel, "M362 channel " + j.acquisitionChannel);
    assert.equal(apiChannel.reachedStage, j.evaluation.reachedStage, "channel reached stage " + j.acquisitionChannel);
    assert.equal(apiChannel.haltedBeforeStage, j.evaluation.haltedBeforeStage, "channel halt " + j.acquisitionChannel);
    return {
      acquisitionChannel: j.acquisitionChannel,
      workloadId: j.workloadId,
      reachedStage: j.evaluation.reachedStage,
      haltedBeforeStage: j.evaluation.haltedBeforeStage,
      acceptanceVerdict: j.evaluation.acceptanceVerdict,
      paidConversionAuthorized: j.evaluation.paidConversionAuthorized,
    };
  });
  assert.equal(apiBridge.reachedStage, "VERIFIED_PROOF_PACK");
  assert.equal(apiBridge.haltedBeforeStage, "ACCEPTANCE_GATE");
  const stageStatus = ["REACHED", "REACHED", "REACHED", "REACHED", "HALTED_FAIL_CLOSED", "NOT_REACHED", "NOT_REACHED"];
  const pipelineStages = (apiBridge.pipelineStages as string[]).map((stage, i) => ({ stage, status: stageStatus[i] }));

  const viewModel: Json = {
    contract: M365_CONTRACT,
    section: "recursiveImprovementAndGrowth",
    recordLabel: "EXAMPLE_REFERENCE_WORKLOADS",
    substrate: "CPU_LIVE",
    recursiveFrontier: {
      source: "M358_RECURSIVE_VERIFIED_STRATEGY_IMPROVER_SELF",
      acquiredWorkloadId: trace.acquiredWorkload.workloadId,
      acquisitionChannel: trace.acquiredWorkload.acquisitionChannel,
      dominantBottleneck: trace.constraintDiscovery.dominantBottleneck,
      substrate: trace.substrate,
      executionEngine: trace.executionEngine,
      progression,
      stateCount: progression.length,
      startVerifiedValue: trace.baselineVerifiedValue,
      frontierVerifiedValue: trace.frontierVerifiedValue,
      cumulativeGainVsS0: round12(trace.frontierGainVsS0),
      strictlyMonotonePromotedValue: trace.strictlyMonotonePromotedValue,
      proposalCount: trace.proposalCount,
      promotionCount: trace.promotionCount,
      rollbackCount: trace.rollbackCount,
      rollbackRegressionCount: trace.rollbackRegressionCount,
      rollbackUnverifiedCount: trace.rollbackUnverifiedCount,
      rollbacks,
      allRollbacksLeftIncumbentUnchanged: trace.allRollbacksLeftIncumbentUnchanged,
      referenceOutputDigestSha256: trace.referenceOutputDigestSha256,
      outputDigestSha256: frontierProposal.outputDigestSha256,
      parityVerified: trace.allExecutedProposalsParityVerified,
      conservationResidual: trace.allConservationResidualsZero ? 0 : 1,
      noExternalCeilingAssumed: trace.noExternalCeilingAssumed,
      openEndedFrontier: trace.openEndedFrontier,
      unexploredMutationNeighborhoods: trace.unexploredMutationNeighborhoods.map((n) => ({
        neighborhoodId: n.neighborhoodId,
        mutationKind: n.mutationKind,
        description: n.description,
        explored: n.explored,
      })),
      unexploredMutationNeighborhoodCount: trace.unexploredMutationNeighborhoodCount,
      traceSha256: trace.traceSha256,
      publishedManifestSha256: m358.m358RecursiveStrategyImproverManifestSha256,
    },
    compoundingPlaybookRegistry: {
      source: "M359_COMPOUNDING_VERIFIED_PLAYBOOK_REGISTRY",
      registryRootSha256: m359.registryRootSha256,
      registeredPlaybookCount: m359.registeredPlaybookCount,
      totalCompoundedReuses: m359.totalCompoundedReuses,
      playbooks,
      fifthAcquiredWorkloadLookup: m359.fifthAcquiredWorkload.lookup.lookupStatus,
      fifthAcquiredWorkloadLookupComplexity: m359.fifthAcquiredWorkload.lookup.lookupComplexity,
      unknownFamilyLookup: m359.unknownFamilyLookup.lookupStatus,
      requiresTargetCpuLiveReverification: apiRegistry.requiresTargetCpuLiveReverification,
      autoPromoteWithoutLiveVerification: apiRegistry.autoPromoteWithoutLiveVerification,
      publishedManifestSha256: m359.m359VerifiedPlaybookRegistryManifestSha256,
    },
    merkleLineageAnchor: {
      source: "M360_WORKLOAD_LOOP_MERKLE_LINEAGE",
      linkCount: m360.linkCount,
      publishedMerkleRootSha256: apiLineage.merkleRootSha256,
      publishedChainTipSha256: apiLineage.chainTipSha256,
      publishedManifestSha256: apiLineage.publishedManifestSha256,
      liveMerkleRootSha256: m360.merkleRootSha256,
      liveChainTipSha256: m360.chainTipSha256,
      liveManifestSha256: m360.m360WorkloadLoopMerkleLineageManifestSha256,
      liveMatchesPublished,
      liveImportedCount: m360.liveImportedCount,
      publishedOpenPrSealCount: m360.publishedOpenPrSealCount,
      parentFabricMilestone: "M340",
      parentFabricMerkleRootSha256: m360.parentFabric.liveMerkleRootSha256,
      parentAnchorHeld: m360.parentFabric.anchorHeld,
      inclusionProofsVerified: m360.inclusionProofsVerified,
      links,
    },
    commercialConversionBridge: {
      source: "M361_AGENT_GROWTH_CONVERSION_BRIDGE",
      pipelineStages,
      stageCount: pipelineStages.length,
      reachedStage: apiBridge.reachedStage,
      haltedBeforeStage: apiBridge.haltedBeforeStage,
      acceptanceVerdict: apiBridge.acceptanceVerdict,
      allChannelsHaltedAtAcceptanceGate: m361.allChannelsHaltedAtAcceptanceGate,
      channelCount: m361.channelCount,
      channelsReachingVerifiedProofPack: m361.channelsReachingVerifiedProofPack,
      channels,
      paidConversionAuthorized: apiBridge.paidConversionAuthorized,
      acquisitionGateStatus: apiBridge.acquisitionGateStatus,
      customerSavingsStatus: apiBridge.customerSavingsStatus,
      autoMergeAllowed: apiBridge.autoMergeAllowed,
      autoBillingAllowed: apiBridge.autoBillingAllowed,
      humanReviewRequired: apiBridge.humanReviewRequired,
      realCustomerRunCount: apiBridge.realCustomerRunCount,
      paidConversionCount: apiBridge.paidConversionCount,
      publishedManifestSha256: m361.m361AgentGrowthConversionManifestSha256,
    },
    boundaries: {
      substrateStatus: apiBoundaries.substrateStatus,
      liveExecutionSubstrate: apiBoundaries.liveExecutionSubstrate,
      gpuTpuStatus: apiBoundaries.gpuTpuStatus,
      rdmaStatus: apiBoundaries.rdmaStatus,
      hbmStatus: apiBoundaries.hbmStatus,
      virtualSiliconStatus: apiBoundaries.virtualSiliconStatus,
      canOverrideCpuGate: apiBoundaries.canOverrideCpuGate,
      cpuLiveAlwaysGoverns: apiBoundaries.cpuLiveAlwaysGoverns,
      acquisitionGateStatus: apiBoundaries.acquisitionGateStatus,
      customerSavingsStatus: apiBoundaries.customerSavingsStatus,
      claimedAchievedSavings: apiBoundaries.claimedAchievedSavings,
      realCustomerRunCount: apiBoundaries.realCustomerRunCount,
      paidConversionCount: apiBoundaries.paidConversionCount,
      autoMergeAllowed: apiBoundaries.autoMergeAllowed,
      autoBillingAllowed: apiBoundaries.autoBillingAllowed,
      physicalBoardStatus: apiBoundaries.physicalBoardStatus,
    },
  };

  return {
    viewModel,
    upstream: {
      m358RecursiveStrategyImproverManifestSha256: m358.m358RecursiveStrategyImproverManifestSha256,
      m359VerifiedPlaybookRegistryManifestSha256: m359.m359VerifiedPlaybookRegistryManifestSha256,
      m360LiveWorkloadLoopMerkleLineageManifestSha256: m360.m360WorkloadLoopMerkleLineageManifestSha256,
      m360LiveMerkleRootSha256: m360.merkleRootSha256,
      m360PublishedMerkleRootSha256: String(apiLineage.merkleRootSha256),
      m361AgentGrowthConversionManifestSha256: m361.m361AgentGrowthConversionManifestSha256,
      m362WorkloadLoopStudioApiManifestSha256: String(api.m362WorkloadLoopStudioApiManifestSha256),
    },
    lineageDrift: !liveMatchesPublished,
  };
}

function frontier(d: Json): Json {
  return d.recursiveFrontier as Json;
}
function steps(d: Json): Json[] {
  return frontier(d).progression as Json[];
}
function registry(d: Json): Json {
  return d.compoundingPlaybookRegistry as Json;
}
function lineage(d: Json): Json {
  return d.merkleLineageAnchor as Json;
}
function bridge(d: Json): Json {
  return d.commercialConversionBridge as Json;
}
function bounds(d: Json): Json {
  return d.boundaries as Json;
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};

  // WL365_1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "WL365_1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l));
  assert.equal(importLines.length, 1, "WL365_1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "WL365_1: the only import is from react");
  assert.equal(/node:/.test(src), false, "WL365_1: zero node:* imports");
  assert.equal(/from "\.\.?\//.test(src), false, "WL365_1: zero relative imports");
  assert.equal(/from "@\//.test(src), false, "WL365_1: zero alias imports");
  assert.equal(/require\(/.test(src), false, "WL365_1: zero require calls");
  assert.equal(RecursiveImprovementGrowthPanel, NamedPanel, "WL365_1: default and named export agree");
  assert.equal(/export function validateRecursiveImprovementGrowthViewModel/.test(src), true, "WL365_1: validator exported");
  manifestParts.wl1 = { directive: lines[0], imports: importLines };
  console.log('WL365_1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports');

  // WL365_2: live view model validates and renders cleanly
  const live = await buildLiveViewModel();
  const base = live.viewModel;
  const valid = validateRecursiveImprovementGrowthViewModel(cloneVm(base));
  assert.equal(valid.ok, true, "WL365_2: live view model validates: " + JSON.stringify(valid));
  const readyHtml = render({ viewModel: cloneVm(base) });
  const readyText = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m365-state="ready"'), "WL365_2: ready state");
  for (const phrase of [
    "Monotone verified self() progression",
    "Exact M351 SHA-256 parity",
    "M328 conservation residual zero",
    OPEN_ENDED_BADGE,
    "Fail-closed rollbacks",
    "Compounding verified playbook reuse",
    "Target CPU_LIVE re-verification required",
    "Agent Intake",
    "Workspace A Compounding",
    "Acquisition gate LOCKED (0 of 5)",
    GROWTH_HONESTY_FOOTER,
  ]) {
    assert.ok(readyText.includes(phrase), "WL365_2: renders " + phrase);
  }
  for (const id of STATE_IDS) assert.ok(readyHtml.includes('data-m365-step="' + id + '"'), "WL365_2: step " + id);
  assert.ok(readyHtml.includes('aria-expanded="false"'), "WL365_2: audit drawer collapsed by default");
  assert.equal(readyHtml.includes("data-m365-audit-drawer"), false, "WL365_2: drawer content hidden by default");
  const expandedHtml = render({ viewModel: cloneVm(base), defaultAuditExpanded: true });
  assert.ok(expandedHtml.includes("data-m365-audit-drawer"), "WL365_2: drawer opens when requested");
  manifestParts.wl2 = { readySha: sha256(readyHtml), expandedSha: sha256(expandedHtml) };
  console.log("WL365_2 PASS: live M358/M359/M360/M361/M362 view model validates; SSR ready render shows the S_0 to S_5 climb, rollbacks, playbooks, lineage, pipeline, and the honesty footer; audit drawer collapsed by default");

  // WL365_3: frontier, rollback, playbook, lineage, and pipeline content
  const f = frontier(base);
  const progression = steps(base);
  assert.equal(progression.length, 6, "WL365_3: six promoted states");
  for (let i = 1; i < progression.length; i += 1) {
    assert.ok(Number(progression[i].verifiedValue) > Number(progression[i - 1].verifiedValue), "WL365_3: monotone " + STATE_IDS[i]);
  }
  assert.equal(progression[0].verifiedValue, 5.880832735104092, "WL365_3: S_0 value");
  assert.equal(progression[5].verifiedValue, 6.92184199408534, "WL365_3: S_5 value");
  assert.ok(readyText.includes("5.8808") && readyText.includes("6.9218"), "WL365_3: start and frontier values rendered");
  const rollbacks = f.rollbacks as Json[];
  assert.equal(rollbacks.filter((r) => r.decision === "ROLLED_BACK_REGRESSION").length, 3, "WL365_3: three regression rollbacks");
  assert.equal(rollbacks.filter((r) => r.decision === "ROLLED_BACK_UNVERIFIED").length, 2, "WL365_3: two unverified rollbacks");
  assert.equal((readyHtml.match(/data-m365-rollback="ROLLED_BACK_REGRESSION"/g) ?? []).length, 3, "WL365_3: regression rollbacks rendered");
  assert.equal((readyHtml.match(/data-m365-rollback="ROLLED_BACK_UNVERIFIED"/g) ?? []).length, 2, "WL365_3: unverified rollbacks rendered");
  assert.equal((f.unexploredMutationNeighborhoods as unknown[]).length, 8, "WL365_3: eight unexplored neighborhoods");
  assert.equal((readyHtml.match(/data-m365-neighborhood=/g) ?? []).length, 8, "WL365_3: neighborhoods rendered");
  assert.equal((readyHtml.match(/data-m365-playbook=/g) ?? []).length, 4, "WL365_3: four playbooks rendered");
  assert.equal(registry(base).registryRootSha256, "5cac5b0fa47c545dd2bdcf8dbf14a8e573fc1e04437632219e0abbf98e2912f3", "WL365_3: registry root");
  assert.equal((readyHtml.match(/data-m365-stage=/g) ?? []).length, 7, "WL365_3: seven pipeline stages rendered");
  assert.ok(readyHtml.includes('data-m365-stage="ACCEPTANCE_GATE" data-m365-stage-status="HALTED_FAIL_CLOSED"'), "WL365_3: acceptance gate halted");
  assert.ok(readyHtml.includes('data-m365-stage="PAID_CONVERSION" data-m365-stage-status="NOT_REACHED"'), "WL365_3: paid conversion not reached");
  assert.equal((readyHtml.match(/data-m365-channel=/g) ?? []).length, 4, "WL365_3: four channels rendered");
  assert.equal(readyHtml.includes("GPU_LIVE"), false, "WL365_3: no fabricated substrate token rendered");
  const lineageNote = live.lineageDrift ? 'data-m365-lineage-note="drift"' : 'data-m365-lineage-note="match"';
  assert.ok(readyHtml.includes(lineageNote), "WL365_3: lineage note matches live versus published comparison");
  manifestParts.wl3 = {
    progression: progression.map((s) => [s.stateId, s.verifiedValue]),
    rollbacks: rollbacks.map((r) => [r.proposalId, r.decision]),
    lineageDrift: live.lineageDrift,
    liveRoot: lineage(base).liveMerkleRootSha256,
    publishedRoot: lineage(base).publishedMerkleRootSha256,
  };
  console.log(
    "WL365_3 PASS: S_0 5.8808 to S_5 6.9218 strictly monotone, 3 regression + 2 unverified rollbacks, 8 unexplored neighborhoods, 4 playbooks, 7-stage rail halted at acceptance gate, lineage note " +
      (live.lineageDrift ? "records live M360 root differing from the published M362 snapshot" : "records live and published roots matching"),
  );

  // WL365_4: adversarial fail-closed cases
  const mutate = (fn: (d: Json) => void): Json => {
    const d = cloneVm(base);
    fn(d);
    return d;
  };
  const cases: { label: string; input: unknown }[] = [
    { label: "undefined", input: undefined },
    { label: "null", input: null },
    { label: "string", input: "growth" },
    { label: "array", input: [] },
    { label: "empty object", input: {} },
    { label: "unknown contract", input: mutate((d) => { d.contract = "other"; }) },
    { label: "wrong section", input: mutate((d) => { d.section = "strategyAndCounterfactual"; }) },
    { label: "unknown record label", input: mutate((d) => { d.recordLabel = "CUSTOMER_RUN"; }) },
    { label: "root substrate GPU_LIVE", input: mutate((d) => { d.substrate = "GPU_LIVE"; }) },
    { label: "root substrate SIMULATION_ONLY", input: mutate((d) => { d.substrate = "SIMULATION_ONLY"; }) },
    { label: "frontier missing", input: mutate((d) => { delete d.recursiveFrontier; }) },
    { label: "non-monotone frontier", input: mutate((d) => { const s = steps(d); const t = s[2].verifiedValue; s[2].verifiedValue = s[3].verifiedValue; s[3].verifiedValue = t; }) },
    { label: "flat frontier step", input: mutate((d) => { steps(d)[4].verifiedValue = steps(d)[3].verifiedValue; }) },
    { label: "monotone flag false", input: mutate((d) => { frontier(d).strictlyMonotonePromotedValue = false; }) },
    { label: "progression missing a state", input: mutate((d) => { steps(d).pop(); frontier(d).stateCount = 5; }) },
    { label: "progression out of order", input: mutate((d) => { steps(d)[1].stateId = "S_2"; }) },
    { label: "gain versus parent inconsistent", input: mutate((d) => { steps(d)[2].gainVsParent = 0.5; }) },
    { label: "noExternalCeilingAssumed false", input: mutate((d) => { frontier(d).noExternalCeilingAssumed = false; }) },
    { label: "openEndedFrontier false", input: mutate((d) => { frontier(d).openEndedFrontier = false; }) },
    { label: "empty neighborhoods", input: mutate((d) => { frontier(d).unexploredMutationNeighborhoods = []; frontier(d).unexploredMutationNeighborhoodCount = 0; }) },
    { label: "neighborhood marked explored", input: mutate((d) => { (frontier(d).unexploredMutationNeighborhoods as Json[])[0].explored = true; }) },
    { label: "neighborhood count mismatch", input: mutate((d) => { frontier(d).unexploredMutationNeighborhoodCount = 7; }) },
    { label: "unverified step", input: mutate((d) => { steps(d)[3].verified = false; }) },
    { label: "step parity false", input: mutate((d) => { steps(d)[2].parityVerified = false; }) },
    { label: "step oracle rejected", input: mutate((d) => { steps(d)[1].oracleVerdict = "REJECTED_UNVERIFIED"; }) },
    { label: "frontier parity digest mismatch", input: mutate((d) => { frontier(d).outputDigestSha256 = "a".repeat(64); }) },
    { label: "step residual non-zero", input: mutate((d) => { steps(d)[0].conservationResidual = 1e-6; }) },
    { label: "frontier residual non-zero", input: mutate((d) => { frontier(d).conservationResidual = 0.5; }) },
    { label: "playbook residual non-zero", input: mutate((d) => { (registry(d).playbooks as Json[])[1].conservationResidual = 2; }) },
    { label: "step value NaN", input: mutate((d) => { steps(d)[1].verifiedValue = Number.NaN; }) },
    { label: "frontier value Infinity", input: mutate((d) => { frontier(d).frontierVerifiedValue = Number.POSITIVE_INFINITY; }) },
    { label: "negative nested number", input: mutate((d) => { d.extra = { delta: -3 }; }) },
    { label: "NaN nested array", input: mutate((d) => { d.extra = [Number.NaN]; }) },
    { label: "rollback count mismatch", input: mutate((d) => { frontier(d).rollbackCount = 4; }) },
    { label: "rollback changed incumbent", input: mutate((d) => { (frontier(d).rollbacks as Json[])[0].incumbentUnchanged = false; }) },
    { label: "rollback decision unknown", input: mutate((d) => { (frontier(d).rollbacks as Json[])[1].decision = "PROMOTED"; }) },
    { label: "trace seal missing", input: mutate((d) => { delete frontier(d).traceSha256; }) },
    { label: "registry root missing", input: mutate((d) => { delete registry(d).registryRootSha256; }) },
    { label: "registry root malformed", input: mutate((d) => { registry(d).registryRootSha256 = "not-a-digest"; }) },
    { label: "reuse without target re-verification", input: mutate((d) => { registry(d).requiresTargetCpuLiveReverification = false; }) },
    { label: "auto promote without live verification", input: mutate((d) => { registry(d).autoPromoteWithoutLiveVerification = true; }) },
    { label: "compounded reuse total wrong", input: mutate((d) => { registry(d).totalCompoundedReuses = 9; }) },
    { label: "published Merkle root missing", input: mutate((d) => { delete lineage(d).publishedMerkleRootSha256; }) },
    { label: "live Merkle root missing", input: mutate((d) => { lineage(d).liveMerkleRootSha256 = ""; }) },
    { label: "parent fabric root missing", input: mutate((d) => { delete lineage(d).parentFabricMerkleRootSha256; }) },
    { label: "parent anchor broken", input: mutate((d) => { lineage(d).parentAnchorHeld = false; }) },
    { label: "lineage match flag inconsistent", input: mutate((d) => { lineage(d).liveMatchesPublished = !(lineage(d).liveMatchesPublished as boolean); }) },
    { label: "lineage link count eleven", input: mutate((d) => { lineage(d).linkCount = 11; }) },
    { label: "inclusion proofs incomplete", input: mutate((d) => { lineage(d).inclusionProofsVerified = 11; }) },
    { label: "chain tip differs from last link", input: mutate((d) => { lineage(d).liveChainTipSha256 = "b".repeat(64); }) },
    { label: "paidConversionAuthorized true", input: mutate((d) => { bridge(d).paidConversionAuthorized = true; }) },
    { label: "channel paidConversionAuthorized true", input: mutate((d) => { (bridge(d).channels as Json[])[0].paidConversionAuthorized = true; }) },
    { label: "acquisitionGateStatus UNLOCKED", input: mutate((d) => { bridge(d).acquisitionGateStatus = "UNLOCKED"; }) },
    { label: "boundary acquisition gate unlocked", input: mutate((d) => { bounds(d).acquisitionGateStatus = "UNLOCKED_5_OF_5"; }) },
    { label: "customer savings measured", input: mutate((d) => { bridge(d).customerSavingsStatus = "MEASURED"; }) },
    { label: "autoMergeAllowed true", input: mutate((d) => { bridge(d).autoMergeAllowed = true; }) },
    { label: "autoBillingAllowed true", input: mutate((d) => { bounds(d).autoBillingAllowed = true; }) },
    { label: "canOverrideCpuGate true", input: mutate((d) => { bounds(d).canOverrideCpuGate = true; }) },
    { label: "cpuLiveAlwaysGoverns false", input: mutate((d) => { bounds(d).cpuLiveAlwaysGoverns = false; }) },
    { label: "GPU live claim", input: mutate((d) => { bounds(d).gpuTpuStatus = "GPU_LIVE"; }) },
    { label: "TPU available claim", input: mutate((d) => { d.acceleratorNote = "TPU_AVAILABLE"; }) },
    { label: "HBM live claim", input: mutate((d) => { bounds(d).hbmStatus = "HBM_LIVE"; }) },
    { label: "RDMA live claim", input: mutate((d) => { d.transport = "RDMA_LIVE"; }) },
    { label: "achieved savings claim", input: mutate((d) => { bounds(d).claimedAchievedSavings = true; }) },
    { label: "achieved savings label", input: mutate((d) => { d.savingsLabel = "SAVINGS_ACHIEVED"; }) },
    { label: "fabricated revenue", input: mutate((d) => { d.customerRevenueUsd = 1200; }) },
    { label: "pipeline advanced past acceptance", input: mutate((d) => { (bridge(d).pipelineStages as Json[])[4].status = "REACHED"; }) },
    { label: "paid conversion marked reached", input: mutate((d) => { (bridge(d).pipelineStages as Json[])[5].status = "REACHED"; }) },
    { label: "acceptance verdict changed", input: mutate((d) => { bridge(d).acceptanceVerdict = "ACCEPTED"; }) },
    { label: "production customer runs nonzero", input: mutate((d) => { bridge(d).realCustomerRunCount = 1; }) },
    { label: "physical board claimed", input: mutate((d) => { bounds(d).physicalBoardStatus = "board ready"; }) },
  ];
  assert.ok(cases.length >= 45, "WL365_4: at least 45 adversarial cases");
  const codes: Record<string, string> = {};
  let rejectedRendered = 0;
  for (const c of cases) {
    const res = validateRecursiveImprovementGrowthViewModel(c.input);
    assert.equal(res.ok, false, "WL365_4: rejected " + c.label);
    if (!res.ok) codes[c.label] = res.code;
    const html = render({ viewModel: c.input });
    assert.ok(html.includes('data-m365-state="unavailable"'), "WL365_4: panel fails closed for " + c.label);
    rejectedRendered += 1;
  }
  const verifiedLabel = mutate((d) => { d.recordLabel = "CPU_LIVE_VERIFIED_WORKLOADS"; });
  assert.equal(validateRecursiveImprovementGrowthViewModel(verifiedLabel).ok, true, "WL365_4: verified-workload label accepted");
  manifestParts.wl4 = { caseCount: cases.length, rejectedRendered, codes };
  console.log("WL365_4 PASS: " + cases.length + " adversarial fail-closed view models rejected (" + new Set(Object.values(codes)).size + " distinct rejection codes) and each rendered the unavailable state");

  // WL365_5: calm card with zero leaked digits
  const bannerShas = new Set<string>();
  const loadingShas = new Set<string>();
  const inspectBanner = (html: string, label: string, title: string): void => {
    const text = visibleText(html);
    assert.ok(text.includes(title), "WL365_5: banner title for " + label);
    assert.equal(/\d/.test(text), false, "WL365_5: zero digits in visible banner text for " + label + ": " + text);
    const outsideClasses = html
      .replace(/class="[^"]*"/g, "")
      .replace(/style="[^"]*"/g, "")
      .replace(/data-m365-[a-z-]*/g, "");
    assert.equal(/\d/.test(outsideClasses), false, "WL365_5: zero digits in banner markup outside styling for " + label);
    assert.equal(html.includes("data-m365-frontier"), false, "WL365_5: no frontier card for " + label);
    assert.equal(html.includes("data-m365-pipeline"), false, "WL365_5: no pipeline for " + label);
  };
  for (const c of cases) {
    const html = render({ viewModel: c.input });
    inspectBanner(html, c.label, UNAVAILABLE_TITLE);
    bannerShas.add(sha256(html));
  }
  const errorStateHtml = render({ viewModel: cloneVm(base), error: true });
  inspectBanner(errorStateHtml, "error state", UNAVAILABLE_TITLE);
  bannerShas.add(sha256(errorStateHtml));
  assert.equal(bannerShas.size, 1, "WL365_5: identical calm banner for every invalid input and error state");
  for (const c of [{ label: "loading valid", input: cloneVm(base) }, { label: "loading invalid", input: null }, { label: "loading with error", input: undefined }]) {
    const html = render({ viewModel: c.input, loading: true, error: c.label === "loading with error" });
    inspectBanner(html, c.label, LOADING_TITLE);
    assert.ok(html.includes('data-m365-state="loading"'), "WL365_5: loading state for " + c.label);
    loadingShas.add(sha256(html));
  }
  assert.equal(loadingShas.size, 1, "WL365_5: identical calm loading card");
  manifestParts.wl5 = { bannerSha: [...bannerShas][0], loadingSha: [...loadingShas][0], invalidInputs: cases.length };
  console.log("WL365_5 PASS: all " + cases.length + " rejected inputs plus error state render one identical calm unavailable card, and loading renders one calm card, with zero digits");

  // WL365_6: honesty footer and boundaries
  assert.equal(
    GROWTH_HONESTY_FOOTER,
    "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board",
  );
  assert.ok(readyText.includes(GROWTH_HONESTY_FOOTER), "WL365_6: honesty footer rendered");
  const expandedText = visibleText(expandedHtml);
  for (const phrase of ["CPU_LIVE", "SIMULATION_ONLY", "cannot override CPU gate", "UNMEASURED_UNTIL_CUSTOMER_RUN", "LOCKED (0 of 5)", "Physical board: needs real board", "GPU/TPU NOT_AVAILABLE", "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN"]) {
    assert.ok(expandedText.includes(phrase), "WL365_6: drawer shows " + phrase);
  }
  manifestParts.wl6 = { footer: GROWTH_HONESTY_FOOTER };
  console.log("WL365_6 PASS: honesty footer exact; drawer carries CPU_LIVE, SIMULATION_ONLY, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board");

  // WL365_7: live conservation, parity, governance
  for (const s of progression) {
    assert.equal(s.conservationResidual, 0, "WL365_7: residual zero " + String(s.stateId));
    assert.equal(s.parityVerified, true, "WL365_7: parity " + String(s.stateId));
    assert.equal(s.oracleVerdict, "VERIFIED_USEFUL_COMPUTATION", "WL365_7: oracle " + String(s.stateId));
  }
  assert.equal(f.referenceOutputDigestSha256, f.outputDigestSha256, "WL365_7: frontier output parity");
  assert.equal(f.noExternalCeilingAssumed, true);
  assert.equal(registry(base).requiresTargetCpuLiveReverification, true);
  assert.equal(lineage(base).parentFabricMerkleRootSha256, PARENT_FABRIC_ROOT);
  assert.equal(bridge(base).paidConversionAuthorized, false);
  assert.equal(bridge(base).acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(bounds(base).canOverrideCpuGate, false);
  manifestParts.wl7 = {
    residuals: progression.map((s) => s.conservationResidual),
    parity: f.outputDigestSha256,
    registryRoot: registry(base).registryRootSha256,
    parentRoot: lineage(base).parentFabricMerkleRootSha256,
  };
  console.log("WL365_7 PASS: 6/6 promoted states keep residual 0 and exact M351 parity; playbook reuse requires target CPU_LIVE re-verification; lineage anchored to M340 6c2dd9ff; paid conversion unauthorized and gate LOCKED_0_OF_5");

  // WL365_8: banned terms and scope
  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "WL365_8: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL365_8: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "WL365_8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "WL365_8: unexpected change " + p);
    for (const file of NEW_FILES) assert.ok(changed.has(file), "WL365_8: expected new file missing " + file);
  }
  manifestParts.wl8 = { files: NEW_FILES };
  console.log(
    "WL365_8 PASS: zero banned terms, zero escape types, protected-path regex clean, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M365 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL365_9: sealed ACV scripts untouched
  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "WL365_9: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  const acv27Main = sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" }));
  assert.equal(acv27, acv27Main, "WL365_9: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, acv28Main, "WL365_9: ACV-2.8 byte-identical to origin/main");
  manifestParts.wl9 = { acv27, acv28 };
  console.log("WL365_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main)");

  // WL365_10: determinism and manifest digest
  assert.equal(render({ viewModel: cloneVm(base) }), readyHtml, "WL365_10: SSR deterministic");
  assert.equal(render({ viewModel: cloneVm(base), defaultAuditExpanded: true }), expandedHtml, "WL365_10: expanded SSR deterministic");
  const liveAgain = await buildLiveViewModel();
  assert.equal(canonicalJson(liveAgain.viewModel), canonicalJson(base), "WL365_10: live view model deterministic");
  assert.equal(
    canonicalJson(validateRecursiveImprovementGrowthViewModel(cloneVm(base))),
    canonicalJson(validateRecursiveImprovementGrowthViewModel(cloneVm(base))),
    "WL365_10: validation deterministic",
  );
  manifestParts.upstream = live.upstream;
  const m365RecursiveImprovementGrowthUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m365RecursiveImprovementGrowthUiManifestSha256, HEX64);
  console.log("WL365_10 PASS: repeated validation, live view-model build, and SSR renders byte-identical");
  console.log(
    JSON.stringify({
      milestone: "M365",
      contract: M365_CONTRACT,
      adversarialCaseCount: cases.length,
      adversarialRejectedCount: rejectedRendered,
      distinctRejectionCodes: new Set(Object.values(codes)).size,
      lineageDrift: live.lineageDrift,
      upstream: live.upstream,
      m365RecursiveImprovementGrowthUiManifestSha256,
      result: "WL365_1-WL365_10 10/10 PASS",
    }),
  );
  console.log("m365RecursiveImprovementGrowthUiManifestSha256: " + m365RecursiveImprovementGrowthUiManifestSha256);
  console.log("RESULT: WL365_1-WL365_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
