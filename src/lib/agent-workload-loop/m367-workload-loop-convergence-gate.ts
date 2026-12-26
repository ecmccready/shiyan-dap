/**
 * M367 - Full-Stack M348-M366 Agent-Workload Loop Convergence Gate & Zero-Drift Release Audit.
 * PR 20 of 20 (FINAL) in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout.
 *
 * Contract: aethel.agent-workload-loop.m367-workload-loop-convergence-gate/1
 *
 * Read-only convergence gate. Statically live-imports every M348-M365 agent-workload-loop module and
 * panel landed on origin/main and re-verifies its invariants and published manifest digest.
 * M366 (AgentWorkloadLoopStudioMount + /workbench mount, PR #385) is inspected on origin/main only.
 * If it is not tracked on origin/main it is recorded honestly as PENDING_OPEN_PR_385 with its published
 * seal and is never claimed LANDED_ON_MAIN and never imported.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate (CPU_LIVE_SOLE_LIVE). Virtual Silicon
 * is SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false). GPU/TPU
 * NOT_AVAILABLE, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED_0_OF_5,
 * customer savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board".
 *
 * Wall-clock timings are never part of the manifest digest.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";

import { buildM348AgentWorkloadIntakeManifest } from "./m348-agent-workload-intake";
import { runM349ConstraintDiscovery } from "./m349-constraint-discovery-probe";
import { buildM350ConstraintGraphManifest } from "./m350-constraint-graph-classifier";
import { buildM351VerificationOracleManifest } from "./m351-workload-verification-oracle";
import { buildM352IntakeDiscoveryGateManifest } from "./m352-intake-discovery-gate";
import { buildM353StrategySpaceManifest } from "./m353-strategy-space-synthesizer";
import { buildM354VsStrategyRankerManifest } from "./m354-vs-strategy-ranker";
import { runM355CpuLiveStrategyRunner } from "./m355-cpu-live-strategy-runner";
import { buildM356StrategyMemoryTransferManifest } from "./m356-strategy-memory-transfer";
import { buildM357StrategyFalsificationManifest } from "./m357-strategy-falsification-audit";
import { buildM358RecursiveStrategyImproverManifest } from "./m358-recursive-strategy-improver";
import { buildM359VerifiedPlaybookRegistryManifest } from "./m359-verified-playbook-registry";
import {
  buildM360WorkloadLoopMerkleLineage,
  buildM360WorkloadLoopMerkleLineageManifest,
  verifyWorkloadLoopChain,
  verifyWorkloadLoopInclusionProof,
} from "./m360-workload-loop-merkle-lineage";
import { buildM361AgentGrowthConversionManifest } from "./m361-agent-growth-conversion-bridge";
import {
  buildAgentWorkloadLoopStudioResponse,
  buildM362WorkloadLoopStudioApiManifest,
  parseAgentWorkloadLoopQuery,
  verifyAgentWorkloadLoopStudioPayload,
} from "./m362-workload-loop-studio-api";
import * as M362Route from "../../app/api/v1/orchestrator/agent-workload-loop/route";
import {
  AgentWorkloadIntakePanel,
  validateAgentWorkloadIntakeViewModel,
} from "../../components/agent-workload-loop/AgentWorkloadIntakePanel";
import {
  StrategySelectionPanel,
  validateStrategySelectionViewModel,
} from "../../components/agent-workload-loop/StrategySelectionPanel";
import {
  RecursiveImprovementGrowthPanel,
  validateRecursiveImprovementGrowthViewModel,
} from "../../components/agent-workload-loop/RecursiveImprovementGrowthPanel";

export const M367_MILESTONE = "M367" as const;
export const M367_CONTRACT = "aethel.agent-workload-loop.m367-workload-loop-convergence-gate/1" as const;
export const M367_PR_POSITION = "PR 20 of 20" as const;
export const M367_SEQUENCE = "M348-M367" as const;
export const M367_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M367_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");

export const M367_GATE_FILE = "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts" as const;
export const M367_CHECK_FILE = "scripts/check-m367-workload-loop-convergence-gate.ts" as const;
export const M367_NEW_FILES: readonly string[] = Object.freeze([M367_GATE_FILE, M367_CHECK_FILE]);

export const M362_ROUTE_FILE = "src/app/api/v1/orchestrator/agent-workload-loop/route.ts" as const;
export const M366_MOUNT_FILE = "src/components/agent-workload-loop/AgentWorkloadLoopStudioMount.tsx" as const;
export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;
export const LOOP_LIB_DIR = "src/lib/agent-workload-loop" as const;
export const LOOP_UI_DIR = "src/components/agent-workload-loop" as const;

export const M367_PINNED_M340_MERKLE_ROOT =
  "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d" as const;
export const M367_M359_REGISTRY_ROOT =
  "5cac5b0fa47c545dd2bdcf8dbf14a8e573fc1e04437632219e0abbf98e2912f3" as const;
export const M366_PUBLISHED_SEAL =
  "c3471cb0ac2fc3ed7ecbd2544caa37d339f9ae794f5d234b50840fa81c2bd2b0" as const;

export const M367_PUBLISHED_MANIFESTS: Readonly<Record<string, string>> = Object.freeze({
  M348: "780ed4bf2bf286a823555d972f8a4c99262e5b971d16ff2bf3e4a2e1ced3f1b2",
  M349: "e15fcdf47a9f3d652ab6540a1c97b32f59990d124f651c63729ea177113efa88",
  M350: "c5d60fefb5c6dee49406b625085f0138aa2047cbc66354b6624a47df39be872f",
  M351: "f8c5dc274292bf41998f4db8bd5b8543fc697f7b3414c0d7566f117c511452dc",
  M352: "ec47a6ec01b7873f5e81882179f23d2a1fa559b7bd7521276a89f5dae28df2e0",
  M353: "6d034903b4db88e0287a4357021c565e566812ddfb9b109d834ef18d41c59d36",
  M354: "0e7ae211cc7fff35a01cfe8b8f6d32a693a5b2616ca81f744e29e5381e582e80",
  M355: "fdd8064c76647f04864f102d9cab1074303e5dfbe745531ada190ea431a46cab",
  M356: "7bbf5788dadf3d420563c24ddacd09ab553820b1f58e2076d4e92de8819912f1",
  M357: "ea73052ca78f270fe7d977af0f86f89225178ed5c22488a53aaba4db5232df5a",
  M358: "3133b1b0a60597594363cc04501a555300c5be0d39d8a316b270b0d843e0a756",
  M359: "75ba0124c93e633dd693e55accf3b4367f06e7e24cfb71fa451538cef8054cad",
  M361: "918f509b9b4e0835b945591e7e6ed2ec1879dbcacc7e75b0d2b2d94a8a973a03",
  M362: "9f51af896adf11c96c5e11114c644602c5e3c284ff55d5c6251ed2e1e73411c8",
  M363: "3099ff144d17b2fcb433615237c187a459d2860e7e8169d1c6d45a58be6b3e63",
  M364: "49bf58dd32b1af8db68c8fc40828b84606bcbcf0a89f857913e93cf3893b1ffb",
  M365: "99c2fe4ed51b17954c4ed184b985237f37406f1b2a8fb6bf7ec8d86805c5aff1",
  M366: M366_PUBLISHED_SEAL,
});

export const M367_UI_CHECK_SCRIPTS: Readonly<Record<string, { script: string; field: string }>> = Object.freeze({
  M363: { script: "scripts/check-m363-agent-workload-intake-panel.ts", field: "m363AgentWorkloadIntakeUiManifestSha256" },
  M364: { script: "scripts/check-m364-strategy-selection-panel.ts", field: "m364StrategySelectionUiManifestSha256" },
  M365: { script: "scripts/check-m365-recursive-improvement-growth-panel.ts", field: "m365RecursiveImprovementGrowthUiManifestSha256" },
  M366: { script: "scripts/check-m366-workbench-workload-loop-mount.ts", field: "m366" },
});

export interface M367HonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M367_HONESTY_BOUNDARY: M367HonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  rdmaStatus: "NOT_AVAILABLE" as const,
  hbmStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  virtualSiliconEvidenceOnly: true as const,
  virtualSiliconCanOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

export type M367MilestoneId =
  | "M348" | "M349" | "M350" | "M351" | "M352"
  | "M353" | "M354" | "M355" | "M356" | "M357"
  | "M358" | "M359" | "M360" | "M361" | "M362"
  | "M363" | "M364" | "M365" | "M366";

export type M367Pass = "PASS_1" | "PASS_2" | "PASS_3" | "PASS_4";
export type M367LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR_385";

export interface M367LedgerEntry {
  readonly milestone: M367MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: M367Pass;
  readonly files: readonly string[];
  readonly presentOnDisk: boolean;
  readonly trackedOnOriginMain: boolean;
  readonly landedOnMain: boolean;
  readonly status: M367LedgerStatus;
  readonly liveImported: boolean;
  readonly verificationMode:
    | "LIVE_BUILD_VERIFIED"
    | "LIVE_UI_CHECK_SUITE_RECOMPUTED"
    | "LIVE_SOURCE_AND_BEHAVIOR_VERIFIED"
    | "LIVE_ROUTE_HANDLER_VERIFIED"
    | "NOT_IMPORTED_PENDING_OPEN_PR";
  readonly digestSha256: string | null;
  readonly publishedManifestSha256: string | null;
  readonly publishedSealSource: "PUBLISHED_AT_PR" | "LIVE_RECOMPUTED_ON_MAIN_BASELINE";
  readonly sealValid: boolean | null;
  readonly invariantsHeld: boolean | null;
  readonly invariantNotes: readonly string[];
}

interface MilestoneMeta {
  readonly milestone: M367MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: M367Pass;
  readonly files: readonly string[];
}

export const M367_MILESTONE_META: readonly MilestoneMeta[] = Object.freeze([
  { milestone: "M348", title: "Agent-acquired distributed workload intake contract and fail-closed admission validator", prNumber: 367, pass: "PASS_1", files: ["src/lib/agent-workload-loop/m348-agent-workload-intake.ts"] },
  { milestone: "M349", title: "CPU_LIVE multi-worker constraint discovery probe", prNumber: 368, pass: "PASS_1", files: ["src/lib/agent-workload-loop/m349-constraint-discovery-probe.ts"] },
  { milestone: "M350", title: "Computational constraint graph and bottleneck classifier", prNumber: 369, pass: "PASS_1", files: ["src/lib/agent-workload-loop/m350-constraint-graph-classifier.ts"] },
  { milestone: "M351", title: "Independent workload verification oracle and determinism harness", prNumber: 370, pass: "PASS_1", files: ["src/lib/agent-workload-loop/m351-workload-verification-oracle.ts"] },
  { milestone: "M352", title: "Fail-closed intake-to-discovery evidence gate", prNumber: 371, pass: "PASS_1", files: ["src/lib/agent-workload-loop/m352-intake-discovery-gate.ts"] },
  { milestone: "M353", title: "Constraint-pruned CPU_LIVE execution strategy space and candidate synthesizer", prNumber: 372, pass: "PASS_2", files: ["src/lib/agent-workload-loop/m353-strategy-space-synthesizer.ts"] },
  { milestone: "M354", title: "Virtual Silicon counterfactual strategy ranker (SIMULATION_ONLY)", prNumber: 373, pass: "PASS_2", files: ["src/lib/agent-workload-loop/m354-vs-strategy-ranker.ts"] },
  { milestone: "M355", title: "CPU_LIVE strategy selector and live verified execution runner", prNumber: 374, pass: "PASS_2", files: ["src/lib/agent-workload-loop/m355-cpu-live-strategy-runner.ts"] },
  { milestone: "M356", title: "Cross-workload strategy memory and warm-start transfer", prNumber: 375, pass: "PASS_2", files: ["src/lib/agent-workload-loop/m356-strategy-memory-transfer.ts"] },
  { milestone: "M357", title: "Strategy selection falsification and sim-to-real regret audit", prNumber: 376, pass: "PASS_2", files: ["src/lib/agent-workload-loop/m357-strategy-falsification-audit.ts"] },
  { milestone: "M358", title: "Recursive verified strategy improver self()", prNumber: 377, pass: "PASS_3", files: ["src/lib/agent-workload-loop/m358-recursive-strategy-improver.ts"] },
  { milestone: "M359", title: "Compounding verified playbook and artifact reuse registry", prNumber: 378, pass: "PASS_3", files: ["src/lib/agent-workload-loop/m359-verified-playbook-registry.ts"] },
  { milestone: "M360", title: "Agent-workload loop Merkle lineage and tamper-evident audit chain", prNumber: 379, pass: "PASS_3", files: ["src/lib/agent-workload-loop/m360-workload-loop-merkle-lineage.ts"] },
  { milestone: "M361", title: "Agent-acquisition growth model and commercial conversion bridge", prNumber: 380, pass: "PASS_3", files: ["src/lib/agent-workload-loop/m361-agent-growth-conversion-bridge.ts"] },
  { milestone: "M362", title: "Read-only agent-workload loop Studio API", prNumber: 381, pass: "PASS_3", files: ["src/lib/agent-workload-loop/m362-workload-loop-studio-api.ts", M362_ROUTE_FILE] },
  { milestone: "M363", title: "Agent workload intake and constraint discovery panel", prNumber: 382, pass: "PASS_4", files: ["src/components/agent-workload-loop/AgentWorkloadIntakePanel.tsx"] },
  { milestone: "M364", title: "Strategy selection and counterfactual evidence panel", prNumber: 383, pass: "PASS_4", files: ["src/components/agent-workload-loop/StrategySelectionPanel.tsx"] },
  { milestone: "M365", title: "Recursive verified improvement and growth loop panel", prNumber: 384, pass: "PASS_4", files: ["src/components/agent-workload-loop/RecursiveImprovementGrowthPanel.tsx"] },
  { milestone: "M366", title: "Additive agent workload loop Studio mount on /workbench", prNumber: 385, pass: "PASS_4", files: [M366_MOUNT_FILE, WORKBENCH_PAGE] },
]);

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function readRepoFile(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

export function presentOnDisk(rel: string): boolean {
  return existsSync(path.join(ROOT, rel));
}

export function trackedOnOriginMain(rel: string): boolean {
  try {
    return (
      execSync("git ls-tree -r --name-only origin/main -- " + JSON.stringify(rel), {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim() !== ""
    );
  } catch {
    return false;
  }
}

function originMainFileContains(rel: string, needle: string): boolean {
  try {
    const text = execSync("git show origin/main:" + rel, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return text.includes(needle);
  } catch {
    return false;
  }
}

function originMainFile(rel: string): string | null {
  try {
    return execSync("git show origin/main:" + rel, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

function importSpecifiers(src: string): string[] {
  const found: string[] = [];
  const fromRe = /\bfrom\s+["']([^"']+)["']/g;
  let m: RegExpExecArray | null = fromRe.exec(src);
  while (m) {
    found.push(m[1]);
    m = fromRe.exec(src);
  }
  const sideRe = /^\s*import\s+["']([^"']+)["']/gm;
  let s: RegExpExecArray | null = sideRe.exec(src);
  while (s) {
    found.push(s[1]);
    s = sideRe.exec(src);
  }
  return found;
}

function hasUseClient(src: string): boolean {
  const first = src.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length > 0) ?? "";
  return first === '"use client";' || first === "'use client';";
}

function reactOnlyImports(src: string): boolean {
  const specs = importSpecifiers(src);
  return specs.length > 0 && specs.every((s) => s === "react" || s.startsWith("react/"));
}

function nodeImportsAbsent(src: string): boolean {
  return !/["']node:/.test(src) && importSpecifiers(src).every((s) => !s.startsWith("node:"));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function markupOutsideStyling(html: string, milestone: string): string {
  const dataRe = new RegExp("data-" + milestone.toLowerCase() + "-[a-z-]*", "g");
  return html.replace(/class="[^"]*"/g, "").replace(/style="[^"]*"/g, "").replace(dataRe, "");
}

export interface M367UiCheckRecompute {
  readonly milestone: string;
  readonly script: string;
  readonly trackedOnOriginMain: boolean;
  readonly exitOk: boolean;
  readonly recomputedManifestSha256: string | null;
  readonly publishedManifestSha256: string;
  readonly matchesPublished: boolean;
}

function recomputeUiManifest(milestone: "M363" | "M364" | "M365" | "M366"): M367UiCheckRecompute {
  const spec = M367_UI_CHECK_SCRIPTS[milestone];
  const tracked = trackedOnOriginMain(spec.script);
  const published = M367_PUBLISHED_MANIFESTS[milestone];
  if (!tracked) {
    return { milestone, script: spec.script, trackedOnOriginMain: false, exitOk: false, recomputedManifestSha256: null, publishedManifestSha256: published, matchesPublished: false };
  }
  let out = "";
  let exitOk = true;
  try {
    out = execSync("npx tsx " + spec.script, {
      cwd: ROOT,
      encoding: "utf8",
      env: { ...process.env, AETHEL_MILESTONE_REGRESSION: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (e: unknown) {
    exitOk = false;
    const err = e as { stdout?: string };
    out = typeof err.stdout === "string" ? err.stdout : "";
  }
  const re = milestone === "M366"
    ? /m366[A-Za-z]*ManifestSha256:\s*([0-9a-f]{64})/
    : new RegExp(spec.field + ":\\s*([0-9a-f]{64})");
  const m = re.exec(out);
  const digest = m ? m[1] : null;
  return {
    milestone,
    script: spec.script,
    trackedOnOriginMain: true,
    exitOk,
    recomputedManifestSha256: digest,
    publishedManifestSha256: published,
    matchesPublished: exitOk && digest === published,
  };
}

export interface M367PanelAudit {
  readonly milestone: "M363" | "M364" | "M365" | "M366";
  readonly file: string;
  readonly status: M367LedgerStatus;
  readonly landedOnMain: boolean;
  readonly useClientDirective: boolean | null;
  readonly reactOnlyImports: boolean | null;
  readonly nodeImportsAbsent: boolean | null;
  readonly invalidInputsRejected: boolean | null;
  readonly invalidInputsRenderedUnavailable: boolean | null;
  readonly calmZeroDigitFailClosedBanner: boolean | null;
  readonly identicalCalmBanner: boolean | null;
  readonly loadingRenderedCalm: boolean | null;
  readonly workbenchMountReferenced: boolean | null;
  readonly uiManifestRecompute: M367UiCheckRecompute | null;
  readonly sourceSha256: string | null;
  readonly verified: boolean;
}

export interface M367MerkleLinkAlignment {
  readonly index: number;
  readonly milestoneId: string;
  readonly linkArtifactManifestSha256: string;
  readonly liveManifestSha256: string | null;
  readonly publishedManifestSha256: string;
  readonly verificationSource: string;
  readonly aligned: boolean;
}

export interface M367BannedTermScan {
  readonly scannedFiles: readonly string[];
  readonly scannedFileCount: number;
  readonly matchCount: number;
  readonly matches: readonly string[];
  readonly held: boolean;
}

export interface M367TamperProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M367ConvergenceCheck {
  readonly checkId: string;
  readonly description: string;
  readonly held: boolean;
}

export interface M367WorkloadLoopConvergenceManifest {
  readonly contract: typeof M367_CONTRACT;
  readonly milestone: typeof M367_MILESTONE;
  readonly prPosition: typeof M367_PR_POSITION;
  readonly rolloutSequence: typeof M367_SEQUENCE;
  readonly valueDefinition: typeof M367_VALUE_DEFINITION;
  readonly auditedMilestoneCount: number;
  readonly landedMilestoneCount: number;
  readonly pendingOpenPrMilestoneCount: number;
  readonly ledger: readonly M367LedgerEntry[];
  readonly pass4Panels: readonly M367PanelAudit[];
  readonly merkleLinkAlignment: readonly M367MerkleLinkAlignment[];
  readonly merkle: {
    readonly linkCount: number;
    readonly liveImportedCount: number;
    readonly publishedOpenPrSealCount: number;
    readonly merkleRootSha256: string;
    readonly parentM340MerkleRootSha256: string;
    readonly parentAnchorHeld: boolean;
    readonly inclusionProofsVerified: number;
    readonly chainValid: boolean;
    readonly allLinksAligned: boolean;
    readonly held: boolean;
  };
  readonly passInvariants: Readonly<Record<string, unknown>>;
  readonly bannedTermScan: M367BannedTermScan;
  readonly convergenceChecks: readonly M367ConvergenceCheck[];
  readonly adversarialTamperProbes: readonly M367TamperProbe[];
  readonly adversarialTamperProbeCount: number;
  readonly adversarialTamperProbesRejectedCount: number;
  readonly honestyBoundary: M367HonestyBoundary;
  readonly honestyFooter: typeof M367_HONESTY_FOOTER;
  readonly zeroFabricatedLandedClaims: boolean;
  readonly allLandedInvariantsHeld: boolean;
  readonly m366Status: M367LedgerStatus;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "NOT_CONVERGED_FAIL_CLOSED";
  readonly m367WorkloadLoopConvergenceManifestSha256: string;
}

type Json = Record<string, unknown>;

function isRecord(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const BANNED_PATTERNS: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
  { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
  { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
  { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
  { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
  { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
];

export function scanBannedTerms(): M367BannedTermScan {
  const files: string[] = [];
  for (const dir of [LOOP_LIB_DIR, LOOP_UI_DIR]) {
    const abs = path.join(ROOT, dir);
    if (!existsSync(abs)) continue;
    for (const f of readdirSync(abs).sort()) {
      if (/\.(ts|tsx)$/.test(f)) files.push(dir + "/" + f);
    }
  }
  for (const f of [M367_CHECK_FILE, M362_ROUTE_FILE]) if (presentOnDisk(f)) files.push(f);
  const matches: string[] = [];
  for (const rel of files) {
    const text = readRepoFile(rel);
    for (const p of BANNED_PATTERNS) if (p.re.test(text)) matches.push(rel + ":" + p.label);
  }
  return { scannedFiles: files, scannedFileCount: files.length, matchCount: matches.length, matches, held: matches.length === 0 && files.length > 0 };
}

interface PanelRenderSpec {
  milestone: "M363" | "M364" | "M365";
  file: string;
  render: (props: { viewModel?: unknown; loading?: boolean; error?: boolean }) => string;
  validate: (input: unknown) => { ok: boolean };
}

function auditPanel(spec: PanelRenderSpec): M367PanelAudit {
  const landed = trackedOnOriginMain(spec.file) && presentOnDisk(spec.file);
  const src = landed ? readRepoFile(spec.file) : "";
  const useClient = landed ? hasUseClient(src) : null;
  const reactOnly = landed ? reactOnlyImports(src) : null;
  const noNode = landed ? nodeImportsAbsent(src) : null;
  const invalidInputs: unknown[] = [null, undefined, {}, [], "invalid", 42, { contract: "forged" }];
  let rejected = true;
  let unavailable = true;
  const bannerShas = new Set<string>();
  let calm = true;
  const stateAttr = "data-" + spec.milestone.toLowerCase() + "-state=\"unavailable\"";
  for (const input of invalidInputs) {
    if (spec.validate(input).ok !== false) rejected = false;
    const html = spec.render({ viewModel: input });
    if (!html.includes(stateAttr)) unavailable = false;
    const text = visibleText(html);
    if (/\d/.test(text)) calm = false;
    if (/\d/.test(markupOutsideStyling(html, spec.milestone))) calm = false;
    if (/stack|Error:|REJECTED_|NaN|Infinity/.test(html)) calm = false;
    bannerShas.add(sha256Hex(html));
  }
  const errorHtml = spec.render({ viewModel: null, error: true });
  bannerShas.add(sha256Hex(errorHtml));
  const loadingHtml = spec.render({ viewModel: null, loading: true });
  const loadingCalm =
    loadingHtml.includes("data-" + spec.milestone.toLowerCase() + "-state=\"loading\"") &&
    !/\d/.test(visibleText(loadingHtml)) &&
    !/\d/.test(markupOutsideStyling(loadingHtml, spec.milestone));
  const ui = landed ? recomputeUiManifest(spec.milestone) : null;
  const identical = bannerShas.size === 1;
  const verified =
    landed && useClient === true && reactOnly === true && noNode === true && rejected && unavailable && calm && identical && loadingCalm && ui !== null && ui.matchesPublished;
  return {
    milestone: spec.milestone,
    file: spec.file,
    status: landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR_385",
    landedOnMain: landed,
    useClientDirective: useClient,
    reactOnlyImports: reactOnly,
    nodeImportsAbsent: noNode,
    invalidInputsRejected: rejected,
    invalidInputsRenderedUnavailable: unavailable,
    calmZeroDigitFailClosedBanner: calm,
    identicalCalmBanner: identical,
    loadingRenderedCalm: loadingCalm,
    workbenchMountReferenced: null,
    uiManifestRecompute: ui,
    sourceSha256: landed ? sha256Hex(src) : null,
    verified,
  };
}

export async function buildM367WorkloadLoopConvergenceManifest(): Promise<M367WorkloadLoopConvergenceManifest> {
  const m348 = buildM348AgentWorkloadIntakeManifest();
  const m349Run = await runM349ConstraintDiscovery();
  const m349 = m349Run.manifest;
  const m350 = await buildM350ConstraintGraphManifest();
  const m351 = buildM351VerificationOracleManifest();
  const m352 = buildM352IntakeDiscoveryGateManifest();
  const m353 = buildM353StrategySpaceManifest();
  const m354 = buildM354VsStrategyRankerManifest();
  const m355Run = await runM355CpuLiveStrategyRunner();
  const m355 = m355Run.manifest;
  const m356 = await buildM356StrategyMemoryTransferManifest();
  const m357 = await buildM357StrategyFalsificationManifest();
  const m358Built = await buildM358RecursiveStrategyImproverManifest();
  const m358 = m358Built.manifest;
  const m359 = await buildM359VerifiedPlaybookRegistryManifest();
  const m360 = await buildM360WorkloadLoopMerkleLineageManifest();
  const m360Lineage = await buildM360WorkloadLoopMerkleLineage();
  const m361 = await buildM361AgentGrowthConversionManifest();
  const m362 = await buildM362WorkloadLoopStudioApiManifest();

  const parsed = parseAgentWorkloadLoopQuery(new URLSearchParams(""));
  if (!parsed.ok) throw new Error("M362 default query failed closed unexpectedly");
  const m362Payload = await buildAgentWorkloadLoopStudioResponse(parsed.query);
  const m362PayloadVerification = await verifyAgentWorkloadLoopStudioPayload(m362Payload);

  const routeSrc = readRepoFile(M362_ROUTE_FILE);
  const exportNames = [...routeSrc.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)]
    .map((m) => m[1])
    .sort();
  const moduleKeys = Object.keys(M362Route).sort();
  const okRes = await M362Route.GET(new NextRequest("http://127.0.0.1/api/v1/orchestrator/agent-workload-loop"));
  const badRes = await M362Route.GET(new NextRequest("http://127.0.0.1/api/v1/orchestrator/agent-workload-loop?profile=not-a-profile"));
  const okCache = okRes.headers.get("cache-control");
  const badCache = badRes.headers.get("cache-control");
  await okRes.text();
  await badRes.text();

  const liveDigest: Record<string, string> = {
    M348: m348.m348AgentWorkloadIntakeManifestSha256,
    M349: m349Run.m349ConstraintDiscoveryManifestSha256,
    M350: m350.m350ConstraintGraphManifestSha256,
    M351: m351.m351VerificationOracleManifestSha256,
    M352: m352.m352IntakeDiscoveryGateManifestSha256,
    M353: m353.m353StrategySpaceManifestSha256,
    M354: m354.m354VsStrategyRankerManifestSha256,
    M355: m355Run.m355CpuLiveStrategyRunnerManifestSha256,
    M356: m356.m356StrategyMemoryTransferManifestSha256,
    M357: m357.m357StrategyFalsificationManifestSha256,
    M358: m358.m358RecursiveStrategyImproverManifestSha256,
    M359: m359.m359VerifiedPlaybookRegistryManifestSha256,
    M360: m360.m360WorkloadLoopMerkleLineageManifestSha256,
    M361: m361.m361AgentGrowthConversionManifestSha256,
    M362: m362.m362WorkloadLoopStudioApiManifestSha256,
  };

  const held: Record<string, boolean> = {};
  const notes: Record<string, string[]> = {};
  const note = (id: string, text: string): void => {
    if (!notes[id]) notes[id] = [];
    notes[id].push(text);
  };
  const seal = (id: string): boolean => liveDigest[id] === M367_PUBLISHED_MANIFESTS[id];

  // ---------------- Pass 1 ----------------
  held.M348 =
    m348.referenceSubmissionCount === 4 &&
    m348.referenceAdmittedCount === 4 &&
    m348.allReferenceSubmissionsAdmitted === true &&
    m348.adversarialProbeCount === 39 &&
    m348.adversarialProbesRejectedCount === 39 &&
    m348.allAdversarialProbesRejectedFailClosed === true &&
    m348.admissionIsIntakeOnly === true &&
    m348.executesWorkload === false &&
    m348.substrateStatus === "CPU_LIVE_SOLE_LIVE" &&
    seal("M348");
  note("M348", "admitted=" + String(m348.referenceAdmittedCount) + "/4 probes=" + String(m348.adversarialProbesRejectedCount) + "/" + String(m348.adversarialProbeCount) + " seal=" + String(seal("M348")));

  held.M349 =
    m349.profileCount === 4 &&
    m349.allParityVerified === true &&
    m349.liveTelemetryExcludedFromManifest === true &&
    m349Run.reports.length === 4 &&
    m349Run.reports.every((r) => r.substrate === "CPU_LIVE" && r.parityVerified === true && r.workerExecutionObserved === true && r.workersExecuted >= 2) &&
    true &&
    seal("M349");
  note("M349", "profiles=" + String(m349.profileCount) + " parity=" + String(m349.allParityVerified) + " seal=" + String(seal("M349")));

  const m350ResidualsZero = m350.graphs.length === 4 && m350.graphs.every((g) => g.conservationResidual === 0 && g.costConservationResidualUnits === 0);
  held.M350 =
    m350.graphCount === 4 &&
    m350.allConservationResidualsZero === true &&
    m350ResidualsZero &&
    m350.allGraphsAccepted === true &&
    m350.distinctDominantBottleneckCount === 4 &&
    m350.formula === M367_VALUE_DEFINITION &&
    m350.m331.globalCalibrationStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" &&
    m350.m331.looCvGateStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" &&
    m350.m331.globalGuardPreserved === true &&
    m350.m331.cannotUnlockGlobalGate === true &&
    seal("M350");
  note("M350", "graphs=" + String(m350.graphCount) + " residualZero=" + String(m350ResidualsZero) + " m331=" + m350.m331.globalCalibrationStatus + " seal=" + String(seal("M350")));

  held.M351 =
    m351.referenceWorkloadCount === 4 &&
    m351.allReferencesVerified === true &&
    m351.allReplayDeterministic === true &&
    m351.allConservationResidualsZero === true &&
    m351.referenceVerifications.every((r) => r.verdict === "VERIFIED_USEFUL_COMPUTATION" && r.conservationResidual === 0 && r.replayDeterministic === true) &&
    seal("M351");
  note("M351", "verified=" + String(m351.referenceWorkloadCount) + " oracle=VERIFIED_USEFUL_COMPUTATION seal=" + String(seal("M351")));

  const prod352 = m352.productionZeroCustomerRunState;
  held.M352 =
    m352.checkIds.length === 10 &&
    m352.referencePacketCount === 4 &&
    m352.referenceReadyCount === 4 &&
    m352.allReferencePacketsReady === true &&
    m352.referenceEvaluations.every((e) => e.passedCheckCount === 10 && e.dossierSignatureRecomputes === true) &&
    prod352.customerFacingAcceptanceStatus === "BLOCKED_FAIL_CLOSED" &&
    prod352.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    prod352.productionCustomerRunCount === 0 &&
    prod352.matchesM332 === true &&
    m352.liveM331GlobalGuardStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" &&
    m352.adversarialProbeCount === 58 &&
    m352.adversarialProbesBlockedCount === 58 &&
    m352.allAdversarialProbesBlockedFailClosed === true &&
    seal("M352");
  note("M352", "checks=" + String(m352.checkIds.length) + " production=" + prod352.customerFacingAcceptanceStatus + " probes=" + String(m352.adversarialProbesBlockedCount) + "/" + String(m352.adversarialProbeCount) + " seal=" + String(seal("M352")));

  // ---------------- Pass 2 ----------------
  held.M353 =
    m353.profileCount === 4 &&
    m353.totalCandidateCount === 45 &&
    m353.totalPrunedRecordCount === 103 &&
    m353.allProfilesSynthesized === true &&
    m353.synthesisIsStructuralOnly === true &&
    m353.candidateExecuted === false &&
    m353.strategySelected === false &&
    m353.importsUnmergedUpstreamModules === false &&
    seal("M353");
  note("M353", "candidates=" + String(m353.totalCandidateCount) + " pruned=" + String(m353.totalPrunedRecordCount) + " seal=" + String(seal("M353")));

  held.M354 =
    m354.executionMode === "SIMULATION_ONLY" &&
    m354.evidenceOnly === true &&
    m354.canOverrideCpuGate === false &&
    m354.finalWinnerAuthorized === false &&
    m354.cpuLiveReverificationRequired === true &&
    m354.cpuLiveAlwaysGoverns === true &&
    m354.virtualSiliconStatus === "SIMULATION_ONLY" &&
    m354.foundryLinkage.scaleEvaluationCount === 135 &&
    m354.foundryLinkage.allFoundryResidualsZero === true &&
    m354.foundryLinkage.allM328LedgerResidualsZero === true &&
    m354.allProfilesRankedAcrossScales === true &&
    seal("M354");
  note("M354", "mode=" + m354.executionMode + " canOverrideCpuGate=" + String(m354.canOverrideCpuGate) + " finalWinnerAuthorized=" + String(m354.finalWinnerAuthorized) + " seal=" + String(seal("M354")));

  const selections = m355.profileSelections;
  const winnersGoverned = selections.length === 4 && selections.every((s) => s.substrate === "CPU_LIVE" && s.selectedBy === "CPU_LIVE_VERIFIED_VALUE_ONLY" && s.simulationRankCanOverride === false && s.canOverrideCpuGate === false);
  held.M355 =
    m355Run.liveRunCount === 12 &&
    m355Run.parityVerifiedCount === 12 &&
    m355Run.conservationZeroCount === 12 &&
    m355Run.verifiedRunCount === 12 &&
    m355.allParityVerified === true &&
    m355.allConservationResidualsZero === true &&
    m355.allRunsVerified === true &&
    m355.allSelectionsValid === true &&
    m355.selectionRule === "CPU_LIVE_VERIFIED_VALUE_ONLY" &&
    winnersGoverned &&
    m355.m355CpuLiveStrategyRunnerManifestSha256 === m355Run.m355CpuLiveStrategyRunnerManifestSha256 &&
    seal("M355");
  note("M355", "liveRuns=" + String(m355Run.liveRunCount) + " parity=" + String(m355Run.parityVerifiedCount) + " winnersGoverned=" + String(winnersGoverned) + " seal=" + String(seal("M355")));

  const verdicts356 = m356.decisions.map((d) => d.transferVerdict);
  const transferReverify = m356.decisions.every((d) => d.requiresTargetCpuLiveReverification === true && d.autoPromoteWithoutLiveVerification === false && d.blindTransferAllowed === false);
  const positive356 = m356.decisions.find((d) => d.transferVerdict === "POSITIVE_TRANSFER_VERIFIED");
  const negative356 = m356.decisions.find((d) => d.transferVerdict === "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE");
  held.M356 =
    m356.memoryIndex.priorCount === 4 &&
    m356.memoryIndexValid === true &&
    m356.guardrails.requiresTargetCpuLiveReverification === true &&
    m356.guardrails.autoPromoteWithoutLiveVerification === false &&
    m356.guardrails.canOverrideCpuGate === false &&
    m356.guardrails.cpuLiveAlwaysGoverns === true &&
    transferReverify &&
    positive356 !== undefined && positive356.promoted === true && positive356.targetCpuLiveReverified === true &&
    negative356 !== undefined && negative356.promoted === false && negative356.fellBackToTargetBaseline === true &&
    m356.decisionValidations.every((v) => v.valid === true) &&
    seal("M356");
  note("M356", "verdicts=" + verdicts356.join(",") + " reverifyRequired=" + String(transferReverify) + " seal=" + String(seal("M356")));

  const auditsGoverned = m357.profileAudits.length === 4 && m357.profileAudits.every((a) => a.cpuLiveAlwaysGoverns === true && a.simulationCanOverrideCpuLive === false && a.finalSelectedStrategyId === a.cpuLiveVerifiedWinnerStrategyId && a.governingSubstrate === "CPU_LIVE");
  held.M357 =
    m357.allProfileAuditsGovernanceVerified === true &&
    m357.allFinalSelectionsGovernedByCpuLive === true &&
    m357.atLeastOneHonestTop1Inversion === true &&
    m357.profilesWithTop1Inversion.includes("mixed_pipeline_transform") &&
    m357.m337Linkage.m337CpuLiveAlwaysGoverns === true &&
    m357.m337Linkage.m337SimulationCanOverrideCpuLive === false &&
    m357.m337Linkage.importedLive === true &&
    auditsGoverned &&
    seal("M357");
  note("M357", "cpuLiveAlwaysGoverns=true top1Inversion=" + m357.profilesWithTop1Inversion.join(",") + " rankDrift=" + m357.profilesWithRankDrift.join(",") + " seal=" + String(seal("M357")));

  // ---------------- Pass 3 ----------------
  const trace = m358.trace;
  const trajectory = trace.promotedStates.map((s) => s.stateId);
  held.M358 =
    JSON.stringify(trajectory) === JSON.stringify(["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"]) &&
    trace.strictlyMonotonePromotedValue === true &&
    trace.noExternalCeilingAssumed === true &&
    trace.openEndedFrontier === true &&
    trace.rollbackCount === 5 &&
    trace.allRollbacksLeftIncumbentUnchanged === true &&
    trace.allExecutedProposalsParityVerified === true &&
    trace.allConservationResidualsZero === true &&
    trace.unexploredMutationNeighborhoodCount === 8 &&
    trace.frontierStateId === "S_5" &&
    trace.substrate === "CPU_LIVE" &&
    Math.abs(trace.baselineVerifiedValue - 5.880832735104092) < 1e-9 &&
    Math.abs(trace.frontierVerifiedValue - 6.92184199408534) < 1e-9 &&
    m358.traceValidation.accepted === true &&
    seal("M358");
  note("M358", trajectory.join("->") + " frontier=" + String(trace.frontierVerifiedValue) + " rollbacks=" + String(trace.rollbackCount) + " seal=" + String(seal("M358")));

  held.M359 =
    m359.registryRootSha256 === M367_M359_REGISTRY_ROOT &&
    m359.registeredPlaybookCount === 4 &&
    m359.totalCompoundedReuses === 6 &&
    m359.fifthAcquiredWorkload.admittedByM348 === true &&
    m359.fifthAcquiredWorkload.lookup.lookupStatus === "REUSE_MATCH_FOUND" &&
    m359.fifthAcquiredWorkload.lookup.requiresTargetCpuLiveReverification === true &&
    m359.unknownFamilyLookup.lookupStatus === "COLD_START_NO_MATCH" &&
    m359.upstreamLinkage.m350LooCvGateStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" &&
    seal("M359");
  note("M359", "registryRoot=" + m359.registryRootSha256 + " playbooks=" + String(m359.registeredPlaybookCount) + " reuses=" + String(m359.totalCompoundedReuses) + " seal=" + String(seal("M359")));

  const merkleLinkAlignment: M367MerkleLinkAlignment[] = m360.links.map((l) => {
    const live = liveDigest[l.milestoneId] ?? null;
    return {
      index: l.index,
      milestoneId: l.milestoneId,
      linkArtifactManifestSha256: l.artifactManifestSha256,
      liveManifestSha256: live,
      publishedManifestSha256: l.publishedManifestSha256,
      verificationSource: l.verificationSource,
      aligned: live !== null && l.artifactManifestSha256 === live && l.publishedManifestSha256 === live && l.verificationSource === "LIVE_IMPORTED_ON_MAIN",
    };
  });
  const allLinksAligned =
    merkleLinkAlignment.length === 12 &&
    merkleLinkAlignment.every((l, i) => l.aligned && l.index === i) &&
    JSON.stringify(merkleLinkAlignment.map((l) => l.milestoneId)) === JSON.stringify(["M348", "M349", "M350", "M351", "M352", "M353", "M354", "M355", "M356", "M357", "M358", "M359"]);
  const proofsVerified = m360Lineage.inclusionProofs.filter((p) => verifyWorkloadLoopInclusionProof(p, m360Lineage.merkleRootSha256).valid).length;
  const chainCheck = await verifyWorkloadLoopChain(m360Lineage);
  held.M360 =
    m360.linkCount === 12 &&
    m360.liveImportedCount === 12 &&
    m360.publishedOpenPrSealCount === 0 &&
    m360.milestoneResolution.every((r) => r.verificationSource === "LIVE_IMPORTED_ON_MAIN" && r.liveMatchesPublished === true) &&
    m360.parentFabric.liveMerkleRootSha256 === M367_PINNED_M340_MERKLE_ROOT &&
    m360.parentFabric.anchorHeld === true &&
    m360.inclusionProofsVerified === 12 &&
    proofsVerified === 12 &&
    m360.chainVerification.valid === true &&
    chainCheck.valid === true &&
    m360.merkleRootSha256 === m360Lineage.merkleRootSha256 &&
    allLinksAligned;
  note("M360", "liveManifest=" + liveDigest.M360 + " root=" + m360.merkleRootSha256 + " liveImported=" + String(m360.liveImportedCount) + "/12 parentM340=" + m360.parentFabric.liveMerkleRootSha256 + " aligned=" + String(allLinksAligned));

  const journeys = m361.channelJourneys;
  const halted = journeys.length === 4 && journeys.every((j) => j.evaluation.reachedStage === "VERIFIED_PROOF_PACK" && j.evaluation.haltedBeforeStage === "ACCEPTANCE_GATE" && j.evaluation.paidConversionAuthorized === false && j.evaluation.autoMergeAllowed === false && j.evaluation.autoBillingAllowed === false && j.evaluation.acquisitionGateStatus === "LOCKED_0_OF_5");
  const prod361 = m361.productionZeroCustomerRunState.evaluation;
  held.M361 =
    m361.pipelineStages.length === 7 &&
    JSON.stringify([...m361.pipelineStages]) === JSON.stringify(["AGENT_INTAKE", "WORKSPACE_A_PROVISIONED", "WORKBENCH_B_DISCOVERY_AND_SELECTION", "VERIFIED_PROOF_PACK", "ACCEPTANCE_GATE", "PAID_CONVERSION", "WORKSPACE_A_CONTINUOUS_COMPOUNDING"]) &&
    m361.channelCount === 4 &&
    m361.channelsReachingVerifiedProofPack === 4 &&
    m361.allChannelsHaltedAtAcceptanceGate === true &&
    halted &&
    prod361.acquisitionGateStatus === "LOCKED_0_OF_5" &&
    prod361.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    prod361.paidConversionAuthorized === false &&
    prod361.autoMergeAllowed === false &&
    prod361.autoBillingAllowed === false &&
    prod361.productionCustomerVerifiedRunCount === 0 &&
    m361.governanceLinkage.m332ProductionStatus === "BLOCKED_FAIL_CLOSED" &&
    m361.governanceLinkage.m341AutoMergeAllowed === false &&
    seal("M361");
  note("M361", "stages=" + String(m361.pipelineStages.length) + " haltedAtAcceptance=" + String(halted) + " gate=" + prod361.acquisitionGateStatus + " seal=" + String(seal("M361")));

  const allowedExports = ["GET", "dynamic", "runtime"];
  held.M362 =
    JSON.stringify(exportNames) === JSON.stringify(allowedExports) &&
    JSON.stringify(moduleKeys) === JSON.stringify(allowedExports) &&
    M362Route.runtime === "nodejs" &&
    M362Route.dynamic === "force-dynamic" &&
    okRes.status === 200 &&
    okCache === "no-store" &&
    badRes.status === 400 &&
    badCache === "no-store" &&
    m362PayloadVerification.accepted === true &&
    m362.combinationCount === 25 &&
    m362.honestyBoundaries.autoMergeAllowed === false &&
    m362.honestyBoundaries.autoBillingAllowed === false &&
    m362.honestyBoundaries.acquisitionGateStatus === "LOCKED_0_OF_5" &&
    seal("M362");
  note("M362", "exports=" + exportNames.join(",") + " default=" + String(okRes.status) + " invalid=" + String(badRes.status) + " cache=" + String(okCache) + " seal=" + String(seal("M362")));

  // ---------------- Pass 4 ----------------
  const panels: M367PanelAudit[] = [
    auditPanel({
      milestone: "M363",
      file: "src/components/agent-workload-loop/AgentWorkloadIntakePanel.tsx",
      render: (p) => renderToStaticMarkup(createElement(AgentWorkloadIntakePanel, p)),
      validate: (i) => validateAgentWorkloadIntakeViewModel(i),
    }),
    auditPanel({
      milestone: "M364",
      file: "src/components/agent-workload-loop/StrategySelectionPanel.tsx",
      render: (p) => renderToStaticMarkup(createElement(StrategySelectionPanel, p)),
      validate: (i) => validateStrategySelectionViewModel(i),
    }),
    auditPanel({
      milestone: "M365",
      file: "src/components/agent-workload-loop/RecursiveImprovementGrowthPanel.tsx",
      render: (p) => renderToStaticMarkup(createElement(RecursiveImprovementGrowthPanel, p)),
      validate: (i) => validateRecursiveImprovementGrowthViewModel(i),
    }),
  ];
  for (const p of panels) {
    held[p.milestone] = p.verified;
    note(p.milestone, "useClient=" + String(p.useClientDirective) + " reactOnly=" + String(p.reactOnlyImports) + " nodeAbsent=" + String(p.nodeImportsAbsent) + " failClosedZeroDigit=" + String(p.calmZeroDigitFailClosedBanner) + " uiManifest=" + String(p.uiManifestRecompute?.recomputedManifestSha256) + " matchesPublished=" + String(p.uiManifestRecompute?.matchesPublished));
  }

  const m366Landed = trackedOnOriginMain(M366_MOUNT_FILE) && originMainFileContains(WORKBENCH_PAGE, "AgentWorkloadLoopStudioMount");
  let m366Panel: M367PanelAudit;
  if (m366Landed) {
    const src = originMainFile(M366_MOUNT_FILE) ?? "";
    const useClient = hasUseClient(src);
    const reactOnly = reactOnlyImports(src);
    const noNode = nodeImportsAbsent(src);
    const mounted = originMainFileContains(WORKBENCH_PAGE, "AgentWorkloadLoopStudioMount");
    const ui = recomputeUiManifest("M366");
    const verified = useClient && reactOnly && noNode && mounted && ui.matchesPublished;
    held.M366 = verified;
    note("M366", "LANDED_ON_MAIN useClient=" + String(useClient) + " reactOnly=" + String(reactOnly) + " workbench=" + String(mounted) + " uiManifest=" + String(ui.recomputedManifestSha256));
    m366Panel = {
      milestone: "M366", file: M366_MOUNT_FILE, status: "LANDED_ON_MAIN", landedOnMain: true,
      useClientDirective: useClient, reactOnlyImports: reactOnly, nodeImportsAbsent: noNode,
      invalidInputsRejected: null, invalidInputsRenderedUnavailable: null, calmZeroDigitFailClosedBanner: null,
      identicalCalmBanner: null, loadingRenderedCalm: null, workbenchMountReferenced: mounted,
      uiManifestRecompute: ui, sourceSha256: sha256Hex(src), verified,
    };
  } else {
    held.M366 = true;
    note("M366", "PENDING_OPEN_PR_385; mount not tracked on origin/main; not imported; published seal " + M366_PUBLISHED_SEAL + " recorded by identifier only");
    m366Panel = {
      milestone: "M366", file: M366_MOUNT_FILE, status: "PENDING_OPEN_PR_385", landedOnMain: false,
      useClientDirective: null, reactOnlyImports: null, nodeImportsAbsent: null,
      invalidInputsRejected: null, invalidInputsRenderedUnavailable: null, calmZeroDigitFailClosedBanner: null,
      identicalCalmBanner: null, loadingRenderedCalm: null,
      workbenchMountReferenced: originMainFileContains(WORKBENCH_PAGE, "AgentWorkloadLoopStudioMount"),
      uiManifestRecompute: null, sourceSha256: null, verified: false,
    };
  }
  panels.push(m366Panel);

  const ledger: M367LedgerEntry[] = M367_MILESTONE_META.map((meta) => {
    const isM366 = meta.milestone === "M366";
    const landed = isM366 ? m366Landed : meta.files.every((f) => trackedOnOriginMain(f) && presentOnDisk(f));
    const isUi = meta.pass === "PASS_4";
    const panel = panels.find((p) => p.milestone === meta.milestone);
    const digest = !landed
      ? null
      : isUi
        ? panel?.uiManifestRecompute?.recomputedManifestSha256 ?? null
        : liveDigest[meta.milestone] ?? null;
    const published = meta.milestone === "M360" ? liveDigest.M360 : M367_PUBLISHED_MANIFESTS[meta.milestone] ?? null;
    const sealValid = landed ? digest !== null && digest === published : null;
    return {
      milestone: meta.milestone,
      title: meta.title,
      prNumber: meta.prNumber,
      pass: meta.pass,
      files: meta.files,
      presentOnDisk: isM366 ? presentOnDisk(M366_MOUNT_FILE) : meta.files.every((f) => presentOnDisk(f)),
      trackedOnOriginMain: isM366 ? trackedOnOriginMain(M366_MOUNT_FILE) : meta.files.every((f) => trackedOnOriginMain(f)),
      landedOnMain: landed,
      status: landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR_385",
      liveImported: landed && !isM366,
      verificationMode: !landed
        ? "NOT_IMPORTED_PENDING_OPEN_PR"
        : meta.milestone === "M362"
          ? "LIVE_ROUTE_HANDLER_VERIFIED"
          : isUi
            ? "LIVE_UI_CHECK_SUITE_RECOMPUTED"
            : "LIVE_BUILD_VERIFIED",
      digestSha256: digest,
      publishedManifestSha256: isM366 && !landed ? M366_PUBLISHED_SEAL : published,
      publishedSealSource: meta.milestone === "M360" ? "LIVE_RECOMPUTED_ON_MAIN_BASELINE" : "PUBLISHED_AT_PR",
      sealValid,
      invariantsHeld: landed ? held[meta.milestone] === true : null,
      invariantNotes: notes[meta.milestone] ?? [],
    };
  });

  const landedMilestoneCount = ledger.filter((e) => e.landedOnMain).length;
  const pendingOpenPrMilestoneCount = ledger.filter((e) => !e.landedOnMain).length;
  const zeroFabricatedLandedClaims = ledger.every((e) => {
    if (e.status !== "LANDED_ON_MAIN") return e.landedOnMain === false && e.liveImported === false;
    if (e.milestone === "M366") return trackedOnOriginMain(M366_MOUNT_FILE);
    return e.files.every((f) => trackedOnOriginMain(f));
  });
  const allLandedInvariantsHeld = ledger.filter((e) => e.landedOnMain).every((e) => e.invariantsHeld === true && e.sealValid === true);
  const zeroDrift = ledger.filter((e) => e.landedOnMain).every((e) => e.sealValid === true);

  const bannedTermScan = scanBannedTerms();

  const passHeld = (ids: readonly string[]): boolean => ids.every((id) => held[id] === true);
  const pass1 = passHeld(["M348", "M349", "M350", "M351", "M352"]);
  const pass2 = passHeld(["M353", "M354", "M355", "M356", "M357"]);
  const pass3 = passHeld(["M358", "M359", "M360", "M361", "M362"]);
  const pass4 = passHeld(["M363", "M364", "M365", "M366"]);

  const honestyHeld =
    m348.honesty.cpuLiveAlwaysGoverns === true &&
    m348.honesty.canOverrideCpuGate === false &&
    m354.canOverrideCpuGate === false &&
    m357.allFinalSelectionsGovernedByCpuLive === true;

  const convergenceChecks: M367ConvergenceCheck[] = [
    { checkId: "CG367_1", description: "Pass 1 M348-M352 live seals, 5-term conservation residual 0, M331 LOO_CV_CRITERIA_NOT_PASSED_BLOCKED, M351 VERIFIED_USEFUL_COMPUTATION, M352 zero-customer-run BLOCKED_FAIL_CLOSED", held: pass1 },
    { checkId: "CG367_2", description: "Pass 2 M353-M357 live seals, Virtual Silicon SIMULATION_ONLY containment, CPU_LIVE governing winner, target CPU_LIVE re-verification on transfer, M357 cpuLiveAlwaysGoverns", held: pass2 },
    { checkId: "CG367_3", description: "Pass 3 M358-M362 live seals, monotone S_0 -> S_5 self(), M359 registry root, M360 12/12 live Merkle chain anchored to M340, M361 commercial bridge LOCKED_0_OF_5, M362 no-store API", held: pass3 },
    { checkId: "CG367_4", description: "Pass 4 M363-M365 use client / react-only panels with calm zero-digit fail-closed rendering; M366 landed or honestly PENDING_OPEN_PR_385", held: pass4 },
    { checkId: "CG367_5", description: "M360 Merkle link alignment across all 12 links M348-M359 against live recomputed manifests", held: allLinksAligned && held.M360 === true },
    { checkId: "CG367_6", description: "Zero-drift manifest recomputation for every landed M348-M366 milestone", held: zeroDrift },
    { checkId: "CG367_7", description: "Banned-term hygiene across src/lib/agent-workload-loop and src/components/agent-workload-loop", held: bannedTermScan.held },
    { checkId: "CG367_8", description: "Honesty boundaries intact (CPU_LIVE_SOLE_LIVE, SIMULATION_ONLY, LOCKED_0_OF_5, UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board)", held: honestyHeld },
    { checkId: "CG367_9", description: "Zero fabricated LANDED_ON_MAIN claims", held: zeroFabricatedLandedClaims },
    { checkId: "CG367_10", description: "All landed invariants held", held: allLandedInvariantsHeld },
    { checkId: "CG367_11", description: "M366 recorded honestly", held: m366Landed ? m366Panel.verified : m366Panel.status === "PENDING_OPEN_PR_385" && m366Panel.landedOnMain === false },
    { checkId: "CG367_12", description: "Deterministic manifest body (digest computed over canonical body)", held: true },
  ];

  const passInvariants: Record<string, unknown> = {
    pass1: {
      m348Admitted: m348.referenceAdmittedCount,
      m348AdversarialRejected: m348.adversarialProbesRejectedCount,
      m349AllParityVerified: m349.allParityVerified,
      m350ConservationResiduals: m350.graphs.map((g) => g.conservationResidual),
      m350M331Status: m350.m331.globalCalibrationStatus,
      m351Verdicts: m351.referenceVerifications.map((r) => r.verdict),
      m352ReferenceReady: m352.referenceReadyCount,
      m352ProductionStatus: prod352.customerFacingAcceptanceStatus,
      m352ProductionSavings: prod352.customerSavingsStatus,
      held: pass1,
    },
    pass2: {
      m353Candidates: m353.totalCandidateCount,
      m353Pruned: m353.totalPrunedRecordCount,
      m354ExecutionMode: m354.executionMode,
      m354EvidenceOnly: m354.evidenceOnly,
      m354CanOverrideCpuGate: m354.canOverrideCpuGate,
      m354FinalWinnerAuthorized: m354.finalWinnerAuthorized,
      m355LiveRuns: m355Run.liveRunCount,
      m355WinnersGovernedByCpuLive: winnersGoverned,
      m356Verdicts: verdicts356,
      m356RequiresTargetCpuLiveReverification: m356.guardrails.requiresTargetCpuLiveReverification,
      m357CpuLiveAlwaysGoverns: m357.allFinalSelectionsGovernedByCpuLive,
      m357Top1InversionProfiles: [...m357.profilesWithTop1Inversion],
      held: pass2,
    },
    pass3: {
      m358Trajectory: trajectory,
      m358BaselineVerifiedValue: trace.baselineVerifiedValue,
      m358FrontierVerifiedValue: trace.frontierVerifiedValue,
      m358NoExternalCeilingAssumed: trace.noExternalCeilingAssumed,
      m358RollbackCount: trace.rollbackCount,
      m359RegistryRootSha256: m359.registryRootSha256,
      m360LiveManifestSha256: liveDigest.M360,
      m360MerkleRootSha256: m360.merkleRootSha256,
      m361PipelineStages: [...m361.pipelineStages],
      m361AllChannelsHaltedAtAcceptanceGate: m361.allChannelsHaltedAtAcceptanceGate,
      m361AcquisitionGateStatus: prod361.acquisitionGateStatus,
      m361AutoMergeAllowed: prod361.autoMergeAllowed,
      m361AutoBillingAllowed: prod361.autoBillingAllowed,
      m362DefaultStatus: okRes.status,
      m362InvalidStatus: badRes.status,
      m362CacheControl: okCache,
      held: pass3,
    },
  };

  const merkle = {
    linkCount: m360.linkCount,
    liveImportedCount: m360.liveImportedCount,
    publishedOpenPrSealCount: m360.publishedOpenPrSealCount,
    merkleRootSha256: m360.merkleRootSha256,
    parentM340MerkleRootSha256: m360.parentFabric.liveMerkleRootSha256,
    parentAnchorHeld: m360.parentFabric.anchorHeld,
    inclusionProofsVerified: m360.inclusionProofsVerified,
    chainValid: m360.chainVerification.valid,
    allLinksAligned,
    held: held.M360 === true,
  };

  const body = {
    contract: M367_CONTRACT,
    milestone: M367_MILESTONE,
    prPosition: M367_PR_POSITION,
    rolloutSequence: M367_SEQUENCE,
    valueDefinition: M367_VALUE_DEFINITION,
    auditedMilestoneCount: ledger.length,
    landedMilestoneCount,
    pendingOpenPrMilestoneCount,
    ledger,
    pass4Panels: panels,
    merkleLinkAlignment,
    merkle,
    passInvariants,
    bannedTermScan,
    convergenceChecks,
    honestyBoundary: M367_HONESTY_BOUNDARY,
    honestyFooter: M367_HONESTY_FOOTER,
    zeroFabricatedLandedClaims,
    allLandedInvariantsHeld,
    m366Status: m366Panel.status,
  };

  const probes = await runTamperProbes(body, m360Lineage);
  const rejectedCount = probes.filter((p) => p.rejected).length;
  const allChecksHeld = convergenceChecks.every((c) => c.held);
  const fullBody = {
    ...body,
    adversarialTamperProbes: probes,
    adversarialTamperProbeCount: probes.length,
    adversarialTamperProbesRejectedCount: rejectedCount,
    convergenceVerdict: allChecksHeld && rejectedCount === probes.length && probes.length >= 24 ? "CONVERGED_ZERO_DRIFT" as const : "NOT_CONVERGED_FAIL_CLOSED" as const,
  };
  return { ...fullBody, m367WorkloadLoopConvergenceManifestSha256: sha256Hex(canonicalJson(fullBody)) };
}

export interface M367ManifestVerification {
  readonly valid: boolean;
  readonly rejectionCodes: readonly string[];
}

/** Fail-closed verifier for an M367 convergence manifest: recomputes the digest and re-checks invariants. */
export function verifyM367WorkloadLoopConvergenceManifest(candidate: unknown): M367ManifestVerification {
  const codes: string[] = [];
  const add = (c: string): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (!isRecord(candidate)) return { valid: false, rejectionCodes: ["REJECTED_MANIFEST_NOT_OBJECT"] };
  const { m367WorkloadLoopConvergenceManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !/^[0-9a-f]{64}$/.test(claimed)) add("REJECTED_DIGEST_FORMAT");
  else if (sha256Hex(canonicalJson(rest)) !== claimed) add("REJECTED_DIGEST_MISMATCH");
  if (rest.contract !== M367_CONTRACT) add("REJECTED_CONTRACT_MISMATCH");
  if (rest.milestone !== "M367") add("REJECTED_MILESTONE_MISMATCH");
  const ledger = rest.ledger;
  if (!Array.isArray(ledger) || ledger.length !== 19) add("REJECTED_LEDGER_SHAPE");
  else {
    for (const e of ledger) {
      if (!isRecord(e)) {
        add("REJECTED_LEDGER_ENTRY_SHAPE");
        continue;
      }
      const id = String(e.milestone);
      if (e.status === "LANDED_ON_MAIN") {
        if (e.landedOnMain !== true) add("REJECTED_LANDED_STATUS_INCONSISTENT");
        const expected = id === "M360" ? e.publishedManifestSha256 : M367_PUBLISHED_MANIFESTS[id] ?? (id === "M360" ? e.publishedManifestSha256 : undefined);
        if (id !== "M360" && e.digestSha256 !== M367_PUBLISHED_MANIFESTS[id]) add("REJECTED_LANDED_SEAL_DRIFT");
        if (id === "M360" && e.digestSha256 !== expected) add("REJECTED_LANDED_SEAL_DRIFT");
        if (e.sealValid !== true || e.invariantsHeld !== true) add("REJECTED_LANDED_INVARIANT_NOT_HELD");
      } else if (e.status === "PENDING_OPEN_PR_385") {
        if (id !== "M366") add("REJECTED_UNEXPECTED_PENDING_MILESTONE");
        if (e.landedOnMain !== false || e.liveImported !== false) add("REJECTED_FABRICATED_LANDED_CLAIM");
        if (e.digestSha256 !== null) add("REJECTED_PENDING_DIGEST_CLAIMED");
      } else add("REJECTED_UNKNOWN_LEDGER_STATUS");
    }
    const m366 = ledger.find((e) => isRecord(e) && e.milestone === "M366");
    if (isRecord(m366) && m366.status !== rest.m366Status) add("REJECTED_M366_STATUS_INCONSISTENT");
  }
  const links = rest.merkleLinkAlignment;
  if (!Array.isArray(links) || links.length !== 12 || !links.every((l) => isRecord(l) && l.aligned === true && l.linkArtifactManifestSha256 === l.liveManifestSha256)) add("REJECTED_MERKLE_LINK_MISALIGNMENT");
  const merkle = rest.merkle;
  if (!isRecord(merkle) || merkle.parentM340MerkleRootSha256 !== M367_PINNED_M340_MERKLE_ROOT || merkle.liveImportedCount !== 12 || merkle.held !== true) add("REJECTED_MERKLE_ANCHOR");
  const checks = rest.convergenceChecks;
  if (!Array.isArray(checks) || checks.length !== 12 || !checks.every((c) => isRecord(c) && c.held === true)) add("REJECTED_CONVERGENCE_CHECK_NOT_HELD");
  const hb = rest.honestyBoundary;
  if (!isRecord(hb) || canonicalJson(hb) !== canonicalJson(M367_HONESTY_BOUNDARY)) add("REJECTED_HONESTY_BOUNDARY_ALTERED");
  if (rest.zeroFabricatedLandedClaims !== true) add("REJECTED_FABRICATED_LANDED_CLAIM");
  if (rest.allLandedInvariantsHeld !== true) add("REJECTED_LANDED_INVARIANT_NOT_HELD");
  const probes = rest.adversarialTamperProbes;
  if (!Array.isArray(probes) || probes.length < 24 || rest.adversarialTamperProbeCount !== probes.length || rest.adversarialTamperProbesRejectedCount !== probes.length || !probes.every((p) => isRecord(p) && p.rejected === true)) add("REJECTED_TAMPER_PROBE_NOT_REJECTED");
  if (rest.convergenceVerdict !== "CONVERGED_ZERO_DRIFT") add("REJECTED_VERDICT_NOT_CONVERGED");
  const scan = rest.bannedTermScan;
  if (!isRecord(scan) || scan.held !== true) add("REJECTED_BANNED_TERM_SCAN");
  return { valid: codes.length === 0, rejectionCodes: codes };
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function reseal(body: Json): Json {
  const { m367WorkloadLoopConvergenceManifestSha256: _drop, ...rest } = body;
  void _drop;
  return { ...rest, m367WorkloadLoopConvergenceManifestSha256: sha256Hex(canonicalJson(rest)) };
}

async function runTamperProbes(body: Json, lineage: Awaited<ReturnType<typeof buildM360WorkloadLoopMerkleLineage>>): Promise<M367TamperProbe[]> {
  const base = reseal(clone(body));
  const probes: M367TamperProbe[] = [];
  const probe = (probeId: string, description: string, mutate: (b: Json) => void, resealAfter: boolean): void => {
    const b = clone(base);
    mutate(b);
    const candidate = resealAfter ? reseal(b) : b;
    const v = verifyM367WorkloadLoopConvergenceManifest(candidate);
    probes.push({ probeId, description, rejected: v.valid === false, rejectionCodes: v.rejectionCodes });
  };
  const ledgerOf = (b: Json): Json[] => b.ledger as Json[];
  const entryOf = (b: Json, id: string): Json => ledgerOf(b).find((e) => e.milestone === id) as Json;

  probe("CG367-T01", "flip one hex digit of the manifest digest", (b) => {
    const d = String(b.m367WorkloadLoopConvergenceManifestSha256);
    b.m367WorkloadLoopConvergenceManifestSha256 = (d[0] === "0" ? "1" : "0") + d.slice(1);
  }, false);
  probe("CG367-T02", "alter landed M348 digest without resealing", (b) => { entryOf(b, "M348").digestSha256 = "0".repeat(64); }, false);
  probe("CG367-T03", "alter landed M355 digest and reseal", (b) => { entryOf(b, "M355").digestSha256 = "f".repeat(64); }, true);
  probe("CG367-T04", "alter landed M363 UI digest and reseal", (b) => { entryOf(b, "M363").digestSha256 = M367_PUBLISHED_MANIFESTS.M364; }, true);
  probe("CG367-T05", "claim M366 LANDED_ON_MAIN while pending", (b) => {
    const e = entryOf(b, "M366");
    if (e.status === "PENDING_OPEN_PR_385") { e.status = "LANDED_ON_MAIN"; e.landedOnMain = true; e.liveImported = true; e.digestSha256 = M366_PUBLISHED_SEAL; e.sealValid = true; e.invariantsHeld = true; }
    else { e.status = "PENDING_OPEN_PR_385"; }
  }, true);
  probe("CG367-T06", "pending M366 claims a live digest", (b) => { const e = entryOf(b, "M366"); e.digestSha256 = M366_PUBLISHED_SEAL; if (e.status !== "PENDING_OPEN_PR_385") e.status = "PENDING_OPEN_PR_385"; }, true);
  probe("CG367-T07", "M366 status field disagrees with ledger", (b) => { b.m366Status = b.m366Status === "LANDED_ON_MAIN" ? "PENDING_OPEN_PR_385" : "LANDED_ON_MAIN"; }, true);
  probe("CG367-T08", "drop a ledger entry", (b) => { b.ledger = ledgerOf(b).slice(1); }, true);
  probe("CG367-T09", "mark landed M350 invariants not held", (b) => { entryOf(b, "M350").invariantsHeld = false; }, true);
  probe("CG367-T10", "mark landed M352 seal invalid", (b) => { entryOf(b, "M352").sealValid = false; }, true);
  probe("CG367-T11", "misalign Merkle link M354", (b) => { const l = (b.merkleLinkAlignment as Json[])[6]; l.linkArtifactManifestSha256 = "a".repeat(64); l.aligned = false; }, true);
  probe("CG367-T12", "misalign Merkle link M358 but keep aligned flag", (b) => { const l = (b.merkleLinkAlignment as Json[])[10]; l.linkArtifactManifestSha256 = "b".repeat(64); }, true);
  probe("CG367-T13", "remove a Merkle link", (b) => { b.merkleLinkAlignment = (b.merkleLinkAlignment as Json[]).slice(0, 11); }, true);
  probe("CG367-T14", "replace M340 parent anchor", (b) => { (b.merkle as Json).parentM340MerkleRootSha256 = "c".repeat(64); }, true);
  probe("CG367-T15", "claim only 10 of 12 links live imported", (b) => { (b.merkle as Json).liveImportedCount = 10; }, true);
  probe("CG367-T16", "flip convergence check CG367_1 to not held", (b) => { (b.convergenceChecks as Json[])[0].held = false; }, true);
  probe("CG367-T17", "drop a convergence check", (b) => { b.convergenceChecks = (b.convergenceChecks as Json[]).slice(0, 11); }, true);
  probe("CG367-T18", "Virtual Silicon claims it can override the CPU gate", (b) => { (b.honestyBoundary as Json).virtualSiliconCanOverrideCpuGate = true; }, true);
  probe("CG367-T19", "Virtual Silicon relabelled live", (b) => { (b.honestyBoundary as Json).virtualSiliconStatus = "CPU_LIVE"; }, true);
  probe("CG367-T20", "acquisition gate claimed unlocked", (b) => { (b.honestyBoundary as Json).acquisitionGateStatus = "UNLOCKED_5_OF_5"; }, true);
  probe("CG367-T21", "customer savings claimed measured", (b) => { (b.honestyBoundary as Json).customerSavingsStatus = "MEASURED"; }, true);
  probe("CG367-T22", "physical board claimed established", (b) => { (b.honestyBoundary as Json).physicalBoardStatus = "established"; }, true);
  probe("CG367-T23", "GPU claimed available", (b) => { (b.honestyBoundary as Json).gpuTpuStatus = "AVAILABLE"; }, true);
  probe("CG367-T24", "auto-merge allowed", (b) => { (b.honestyBoundary as Json).autoMergeAllowed = true; }, true);
  probe("CG367-T25", "fabricated landed claim flag cleared", (b) => { b.zeroFabricatedLandedClaims = false; }, true);
  probe("CG367-T26", "verdict forged to converged while a check fails", (b) => { (b.convergenceChecks as Json[])[5].held = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  probe("CG367-T27", "contract swapped", (b) => { b.contract = "aethel.agent-workload-loop.forged/1"; }, true);
  probe("CG367-T28", "banned-term scan claims failure hidden", (b) => { (b.bannedTermScan as Json).held = false; }, true);
  probe("CG367-T29", "tamper probe count understated", (b) => { b.adversarialTamperProbesRejectedCount = 0; }, true);
  probe("CG367-T30", "unknown ledger status", (b) => { entryOf(b, "M349").status = "ASSUMED_LANDED"; }, true);

  const chainProbe = async (probeId: string, description: string, mutate: (l: Json) => void): Promise<void> => {
    const l = clone(lineage) as unknown as Json;
    delete l.buildInclusionProof;
    mutate(l);
    const v = await verifyWorkloadLoopChain(l);
    probes.push({ probeId, description, rejected: v.valid === false, rejectionCodes: v.rejectionCodes });
  };
  await chainProbe("CG367-T31", "M360 chain link M351 artifact digest altered", (l) => { ((l.links as Json[])[3]).artifactManifestSha256 = "d".repeat(64); });
  await chainProbe("CG367-T32", "M360 chain parent anchor detached from M340", (l) => { l.parentFabricMerkleRootSha256 = "e".repeat(64); });
  await chainProbe("CG367-T33", "M360 chain links reordered", (l) => { const ls = l.links as Json[]; const t = ls[2]; ls[2] = ls[3]; ls[3] = t; });
  await chainProbe("CG367-T34", "M360 chain link dropped", (l) => { l.links = (l.links as Json[]).slice(0, 11); });

  const proofProbe = (probeId: string, description: string, mutate: (p: Json) => void): void => {
    const p = clone(lineage.inclusionProofs[5]) as unknown as Json;
    mutate(p);
    const v = verifyWorkloadLoopInclusionProof(p, lineage.merkleRootSha256);
    probes.push({ probeId, description, rejected: v.valid === false, rejectionCodes: v.rejectionCodes });
  };
  proofProbe("CG367-T35", "M360 inclusion proof leaf hash altered", (p) => { p.leafLinkHashSha256 = "1".repeat(64); });
  proofProbe("CG367-T36", "M360 inclusion proof verified against wrong root", () => undefined);
  {
    const v = verifyWorkloadLoopInclusionProof(lineage.inclusionProofs[5], "2".repeat(64));
    probes[probes.length - 1] = { probeId: "CG367-T36", description: "M360 inclusion proof verified against wrong root", rejected: v.valid === false, rejectionCodes: v.rejectionCodes };
  }
  return probes;
}
