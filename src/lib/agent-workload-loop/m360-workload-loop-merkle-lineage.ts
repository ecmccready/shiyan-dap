/**
 * M360 Agent-Workload Loop Merkle Lineage & Tamper-Evident Audit Chain
 * (aethel.agent-workload-loop.m360-workload-loop-merkle-lineage/1).
 * PR 13 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout.
 *
 * Seals the 12 milestones M348-M359 end-to-end
 * (Intake -> Constraint Discovery -> Strategy Selection -> Recursive Verified Improvement -> Playbook Reuse)
 * as a 12-link sequential SHA-256 hash chain whose genesis prev-hash is anchored to the live M340
 * Distributed Fabric Merkle root (parentFabricMerkleRootSha256), plus a domain-separated binary
 * SHA-256 Merkle tree over the 12 link hashes and a Merkle inclusion proof for every link.
 *
 * Merkle tree, inclusion-proof and sequential hash-chain discipline match M340 exactly:
 * leaf hash = SHA-256("leaf:" + linkHash), node hash = SHA-256("node:" + left + ":" + right),
 * odd node promoted unchanged, proof direction bound to the leaf index.
 *
 * Independent mergeability: modules already tracked on origin/main are live-imported and their
 * manifest digest is recomputed (verificationSource "LIVE_IMPORTED_ON_MAIN"). Milestones still in
 * an open PR are sealed by their exact published manifest SHA-256 without importing the unmerged
 * file (verificationSource "PUBLISHED_OPEN_PR_SEAL").
 *
 * Honesty: CPU is the sole live customer execution substrate. The lineage is audit evidence only;
 * it never executes customer workloads and never promotes or overrides a CPU_LIVE gate.
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";

import {
  buildM340FabricMerkleLineageReport,
  computeM340MerkleRoot,
} from "../distributed-fabric/m340-fabric-merkle-lineage";
import { buildM348AgentWorkloadIntakeManifest } from "./m348-agent-workload-intake";
import { runM349ConstraintDiscovery } from "./m349-constraint-discovery-probe";
import { buildM350ConstraintGraphManifest } from "./m350-constraint-graph-classifier";
import { buildM351VerificationOracleManifest } from "./m351-workload-verification-oracle";
import { buildM352IntakeDiscoveryGateManifest } from "./m352-intake-discovery-gate";
import { buildM353StrategySpaceManifest } from "./m353-strategy-space-synthesizer";
import { buildM354VsStrategyRankerManifest } from "./m354-vs-strategy-ranker";
import { runM355CpuLiveStrategyRunner } from "./m355-cpu-live-strategy-runner";

export const M360_CONTRACT = "aethel.agent-workload-loop.m360-workload-loop-merkle-lineage/1" as const;
export const M360_LINK_COUNT = 12 as const;
export const M360_PINNED_PARENT_FABRIC_MERKLE_ROOT =
  "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d" as const;

const ROOT = path.resolve(__dirname, "..", "..", "..");
const HEX64 = /^[0-9a-f]{64}$/;

export type M360MilestoneId =
  | "M348" | "M349" | "M350" | "M351" | "M352" | "M353"
  | "M354" | "M355" | "M356" | "M357" | "M358" | "M359";

export type M360LoopStage =
  | "INTAKE"
  | "CONSTRAINT_DISCOVERY"
  | "STRATEGY_SELECTION"
  | "RECURSIVE_VERIFIED_IMPROVEMENT"
  | "PLAYBOOK_REUSE";

export type M360Provenance = "CPU_LIVE" | "SIMULATION_ONLY" | "MIXED_CPU_LIVE_AND_SIM_EVIDENCE";
export type M360VerificationSource = "LIVE_IMPORTED_ON_MAIN" | "PUBLISHED_OPEN_PR_SEAL";

export interface M360RegistryEntry {
  readonly index: number;
  readonly milestoneId: M360MilestoneId;
  readonly contractId: string;
  readonly stage: M360LoopStage;
  readonly modulePath: string;
  readonly publishedManifestSha256: string;
  readonly provenance: M360Provenance;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
}

export const M360_PUBLISHED_REGISTRY: readonly M360RegistryEntry[] = [
  { index: 0, milestoneId: "M348", contractId: "aethel.agent-workload-loop.m348-agent-workload-intake/1", stage: "INTAKE", modulePath: "src/lib/agent-workload-loop/m348-agent-workload-intake.ts", publishedManifestSha256: "780ed4bf2bf286a823555d972f8a4c99262e5b971d16ff2bf3e4a2e1ced3f1b2", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 1, milestoneId: "M349", contractId: "aethel.agent-workload-loop.m349-constraint-discovery-probe/1", stage: "CONSTRAINT_DISCOVERY", modulePath: "src/lib/agent-workload-loop/m349-constraint-discovery-probe.ts", publishedManifestSha256: "e15fcdf47a9f3d652ab6540a1c97b32f59990d124f651c63729ea177113efa88", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 2, milestoneId: "M350", contractId: "aethel.agent-workload-loop.m350-constraint-graph-classifier/1", stage: "CONSTRAINT_DISCOVERY", modulePath: "src/lib/agent-workload-loop/m350-constraint-graph-classifier.ts", publishedManifestSha256: "c5d60fefb5c6dee49406b625085f0138aa2047cbc66354b6624a47df39be872f", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 3, milestoneId: "M351", contractId: "aethel.agent-workload-loop.m351-workload-verification-oracle/1", stage: "CONSTRAINT_DISCOVERY", modulePath: "src/lib/agent-workload-loop/m351-workload-verification-oracle.ts", publishedManifestSha256: "f8c5dc274292bf41998f4db8bd5b8543fc697f7b3414c0d7566f117c511452dc", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 4, milestoneId: "M352", contractId: "aethel.agent-workload-loop.m352-intake-discovery-gate/1", stage: "CONSTRAINT_DISCOVERY", modulePath: "src/lib/agent-workload-loop/m352-intake-discovery-gate.ts", publishedManifestSha256: "ec47a6ec01b7873f5e81882179f23d2a1fa559b7bd7521276a89f5dae28df2e0", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 5, milestoneId: "M353", contractId: "aethel.agent-workload-loop.m353-strategy-space-synthesizer/1", stage: "STRATEGY_SELECTION", modulePath: "src/lib/agent-workload-loop/m353-strategy-space-synthesizer.ts", publishedManifestSha256: "6d034903b4db88e0287a4357021c565e566812ddfb9b109d834ef18d41c59d36", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 6, milestoneId: "M354", contractId: "aethel.agent-workload-loop.m354-vs-strategy-ranker/1", stage: "STRATEGY_SELECTION", modulePath: "src/lib/agent-workload-loop/m354-vs-strategy-ranker.ts", publishedManifestSha256: "0e7ae211cc7fff35a01cfe8b8f6d32a693a5b2616ca81f744e29e5381e582e80", provenance: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false },
  { index: 7, milestoneId: "M355", contractId: "aethel.agent-workload-loop.m355-cpu-live-strategy-runner/1", stage: "STRATEGY_SELECTION", modulePath: "src/lib/agent-workload-loop/m355-cpu-live-strategy-runner.ts", publishedManifestSha256: "fdd8064c76647f04864f102d9cab1074303e5dfbe745531ada190ea431a46cab", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 8, milestoneId: "M356", contractId: "aethel.agent-workload-loop.m356-strategy-memory-transfer/1", stage: "STRATEGY_SELECTION", modulePath: "src/lib/agent-workload-loop/m356-strategy-memory-transfer.ts", publishedManifestSha256: "7bbf5788dadf3d420563c24ddacd09ab553820b1f58e2076d4e92de8819912f1", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 9, milestoneId: "M357", contractId: "aethel.agent-workload-loop.m357-strategy-falsification-audit/1", stage: "STRATEGY_SELECTION", modulePath: "src/lib/agent-workload-loop/m357-strategy-falsification-audit.ts", publishedManifestSha256: "ea73052ca78f270fe7d977af0f86f89225178ed5c22488a53aaba4db5232df5a", provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", evidenceOnly: true, canOverrideCpuGate: false },
  { index: 10, milestoneId: "M358", contractId: "aethel.agent-workload-loop.m358-recursive-strategy-improver/1", stage: "RECURSIVE_VERIFIED_IMPROVEMENT", modulePath: "src/lib/agent-workload-loop/m358-recursive-strategy-improver.ts", publishedManifestSha256: "3133b1b0a60597594363cc04501a555300c5be0d39d8a316b270b0d843e0a756", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 11, milestoneId: "M359", contractId: "aethel.agent-workload-loop.m359-verified-playbook-registry/1", stage: "PLAYBOOK_REUSE", modulePath: "src/lib/agent-workload-loop/m359-verified-playbook-registry.ts", publishedManifestSha256: "75ba0124c93e633dd693e55accf3b4367f06e7e24cfb71fa451538cef8054cad", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
];

export const M360_AUDITED_FIELDS = [
  "index",
  "milestoneId",
  "contractId",
  "stage",
  "artifactManifestSha256",
  "publishedManifestSha256",
  "verificationSource",
  "provenance",
  "evidenceOnly",
  "canOverrideCpuGate",
  "prevLinkHashSha256",
] as const;

export interface M360LineageLink {
  index: number;
  milestoneId: string;
  contractId: string;
  stage: string;
  artifactManifestSha256: string;
  publishedManifestSha256: string;
  verificationSource: string;
  provenance: string;
  evidenceOnly: boolean;
  canOverrideCpuGate: boolean;
  prevLinkHashSha256: string;
  linkHashSha256: string;
}

export type M360ProofPosition = "left" | "right";
export interface M360MerkleProofStep {
  siblingSha256: string;
  position: M360ProofPosition;
}
export interface M360InclusionProof {
  milestoneId: string;
  leafIndex: number;
  leafCount: number;
  leafLinkHashSha256: string;
  steps: M360MerkleProofStep[];
  merkleRootSha256: string;
}

export interface M360ResolvedMilestone {
  readonly index: number;
  readonly milestoneId: M360MilestoneId;
  readonly modulePath: string;
  readonly trackedOnOriginMain: boolean;
  readonly verificationSource: M360VerificationSource;
  readonly publishedManifestSha256: string;
  readonly liveManifestSha256: string | null;
  readonly resolvedManifestSha256: string;
  readonly liveMatchesPublished: boolean;
}

export interface M360WorkloadLoopMerkleLineage {
  contract: string;
  milestone: "M360";
  parentFabricMilestone: "M340";
  parentFabricMerkleRootSha256: string;
  links: M360LineageLink[];
  chainTipSha256: string;
  merkleRootSha256: string;
  inclusionProofs: M360InclusionProof[];
  buildInclusionProof: (index: number) => M360InclusionProof;
}

export const M360_HONESTY = {
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
  lineageIsAuditEvidenceOnly: true,
  lineageCanOverrideCpuGate: false,
  autoMergeAllowed: false,
} as const;

export const M360_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate (CPU_LIVE_SOLE_LIVE). GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED_0_OF_5. Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined && typeof rec[k] !== "function")
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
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

function digestField(v: unknown, field: string): string {
  if (isRecord(v) && typeof v[field] === "string" && HEX64.test(v[field] as string)) return v[field] as string;
  throw new Error("M360: live manifest digest field missing: " + field);
}

/** Live-imports a milestone module that is tracked on origin/main and recomputes its manifest digest. */
/**
 * Loads a module by computed specifier so TypeScript does not statically resolve files that may
 * still be in an open PR. Only called after the module path is confirmed tracked on origin/main.
 */
async function importTrackedModule(specifier: string): Promise<unknown> {
  return import(specifier);
}

async function liveManifestDigest(id: M360MilestoneId): Promise<string> {
  switch (id) {
    case "M348":
      return digestField(buildM348AgentWorkloadIntakeManifest(), "m348AgentWorkloadIntakeManifestSha256");
    case "M349":
      return digestField(await runM349ConstraintDiscovery(), "m349ConstraintDiscoveryManifestSha256");
    case "M350":
      return digestField(await buildM350ConstraintGraphManifest(), "m350ConstraintGraphManifestSha256");
    case "M351":
      return digestField(buildM351VerificationOracleManifest(), "m351VerificationOracleManifestSha256");
    case "M352":
      return digestField(buildM352IntakeDiscoveryGateManifest(), "m352IntakeDiscoveryGateManifestSha256");
    case "M353":
      return digestField(buildM353StrategySpaceManifest(), "m353StrategySpaceManifestSha256");
    case "M354":
      return digestField(buildM354VsStrategyRankerManifest(), "m354VsStrategyRankerManifestSha256");
    case "M355":
      return digestField(await runM355CpuLiveStrategyRunner(), "m355CpuLiveStrategyRunnerManifestSha256");
    case "M356": {
      const mod: unknown = await importTrackedModule("./m356-strategy-memory-transfer");
      if (!isRecord(mod) || typeof mod.buildM356StrategyMemoryTransferManifest !== "function") throw new Error("M360: M356 builder missing");
      const built: unknown = await (mod.buildM356StrategyMemoryTransferManifest as () => Promise<unknown>)();
      return digestField(built, "m356StrategyMemoryTransferManifestSha256");
    }
    case "M357": {
      const mod: unknown = await importTrackedModule("./m357-strategy-falsification-audit");
      if (!isRecord(mod) || typeof mod.buildM357StrategyFalsificationManifest !== "function") throw new Error("M360: M357 builder missing");
      const built: unknown = await (mod.buildM357StrategyFalsificationManifest as () => Promise<unknown>)();
      return digestField(built, "m357StrategyFalsificationManifestSha256");
    }
    case "M358": {
      const mod: unknown = await importTrackedModule("./m358-recursive-strategy-improver");
      if (!isRecord(mod) || typeof mod.buildM358RecursiveStrategyImproverManifest !== "function") throw new Error("M360: M358 builder missing");
      const built: unknown = await (mod.buildM358RecursiveStrategyImproverManifest as () => Promise<unknown>)();
      if (isRecord(built) && isRecord(built.manifest)) return digestField(built.manifest, "m358RecursiveStrategyImproverManifestSha256");
      return digestField(built, "m358RecursiveStrategyImproverManifestSha256");
    }
    case "M359": {
      const mod: unknown = await importTrackedModule("./m359-verified-playbook-registry");
      if (!isRecord(mod) || typeof mod.buildM359VerifiedPlaybookRegistryManifest !== "function") throw new Error("M360: M359 builder missing");
      const built: unknown = await (mod.buildM359VerifiedPlaybookRegistryManifest as () => Promise<unknown>)();
      return digestField(built, "m359VerifiedPlaybookRegistryManifestSha256");
    }
  }
}

let resolvedCache: Promise<M360ResolvedMilestone[]> | null = null;

async function resolveAll(): Promise<M360ResolvedMilestone[]> {
  const out: M360ResolvedMilestone[] = [];
  for (const e of M360_PUBLISHED_REGISTRY) {
    const tracked = trackedOnOriginMain(e.modulePath);
    let live: string | null = null;
    if (tracked) live = await liveManifestDigest(e.milestoneId);
    out.push({
      index: e.index,
      milestoneId: e.milestoneId,
      modulePath: e.modulePath,
      trackedOnOriginMain: tracked,
      verificationSource: tracked ? "LIVE_IMPORTED_ON_MAIN" : "PUBLISHED_OPEN_PR_SEAL",
      publishedManifestSha256: e.publishedManifestSha256,
      liveManifestSha256: live,
      resolvedManifestSha256: live ?? e.publishedManifestSha256,
      liveMatchesPublished: live === null ? true : live === e.publishedManifestSha256,
    });
  }
  return out;
}

/** Resolves each M348-M359 link source against origin/main (cached per process). */
export function resolveM360Milestones(): Promise<M360ResolvedMilestone[]> {
  if (!resolvedCache) resolvedCache = resolveAll();
  return resolvedCache;
}

/** Live M340 fabric Merkle root, recomputed from the M340 module on origin/main. */
export function liveM340FabricMerkleRoot(): string {
  const report = buildM340FabricMerkleLineageReport();
  const recomputed = computeM340MerkleRoot(report.chain.links.map((l) => l.linkSha256));
  if (report.merkleRootSha256 !== recomputed || report.chain.merkleRootSha256 !== recomputed) {
    throw new Error("M360: live M340 Merkle root inconsistent");
  }
  return recomputed;
}

// ---------------------------------------------------------------------------
// Link hashing and chain construction
// ---------------------------------------------------------------------------

export function computeM360LinkHashSha256(link: Omit<M360LineageLink, "linkHashSha256"> | M360LineageLink): string {
  const body = {
    index: link.index,
    milestoneId: link.milestoneId,
    contractId: link.contractId,
    stage: link.stage,
    artifactManifestSha256: link.artifactManifestSha256,
    publishedManifestSha256: link.publishedManifestSha256,
    verificationSource: link.verificationSource,
    provenance: link.provenance,
    evidenceOnly: link.evidenceOnly,
    canOverrideCpuGate: link.canOverrideCpuGate,
    prevLinkHashSha256: link.prevLinkHashSha256,
  };
  return sha256Hex(canonicalJson(body));
}

export function buildM360LinksFrom(
  resolved: readonly M360ResolvedMilestone[],
  parentRoot: string,
): M360LineageLink[] {
  const links: M360LineageLink[] = [];
  let prev = parentRoot;
  for (const e of M360_PUBLISHED_REGISTRY) {
    const r = resolved[e.index];
    const body = {
      index: e.index,
      milestoneId: e.milestoneId as string,
      contractId: e.contractId,
      stage: e.stage as string,
      artifactManifestSha256: r.resolvedManifestSha256,
      publishedManifestSha256: e.publishedManifestSha256,
      verificationSource: r.verificationSource as string,
      provenance: e.provenance as string,
      evidenceOnly: e.evidenceOnly,
      canOverrideCpuGate: e.canOverrideCpuGate as boolean,
      prevLinkHashSha256: prev,
    };
    const linkHashSha256 = computeM360LinkHashSha256(body);
    links.push({ ...body, linkHashSha256 });
    prev = linkHashSha256;
  }
  return links;
}

// ---------------------------------------------------------------------------
// Domain-separated binary Merkle tree (odd node promoted unchanged) - M340 discipline
// ---------------------------------------------------------------------------

export function m360MerkleLeafHash(linkHashSha256: string): string {
  return sha256Hex("leaf:" + linkHashSha256);
}
export function m360MerkleNodeHash(left: string, right: string): string {
  return sha256Hex("node:" + left + ":" + right);
}

function merkleLevels(leaves: readonly string[]): string[][] {
  if (leaves.length === 0) return [[sha256Hex("leaf:")]];
  let level = leaves.map((h) => m360MerkleLeafHash(h));
  const levels: string[][] = [level];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) next.push(m360MerkleNodeHash(level[i], level[i + 1]));
      else next.push(level[i]);
    }
    level = next;
    levels.push(level);
  }
  return levels;
}

export function computeM360MerkleRoot(leaves: readonly string[]): string {
  const levels = merkleLevels(leaves);
  return levels[levels.length - 1][0];
}

export function buildM360InclusionProofForLeaves(
  leaves: readonly string[],
  index: number,
  milestoneId: string,
): M360InclusionProof {
  if (!Number.isInteger(index) || index < 0 || index >= leaves.length) {
    throw new Error("M360: inclusion proof index out of range");
  }
  const levels = merkleLevels(leaves);
  const steps: M360MerkleProofStep[] = [];
  let idx = index;
  for (let l = 0; l < levels.length - 1; l++) {
    const level = levels[l];
    const promoted = idx === level.length - 1 && level.length % 2 === 1;
    if (!promoted) {
      if (idx % 2 === 0) steps.push({ siblingSha256: level[idx + 1], position: "right" });
      else steps.push({ siblingSha256: level[idx - 1], position: "left" });
    }
    idx = Math.floor(idx / 2);
  }
  return {
    milestoneId,
    leafIndex: index,
    leafCount: leaves.length,
    leafLinkHashSha256: leaves[index],
    steps,
    merkleRootSha256: levels[levels.length - 1][0],
  };
}

export async function buildM360WorkloadLoopMerkleLineage(): Promise<M360WorkloadLoopMerkleLineage> {
  const resolved = await resolveM360Milestones();
  const parentRoot = liveM340FabricMerkleRoot();
  const links = buildM360LinksFrom(resolved, parentRoot);
  const leaves = links.map((l) => l.linkHashSha256);
  const merkleRootSha256 = computeM360MerkleRoot(leaves);
  const inclusionProofs = leaves.map((_, i) =>
    buildM360InclusionProofForLeaves(leaves, i, links[i].milestoneId),
  );
  return {
    contract: M360_CONTRACT,
    milestone: "M360",
    parentFabricMilestone: "M340",
    parentFabricMerkleRootSha256: parentRoot,
    links,
    chainTipSha256: links[links.length - 1].linkHashSha256,
    merkleRootSha256,
    inclusionProofs,
    buildInclusionProof: (index: number) =>
      buildM360InclusionProofForLeaves(leaves, index, links[index]?.milestoneId ?? ""),
  };
}

// ---------------------------------------------------------------------------
// Fail-closed inclusion proof verifier
// ---------------------------------------------------------------------------

export interface M360ProofVerification {
  readonly valid: boolean;
  readonly rejectionCodes: readonly string[];
}

function pushCode(codes: string[], c: string): void {
  if (!codes.includes(c)) codes.push(c);
}

export function verifyWorkloadLoopInclusionProof(
  proof: unknown,
  expectedMerkleRootSha256: unknown,
): M360ProofVerification {
  const codes: string[] = [];
  if (typeof expectedMerkleRootSha256 !== "string" || !HEX64.test(expectedMerkleRootSha256)) {
    pushCode(codes, "REJECTED_EXPECTED_ROOT_INVALID");
  }
  if (!isRecord(proof)) return { valid: false, rejectionCodes: [...codes, "REJECTED_PROOF_NOT_OBJECT"] };
  const leafIndex = proof.leafIndex;
  const leafCount = proof.leafCount;
  const steps = proof.steps;
  if (typeof leafIndex !== "number" || !Number.isInteger(leafIndex) || leafIndex < 0) pushCode(codes, "REJECTED_LEAF_INDEX_INVALID");
  if (typeof leafCount !== "number" || !Number.isInteger(leafCount) || leafCount !== M360_LINK_COUNT) pushCode(codes, "REJECTED_LEAF_COUNT_MISMATCH");
  if (typeof leafIndex === "number" && typeof leafCount === "number" && leafIndex >= leafCount) pushCode(codes, "REJECTED_LEAF_INDEX_OUT_OF_RANGE");
  if (typeof leafIndex === "number" && Number.isInteger(leafIndex) && leafIndex >= 0 && leafIndex < M360_LINK_COUNT) {
    if (proof.milestoneId !== M360_PUBLISHED_REGISTRY[leafIndex].milestoneId) pushCode(codes, "REJECTED_PROOF_MILESTONE_MISMATCH");
  } else if (typeof proof.milestoneId !== "string") {
    pushCode(codes, "REJECTED_PROOF_MILESTONE_MISMATCH");
  }
  const leaf = proof.leafLinkHashSha256;
  if (typeof leaf !== "string" || !HEX64.test(leaf)) pushCode(codes, "REJECTED_LEAF_HASH_INVALID");
  if (typeof proof.merkleRootSha256 !== "string" || !HEX64.test(proof.merkleRootSha256)) pushCode(codes, "REJECTED_PROOF_ROOT_INVALID");
  else if (proof.merkleRootSha256 !== expectedMerkleRootSha256) pushCode(codes, "REJECTED_PROOF_ROOT_MISMATCH");
  if (!Array.isArray(steps)) pushCode(codes, "REJECTED_PROOF_STEPS_NOT_ARRAY");
  if (codes.length > 0) return { valid: false, rejectionCodes: codes };

  const li = leafIndex as number;
  const lc = leafCount as number;
  const stepArr = steps as unknown[];
  let expectedSteps = 0;
  let idx = li;
  let width = lc;
  while (width > 1) {
    const promoted = idx === width - 1 && width % 2 === 1;
    if (!promoted) expectedSteps++;
    idx = Math.floor(idx / 2);
    width = Math.ceil(width / 2);
  }
  if (stepArr.length < expectedSteps) return { valid: false, rejectionCodes: ["REJECTED_PROOF_PATH_TRUNCATED"] };
  if (stepArr.length > expectedSteps) return { valid: false, rejectionCodes: ["REJECTED_PROOF_PATH_EXTRA_STEP"] };

  let h = m360MerkleLeafHash(leaf as string);
  let cursor = 0;
  idx = li;
  width = lc;
  while (width > 1) {
    const promoted = idx === width - 1 && width % 2 === 1;
    if (!promoted) {
      const s = stepArr[cursor++];
      if (!isRecord(s)) return { valid: false, rejectionCodes: ["REJECTED_PROOF_STEP_NOT_OBJECT"] };
      const sib = s.siblingSha256;
      if (typeof sib !== "string" || !HEX64.test(sib)) return { valid: false, rejectionCodes: ["REJECTED_SIBLING_HASH_INVALID"] };
      const expectedPosition: M360ProofPosition = idx % 2 === 0 ? "right" : "left";
      if (s.position !== expectedPosition) return { valid: false, rejectionCodes: ["REJECTED_SIBLING_SIDE_MISMATCH"] };
      h = s.position === "left" ? m360MerkleNodeHash(sib, h) : m360MerkleNodeHash(h, sib);
    }
    idx = Math.floor(idx / 2);
    width = Math.ceil(width / 2);
  }
  if (cursor !== stepArr.length) return { valid: false, rejectionCodes: ["REJECTED_PROOF_PATH_EXTRA_STEP"] };
  if (h !== expectedMerkleRootSha256) return { valid: false, rejectionCodes: ["REJECTED_PROOF_ROOT_RECOMPUTE_MISMATCH"] };
  return { valid: true, rejectionCodes: [] };
}

// ---------------------------------------------------------------------------
// Fail-closed chain verifier
// ---------------------------------------------------------------------------

export interface M360ChainVerification {
  readonly valid: boolean;
  readonly rejectionCodes: readonly string[];
}

const ALLOWED_PROVENANCE: readonly string[] = ["CPU_LIVE", "SIMULATION_ONLY", "MIXED_CPU_LIVE_AND_SIM_EVIDENCE"];
const ALLOWED_SOURCES: readonly string[] = ["LIVE_IMPORTED_ON_MAIN", "PUBLISHED_OPEN_PR_SEAL"];
const FORBIDDEN_LIVE_CLAIMS: readonly string[] = ["GPU_LIVE", "TPU_LIVE", "RDMA_LIVE"];

export async function verifyWorkloadLoopChain(lineage: unknown): Promise<M360ChainVerification> {
  const codes: string[] = [];
  if (!isRecord(lineage)) return { valid: false, rejectionCodes: ["REJECTED_LINEAGE_NOT_OBJECT"] };
  const resolved = await resolveM360Milestones();
  const liveParent = liveM340FabricMerkleRoot();
  if (liveParent !== M360_PINNED_PARENT_FABRIC_MERKLE_ROOT) pushCode(codes, "REJECTED_LIVE_M340_ROOT_NOT_PINNED");

  if (lineage.contract !== M360_CONTRACT) pushCode(codes, "REJECTED_CONTRACT_MISMATCH");
  if (lineage.milestone !== "M360") pushCode(codes, "REJECTED_MILESTONE_MISMATCH");
  if (lineage.parentFabricMilestone !== "M340") pushCode(codes, "REJECTED_PARENT_MILESTONE_MISMATCH");
  const parent = lineage.parentFabricMerkleRootSha256;
  if (typeof parent !== "string" || !HEX64.test(parent)) pushCode(codes, "REJECTED_PARENT_ANCHOR_INVALID");
  else {
    if (parent !== liveParent) pushCode(codes, "REJECTED_PARENT_ANCHOR_NOT_LIVE_M340_ROOT");
    if (parent !== M360_PINNED_PARENT_FABRIC_MERKLE_ROOT) pushCode(codes, "REJECTED_PARENT_ANCHOR_NOT_PINNED");
  }

  const links = lineage.links;
  if (!Array.isArray(links)) return { valid: false, rejectionCodes: [...codes, "REJECTED_LINKS_NOT_ARRAY"] };
  if (links.length < M360_LINK_COUNT) pushCode(codes, "REJECTED_CHAIN_TRUNCATED");
  if (links.length > M360_LINK_COUNT) pushCode(codes, "REJECTED_LINK_COUNT_EXCEEDED");

  const seen = new Set<string>();
  let prev: string = typeof parent === "string" ? parent : "";
  const leafHashes: string[] = [];
  links.forEach((raw: unknown, pos: number) => {
    if (!isRecord(raw)) {
      pushCode(codes, "REJECTED_LINK_NOT_OBJECT");
      leafHashes.push("");
      prev = "";
      return;
    }
    const expected = M360_PUBLISHED_REGISTRY[pos];
    const res = resolved[pos];
    if (raw.index !== pos) pushCode(codes, "REJECTED_INDEX_MISMATCH");
    if (typeof raw.milestoneId !== "string") pushCode(codes, "REJECTED_MILESTONE_ID_INVALID");
    else {
      if (seen.has(raw.milestoneId)) pushCode(codes, "REJECTED_DUPLICATE_MILESTONE_ID");
      seen.add(raw.milestoneId);
      if (!expected || raw.milestoneId !== expected.milestoneId) pushCode(codes, "REJECTED_MILESTONE_ORDER_MISMATCH");
    }
    if (!expected || raw.contractId !== expected.contractId) pushCode(codes, "REJECTED_CONTRACT_ID_MISMATCH");
    if (!expected || raw.stage !== expected.stage) pushCode(codes, "REJECTED_STAGE_MISMATCH");
    if (typeof raw.publishedManifestSha256 !== "string" || !HEX64.test(raw.publishedManifestSha256)) {
      pushCode(codes, "REJECTED_NON_HEX_PUBLISHED_DIGEST");
    } else if (!expected || raw.publishedManifestSha256 !== expected.publishedManifestSha256) {
      pushCode(codes, "REJECTED_PUBLISHED_SEAL_MISMATCH");
    }
    if (typeof raw.artifactManifestSha256 !== "string" || !HEX64.test(raw.artifactManifestSha256)) {
      pushCode(codes, "REJECTED_NON_HEX_MANIFEST_DIGEST");
    } else {
      if (!expected || raw.artifactManifestSha256 !== expected.publishedManifestSha256) pushCode(codes, "REJECTED_PUBLISHED_DIGEST_MISMATCH");
      if (!res || raw.artifactManifestSha256 !== res.resolvedManifestSha256) pushCode(codes, "REJECTED_RESOLVED_MANIFEST_DIGEST_MISMATCH");
      if (res && res.liveManifestSha256 !== null && raw.artifactManifestSha256 !== res.liveManifestSha256) {
        pushCode(codes, "REJECTED_LIVE_MANIFEST_DIGEST_MISMATCH");
      }
    }
    if (typeof raw.verificationSource !== "string" || !ALLOWED_SOURCES.includes(raw.verificationSource)) {
      pushCode(codes, "REJECTED_VERIFICATION_SOURCE_INVALID");
    } else if (!res || raw.verificationSource !== res.verificationSource) {
      pushCode(codes, "REJECTED_VERIFICATION_SOURCE_MISMATCH");
    }
    if (res && !res.liveMatchesPublished) pushCode(codes, "REJECTED_LIVE_DIGEST_DRIFT_FROM_PUBLISHED_SEAL");
    if (typeof raw.provenance !== "string" || !ALLOWED_PROVENANCE.includes(raw.provenance)) {
      pushCode(codes, FORBIDDEN_LIVE_CLAIMS.includes(String(raw.provenance)) ? "REJECTED_FORBIDDEN_LIVE_SUBSTRATE_CLAIM" : "REJECTED_PROVENANCE_INVALID");
    } else if (!expected || raw.provenance !== expected.provenance) {
      pushCode(codes, "REJECTED_PROVENANCE_MISMATCH");
    }
    if (typeof raw.evidenceOnly !== "boolean") pushCode(codes, "REJECTED_EVIDENCE_ONLY_NOT_BOOLEAN");
    else if (!expected || raw.evidenceOnly !== expected.evidenceOnly) pushCode(codes, "REJECTED_EVIDENCE_ONLY_MISMATCH");
    if (raw.provenance === "SIMULATION_ONLY" && raw.evidenceOnly !== true) pushCode(codes, "REJECTED_SIMULATION_ONLY_NOT_EVIDENCE_ONLY");
    if (typeof raw.canOverrideCpuGate !== "boolean") pushCode(codes, "REJECTED_OVERRIDE_FLAG_NOT_BOOLEAN");
    if (raw.canOverrideCpuGate !== false) pushCode(codes, "REJECTED_CAN_OVERRIDE_CPU_GATE_FORBIDDEN");
    if (typeof raw.prevLinkHashSha256 !== "string" || !HEX64.test(raw.prevLinkHashSha256)) pushCode(codes, "REJECTED_NON_HEX_PREV_LINK");
    else {
      if (raw.prevLinkHashSha256 !== prev) pushCode(codes, "REJECTED_PREV_LINK_MISMATCH");
      if (pos === 0 && raw.prevLinkHashSha256 !== liveParent) pushCode(codes, "REJECTED_GENESIS_NOT_ANCHORED_TO_M340");
    }

    const recomputed = computeM360LinkHashSha256({
      index: raw.index as number,
      milestoneId: raw.milestoneId as string,
      contractId: raw.contractId as string,
      stage: raw.stage as string,
      artifactManifestSha256: raw.artifactManifestSha256 as string,
      publishedManifestSha256: raw.publishedManifestSha256 as string,
      verificationSource: raw.verificationSource as string,
      provenance: raw.provenance as string,
      evidenceOnly: raw.evidenceOnly as boolean,
      canOverrideCpuGate: raw.canOverrideCpuGate as boolean,
      prevLinkHashSha256: raw.prevLinkHashSha256 as string,
    });
    if (typeof raw.linkHashSha256 !== "string" || !HEX64.test(raw.linkHashSha256)) pushCode(codes, "REJECTED_NON_HEX_LINK_HASH");
    else if (raw.linkHashSha256 !== recomputed) pushCode(codes, "REJECTED_LINK_HASH_MISMATCH");
    prev = recomputed;
    leafHashes.push(typeof raw.linkHashSha256 === "string" ? raw.linkHashSha256 : "");
  });

  if (links.length > 0) {
    const last = links[links.length - 1];
    if (!isRecord(last) || lineage.chainTipSha256 !== last.linkHashSha256) pushCode(codes, "REJECTED_CHAIN_TIP_MISMATCH");
  }
  if (links.length === M360_LINK_COUNT) {
    const canonical = buildM360LinksFrom(resolved, liveParent);
    if (lineage.chainTipSha256 !== canonical[canonical.length - 1].linkHashSha256) pushCode(codes, "REJECTED_CHAIN_TIP_NOT_CANONICAL");
  }
  const leavesValid = leafHashes.length > 0 && leafHashes.every((h) => HEX64.test(h));
  if (!leavesValid || lineage.merkleRootSha256 !== computeM360MerkleRoot(leafHashes)) {
    pushCode(codes, "REJECTED_MERKLE_ROOT_MISMATCH");
  }
  if (links.length === M360_LINK_COUNT) {
    const pinnedRoot = computeM360MerkleRoot(buildM360LinksFrom(resolved, liveParent).map((l) => l.linkHashSha256));
    if (lineage.merkleRootSha256 !== pinnedRoot) pushCode(codes, "REJECTED_MERKLE_ROOT_NOT_CANONICAL");
  }

  if (lineage.inclusionProofs !== undefined) {
    const proofs = lineage.inclusionProofs;
    if (!Array.isArray(proofs) || proofs.length !== M360_LINK_COUNT) pushCode(codes, "REJECTED_INCLUSION_PROOF_COUNT_MISMATCH");
    else {
      proofs.forEach((p: unknown, i: number) => {
        const v = verifyWorkloadLoopInclusionProof(p, lineage.merkleRootSha256);
        if (!v.valid) pushCode(codes, "REJECTED_INCLUSION_PROOF_INVALID");
        if (!isRecord(p) || p.leafLinkHashSha256 !== leafHashes[i] || p.leafIndex !== i) pushCode(codes, "REJECTED_INCLUSION_PROOF_LEAF_MISMATCH");
      });
    }
  }
  return { valid: codes.length === 0, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M360WorkloadLoopMerkleLineageManifest {
  readonly contract: string;
  readonly milestone: "M360";
  readonly prPosition: string;
  readonly sequence: string;
  readonly loopStages: readonly M360LoopStage[];
  readonly parentFabric: {
    readonly milestone: "M340";
    readonly liveMerkleRootSha256: string;
    readonly pinnedMerkleRootSha256: string;
    readonly anchorHeld: boolean;
  };
  readonly milestoneResolution: readonly M360ResolvedMilestone[];
  readonly liveImportedCount: number;
  readonly publishedOpenPrSealCount: number;
  readonly links: readonly M360LineageLink[];
  readonly linkCount: number;
  readonly chainTipSha256: string;
  readonly merkleRootSha256: string;
  readonly merkleLeafDomainPrefix: "leaf:";
  readonly merkleNodeDomainPrefix: "node:";
  readonly merkleOddNodePolicy: "PROMOTE_UNCHANGED";
  readonly inclusionProofs: readonly M360InclusionProof[];
  readonly inclusionProofsVerified: number;
  readonly chainVerification: M360ChainVerification;
  readonly provenanceSummary: {
    readonly cpuLiveLinks: number;
    readonly simulationOnlyLinks: number;
    readonly mixedLinks: number;
    readonly simulationOnlyMilestoneIds: readonly string[];
  };
  readonly honesty: typeof M360_HONESTY;
  readonly honestyFooter: string;
  readonly m360WorkloadLoopMerkleLineageManifestSha256: string;
}

export async function buildM360WorkloadLoopMerkleLineageManifest(): Promise<M360WorkloadLoopMerkleLineageManifest> {
  const lineage = await buildM360WorkloadLoopMerkleLineage();
  const resolved = await resolveM360Milestones();
  const liveParent = liveM340FabricMerkleRoot();
  const inclusionProofsVerified = lineage.inclusionProofs.filter(
    (p) => verifyWorkloadLoopInclusionProof(p, lineage.merkleRootSha256).valid,
  ).length;
  const body = {
    contract: M360_CONTRACT,
    milestone: "M360" as const,
    prPosition: "PR 13 of 20",
    sequence: "M348-M367 Agent-Acquired Distributed Workload Loop",
    loopStages: ["INTAKE", "CONSTRAINT_DISCOVERY", "STRATEGY_SELECTION", "RECURSIVE_VERIFIED_IMPROVEMENT", "PLAYBOOK_REUSE"] as readonly M360LoopStage[],
    parentFabric: {
      milestone: "M340" as const,
      liveMerkleRootSha256: liveParent,
      pinnedMerkleRootSha256: M360_PINNED_PARENT_FABRIC_MERKLE_ROOT,
      anchorHeld: liveParent === M360_PINNED_PARENT_FABRIC_MERKLE_ROOT && lineage.parentFabricMerkleRootSha256 === liveParent,
    },
    milestoneResolution: resolved,
    liveImportedCount: resolved.filter((r) => r.verificationSource === "LIVE_IMPORTED_ON_MAIN").length,
    publishedOpenPrSealCount: resolved.filter((r) => r.verificationSource === "PUBLISHED_OPEN_PR_SEAL").length,
    links: lineage.links,
    linkCount: lineage.links.length,
    chainTipSha256: lineage.chainTipSha256,
    merkleRootSha256: lineage.merkleRootSha256,
    merkleLeafDomainPrefix: "leaf:" as const,
    merkleNodeDomainPrefix: "node:" as const,
    merkleOddNodePolicy: "PROMOTE_UNCHANGED" as const,
    inclusionProofs: lineage.inclusionProofs,
    inclusionProofsVerified,
    chainVerification: await verifyWorkloadLoopChain(lineage),
    provenanceSummary: {
      cpuLiveLinks: lineage.links.filter((l) => l.provenance === "CPU_LIVE").length,
      simulationOnlyLinks: lineage.links.filter((l) => l.provenance === "SIMULATION_ONLY").length,
      mixedLinks: lineage.links.filter((l) => l.provenance === "MIXED_CPU_LIVE_AND_SIM_EVIDENCE").length,
      simulationOnlyMilestoneIds: lineage.links.filter((l) => l.provenance === "SIMULATION_ONLY").map((l) => l.milestoneId),
    },
    honesty: M360_HONESTY,
    honestyFooter: M360_HONESTY_FOOTER,
  };
  return { ...body, m360WorkloadLoopMerkleLineageManifestSha256: sha256Hex(canonicalJson(body)) };
}
