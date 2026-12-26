/**
 * M364 verification suite (WL364_1-WL364_10): Strategy Selection & Counterfactual Evidence Panel.
 * PR 17 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout
 * (Pass 4: Premium /workbench UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import StrategySelectionPanel, {
  COUNTERFACTUAL_BADGE,
  LOADING_TITLE,
  M364_CONTRACT,
  STRATEGY_HONESTY_FOOTER,
  StrategySelectionPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  strategyIdentity,
  validateStrategySelectionViewModel,
  type StrategySelectionPanelProps,
} from "../src/components/agent-workload-loop/StrategySelectionPanel";
import { buildM353StrategySpaceManifest } from "../src/lib/agent-workload-loop/m353-strategy-space-synthesizer";
import { buildM354VsStrategyRankerManifest } from "../src/lib/agent-workload-loop/m354-vs-strategy-ranker";
import { runM355CpuLiveStrategyRunner } from "../src/lib/agent-workload-loop/m355-cpu-live-strategy-runner";
import { buildM356StrategyMemoryTransferManifest } from "../src/lib/agent-workload-loop/m356-strategy-memory-transfer";
import { buildM357StrategyFalsificationManifest } from "../src/lib/agent-workload-loop/m357-strategy-falsification-audit";
import {
  buildAgentWorkloadLoopStudioResponse,
  parseAgentWorkloadLoopQuery,
} from "../src/lib/agent-workload-loop/m362-workload-loop-studio-api";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/agent-workload-loop/StrategySelectionPanel.tsx";
const CHECK = "scripts/check-m364-strategy-selection-panel.ts";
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
const TIERS = ["CELL", "CLUSTER", "GLOBAL"] as const;

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: StrategySelectionPanelProps): string {
  return renderToStaticMarkup(createElement(StrategySelectionPanel, props));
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

type Json = Record<string, unknown>;

function asJson(value: unknown): Json {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value), "expected object");
  return value as Json;
}

function asList(value: unknown): Json[] {
  assert.ok(Array.isArray(value), "expected array");
  return value as Json[];
}

interface LiveSources {
  readonly viewModel: Json;
  readonly upstream: Record<string, string>;
  readonly profileIds: readonly string[];
  readonly apiWinnerIds: readonly string[];
  readonly inversionProfiles: readonly string[];
}

async function buildLiveViewModel(): Promise<LiveSources> {
  const m353 = buildM353StrategySpaceManifest();
  const m354 = buildM354VsStrategyRankerManifest();
  const m355 = await runM355CpuLiveStrategyRunner();
  const m356 = await buildM356StrategyMemoryTransferManifest();
  const m357 = await buildM357StrategyFalsificationManifest();
  const parsed = parseAgentWorkloadLoopQuery(new URLSearchParams());
  assert.equal(parsed.ok, true, "M362 default query parses");
  if (!parsed.ok) throw new Error("M362 query rejected");
  const api = await buildAgentWorkloadLoopStudioResponse(parsed.query);
  const section = asJson(api.strategyAndCounterfactual);
  assert.equal(section.panel, "STRATEGY_SELECTION_AND_COUNTERFACTUAL_EVIDENCE");

  const apiWinners = asList(section.verifiedCpuLiveWinners);
  const apiRankings = asList(section.virtualSiliconCounterfactualRankings);
  const apiSpaces = asList(section.synthesizedStrategyCounts);
  const apiAudit = asJson(section.falsificationRegretAudit);
  const apiAuditProfiles = asList(apiAudit.profiles);
  const apiTransfer = asJson(section.transferMemory);
  const apiPriors = asList(apiTransfer.priors);
  const apiDecisions = asList(apiTransfer.decisions);
  const guardrails = asJson(apiTransfer.guardrails);
  assert.equal(guardrails.requiresTargetCpuLiveReverification, true);
  assert.equal(apiAudit.cpuLiveAlwaysGoverns, true);

  const profiles: Json[] = [];
  for (const apiWinner of apiWinners) {
    const profileId = String(apiWinner.profileId);
    const space = m353.profileSpaceRecords.find((r) => r.profileId === profileId);
    const spaceFull = m353.strategySpaces.find((r) => r.profileId === profileId);
    const ranking = m354.rankings.find((r) => r.profileId === profileId);
    const runProfile = m355.profiles.find((r) => r.profileId === profileId);
    const audit = m357.profileAudits.find((r) => r.profileId === profileId);
    const apiSpace = apiSpaces.find((r) => r.profileId === profileId);
    const apiRanking = apiRankings.find((r) => r.profileId === profileId);
    const apiAuditProfile = apiAuditProfiles.find((r) => r.profileId === profileId);
    const prior = m356.memoryIndex.priors.find((p) => p.priorProfileId === profileId);
    const apiPrior = apiPriors.find((p) => p.priorProfileId === profileId);
    assert.ok(space && spaceFull && ranking && runProfile && audit && apiSpace && apiRanking && apiAuditProfile && prior && apiPrior, "live records for " + profileId);

    assert.equal(apiWinner.verifiedValueWinnerStrategyId, runProfile.selection.winnerStrategyId, "M362 winner matches M355 " + profileId);
    assert.equal(apiWinner.verifiedValueWinnerValue, runProfile.selection.winnerVerifiedValue, "M362 winner value matches M355 " + profileId);
    assert.equal(apiRanking.rankingSha256, ranking.rankingSha256, "M362 ranking seal matches M354 " + profileId);
    assert.equal(apiSpace.strategySpaceSha256, space.strategySpaceSha256, "M362 strategy space seal matches M353 " + profileId);
    assert.equal(apiAuditProfile.kendallTau, audit.kendallTau, "M362 kendall tau matches M357 " + profileId);
    assert.equal(apiPrior.priorSha256, prior.priorSha256, "M362 prior seal matches M356 " + profileId);

    const winnerRun = runProfile.runs.find((r) => r.strategyId === runProfile.selection.winnerStrategyId);
    assert.ok(winnerRun, "winner run present " + profileId);
    const bestValue = Math.max(...runProfile.runs.filter((r) => r.verified).map((r) => r.verifiedValue));
    assert.equal(winnerRun.verifiedValue, bestValue, "winner holds the highest verified Value " + profileId);

    const scaleTops = TIERS.map((tier) => {
      let best: (typeof ranking.rankedCandidates)[number] | null = null;
      let bestValue = Number.NEGATIVE_INFINITY;
      for (const candidate of ranking.rankedCandidates) {
        const evaluation = candidate.scaleEvaluations.find((e) => e.scaleTier === tier);
        assert.ok(evaluation, "scale evaluation " + tier);
        if (evaluation.simulatedSystemValue > bestValue || (evaluation.simulatedSystemValue === bestValue && best !== null && candidate.strategyId < best.strategyId)) {
          best = candidate;
          bestValue = evaluation.simulatedSystemValue;
        }
      }
      assert.ok(best, "scale top " + tier);
      return {
        scaleTier: tier,
        strategyId: best.strategyId,
        simulatedSystemValue: bestValue,
        workerCount: best.workerCount,
        poolMode: best.poolMode,
        chunkTileElements: best.chunkTileElements,
        barrierCadence: best.barrierCadence,
        executionMode: "SIMULATION_ONLY",
        evidenceOnly: true,
        canOverrideCpuGate: false,
        finalWinnerAuthorized: false,
      };
    });

    const decision = m356.decisions.find((d) => d.nearestPriorProfileId === profileId);
    const apiDecision = apiDecisions.find((d) => d.nearestPriorProfileId === profileId);
    if (decision) {
      assert.ok(apiDecision, "M362 transfer decision for " + profileId);
      assert.equal(apiDecision.transferVerdict, decision.transferVerdict);
      assert.equal(apiDecision.requiresTargetCpuLiveReverification, true);
    }

    profiles.push({
      profileId,
      workloadId: runProfile.intakeWorkloadId,
      acquisitionChannel: apiWinnerChannel(profileId),
      synthesizedCandidateCount: space.candidateCount,
      prunedRecordCount: space.prunedRecordCount,
      cpuLiveWinner: {
        substrate: runProfile.selection.substrate,
        selectedBy: runProfile.selection.selectedBy,
        strategyId: winnerRun.strategyId,
        verifiedValue: winnerRun.verifiedValue,
        verified: winnerRun.verified,
        parityVerified: winnerRun.parityVerified && winnerRun.referenceOutputDigestSha256 === winnerRun.outputDigestSha256,
        referenceOutputDigestSha256: winnerRun.referenceOutputDigestSha256,
        outputDigestSha256: winnerRun.outputDigestSha256,
        conservationResidual: winnerRun.conservationResidual,
        workerCount: winnerRun.workerCount,
        poolMode: winnerRun.poolMode,
        chunkTileElements: winnerRun.chunkTileElements,
        barrierCadence: winnerRun.barrierCadence,
        verifiedRunCount: runProfile.selection.verifiedRunCount,
        candidateRunCount: runProfile.selection.candidateCount,
        selectionDigestSha256: runProfile.selection.selectionDigestSha256,
      },
      counterfactual: {
        executionMode: ranking.executionMode,
        badge: apiRanking.badge,
        evidenceOnly: ranking.evidenceOnly,
        canOverrideCpuGate: ranking.canOverrideCpuGate,
        finalWinnerAuthorized: ranking.finalWinnerAuthorized,
        cpuLiveReverificationRequired: ranking.cpuLiveReverificationRequired,
        conservationResidual: ranking.conservationResidual,
        rankingSha256: ranking.rankingSha256,
        scaleTops,
      },
      transfer: decision
        ? {
            priorProfileId: prior.priorProfileId,
            priorStrategyId: prior.verifiedWinningStrategy.strategyId,
            priorSha256: prior.priorSha256,
            requiresTargetCpuLiveReverification: decision.requiresTargetCpuLiveReverification,
            transferVerdict: decision.transferVerdict,
            promoted: decision.promoted,
            targetWorkloadId: decision.target.targetWorkloadId,
            targetAcquisitionChannel: decision.target.acquisitionChannel,
            evaluationsSavedVsColdStart: decision.evaluationsSavedVsColdStart,
            decisionSha256: decision.decisionSha256,
          }
        : {
            priorProfileId: prior.priorProfileId,
            priorStrategyId: prior.verifiedWinningStrategy.strategyId,
            priorSha256: prior.priorSha256,
            requiresTargetCpuLiveReverification: guardrails.requiresTargetCpuLiveReverification,
            transferVerdict: "PRIOR_STORED_NO_LATER_TRANSFER",
            promoted: false,
            targetWorkloadId: null,
            targetAcquisitionChannel: null,
            evaluationsSavedVsColdStart: 0,
            decisionSha256: null,
          },
      falsification: {
        cpuLiveAlwaysGoverns: audit.cpuLiveAlwaysGoverns,
        simulationCanOverrideCpuLive: audit.simulationCanOverrideCpuLive,
        simulationTop1StrategyId: audit.simulationTop1StrategyId,
        cpuLiveVerifiedWinnerStrategyId: audit.cpuLiveVerifiedWinnerStrategyId,
        finalSelectedStrategyId: audit.finalSelectedStrategyId,
        kendallTau: audit.kendallTau,
        top1SelectionRegret: audit.top1SelectionRegret,
        relativeRegretPct: audit.relativeRegretPct,
        simToRealTop1Inversion: audit.simToRealTop1Inversion,
        simToRealRankDrift: audit.simToRealRankDrift,
        driftVerdict: audit.driftVerdict,
      },
    });
  }

  const viewModel: Json = {
    contract: M364_CONTRACT,
    section: "strategyAndCounterfactual",
    recordLabel: "EXAMPLE_REFERENCE_WORKLOADS",
    substrate: "CPU_LIVE",
    cpuLiveAlwaysGoverns: true,
    simulationCanOverrideCpuLive: false,
    profiles,
    boundaries: {
      liveExecutionSubstrate: "CPU_LIVE",
      gpuTpuStatus: "NOT_AVAILABLE",
      hbmStatus: "NOT_AVAILABLE",
      rdmaStatus: "NOT_AVAILABLE",
      virtualSiliconStatus: "SIMULATION_ONLY",
      virtualSiliconEvidenceOnly: true,
      canOverrideCpuGate: false,
      acquisitionGateStatus: "LOCKED_0_OF_5",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      claimedAchievedSavings: false,
      physicalBoardStatus: "needs real board",
    },
  };

  return {
    viewModel,
    upstream: {
      m353StrategySpaceManifestSha256: m353.m353StrategySpaceManifestSha256,
      m354VsStrategyRankerManifestSha256: m354.m354VsStrategyRankerManifestSha256,
      m355CpuLiveStrategyRunnerManifestSha256: m355.m355CpuLiveStrategyRunnerManifestSha256,
      m356StrategyMemoryTransferManifestSha256: m356.m356StrategyMemoryTransferManifestSha256,
      m357StrategyFalsificationManifestSha256: m357.m357StrategyFalsificationManifestSha256,
      m362WorkloadLoopStudioApiManifestSha256: api.m362WorkloadLoopStudioApiManifestSha256,
    },
    profileIds: profiles.map((p) => String(p.profileId)),
    apiWinnerIds: apiWinners.map((w) => String(w.verifiedValueWinnerStrategyId)),
    inversionProfiles: (apiAudit.profilesWithTop1Inversion as string[]).slice(),
  };
}

const PROFILE_CHANNEL: Readonly<Record<string, string>> = {
  compute_heavy_reduction: "agent_api",
  memory_stride_kernel: "agent_marketplace",
  barrier_heavy_stencil: "partner_agent",
  mixed_pipeline_transform: "workspace_a_intake",
};

function apiWinnerChannel(profileId: string): string {
  const channel = PROFILE_CHANNEL[profileId];
  assert.ok(channel, "known profile channel " + profileId);
  return channel;
}

function cloneVm(vm: Json): Json {
  return JSON.parse(JSON.stringify(vm)) as Json;
}

function prof(d: Json, i: number): Json {
  return (d.profiles as Json[])[i];
}

function winner(d: Json, i: number): Json {
  return prof(d, i).cpuLiveWinner as Json;
}

function counter(d: Json, i: number): Json {
  return prof(d, i).counterfactual as Json;
}

function tops(d: Json, i: number): Json[] {
  return counter(d, i).scaleTops as Json[];
}

function transfer(d: Json, i: number): Json {
  return prof(d, i).transfer as Json;
}

function audit(d: Json, i: number): Json {
  return prof(d, i).falsification as Json;
}

function bounds(d: Json): Json {
  return d.boundaries as Json;
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};
  const live = await buildLiveViewModel();
  const base = live.viewModel;
  const mutate = (fn: (d: Json) => void): Json => {
    const d = cloneVm(base);
    fn(d);
    return d;
  };

  // WL364_1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "WL364_1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l));
  assert.equal(importLines.length, 1, "WL364_1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "WL364_1: the only import is from react");
  assert.equal(/node:/.test(src), false, "WL364_1: zero node:* imports");
  assert.equal(/from "\.\.?\//.test(src), false, "WL364_1: zero relative imports");
  assert.equal(/from "@\//.test(src), false, "WL364_1: zero alias imports");
  assert.equal(/require\(/.test(src), false, "WL364_1: zero require calls");
  assert.equal(StrategySelectionPanel, NamedPanel, "WL364_1: default and named export agree");
  assert.equal(/export function validateStrategySelectionViewModel/.test(src), true, "WL364_1: validator exported");
  manifestParts.wl1 = { directive: lines[0], imports: importLines };
  console.log('WL364_1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports');

  // WL364_2: live view model validates and renders cleanly
  assert.equal(live.profileIds.length, 4, "WL364_2: four live reference profiles");
  const valid = validateStrategySelectionViewModel(cloneVm(base));
  assert.equal(valid.ok, true, "WL364_2: live view model validates: " + JSON.stringify(valid));
  const readyHtml = render({ viewModel: cloneVm(base) });
  const readyText = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m364-state="ready"'), "WL364_2: ready state");
  assert.ok(readyHtml.includes('data-m364-selected="' + live.profileIds[0] + '"'), "WL364_2: first profile shown by default");
  for (const id of live.profileIds) assert.ok(readyHtml.includes('data-m364-profile-option="' + id + '"'), "WL364_2: selector option " + id);
  for (const phrase of ["CPU_LIVE", "SIMULATION_ONLY", "Kendall tau", "Top-1 selection regret", COUNTERFACTUAL_BADGE, STRATEGY_HONESTY_FOOTER]) {
    assert.ok(readyText.includes(phrase), "WL364_2: renders " + phrase);
  }
  assert.ok(readyHtml.includes('aria-expanded="false"'), "WL364_2: audit drawer collapsed by default");
  assert.equal(readyHtml.includes("data-m364-audit-drawer"), false, "WL364_2: drawer content hidden by default");
  const expandedHtml = render({ viewModel: cloneVm(base), defaultAuditExpanded: true });
  assert.ok(expandedHtml.includes("data-m364-audit-drawer"), "WL364_2: drawer opens when requested");
  manifestParts.wl2 = { readySha: sha256(readyHtml), expandedSha: sha256(expandedHtml), profiles: live.profileIds };
  console.log("WL364_2 PASS: live M353/M354/M355/M356/M357/M362 view model validates; SSR ready render shows CPU_LIVE, SIMULATION_ONLY, Kendall tau, regret, and the honesty footer; audit drawer collapsed by default");

  // WL364_3: one profile at a time, governing winner, counterfactual scales, inversion highlight
  const perProfile: Record<string, unknown> = {};
  for (let i = 0; i < live.profileIds.length; i += 1) {
    const id = live.profileIds[i];
    const html = render({ viewModel: cloneVm(base), defaultProfileId: id });
    const text = visibleText(html);
    assert.ok(html.includes('data-m364-selected="' + id + '"'), "WL364_3: selected " + id);
    const detailCount = (html.match(/data-m364-profile-detail=/g) ?? []).length;
    assert.equal(detailCount, 1, "WL364_3: exactly one profile detail for " + id);
    const w = winner(base, i);
    assert.equal(w.strategyId, live.apiWinnerIds[i], "WL364_3: governing winner is the M362 verified-Value winner " + id);
    assert.ok(html.includes("data-m364-cpu-winner"), "WL364_3: winner card " + id);
    assert.ok(text.includes(strategyIdentity(String(w.strategyId))), "WL364_3: winner strategy shown " + id);
    assert.ok(text.includes("Exact SHA-256 parity"), "WL364_3: parity badge " + id);
    assert.ok(text.includes("CPU_LIVE_VERIFIED_VALUE_ONLY"), "WL364_3: selectedBy shown " + id);
    for (const tier of TIERS) assert.ok(html.includes('data-m364-scale-top="' + tier + '"'), "WL364_3: scale top " + tier + " " + id);
    const a = audit(base, i);
    const inverted = a.simToRealTop1Inversion === true;
    assert.equal(html.includes('data-m364-inversion="true"'), inverted, "WL364_3: inversion highlight " + id);
    if (inverted) assert.ok(text.includes("Virtual Silicon and CPU_LIVE disagree"), "WL364_3: disagreement note " + id);
    assert.ok(text.includes("CPU_LIVE always governs"), "WL364_3: governance line " + id);
    perProfile[id] = {
      winner: w.strategyId,
      verifiedValue: w.verifiedValue,
      kendallTau: a.kendallTau,
      top1SelectionRegret: a.top1SelectionRegret,
      inversion: inverted,
      transferVerdict: transfer(base, i).transferVerdict,
      scaleTops: tops(base, i).map((t) => ({ tier: t.scaleTier, strategyId: t.strategyId, simulatedSystemValue: t.simulatedSystemValue })),
    };
  }
  assert.deepEqual([...live.inversionProfiles].sort(), live.profileIds.filter((_, i) => audit(base, i).simToRealTop1Inversion === true).sort(), "WL364_3: inversion set matches M362");
  assert.ok(live.inversionProfiles.includes("mixed_pipeline_transform"), "WL364_3: mixed pipeline inversion recorded honestly");
  const unknownProfileHtml = render({ viewModel: cloneVm(base), defaultProfileId: "no_such_profile" });
  assert.ok(unknownProfileHtml.includes('data-m364-selected="' + live.profileIds[0] + '"'), "WL364_3: unknown default falls back to first profile");
  manifestParts.wl3 = perProfile;
  console.log("WL364_3 PASS: each of 4 profiles renders alone with its governing CPU_LIVE verified-Value winner, CELL/CLUSTER/GLOBAL counterfactual tops, and honest inversion highlight (" + live.inversionProfiles.join(", ") + ")");

  // WL364_4: adversarial fail-closed cases
  const cases: { label: string; input: unknown }[] = [
    { label: "undefined", input: undefined },
    { label: "null", input: null },
    { label: "string", input: "strategy" },
    { label: "array", input: [] },
    { label: "empty object", input: {} },
    { label: "unknown contract", input: mutate((d) => { d.contract = "other"; }) },
    { label: "wrong section", input: mutate((d) => { d.section = "intakeAndDiscovery"; }) },
    { label: "unknown record label", input: mutate((d) => { d.recordLabel = "CUSTOMER_RUN"; }) },
    { label: "profiles missing", input: mutate((d) => { delete d.profiles; }) },
    { label: "profiles empty", input: mutate((d) => { d.profiles = []; }) },
    { label: "profile not object", input: mutate((d) => { (d.profiles as unknown[])[0] = "p"; }) },
    { label: "duplicate profile", input: mutate((d) => { prof(d, 1).profileId = prof(d, 0).profileId; }) },
    { label: "missing profile id", input: mutate((d) => { delete prof(d, 0).profileId; }) },
    { label: "unknown channel", input: mutate((d) => { prof(d, 0).acquisitionChannel = "email"; }) },
    { label: "root substrate GPU_LIVE", input: mutate((d) => { d.substrate = "GPU_LIVE"; }) },
    { label: "root substrate SIMULATION_ONLY", input: mutate((d) => { d.substrate = "SIMULATION_ONLY"; }) },
    { label: "cpuLiveAlwaysGoverns false", input: mutate((d) => { d.cpuLiveAlwaysGoverns = false; }) },
    { label: "cpuLiveAlwaysGoverns missing", input: mutate((d) => { delete d.cpuLiveAlwaysGoverns; }) },
    { label: "simulationCanOverrideCpuLive true", input: mutate((d) => { d.simulationCanOverrideCpuLive = true; }) },
    { label: "winner substrate simulation", input: mutate((d) => { winner(d, 0).substrate = "SIMULATION_ONLY"; }) },
    { label: "winner selected by simulation rank", input: mutate((d) => { winner(d, 1).selectedBy = "SIMULATION_RANK"; }) },
    { label: "winner unverified", input: mutate((d) => { winner(d, 0).verified = false; }) },
    { label: "winner parity false", input: mutate((d) => { winner(d, 2).parityVerified = false; }) },
    { label: "winner digest mismatch", input: mutate((d) => { winner(d, 0).outputDigestSha256 = "a".repeat(64); }) },
    { label: "winner digest malformed", input: mutate((d) => { winner(d, 1).referenceOutputDigestSha256 = "xyz"; winner(d, 1).outputDigestSha256 = "xyz"; }) },
    { label: "selection seal missing", input: mutate((d) => { delete winner(d, 3).selectionDigestSha256; }) },
    { label: "winner residual non-zero", input: mutate((d) => { winner(d, 0).conservationResidual = 1e-6; }) },
    { label: "winner value zero", input: mutate((d) => { winner(d, 0).verifiedValue = 0; }) },
    { label: "winner value NaN", input: mutate((d) => { winner(d, 1).verifiedValue = Number.NaN; }) },
    { label: "winner value Infinity", input: mutate((d) => { winner(d, 2).verifiedValue = Number.POSITIVE_INFINITY; }) },
    { label: "winner workers zero", input: mutate((d) => { winner(d, 0).workerCount = 0; }) },
    { label: "winner pool unknown", input: mutate((d) => { winner(d, 1).poolMode = "gpu_pool"; }) },
    { label: "winner tile missing", input: mutate((d) => { delete winner(d, 2).chunkTileElements; }) },
    { label: "winner barrier unknown", input: mutate((d) => { winner(d, 3).barrierCadence = "none"; }) },
    { label: "verified runs exceed candidates", input: mutate((d) => { winner(d, 0).verifiedRunCount = 9; }) },
    { label: "counterfactual labeled live", input: mutate((d) => { counter(d, 0).executionMode = "CPU_LIVE"; }) },
    { label: "counterfactual badge altered", input: mutate((d) => { counter(d, 1).badge = "LIVE"; }) },
    { label: "evidenceOnly false", input: mutate((d) => { counter(d, 0).evidenceOnly = false; }) },
    { label: "canOverrideCpuGate true", input: mutate((d) => { counter(d, 1).canOverrideCpuGate = true; }) },
    { label: "finalWinnerAuthorized true", input: mutate((d) => { counter(d, 2).finalWinnerAuthorized = true; }) },
    { label: "scale top canOverrideCpuGate true", input: mutate((d) => { tops(d, 0)[1].canOverrideCpuGate = true; }) },
    { label: "scale top finalWinnerAuthorized true", input: mutate((d) => { tops(d, 1)[2].finalWinnerAuthorized = true; }) },
    { label: "scale top evidenceOnly false", input: mutate((d) => { tops(d, 2)[0].evidenceOnly = false; }) },
    { label: "scale tops missing tier", input: mutate((d) => { tops(d, 0).pop(); }) },
    { label: "scale tier order swapped", input: mutate((d) => { const t = tops(d, 1); const tmp = t[0].scaleTier; t[0].scaleTier = t[1].scaleTier; t[1].scaleTier = tmp; }) },
    { label: "scale top value NaN", input: mutate((d) => { tops(d, 3)[0].simulatedSystemValue = Number.NaN; }) },
    { label: "counterfactual residual non-zero", input: mutate((d) => { counter(d, 3).conservationResidual = 0.01; }) },
    { label: "ranking seal missing", input: mutate((d) => { delete counter(d, 0).rankingSha256; }) },
    { label: "requiresTargetCpuLiveReverification false", input: mutate((d) => { transfer(d, 0).requiresTargetCpuLiveReverification = false; }) },
    { label: "transfer prior profile mismatch", input: mutate((d) => { transfer(d, 1).priorProfileId = "other"; }) },
    { label: "transfer verdict unknown", input: mutate((d) => { transfer(d, 2).transferVerdict = "BLIND_TRANSFER"; }) },
    { label: "negative transfer promoted", input: mutate((d) => { transfer(d, 2).promoted = true; }) },
    { label: "evaluations saved negative", input: mutate((d) => { transfer(d, 0).evaluationsSavedVsColdStart = -1; }) },
    { label: "audit cpuLiveAlwaysGoverns false", input: mutate((d) => { audit(d, 0).cpuLiveAlwaysGoverns = false; }) },
    { label: "audit simulationCanOverrideCpuLive true", input: mutate((d) => { audit(d, 1).simulationCanOverrideCpuLive = true; }) },
    { label: "kendall tau above one", input: mutate((d) => { audit(d, 0).kendallTau = 1.2; }) },
    { label: "kendall tau below minus one", input: mutate((d) => { audit(d, 3).kendallTau = -1.5; }) },
    { label: "kendall tau NaN", input: mutate((d) => { audit(d, 1).kendallTau = Number.NaN; }) },
    { label: "negative regret", input: mutate((d) => { audit(d, 3).top1SelectionRegret = -0.1; }) },
    { label: "regret Infinity", input: mutate((d) => { audit(d, 0).top1SelectionRegret = Number.POSITIVE_INFINITY; }) },
    { label: "relative regret negative", input: mutate((d) => { audit(d, 2).relativeRegretPct = -2; }) },
    { label: "final selection is simulation top-1 on inversion", input: mutate((d) => { audit(d, 3).finalSelectedStrategyId = audit(d, 3).simulationTop1StrategyId; }) },
    { label: "audit winner differs from CPU_LIVE winner", input: mutate((d) => { audit(d, 0).cpuLiveVerifiedWinnerStrategyId = "m357:other"; audit(d, 0).finalSelectedStrategyId = "m357:other"; }) },
    { label: "inversion flag hidden", input: mutate((d) => { audit(d, 3).simToRealTop1Inversion = false; }) },
    { label: "drift verdict dishonest", input: mutate((d) => { audit(d, 3).driftVerdict = "CONCORDANT_TOP1_CPU_LIVE_GOVERNS"; }) },
    { label: "GPU live claim", input: mutate((d) => { d.note = "GPU_LIVE"; }) },
    { label: "TPU available claim", input: mutate((d) => { prof(d, 0).accelerator = "TPU_AVAILABLE"; }) },
    { label: "HBM status live", input: mutate((d) => { bounds(d).hbmStatus = "HBM_LIVE"; }) },
    { label: "RDMA status available", input: mutate((d) => { bounds(d).rdmaStatus = "AVAILABLE"; }) },
    { label: "boundary substrate altered", input: mutate((d) => { bounds(d).liveExecutionSubstrate = "GPU_LIVE"; }) },
    { label: "boundary canOverrideCpuGate true", input: mutate((d) => { bounds(d).canOverrideCpuGate = true; }) },
    { label: "Virtual Silicon not simulation", input: mutate((d) => { bounds(d).virtualSiliconStatus = "LIVE"; }) },
    { label: "acquisition gate unlocked", input: mutate((d) => { bounds(d).acquisitionGateStatus = "UNLOCKED"; }) },
    { label: "physical board altered", input: mutate((d) => { bounds(d).physicalBoardStatus = "established"; }) },
    { label: "achieved savings claimed", input: mutate((d) => { bounds(d).claimedAchievedSavings = true; }) },
    { label: "nested achieved savings claim", input: mutate((d) => { prof(d, 0).claimedCustomerSavings = true; }) },
    { label: "savings status measured", input: mutate((d) => { bounds(d).customerSavingsStatus = "MEASURED_CUSTOMER_RUN"; }) },
    { label: "savings achieved string", input: mutate((d) => { d.savingsNote = "SAVINGS_ACHIEVED"; }) },
    { label: "negative nested number", input: mutate((d) => { prof(d, 0).extra = { delta: -3 }; }) },
    { label: "NaN nested number", input: mutate((d) => { d.extra = [Number.NaN]; }) },
    { label: "candidate count zero", input: mutate((d) => { prof(d, 0).synthesizedCandidateCount = 0; }) },
  ];
  assert.ok(cases.length >= 45, "WL364_4: at least 45 adversarial cases");
  const codes: Record<string, string> = {};
  let rejectedRendered = 0;
  for (const c of cases) {
    const res = validateStrategySelectionViewModel(c.input);
    assert.equal(res.ok, false, "WL364_4: rejected " + c.label);
    if (!res.ok) codes[c.label] = res.code;
    const html = render({ viewModel: c.input });
    assert.ok(html.includes('data-m364-state="unavailable"'), "WL364_4: panel fails closed for " + c.label);
    rejectedRendered += 1;
  }
  const verifiedLabel = mutate((d) => { d.recordLabel = "CPU_LIVE_VERIFIED_WORKLOADS"; });
  assert.equal(validateStrategySelectionViewModel(verifiedLabel).ok, true, "WL364_4: verified-workload label accepted");
  const negativeTau = validateStrategySelectionViewModel(cloneVm(base));
  assert.equal(negativeTau.ok, true, "WL364_4: negative in-range Kendall tau on mixed pipeline remains valid");
  assert.ok(Number(audit(base, 3).kendallTau) < 0, "WL364_4: mixed pipeline Kendall tau is negative");
  manifestParts.wl4 = { caseCount: cases.length, rejectedRendered, codes };
  console.log("WL364_4 PASS: " + cases.length + " adversarial fail-closed view models rejected (" + new Set(Object.values(codes)).size + " distinct rejection codes) and each rendered the unavailable state");

  // WL364_5: calm card with zero leaked digits
  const bannerShas = new Set<string>();
  const loadingShas = new Set<string>();
  const inspectBanner = (html: string, label: string, title: string): void => {
    const text = visibleText(html);
    assert.ok(text.includes(title), "WL364_5: banner title for " + label);
    assert.equal(/\d/.test(text), false, "WL364_5: zero digits in visible banner text for " + label + ": " + text);
    const outsideClasses = html
      .replace(/class="[^"]*"/g, "")
      .replace(/style="[^"]*"/g, "")
      .replace(/data-m364-[a-z-]*/g, "");
    assert.equal(/\d/.test(outsideClasses), false, "WL364_5: zero digits in banner markup outside styling for " + label);
    assert.equal(html.includes("data-m364-cpu-winner"), false, "WL364_5: no winner card for " + label);
    assert.equal(html.includes("data-m364-counterfactual"), false, "WL364_5: no counterfactual for " + label);
    assert.equal(html.includes("data-m364-honesty-footer"), false, "WL364_5: no footer figures for " + label);
    assert.equal(/stack|Error:|REJECTED_|NaN|Infinity/.test(html), false, "WL364_5: no stack traces or rejection codes for " + label);
  };
  for (const c of cases) {
    const html = render({ viewModel: c.input });
    inspectBanner(html, c.label, UNAVAILABLE_TITLE);
    bannerShas.add(sha256(html));
  }
  const errorStateHtml = render({ viewModel: cloneVm(base), error: true });
  inspectBanner(errorStateHtml, "error state", UNAVAILABLE_TITLE);
  bannerShas.add(sha256(errorStateHtml));
  assert.equal(bannerShas.size, 1, "WL364_5: identical calm banner for every invalid input and error state");
  for (const c of [{ label: "loading valid", input: cloneVm(base) }, { label: "loading invalid", input: null }, { label: "loading with error", input: undefined }]) {
    const html = render({ viewModel: c.input, loading: true, error: c.label === "loading with error" });
    inspectBanner(html, c.label, LOADING_TITLE);
    assert.ok(html.includes('data-m364-state="loading"'), "WL364_5: loading state for " + c.label);
    loadingShas.add(sha256(html));
  }
  assert.equal(loadingShas.size, 1, "WL364_5: identical calm loading card");
  manifestParts.wl5 = { bannerSha: [...bannerShas][0], loadingSha: [...loadingShas][0], invalidInputs: cases.length };
  console.log("WL364_5 PASS: all " + cases.length + " rejected inputs plus error state render one identical calm unavailable card, and loading renders one calm card, with zero digits");

  // WL364_6: honesty footer and boundaries
  assert.equal(
    STRATEGY_HONESTY_FOOTER,
    "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board",
  );
  assert.ok(readyText.includes(STRATEGY_HONESTY_FOOTER), "WL364_6: honesty footer rendered");
  const expandedText = visibleText(expandedHtml);
  for (const phrase of ["CPU_LIVE", "SIMULATION_ONLY", "cannot override CPU gate", "UNMEASURED_UNTIL_CUSTOMER_RUN", "LOCKED (0 of 5)", "Physical board: needs real board", "GPU/TPU NOT_AVAILABLE"]) {
    assert.ok(expandedText.includes(phrase), "WL364_6: drawer shows " + phrase);
  }
  assert.equal(COUNTERFACTUAL_BADGE, "SIMULATION_ONLY · Evidence Only · Cannot Override CPU_LIVE");
  manifestParts.wl6 = { footer: STRATEGY_HONESTY_FOOTER, badge: COUNTERFACTUAL_BADGE };
  console.log("WL364_6 PASS: honesty footer exact; drawer carries CPU_LIVE, SIMULATION_ONLY, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board");

  // WL364_7: live conservation, parity, governance
  const conservation: Record<string, unknown> = {};
  for (let i = 0; i < live.profileIds.length; i += 1) {
    const w = winner(base, i);
    const c = counter(base, i);
    const a = audit(base, i);
    const t = transfer(base, i);
    assert.equal(w.conservationResidual, 0, "WL364_7: winner residual zero " + live.profileIds[i]);
    assert.equal(c.conservationResidual, 0, "WL364_7: counterfactual residual zero " + live.profileIds[i]);
    assert.equal(w.referenceOutputDigestSha256, w.outputDigestSha256, "WL364_7: parity " + live.profileIds[i]);
    assert.equal(w.substrate, "CPU_LIVE");
    assert.equal(w.selectedBy, "CPU_LIVE_VERIFIED_VALUE_ONLY");
    assert.equal(a.cpuLiveAlwaysGoverns, true);
    assert.equal(strategyIdentity(String(a.finalSelectedStrategyId)), strategyIdentity(String(w.strategyId)), "WL364_7: final selection is CPU_LIVE winner");
    assert.equal(t.requiresTargetCpuLiveReverification, true);
    assert.equal(c.canOverrideCpuGate, false);
    assert.equal(c.finalWinnerAuthorized, false);
    conservation[live.profileIds[i]] = {
      winnerResidual: w.conservationResidual,
      counterfactualResidual: c.conservationResidual,
      parity: w.outputDigestSha256,
      kendallTau: a.kendallTau,
      regret: a.top1SelectionRegret,
    };
  }
  manifestParts.wl7 = conservation;
  console.log("WL364_7 PASS: 4/4 profiles keep winner and counterfactual conservation residual 0, exact SHA-256 parity, CPU_LIVE final selection, and target re-verification required");

  // WL364_8: banned terms and scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "WL364_8: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL364_8: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "WL364_8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "WL364_8: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "WL364_8: expected new file missing " + f);
  }
  manifestParts.wl8 = { files: NEW_FILES };
  console.log(
    "WL364_8 PASS: zero banned terms, zero escape types, protected-path regex clean, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M364 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL364_9: sealed ACV scripts untouched
  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "WL364_9: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  const acv27Main = sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" }));
  assert.equal(acv27, acv27Main, "WL364_9: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, acv28Main, "WL364_9: ACV-2.8 byte-identical to origin/main");
  manifestParts.wl9 = { acv27, acv28 };
  console.log("WL364_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main)");

  // WL364_10: determinism and manifest digest
  assert.equal(render({ viewModel: cloneVm(base) }), readyHtml, "WL364_10: SSR deterministic");
  assert.equal(render({ viewModel: cloneVm(base), defaultAuditExpanded: true }), expandedHtml, "WL364_10: expanded SSR deterministic");
  const liveAgain = await buildLiveViewModel();
  assert.equal(canonicalJson(liveAgain.viewModel), canonicalJson(base), "WL364_10: live view model deterministic");
  assert.equal(
    canonicalJson(validateStrategySelectionViewModel(cloneVm(base))),
    canonicalJson(validateStrategySelectionViewModel(cloneVm(base))),
    "WL364_10: validation deterministic",
  );
  manifestParts.upstream = live.upstream;
  const m364StrategySelectionUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m364StrategySelectionUiManifestSha256, HEX64);
  console.log("WL364_10 PASS: repeated validation, live view-model build, and SSR renders byte-identical");
  console.log(
    JSON.stringify({
      milestone: "M364",
      contract: M364_CONTRACT,
      liveProfileCount: live.profileIds.length,
      adversarialCaseCount: cases.length,
      adversarialRejectedCount: rejectedRendered,
      distinctRejectionCodes: new Set(Object.values(codes)).size,
      upstream: live.upstream,
      m364StrategySelectionUiManifestSha256,
      result: "WL364_1-WL364_10 10/10 PASS",
    }),
  );
  console.log("m364StrategySelectionUiManifestSha256: " + m364StrategySelectionUiManifestSha256);
  console.log("RESULT: WL364_1-WL364_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
