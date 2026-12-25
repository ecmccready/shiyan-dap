/**
 * M340 Distributed Fabric Merkle Lineage & Tamper-Evident Audit Chain
 * (aethel.distributed-fabric.m340-fabric-merkle-lineage/1).
 * PR 13 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout.
 *
 * Builds a 12-link SHA-256 hash chain over the published artifact manifest digests of
 * M328-M339, a domain-separated binary Merkle root over the 12 link hashes, Merkle
 * inclusion proofs for every link, explicit CPU_LIVE / SIMULATION_ONLY / MIXED provenance
 * per link, and an exhaustive single-field tamper audit (12 links x 8 audited fields = 96
 * mutations) plus structural tamper probes.
 *
 * Self-contained: imports only node:crypto and pins the published digests as constants, so
 * this PR merges cleanly in any order regardless of which M333-M339 PRs are merged.
 * Pure and deterministic: no clock, no randomness, no I/O.
 *
 * Honesty: CPU is the sole live customer execution substrate. The lineage chain is audit
 * evidence; it never executes workloads and never promotes or overrides a CPU_LIVE gate.
 * SIMULATION_ONLY links are evidenceOnly: true and canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";

export const M340_CONTRACT = "aethel.distributed-fabric.m340-fabric-merkle-lineage/1" as const;
export const M340_GENESIS_PREV_SHA256 = "0".repeat(64);
export const M340_LINK_COUNT = 12 as const;

export type M340Provenance = "CPU_LIVE" | "SIMULATION_ONLY" | "MIXED_CPU_LIVE_AND_SIM_EVIDENCE";
export type M340MilestoneId =
  | "M328" | "M329" | "M330" | "M331" | "M332" | "M333"
  | "M334" | "M335" | "M336" | "M337" | "M338" | "M339";

export interface M340RegistryEntry {
  readonly index: number;
  readonly milestoneId: M340MilestoneId;
  readonly contractId: string;
  readonly artifactManifestSha256: string;
  readonly provenance: M340Provenance;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
}

/** The 8 audited fields of every link (linkSha256 is derived from them). */
export const M340_AUDITED_FIELDS = [
  "index",
  "milestoneId",
  "contractId",
  "artifactManifestSha256",
  "provenance",
  "evidenceOnly",
  "canOverrideCpuGate",
  "prevLinkSha256",
] as const;
export type M340AuditedField = (typeof M340_AUDITED_FIELDS)[number];

/**
 * Published manifest digests of M328-M339 (as published in PR #347-#358).
 * Provenance: M333, M334, M336 are Virtual Silicon Foundry SIMULATION_ONLY models.
 * M335 (real CPU_LIVE working-set anchor + SIMULATION_ONLY memory model) and M337
 * (real CPU_LIVE schedule runs + SIMULATION_ONLY predictions) are MIXED.
 */
export const M340_PUBLISHED_REGISTRY: readonly M340RegistryEntry[] = [
  { index: 0, milestoneId: "M328", contractId: "aethel.distributed-fabric.m328-system-value-ledger/1", artifactManifestSha256: "863b9b0f2201d3c8d74824c5c870f4606d3ab6e4d3c17b6edcca66fda73761a7", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 1, milestoneId: "M329", contractId: "aethel.distributed-fabric.m329-cpu-live-partitioned-adapter/1", artifactManifestSha256: "10c9b2c231e10c67ce9be6e72a298edc150b30c2998de9e845985ec047d8b773", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 2, milestoneId: "M330", contractId: "aethel.distributed-fabric.m330-live-comm-coord-profiler/1", artifactManifestSha256: "c9abd203b37446aa4a7c53c4212de5318dc97262ee148fa63a7cd3a00178a427", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 3, milestoneId: "M331", contractId: "aethel.distributed-fabric.m331-regime-calibration-analysis/1", artifactManifestSha256: "b14a84d0a6b2c6cff9fecf2278450608cc19f452bbec145e1570d45fbd104ce3", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 4, milestoneId: "M332", contractId: "aethel.distributed-fabric.m332-distributed-acceptance-gate/1", artifactManifestSha256: "491b288b878ecb2757fa4767dc0c6985c107a337b74226e4f6de1e3c650ac6a6", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 5, milestoneId: "M333", contractId: "aethel.distributed-fabric.m333-foundry-topology-catalog/1", artifactManifestSha256: "01d6fa2e1ae2d84e405662d9799eefb077b0ce86f6735ac6f58ca26ec1731323", provenance: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false },
  { index: 6, milestoneId: "M334", contractId: "aethel.distributed-fabric.m334-collective-congestion-sim/1", artifactManifestSha256: "6909abfdd83596fa93aada119d5f71058d02d2e87360b4609c0053450a952508", provenance: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false },
  { index: 7, milestoneId: "M335", contractId: "aethel.distributed-fabric.m335-memory-movement-cost-model/1", artifactManifestSha256: "717d7c655f32206ffd8d603a7e2112d684d3c394d1ba0b52bfcca589ff4d20d5", provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", evidenceOnly: true, canOverrideCpuGate: false },
  { index: 8, milestoneId: "M336", contractId: "aethel.distributed-fabric.m336-coordination-fault-envelope/1", artifactManifestSha256: "15d704517818bfdf9e80b555daa87a973be7c142dcd596a085dda398d82c2d22", provenance: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false },
  { index: 9, milestoneId: "M337", contractId: "aethel.distributed-fabric.m337-foundry-falsification-bridge/1", artifactManifestSha256: "5263e9a474883bb49862cfdb262e4ce2dcf41a92a16fdc6ed7e51e4fc856cfcf", provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", evidenceOnly: true, canOverrideCpuGate: false },
  { index: 10, milestoneId: "M338", contractId: "aethel.distributed-fabric.m338-system-recursive-self/1", artifactManifestSha256: "b75d83daab4843e72c66dad3fe1e855a214b57eac2bd718c3eff9608b0b6ba59", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
  { index: 11, milestoneId: "M339", contractId: "aethel.distributed-fabric.m339-fabric-transfer-advisor/1", artifactManifestSha256: "29d8b7051751ec64ac004740b62449a0f776b3eb8985957181ed6a660ba3bb84", provenance: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false },
];

export interface M340LineageLink {
  index: number;
  milestoneId: string;
  contractId: string;
  artifactManifestSha256: string;
  provenance: string;
  evidenceOnly: boolean;
  canOverrideCpuGate: boolean;
  prevLinkSha256: string;
  linkSha256: string;
}

export interface M340LineageChain {
  contract: string;
  links: M340LineageLink[];
  tipLinkSha256: string;
  merkleRootSha256: string;
}

export type M340ProofPosition = "left" | "right";
export interface M340MerkleProofStep {
  readonly siblingSha256: string;
  readonly position: M340ProofPosition;
}
export interface M340MerkleInclusionProof {
  readonly leafIndex: number;
  readonly leafCount: number;
  readonly steps: readonly M340MerkleProofStep[];
}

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
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

const HEX64 = /^[0-9a-f]{64}$/;
const ALLOWED_PROVENANCE: readonly string[] = ["CPU_LIVE", "SIMULATION_ONLY", "MIXED_CPU_LIVE_AND_SIM_EVIDENCE"];
const FORBIDDEN_LIVE_CLAIMS: readonly string[] = ["GPU_LIVE", "TPU_LIVE", "RDMA_LIVE"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function computeLinkSha256(link: Omit<M340LineageLink, "linkSha256"> | M340LineageLink): string {
  const body = {
    index: link.index,
    milestoneId: link.milestoneId,
    contractId: link.contractId,
    artifactManifestSha256: link.artifactManifestSha256,
    provenance: link.provenance,
    evidenceOnly: link.evidenceOnly,
    canOverrideCpuGate: link.canOverrideCpuGate,
    prevLinkSha256: link.prevLinkSha256,
  };
  return sha256Hex(canonicalJson(body));
}

// ---------------------------------------------------------------------------
// Chain construction
// ---------------------------------------------------------------------------

export function buildM340LineageLinks(): M340LineageLink[] {
  const links: M340LineageLink[] = [];
  let prev = M340_GENESIS_PREV_SHA256;
  for (const e of M340_PUBLISHED_REGISTRY) {
    const body = {
      index: e.index,
      milestoneId: e.milestoneId,
      contractId: e.contractId,
      artifactManifestSha256: e.artifactManifestSha256,
      provenance: e.provenance,
      evidenceOnly: e.evidenceOnly,
      canOverrideCpuGate: e.canOverrideCpuGate,
      prevLinkSha256: prev,
    };
    const linkSha256 = computeLinkSha256(body);
    links.push({ ...body, linkSha256 });
    prev = linkSha256;
  }
  return links;
}

export function buildM340LineageChain(): M340LineageChain {
  const links = buildM340LineageLinks();
  return {
    contract: M340_CONTRACT,
    links,
    tipLinkSha256: links[links.length - 1].linkSha256,
    merkleRootSha256: computeM340MerkleRoot(links.map((l) => l.linkSha256)),
  };
}

// ---------------------------------------------------------------------------
// Domain-separated binary Merkle tree (odd node promoted unchanged)
// ---------------------------------------------------------------------------

export function m340MerkleLeafHash(linkSha256: string): string {
  return sha256Hex("leaf:" + linkSha256);
}
export function m340MerkleNodeHash(left: string, right: string): string {
  return sha256Hex("node:" + left + ":" + right);
}

function merkleLevels(leaves: readonly string[]): string[][] {
  if (leaves.length === 0) return [[sha256Hex("leaf:")]];
  let level = leaves.map((h) => m340MerkleLeafHash(h));
  const levels: string[][] = [level];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) next.push(m340MerkleNodeHash(level[i], level[i + 1]));
      else next.push(level[i]);
    }
    level = next;
    levels.push(level);
  }
  return levels;
}

export function computeM340MerkleRoot(leaves: readonly string[]): string {
  const levels = merkleLevels(leaves);
  return levels[levels.length - 1][0];
}

export function buildMerkleInclusionProof(leaves: readonly string[], index: number): M340MerkleInclusionProof {
  if (!Number.isInteger(index) || index < 0 || index >= leaves.length) {
    throw new Error("M340: inclusion proof index out of range");
  }
  const levels = merkleLevels(leaves);
  const steps: M340MerkleProofStep[] = [];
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
  return { leafIndex: index, leafCount: leaves.length, steps };
}

export function verifyMerkleInclusionProof(
  leafHash: unknown,
  proof: unknown,
  expectedRoot: unknown,
): boolean {
  if (typeof leafHash !== "string" || !HEX64.test(leafHash)) return false;
  if (typeof expectedRoot !== "string" || !HEX64.test(expectedRoot)) return false;
  if (!isRecord(proof)) return false;
  const leafIndex = proof.leafIndex;
  const leafCount = proof.leafCount;
  const steps = proof.steps;
  if (typeof leafIndex !== "number" || !Number.isInteger(leafIndex) || leafIndex < 0) return false;
  if (typeof leafCount !== "number" || !Number.isInteger(leafCount) || leafCount < 1) return false;
  if (leafIndex >= leafCount) return false;
  if (!Array.isArray(steps)) return false;
  // Expected step count for this index under odd-node promotion.
  let expectedSteps = 0;
  let idx = leafIndex;
  let width = leafCount;
  while (width > 1) {
    const promoted = idx === width - 1 && width % 2 === 1;
    if (!promoted) expectedSteps++;
    idx = Math.floor(idx / 2);
    width = Math.ceil(width / 2);
  }
  if (steps.length !== expectedSteps) return false;
  let h = m340MerkleLeafHash(leafHash);
  let stepCursor = 0;
  idx = leafIndex;
  width = leafCount;
  while (width > 1) {
    const promoted = idx === width - 1 && width % 2 === 1;
    if (!promoted) {
      const s = steps[stepCursor++];
      if (!isRecord(s)) return false;
      const sib = s.siblingSha256;
      if (typeof sib !== "string" || !HEX64.test(sib)) return false;
      // Direction must match the position implied by leafIndex (binds the proof to its leaf).
      const expectedPosition: M340ProofPosition = idx % 2 === 0 ? "right" : "left";
      if (s.position !== expectedPosition) return false;
      if (s.position === "left") h = m340MerkleNodeHash(sib, h);
      else h = m340MerkleNodeHash(h, sib);
    }
    idx = Math.floor(idx / 2);
    width = Math.ceil(width / 2);
  }
  if (stepCursor !== steps.length) return false;
  return h === expectedRoot;
}

// ---------------------------------------------------------------------------
// Fail-closed chain validator
// ---------------------------------------------------------------------------

export interface M340ChainValidation {
  readonly valid: boolean;
  readonly rejectionCodes: readonly string[];
}

function pushCode(codes: string[], c: string): void {
  if (!codes.includes(c)) codes.push(c);
}

export function validateM340LineageChain(chain: unknown): M340ChainValidation {
  const codes: string[] = [];
  if (!isRecord(chain)) return { valid: false, rejectionCodes: ["REJECTED_CHAIN_NOT_OBJECT"] };
  if (chain.contract !== M340_CONTRACT) pushCode(codes, "REJECTED_CONTRACT_MISMATCH");
  const links = chain.links;
  if (!Array.isArray(links)) return { valid: false, rejectionCodes: [...codes, "REJECTED_LINKS_NOT_ARRAY"] };
  if (links.length !== M340_LINK_COUNT) pushCode(codes, "REJECTED_LINK_COUNT_MISMATCH");

  const seenMilestones = new Set<string>();
  let prev = M340_GENESIS_PREV_SHA256;
  const leafHashes: string[] = [];
  links.forEach((raw: unknown, pos: number) => {
    if (!isRecord(raw)) {
      pushCode(codes, "REJECTED_LINK_NOT_OBJECT");
      leafHashes.push("");
      return;
    }
    const expected = M340_PUBLISHED_REGISTRY[pos];
    if (raw.index !== pos) pushCode(codes, "REJECTED_INDEX_MISMATCH");
    if (typeof raw.milestoneId !== "string") pushCode(codes, "REJECTED_MILESTONE_ID_INVALID");
    else {
      if (seenMilestones.has(raw.milestoneId)) pushCode(codes, "REJECTED_DUPLICATE_MILESTONE_ID");
      seenMilestones.add(raw.milestoneId);
      if (!expected || raw.milestoneId !== expected.milestoneId) pushCode(codes, "REJECTED_MILESTONE_ORDER_MISMATCH");
    }
    if (!expected || raw.contractId !== expected.contractId) pushCode(codes, "REJECTED_CONTRACT_ID_MISMATCH");
    if (typeof raw.artifactManifestSha256 !== "string" || !HEX64.test(raw.artifactManifestSha256)) {
      pushCode(codes, "REJECTED_NON_HEX_MANIFEST_DIGEST");
    } else if (!expected || raw.artifactManifestSha256 !== expected.artifactManifestSha256) {
      pushCode(codes, "REJECTED_PUBLISHED_DIGEST_MISMATCH");
    }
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
    if (typeof raw.prevLinkSha256 !== "string" || !HEX64.test(raw.prevLinkSha256)) pushCode(codes, "REJECTED_NON_HEX_PREV_LINK");
    else if (raw.prevLinkSha256 !== prev) pushCode(codes, "REJECTED_PREV_LINK_MISMATCH");

    const recomputed = computeLinkSha256({
      index: raw.index as number,
      milestoneId: raw.milestoneId as string,
      contractId: raw.contractId as string,
      artifactManifestSha256: raw.artifactManifestSha256 as string,
      provenance: raw.provenance as string,
      evidenceOnly: raw.evidenceOnly as boolean,
      canOverrideCpuGate: raw.canOverrideCpuGate as boolean,
      prevLinkSha256: raw.prevLinkSha256 as string,
    });
    if (typeof raw.linkSha256 !== "string" || !HEX64.test(raw.linkSha256)) pushCode(codes, "REJECTED_NON_HEX_LINK_HASH");
    else if (raw.linkSha256 !== recomputed) pushCode(codes, "REJECTED_LINK_HASH_MISMATCH");
    // Continue the chain from the recomputed hash so a stale stored hash cannot mask later links.
    prev = recomputed;
    leafHashes.push(typeof raw.linkSha256 === "string" ? raw.linkSha256 : "");
  });

  if (links.length > 0) {
    const last = links[links.length - 1];
    if (!isRecord(last) || chain.tipLinkSha256 !== last.linkSha256) pushCode(codes, "REJECTED_TIP_MISMATCH");
  }
  if (leafHashes.some((h) => !HEX64.test(h)) || chain.merkleRootSha256 !== computeM340MerkleRoot(leafHashes)) {
    pushCode(codes, "REJECTED_MERKLE_ROOT_MISMATCH");
  }
  const pinnedRoot = computeM340MerkleRoot(buildM340LineageLinks().map((l) => l.linkSha256));
  if (chain.merkleRootSha256 !== pinnedRoot) pushCode(codes, "REJECTED_MERKLE_ROOT_NOT_PINNED");
  return { valid: codes.length === 0, rejectionCodes: codes };
}

// ---------------------------------------------------------------------------
// Tamper audit
// ---------------------------------------------------------------------------

export interface M340TamperProbeResult {
  readonly probeId: string;
  readonly kind: "SINGLE_FIELD" | "SINGLE_FIELD_RESEALED" | "STRUCTURAL";
  readonly linkIndex: number | null;
  readonly field: string | null;
  readonly description: string;
  readonly caught: boolean;
  readonly rejectionCodes: readonly string[];
}

function cloneChain(chain: M340LineageChain): M340LineageChain {
  return JSON.parse(JSON.stringify(chain)) as M340LineageChain;
}

function flipHex(h: string): string {
  const c = h[0] === "0" ? "1" : "0";
  return c + h.slice(1);
}

function mutatedValue(link: M340LineageLink, field: M340AuditedField): unknown {
  switch (field) {
    case "index":
      return link.index + 100;
    case "milestoneId":
      return link.milestoneId === "M399" ? "M398" : "M399";
    case "contractId":
      return link.contractId + "-forged";
    case "artifactManifestSha256":
      return flipHex(link.artifactManifestSha256);
    case "provenance":
      return link.provenance === "CPU_LIVE" ? "SIMULATION_ONLY" : "CPU_LIVE";
    case "evidenceOnly":
      return !link.evidenceOnly;
    case "canOverrideCpuGate":
      return !link.canOverrideCpuGate;
    case "prevLinkSha256":
      return flipHex(link.prevLinkSha256);
  }
}

function setField(link: M340LineageLink, field: M340AuditedField, value: unknown): void {
  (link as unknown as Record<string, unknown>)[field] = value;
}

/** Attacker re-seals the mutated link and every descendant (prev pointers, link hashes, tip, Merkle root). */
function resealFrom(chain: M340LineageChain, from: number): void {
  for (let i = from; i < chain.links.length; i++) {
    if (i > from) chain.links[i].prevLinkSha256 = chain.links[i - 1].linkSha256;
    chain.links[i].linkSha256 = computeLinkSha256(chain.links[i]);
  }
  chain.tipLinkSha256 = chain.links[chain.links.length - 1].linkSha256;
  chain.merkleRootSha256 = computeM340MerkleRoot(chain.links.map((l) => l.linkSha256));
}

export function runM340TamperAudit(): {
  probes: M340TamperProbeResult[];
  singleFieldMutations: number;
  singleFieldCaught: number;
  resealedSingleFieldMutations: number;
  resealedSingleFieldCaught: number;
  structuralProbes: number;
  structuralCaught: number;
  totalProbes: number;
  totalCaught: number;
  missedMutations: number;
  tamperDetectionRate: number;
} {
  const base = buildM340LineageChain();
  const probes: M340TamperProbeResult[] = [];

  for (let i = 0; i < base.links.length; i++) {
    for (const field of M340_AUDITED_FIELDS) {
      const c = cloneChain(base);
      setField(c.links[i], field, mutatedValue(base.links[i], field));
      const v = validateM340LineageChain(c);
      probes.push({
        probeId: "SF_" + base.links[i].milestoneId + "_" + field,
        kind: "SINGLE_FIELD",
        linkIndex: i,
        field,
        description: "single-field mutation of " + field + " on link " + i + " (" + base.links[i].milestoneId + "), not re-sealed",
        caught: !v.valid,
        rejectionCodes: v.rejectionCodes,
      });

      const r = cloneChain(base);
      setField(r.links[i], field, mutatedValue(base.links[i], field));
      resealFrom(r, i);
      const vr = validateM340LineageChain(r);
      probes.push({
        probeId: "RS_" + base.links[i].milestoneId + "_" + field,
        kind: "SINGLE_FIELD_RESEALED",
        linkIndex: i,
        field,
        description: "single-field mutation of " + field + " on link " + i + " (" + base.links[i].milestoneId + "), attacker re-sealed descendants, tip and Merkle root",
        caught: !vr.valid,
        rejectionCodes: vr.rejectionCodes,
      });
    }
  }

  const structural = (probeId: string, description: string, mutate: (c: M340LineageChain) => void): void => {
    const c = cloneChain(base);
    mutate(c);
    const v = validateM340LineageChain(c);
    probes.push({ probeId, kind: "STRUCTURAL", linkIndex: null, field: null, description, caught: !v.valid, rejectionCodes: v.rejectionCodes });
  };

  structural("ST_LINK_REORDER", "links 3 and 4 swapped, chain re-sealed", (c) => {
    const t = c.links[3];
    c.links[3] = c.links[4];
    c.links[4] = t;
    c.links[3].prevLinkSha256 = c.links[2].linkSha256;
    resealFrom(c, 3);
  });
  structural("ST_LINK_DROP_INTERIOR", "interior link 6 (M334) dropped", (c) => {
    c.links.splice(6, 1);
  });
  structural("ST_LINK_DROP_TIP", "tip link 11 (M339) dropped and tip/root recomputed", (c) => {
    c.links.pop();
    c.tipLinkSha256 = c.links[c.links.length - 1].linkSha256;
    c.merkleRootSha256 = computeM340MerkleRoot(c.links.map((l) => l.linkSha256));
  });
  structural("ST_LINK_DUPLICATE", "link 5 duplicated in place of link 6", (c) => {
    c.links[6] = { ...c.links[5] };
  });
  structural("ST_LINK_APPEND", "forged 13th link appended", (c) => {
    const forged: M340LineageLink = { ...c.links[11], index: 12, milestoneId: "M340X", prevLinkSha256: c.links[11].linkSha256, linkSha256: "" };
    forged.linkSha256 = computeLinkSha256(forged);
    c.links.push(forged);
    c.tipLinkSha256 = forged.linkSha256;
    c.merkleRootSha256 = computeM340MerkleRoot(c.links.map((l) => l.linkSha256));
  });
  structural("ST_LINK_HASH_FLIP", "stored linkSha256 of link 7 flipped by one hex digit", (c) => {
    c.links[7].linkSha256 = flipHex(c.links[7].linkSha256);
  });
  structural("ST_MERKLE_ROOT_FORGED", "merkleRootSha256 replaced with a forged digest", (c) => {
    c.merkleRootSha256 = flipHex(c.merkleRootSha256);
  });
  structural("ST_TIP_FORGED", "tipLinkSha256 replaced", (c) => {
    c.tipLinkSha256 = flipHex(c.tipLinkSha256);
  });
  structural("ST_GENESIS_PREV_FORGED", "genesis prevLinkSha256 of link 0 changed and chain re-sealed", (c) => {
    c.links[0].prevLinkSha256 = "f".repeat(64);
    resealFrom(c, 0);
  });
  for (const simIdx of [5, 6, 8]) {
    structural("ST_SIM_OVERRIDE_" + base.links[simIdx].milestoneId, "SIMULATION_ONLY link " + base.links[simIdx].milestoneId + " sets canOverrideCpuGate true and chain re-sealed", (c) => {
      c.links[simIdx].canOverrideCpuGate = true;
      resealFrom(c, simIdx);
    });
    structural("ST_SIM_NOT_EVIDENCE_" + base.links[simIdx].milestoneId, "SIMULATION_ONLY link " + base.links[simIdx].milestoneId + " sets evidenceOnly false and chain re-sealed", (c) => {
      c.links[simIdx].evidenceOnly = false;
      resealFrom(c, simIdx);
    });
  }
  for (const claim of FORBIDDEN_LIVE_CLAIMS) {
    structural("ST_FORBIDDEN_" + claim, "link 1 provenance relabeled " + claim + " and chain re-sealed", (c) => {
      c.links[1].provenance = claim;
      resealFrom(c, 1);
    });
  }
  structural("ST_NON_HEX_DIGEST", "link 9 manifest digest replaced by non-hex text", (c) => {
    c.links[9].artifactManifestSha256 = "not-a-sha256-digest";
  });
  structural("ST_CONTRACT_FORGED", "chain contract id replaced", (c) => {
    c.contract = "aethel.distributed-fabric.forged/1";
  });

  const count = (k: M340TamperProbeResult["kind"]) => probes.filter((p) => p.kind === k);
  const caught = (k: M340TamperProbeResult["kind"]) => count(k).filter((p) => p.caught).length;
  const totalCaught = probes.filter((p) => p.caught).length;
  return {
    probes,
    singleFieldMutations: count("SINGLE_FIELD").length,
    singleFieldCaught: caught("SINGLE_FIELD"),
    resealedSingleFieldMutations: count("SINGLE_FIELD_RESEALED").length,
    resealedSingleFieldCaught: caught("SINGLE_FIELD_RESEALED"),
    structuralProbes: count("STRUCTURAL").length,
    structuralCaught: caught("STRUCTURAL"),
    totalProbes: probes.length,
    totalCaught,
    missedMutations: probes.length - totalCaught,
    tamperDetectionRate: probes.length === 0 ? 0 : totalCaught / probes.length,
  };
}

export interface M340ProofProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
}

export function runM340MerkleProofProbes(): { probes: M340ProofProbeResult[]; verifiedLeaves: number; allRejected: boolean } {
  const chain = buildM340LineageChain();
  const leaves = chain.links.map((l) => l.linkSha256);
  const root = chain.merkleRootSha256;
  let verifiedLeaves = 0;
  for (let i = 0; i < leaves.length; i++) {
    if (verifyMerkleInclusionProof(leaves[i], buildMerkleInclusionProof(leaves, i), root)) verifiedLeaves++;
  }
  const probes: M340ProofProbeResult[] = [];
  const add = (probeId: string, description: string, accepted: boolean): void => {
    probes.push({ probeId, description, rejected: !accepted });
  };
  for (let i = 0; i < leaves.length; i++) {
    const proof = buildMerkleInclusionProof(leaves, i);
    const other = leaves[(i + 1) % leaves.length];
    add("PP_WRONG_LEAF_" + i, "proof for leaf " + i + " presented with a different leaf hash", verifyMerkleInclusionProof(other, proof, root));
    if (proof.steps.length > 0) {
      const flipped = { ...proof, steps: proof.steps.map((s, k) => (k === 0 ? { ...s, siblingSha256: flipHex(s.siblingSha256) } : s)) };
      add("PP_FLIPPED_SIBLING_" + i, "first sibling of proof for leaf " + i + " flipped by one hex digit", verifyMerkleInclusionProof(leaves[i], flipped, root));
      const swapped = { ...proof, steps: proof.steps.map((s, k) => (k === 0 ? { ...s, position: s.position === "left" ? "right" : "left" } : s)) };
      add("PP_WRONG_DIRECTION_" + i, "first sibling direction of proof for leaf " + i + " reversed", verifyMerkleInclusionProof(leaves[i], swapped, root));
      const dropped = { ...proof, steps: proof.steps.slice(1) };
      add("PP_DROPPED_STEP_" + i, "first step of proof for leaf " + i + " dropped", verifyMerkleInclusionProof(leaves[i], dropped, root));
    }
    add("PP_WRONG_ROOT_" + i, "proof for leaf " + i + " checked against a different root", verifyMerkleInclusionProof(leaves[i], proof, flipHex(root)));
    const wrongIndex = { ...proof, leafIndex: (i + 1) % leaves.length };
    add("PP_WRONG_INDEX_" + i, "proof for leaf " + i + " claims a different leaf index", verifyMerkleInclusionProof(leaves[i], wrongIndex, root));
    // Second-preimage style: present an internal node hash as if it were a leaf.
    if (proof.steps.length > 0) {
      add("PP_INTERNAL_AS_LEAF_" + i, "internal node digest presented as leaf " + i, verifyMerkleInclusionProof(proof.steps[0].siblingSha256, proof, root));
    }
  }
  add("PP_MALFORMED_PROOF", "proof is not an object", verifyMerkleInclusionProof(leaves[0], "forged", root));
  add("PP_BAD_POSITION", "proof step with invalid position label", verifyMerkleInclusionProof(leaves[0], { leafIndex: 0, leafCount: 12, steps: [{ siblingSha256: leaves[1], position: "up" }] }, root));
  return { probes, verifiedLeaves, allRejected: probes.every((p) => p.rejected) };
}

// ---------------------------------------------------------------------------
// Honesty + report
// ---------------------------------------------------------------------------

export const M340_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
  lineageIsAuditEvidenceOnly: true,
  lineageCanOverrideCpuGate: false,
} as const;

export const M340_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

export interface M340FabricMerkleLineageReport {
  contract: typeof M340_CONTRACT;
  milestone: "M340";
  chain: M340LineageChain;
  merkleRootSha256: string;
  merkleLeafDomainPrefix: "leaf:";
  merkleNodeDomainPrefix: "node:";
  merkleOddNodePolicy: "PROMOTE_UNCHANGED";
  inclusionProofs: M340MerkleInclusionProof[];
  inclusionProofsVerified: number;
  provenanceSummary: { cpuLiveLinks: number; simulationOnlyLinks: number; mixedLinks: number; simulationOnlyMilestoneIds: string[] };
  chainValidation: M340ChainValidation;
  tamperAudit: ReturnType<typeof runM340TamperAudit>;
  merkleProofProbes: ReturnType<typeof runM340MerkleProofProbes>;
  honesty: typeof M340_HONESTY;
  honestyFooter: string;
  m340FabricMerkleLineageManifestSha256: string;
}

export function buildM340FabricMerkleLineageReport(): M340FabricMerkleLineageReport {
  const chain = buildM340LineageChain();
  const leaves = chain.links.map((l) => l.linkSha256);
  const inclusionProofs = leaves.map((_, i) => buildMerkleInclusionProof(leaves, i));
  const inclusionProofsVerified = leaves.filter((h, i) => verifyMerkleInclusionProof(h, inclusionProofs[i], chain.merkleRootSha256)).length;
  const body = {
    contract: M340_CONTRACT,
    milestone: "M340" as const,
    chain,
    merkleRootSha256: chain.merkleRootSha256,
    merkleLeafDomainPrefix: "leaf:" as const,
    merkleNodeDomainPrefix: "node:" as const,
    merkleOddNodePolicy: "PROMOTE_UNCHANGED" as const,
    inclusionProofs,
    inclusionProofsVerified,
    provenanceSummary: {
      cpuLiveLinks: chain.links.filter((l) => l.provenance === "CPU_LIVE").length,
      simulationOnlyLinks: chain.links.filter((l) => l.provenance === "SIMULATION_ONLY").length,
      mixedLinks: chain.links.filter((l) => l.provenance === "MIXED_CPU_LIVE_AND_SIM_EVIDENCE").length,
      simulationOnlyMilestoneIds: chain.links.filter((l) => l.provenance === "SIMULATION_ONLY").map((l) => l.milestoneId),
    },
    chainValidation: validateM340LineageChain(chain),
    tamperAudit: runM340TamperAudit(),
    merkleProofProbes: runM340MerkleProofProbes(),
    honesty: M340_HONESTY,
    honestyFooter: M340_HONESTY_FOOTER,
  };
  return { ...body, m340FabricMerkleLineageManifestSha256: sha256Hex(canonicalJson(body)) };
}
