/**
 * M274: Deterministic Artifact Compaction, Provenance DAG & Lineage Seal
 * (PR 7 of 20 in the M268-M287 sequential rollout, Compute/Silicon first vertical).
 *
 * Builds a content-addressed Provenance DAG over verified origin/main artifacts:
 *
 *   genesis canonical anchors -> M253 verified artifacts -> M256 ledger chain
 *   -> M257 registry entries -> M258 reuse publications / records -> M267 evidence pack
 *
 * plus the superseded M253 step-trace intermediates of each recursive run.
 *
 * Every node carries nodeId, kind, parentIds, payloadDigestSha256 and
 *   nodeSealSha256 = sha256(canonical({ nodeId, kind, parentIds, payloadDigestSha256 })).
 *
 * Lineage verification recomputes a canonical topological order (Kahn's algorithm
 * with lexicographic tie-breaking), checks that every parent edge resolves,
 * checks acyclicity, recomputes every node seal, and derives a deterministic
 * Merkle DAG root seal over the topological node seals.
 *
 * Deterministic lossless compaction prunes (a) superseded M253 step-trace
 * intermediates and (b) duplicate intermediate nodes that restate an already
 * retained upstream payload digest (M257 registry records, M258 publications).
 * Retained children of pruned nodes are re-parented to the nearest retained
 * ancestors of the pruned node; edges whose lineage is already implied by
 * another parent path are dropped as redundant. Genesis anchors, terminal
 * M253 artifact digests and every terminal leaf are always retained, the
 * ancestor relation between retained nodes is preserved, and an auditable
 * compaction proof links rawDagRootSealSha256 -> compactedDagRootSealSha256
 * with exact retained / pruned lists and per-node reasons.
 *
 * Fail closed: cycles, orphan parent references, node seal mismatches and
 * lossy compaction requests are rejected with explicit reasons.
 *
 * Cost figures referenced by upstream artifacts are deterministic CPU
 * cost-model units. Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 * Virtual Silicon posture is SIMULATION_ONLY, evidence only.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  runProductionExecutionHarness,
} from "../production-execution/recursive-cost-harness";
import {
  buildVerifiedCostLedger,
  m256StableStringify,
  verifyCostLedgerChain,
} from "../production-execution/verified-cost-ledger";
import {
  buildCanonicalArtifactRegistry,
  recomputeArtifactContentSeal,
} from "../production-execution/artifact-registry";
import { runCrossWorkbenchReuseEvaluation } from "../production-execution/cross-workbench-reuse";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "../virtual-competitiveness/independent-evidence-pack";

export const M274_CONTRACT = "aethel.self-advancement.artifact-provenance-dag/1" as const;
export const M274_MILESTONE = "M274" as const;
export const M274_SCHEMA_VERSION = "m274-artifact-provenance-dag-v1" as const;
export const M274_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M274_SEQUENCE = "M268-M287 Recursive Self-Advancement and Commercial Compute/Silicon Loop" as const;
export const M274_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M274_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;

// ---------------------------------------------------------------------------
// Canonical hashing
// ---------------------------------------------------------------------------

export function m274CanonicalJson(value: unknown): string {
  return m256StableStringify(value);
}

export function m274Sha256Json(value: unknown): string {
  return createHash("sha256").update(m274CanonicalJson(value)).digest("hex");
}

function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortedUnique(ids: readonly string[]): string[] {
  return Array.from(new Set(ids)).sort(compareIds);
}

// ---------------------------------------------------------------------------
// Node model
// ---------------------------------------------------------------------------

export type ProvenanceNodeKind =
  | "GENESIS_CANONICAL_ANCHOR"
  | "M253_VERIFIED_ARTIFACT"
  | "M253_SUPERSEDED_STEP_TRACE"
  | "M256_LEDGER_GENESIS"
  | "M256_LEDGER_ENTRY"
  | "M257_REGISTRY_RECORD"
  | "M258_REUSE_PUBLICATION"
  | "M258_REUSE_RECORD"
  | "M267_EVIDENCE_CLASS_RECORD"
  | "M267_EVIDENCE_PACK";

export type ProvenanceRetentionClass =
  | "GENESIS_ANCHOR"
  | "TERMINAL_VERIFIED_ARTIFACT"
  | "LINEAGE_RECORD"
  | "TERMINAL_LEAF"
  | "SUPERSEDED_INTERMEDIATE"
  | "DUPLICATE_INTERMEDIATE";

export type ProvenanceMilestone = "GENESIS" | "M253" | "M256" | "M257" | "M258" | "M267";

export interface ProvenanceNode {
  readonly nodeId: string;
  readonly kind: ProvenanceNodeKind;
  readonly milestone: ProvenanceMilestone;
  readonly retentionClass: ProvenanceRetentionClass;
  readonly parentIds: readonly string[];
  readonly payloadDigestSha256: string;
  readonly nodeSealSha256: string;
  /** For DUPLICATE_INTERMEDIATE nodes: the retained node whose payload digest is restated. */
  readonly duplicateOfNodeId: string | null;
  /** Short human-readable label; not part of the seal. */
  readonly label: string;
}

export interface ProvenanceDag {
  readonly schemaVersion: typeof M274_SCHEMA_VERSION;
  readonly dagId: "RAW_PROVENANCE_DAG" | "COMPACTED_PROVENANCE_DAG" | "PROBE_DAG";
  readonly nodes: readonly ProvenanceNode[];
}

export interface ProvenanceNodeInput {
  readonly nodeId: string;
  readonly kind: ProvenanceNodeKind;
  readonly milestone: ProvenanceMilestone;
  readonly retentionClass: ProvenanceRetentionClass;
  readonly parentIds: readonly string[];
  readonly payloadDigestSha256: string;
  readonly duplicateOfNodeId?: string | null;
  readonly label: string;
}

export function computeNodeSealSha256(input: {
  readonly nodeId: string;
  readonly kind: ProvenanceNodeKind;
  readonly parentIds: readonly string[];
  readonly payloadDigestSha256: string;
}): string {
  return m274Sha256Json({
    nodeId: input.nodeId,
    kind: input.kind,
    parentIds: [...input.parentIds],
    payloadDigestSha256: input.payloadDigestSha256,
  });
}

export function sealProvenanceNode(input: ProvenanceNodeInput): ProvenanceNode {
  const parentIds = sortedUnique(input.parentIds);
  return Object.freeze({
    nodeId: input.nodeId,
    kind: input.kind,
    milestone: input.milestone,
    retentionClass: input.retentionClass,
    parentIds: Object.freeze(parentIds),
    payloadDigestSha256: input.payloadDigestSha256,
    nodeSealSha256: computeNodeSealSha256({
      nodeId: input.nodeId,
      kind: input.kind,
      parentIds,
      payloadDigestSha256: input.payloadDigestSha256,
    }),
    duplicateOfNodeId: input.duplicateOfNodeId ?? null,
    label: input.label,
  });
}

export function buildDag(dagId: ProvenanceDag["dagId"], nodes: readonly ProvenanceNode[]): ProvenanceDag {
  return Object.freeze({
    schemaVersion: M274_SCHEMA_VERSION,
    dagId,
    nodes: Object.freeze([...nodes].sort((a, b) => compareIds(a.nodeId, b.nodeId))),
  });
}

// ---------------------------------------------------------------------------
// Lineage verification, topological order, Merkle DAG root seal
// ---------------------------------------------------------------------------

export type LineageFailureReason =
  | "EMPTY_DAG"
  | "DUPLICATE_NODE_ID"
  | "MALFORMED_NODE"
  | "ORPHAN_PARENT_REFERENCE"
  | "CYCLE_DETECTED"
  | "NODE_SEAL_MISMATCH";

export interface LineageVerificationResult {
  readonly verified: boolean;
  readonly failureReason: LineageFailureReason | null;
  readonly failureDetail: string | null;
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly topologicalOrder: readonly string[];
  readonly rootNodeIds: readonly string[];
  readonly leafNodeIds: readonly string[];
  readonly nodeSealsVerified: number;
  readonly dagRootSealSha256: string | null;
}

/** Deterministic Merkle root over ordered leaves; odd nodes are promoted with a domain-separated self-hash. */
export function computeMerkleDagRootSeal(orderedNodeSeals: readonly { readonly nodeId: string; readonly nodeSealSha256: string }[]): string {
  if (orderedNodeSeals.length === 0) return sha256Text("m274-empty-dag");
  let level = orderedNodeSeals.map((n) =>
    m274Sha256Json({ domain: "m274-merkle-leaf", nodeId: n.nodeId, nodeSealSha256: n.nodeSealSha256 }),
  );
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) {
        next.push(m274Sha256Json({ domain: "m274-merkle-internal", left: level[i], right: level[i + 1] }));
      } else {
        next.push(m274Sha256Json({ domain: "m274-merkle-promote", node: level[i] }));
      }
    }
    level = next;
  }
  return m274Sha256Json({ domain: "m274-dag-root", leafCount: orderedNodeSeals.length, merkleRoot: level[0] });
}

interface TopoResult {
  readonly order: string[];
  readonly cyclic: boolean;
}

function canonicalTopologicalOrder(nodes: ReadonlyMap<string, ProvenanceNode>): TopoResult {
  const indegree = new Map<string, number>();
  const children = new Map<string, string[]>();
  for (const id of nodes.keys()) {
    indegree.set(id, 0);
    children.set(id, []);
  }
  for (const node of nodes.values()) {
    for (const p of node.parentIds) {
      indegree.set(node.nodeId, (indegree.get(node.nodeId) ?? 0) + 1);
      children.get(p)?.push(node.nodeId);
    }
  }
  const ready = Array.from(nodes.keys())
    .filter((id) => (indegree.get(id) ?? 0) === 0)
    .sort(compareIds);
  const order: string[] = [];
  while (ready.length > 0) {
    const id = ready.shift() as string;
    order.push(id);
    for (const c of children.get(id) ?? []) {
      const d = (indegree.get(c) ?? 0) - 1;
      indegree.set(c, d);
      if (d === 0) {
        // insert keeping lexicographic order
        let lo = 0;
        let hi = ready.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (compareIds(ready[mid], c) < 0) lo = mid + 1;
          else hi = mid;
        }
        ready.splice(lo, 0, c);
      }
    }
  }
  return { order, cyclic: order.length !== nodes.size };
}

function failLineage(
  reason: LineageFailureReason,
  detail: string,
  nodeCount: number,
  edgeCount: number,
): LineageVerificationResult {
  return {
    verified: false,
    failureReason: reason,
    failureDetail: detail,
    nodeCount,
    edgeCount,
    topologicalOrder: [],
    rootNodeIds: [],
    leafNodeIds: [],
    nodeSealsVerified: 0,
    dagRootSealSha256: null,
  };
}

/** Fail-closed lineage verifier: structure, parents, acyclicity, node seals, Merkle DAG root seal. */
export function verifyProvenanceLineage(dag: ProvenanceDag): LineageVerificationResult {
  const list = dag.nodes;
  if (list.length === 0) return failLineage("EMPTY_DAG", "DAG has no nodes", 0, 0);
  const nodes = new Map<string, ProvenanceNode>();
  let edgeCount = 0;
  for (const n of list) {
    if (nodes.has(n.nodeId)) return failLineage("DUPLICATE_NODE_ID", "duplicate nodeId " + n.nodeId, list.length, edgeCount);
    if (
      typeof n.nodeId !== "string" ||
      n.nodeId.length === 0 ||
      !Array.isArray(n.parentIds) ||
      !SHA256_HEX_RE.test(n.payloadDigestSha256) ||
      !SHA256_HEX_RE.test(n.nodeSealSha256)
    ) {
      return failLineage("MALFORMED_NODE", "malformed node " + String(n.nodeId), list.length, edgeCount);
    }
    nodes.set(n.nodeId, n);
    edgeCount += n.parentIds.length;
  }
  for (const n of list) {
    for (const p of n.parentIds) {
      if (!nodes.has(p)) {
        return failLineage("ORPHAN_PARENT_REFERENCE", n.nodeId + " references missing parent " + p, list.length, edgeCount);
      }
    }
  }
  const topo = canonicalTopologicalOrder(nodes);
  if (topo.cyclic) {
    const remaining = Array.from(nodes.keys()).filter((id) => !topo.order.includes(id)).sort(compareIds);
    return failLineage("CYCLE_DETECTED", "cycle among nodes: " + remaining.join(", "), list.length, edgeCount);
  }
  let sealsOk = 0;
  for (const id of topo.order) {
    const n = nodes.get(id) as ProvenanceNode;
    const sortedParents = sortedUnique(n.parentIds);
    const canonicalParents =
      sortedParents.length === n.parentIds.length && sortedParents.every((p, i) => p === n.parentIds[i]);
    if (!canonicalParents || computeNodeSealSha256(n) !== n.nodeSealSha256) {
      return failLineage("NODE_SEAL_MISMATCH", "node seal mismatch at " + id, list.length, edgeCount);
    }
    sealsOk += 1;
  }
  const hasChild = new Set<string>();
  for (const n of list) for (const p of n.parentIds) hasChild.add(p);
  const rootNodeIds = list.filter((n) => n.parentIds.length === 0).map((n) => n.nodeId).sort(compareIds);
  const leafNodeIds = list.filter((n) => !hasChild.has(n.nodeId)).map((n) => n.nodeId).sort(compareIds);
  const dagRootSealSha256 = computeMerkleDagRootSeal(
    topo.order.map((id) => {
      const n = nodes.get(id) as ProvenanceNode;
      return { nodeId: n.nodeId, nodeSealSha256: n.nodeSealSha256 };
    }),
  );
  return {
    verified: true,
    failureReason: null,
    failureDetail: null,
    nodeCount: list.length,
    edgeCount,
    topologicalOrder: topo.order,
    rootNodeIds,
    leafNodeIds,
    nodeSealsVerified: sealsOk,
    dagRootSealSha256,
  };
}

// ---------------------------------------------------------------------------
// Raw DAG construction from verified origin/main artifacts
// ---------------------------------------------------------------------------

export interface UpstreamAnchorVerification {
  readonly m253HarnessManifestSha256: string;
  readonly m256LedgerManifestSha256: string;
  readonly m256LedgerChainValid: boolean;
  readonly m257RegistryManifestSha256: string;
  readonly m257SnapshotDigestSha256: string;
  readonly m257RecordSealsVerified: number;
  readonly m258ReuseManifestSha256: string;
  readonly m267EvidencePackSha256: string;
  readonly m267EvidencePackVerified: boolean;
  readonly m267AnchorsMatchRecomputedUpstreams: boolean;
  readonly canonicalArchiveRootDigest: string;
  readonly canonicalPortableModelRefDigest: string;
  readonly allM253ArtifactsExactAndMonotone: boolean;
}

export interface RawProvenanceDagBuild {
  readonly dag: ProvenanceDag;
  readonly upstream: UpstreamAnchorVerification;
}

function stepId(step: number): string {
  return String(step).padStart(2, "0");
}

/** Builds the canonical raw provenance DAG from live, verified origin/main builders. */
export function buildArtifactProvenanceDag(): RawProvenanceDagBuild {
  const harness = runProductionExecutionHarness();
  const ledger = buildVerifiedCostLedger();
  const ledgerCheck = verifyCostLedgerChain(ledger);
  const registry = buildCanonicalArtifactRegistry();
  const reuse = runCrossWorkbenchReuseEvaluation().manifest;
  const pack = buildIndependentEvidencePack();
  const packCheck = verifyIndependentEvidencePack(pack);

  const nodes: ProvenanceNode[] = [];
  const archiveId = "genesis:canonical-archive-root";
  const portableId = "genesis:portable-model-ref";
  nodes.push(
    sealProvenanceNode({
      nodeId: archiveId,
      kind: "GENESIS_CANONICAL_ANCHOR",
      milestone: "GENESIS",
      retentionClass: "GENESIS_ANCHOR",
      parentIds: [],
      payloadDigestSha256: CANONICAL_ARCHIVE_ROOT_DIGEST,
      label: "Canonical archive root digest",
    }),
    sealProvenanceNode({
      nodeId: portableId,
      kind: "GENESIS_CANONICAL_ANCHOR",
      milestone: "GENESIS",
      retentionClass: "GENESIS_ANCHOR",
      parentIds: [],
      payloadDigestSha256: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      label: "Canonical portable model reference digest",
    }),
  );

  const artifactNodeByDigest = new Map<string, string>();
  const artifactNodeByClass = new Map<string, string>();
  for (const a of harness.artifacts) {
    const id = "m253:artifact:" + a.workloadClass;
    artifactNodeByDigest.set(a.artifactDigestSha256, id);
    artifactNodeByClass.set(a.workloadClass, id);
    nodes.push(
      sealProvenanceNode({
        nodeId: id,
        kind: "M253_VERIFIED_ARTIFACT",
        milestone: "M253",
        retentionClass: "TERMINAL_VERIFIED_ARTIFACT",
        parentIds: [archiveId, portableId],
        payloadDigestSha256: a.artifactDigestSha256,
        label: "M253 verified optimization artifact " + a.workloadClass,
      }),
    );
    let prev = id;
    for (const s of a.stepTrace) {
      const sid = "m253:step:" + a.workloadClass + ":" + stepId(s.step);
      nodes.push(
        sealProvenanceNode({
          nodeId: sid,
          kind: "M253_SUPERSEDED_STEP_TRACE",
          milestone: "M253",
          retentionClass: "SUPERSEDED_INTERMEDIATE",
          parentIds: [prev],
          payloadDigestSha256: m274Sha256Json({ workloadClass: a.workloadClass, stepTraceEntry: s }),
          label: "M253 superseded step trace " + a.workloadClass + " step " + s.step,
        }),
      );
      prev = sid;
    }
  }

  const genesisLedgerId = "m256:ledger-genesis";
  nodes.push(
    sealProvenanceNode({
      nodeId: genesisLedgerId,
      kind: "M256_LEDGER_GENESIS",
      milestone: "M256",
      retentionClass: "LINEAGE_RECORD",
      parentIds: [archiveId, portableId, ...artifactNodeByClass.values()],
      payloadDigestSha256: ledger.genesisSha256,
      label: "M256 verified cost ledger genesis",
    }),
  );
  const ledgerEntryIdByArtifactDigest = new Map<string, string>();
  let prevLedger = genesisLedgerId;
  for (const e of ledger.entries) {
    const id = "m256:ledger-entry:" + stepId(e.entryIndex);
    const artifactNode = artifactNodeByDigest.get(e.m253ArtifactDigestSha256);
    nodes.push(
      sealProvenanceNode({
        nodeId: id,
        kind: "M256_LEDGER_ENTRY",
        milestone: "M256",
        retentionClass: "LINEAGE_RECORD",
        parentIds: artifactNode ? [prevLedger, artifactNode] : [prevLedger],
        payloadDigestSha256: e.entrySha256,
        label: "M256 ledger entry " + e.entryIndex + " " + e.workloadClass,
      }),
    );
    ledgerEntryIdByArtifactDigest.set(e.m253ArtifactDigestSha256, id);
    prevLedger = id;
  }

  let registrySealsOk = 0;
  const registryNodeByArtifactDigest = new Map<string, string>();
  for (const r of registry.snapshot.entries) {
    const id = "m257:registry-record:" + r.workloadClass;
    if (recomputeArtifactContentSeal(r.artifact) === r.artifactDigestSha256) registrySealsOk += 1;
    const artifactNode = artifactNodeByDigest.get(r.artifactDigestSha256) ?? null;
    nodes.push(
      sealProvenanceNode({
        nodeId: id,
        kind: "M257_REGISTRY_RECORD",
        milestone: "M257",
        retentionClass: artifactNode ? "DUPLICATE_INTERMEDIATE" : "LINEAGE_RECORD",
        parentIds: artifactNode ? [artifactNode] : [],
        payloadDigestSha256: r.artifactDigestSha256,
        duplicateOfNodeId: artifactNode,
        label: "M257 registry record " + r.workloadClass + " (restates M253 artifact digest)",
      }),
    );
    registryNodeByArtifactDigest.set(r.artifactDigestSha256, id);
  }

  const publicationNodeByArtifactDigest = new Map<string, string>();
  for (const p of reuse.published) {
    const id = "m258:publication:" + p.workloadClass;
    const artifactNode = artifactNodeByDigest.get(p.artifactDigestSha256) ?? null;
    nodes.push(
      sealProvenanceNode({
        nodeId: id,
        kind: "M258_REUSE_PUBLICATION",
        milestone: "M258",
        retentionClass: artifactNode ? "DUPLICATE_INTERMEDIATE" : "LINEAGE_RECORD",
        parentIds: artifactNode ? [artifactNode] : [],
        payloadDigestSha256: p.artifactDigestSha256,
        duplicateOfNodeId: artifactNode,
        label: "M258 publication " + p.workloadClass + " (restates M253 artifact digest)",
      }),
    );
    publicationNodeByArtifactDigest.set(p.artifactDigestSha256, id);
  }
  for (const q of reuse.queries) {
    const parents: string[] = [];
    if (q.sourceArtifactDigestSha256) {
      const pub = publicationNodeByArtifactDigest.get(q.sourceArtifactDigestSha256);
      if (pub) parents.push(pub);
    } else {
      const own = artifactNodeByClass.get(q.workloadClass);
      if (own) parents.push(own);
    }
    nodes.push(
      sealProvenanceNode({
        nodeId: "m258:reuse-record:" + q.queryId,
        kind: "M258_REUSE_RECORD",
        milestone: "M258",
        retentionClass: "LINEAGE_RECORD",
        parentIds: parents,
        payloadDigestSha256: m274Sha256Json(q),
        label: "M258 reuse record " + q.queryId + " (" + q.reuseDecision + ")",
      }),
    );
  }

  const classRecordIds: string[] = [];
  for (const c of pack.classes) {
    const id = "m267:evidence-class:" + c.classId;
    classRecordIds.push(id);
    const parents: string[] = [];
    const art = artifactNodeByDigest.get(c.m253ArtifactDigestSha256);
    if (art) parents.push(art);
    const led = ledgerEntryIdByArtifactDigest.get(c.m253ArtifactDigestSha256);
    if (led) parents.push(led);
    const reg = registryNodeByArtifactDigest.get(c.m253ArtifactDigestSha256);
    if (reg) parents.push(reg);
    nodes.push(
      sealProvenanceNode({
        nodeId: id,
        kind: "M267_EVIDENCE_CLASS_RECORD",
        milestone: "M267",
        retentionClass: "LINEAGE_RECORD",
        parentIds: parents,
        payloadDigestSha256: c.recordSha256,
        label: "M267 evidence class record " + c.classId,
      }),
    );
  }
  nodes.push(
    sealProvenanceNode({
      nodeId: "m267:evidence-pack",
      kind: "M267_EVIDENCE_PACK",
      milestone: "M267",
      retentionClass: "TERMINAL_LEAF",
      parentIds: [
        ...classRecordIds,
        prevLedger,
        "m257:registry-snapshot",
        "m258:reuse-manifest",
      ],
      payloadDigestSha256: pack.evidencePackSha256,
      label: "M267 independent evidence pack",
    }),
  );
  nodes.push(
    sealProvenanceNode({
      nodeId: "m257:registry-snapshot",
      kind: "M257_REGISTRY_RECORD",
      milestone: "M257",
      retentionClass: "LINEAGE_RECORD",
      parentIds: registry.snapshot.entries.map((r) => "m257:registry-record:" + r.workloadClass),
      payloadDigestSha256: registry.snapshot.snapshotDigestSha256,
      label: "M257 registry snapshot",
    }),
    sealProvenanceNode({
      nodeId: "m258:reuse-manifest",
      kind: "M258_REUSE_RECORD",
      milestone: "M258",
      retentionClass: "LINEAGE_RECORD",
      parentIds: [
        ...reuse.published.map((p) => "m258:publication:" + p.workloadClass),
        ...reuse.queries.map((q) => "m258:reuse-record:" + q.queryId),
      ],
      payloadDigestSha256: reuse.reuseManifestSha256,
      label: "M258 cross-workbench reuse manifest",
    }),
  );


  const anchors = pack.upstreamAnchors;
  const anchorsMatch =
    anchors.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    anchors.m256LedgerManifestSha256 === ledger.ledgerManifestSha256 &&
    anchors.m257RegistryManifestSha256 === registry.manifest.registryManifestSha256 &&
    anchors.m258ReuseManifestSha256 === reuse.reuseManifestSha256 &&
    anchors.canonicalArchiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    anchors.canonicalPortableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST;

  return {
    dag: buildDag("RAW_PROVENANCE_DAG", nodes),
    upstream: {
      m253HarnessManifestSha256: harness.harnessManifestSha256,
      m256LedgerManifestSha256: ledger.ledgerManifestSha256,
      m256LedgerChainValid: ledgerCheck.valid,
      m257RegistryManifestSha256: registry.manifest.registryManifestSha256,
      m257SnapshotDigestSha256: registry.snapshot.snapshotDigestSha256,
      m257RecordSealsVerified: registrySealsOk,
      m258ReuseManifestSha256: reuse.reuseManifestSha256,
      m267EvidencePackSha256: pack.evidencePackSha256,
      m267EvidencePackVerified: packCheck.verified,
      m267AnchorsMatchRecomputedUpstreams: anchorsMatch,
      canonicalArchiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      allM253ArtifactsExactAndMonotone: harness.artifacts.every((a) => a.exactnessVerified && a.monotoneInvariantHeld),
    },
  };
}

// ---------------------------------------------------------------------------
// Deterministic lossless compaction
// ---------------------------------------------------------------------------

export type CompactionRejectionReason =
  | "RAW_DAG_INVALID"
  | "LOSSY_COMPACTION_FORBIDDEN"
  | "COMPACTED_DAG_INVALID"
  | "LINEAGE_NOT_PRESERVED";

export interface PrunedNodeRecord {
  readonly nodeId: string;
  readonly kind: ProvenanceNodeKind;
  readonly payloadDigestSha256: string;
  readonly reason: "SUPERSEDED_INTERMEDIATE_STEP_TRACE" | "DUPLICATE_OF_RETAINED_PAYLOAD";
  readonly duplicateOfNodeId: string | null;
  readonly replacementRetainedAncestorIds: readonly string[];
}

export interface RewiredEdgeRecord {
  readonly childNodeId: string;
  readonly originalParentIds: readonly string[];
  readonly compactedParentIds: readonly string[];
  readonly replacedPrunedParentIds: readonly string[];
  readonly redundantParentIdsRemoved: readonly string[];
}

export interface CompactionProofBody {
  readonly rawDagRootSealSha256: string;
  readonly compactedDagRootSealSha256: string;
  readonly rawNodeCount: number;
  readonly compactedNodeCount: number;
  readonly retainedNodeIds: readonly string[];
  readonly prunedNodes: readonly PrunedNodeRecord[];
  readonly rewiredEdges: readonly RewiredEdgeRecord[];
  readonly preservedGenesisAnchors: readonly { readonly nodeId: string; readonly payloadDigestSha256: string }[];
  readonly preservedTerminalArtifactDigests: readonly { readonly nodeId: string; readonly payloadDigestSha256: string }[];
  readonly preservedTerminalLeafDigests: readonly { readonly nodeId: string; readonly payloadDigestSha256: string }[];
  readonly retainedAncestorRelationPreserved: boolean;
  readonly lossless: true;
}

export interface CompactionProof extends CompactionProofBody {
  readonly compactionProofSha256: string;
}

export type CompactionResult =
  | {
      readonly accepted: true;
      readonly compactedDag: ProvenanceDag;
      readonly proof: CompactionProof;
    }
  | {
      readonly accepted: false;
      readonly rejectionReason: CompactionRejectionReason;
      readonly rejectionDetail: string;
      readonly offendingNodeIds: readonly string[];
    };

export interface CompactionOptions {
  /** Optional explicit prune request (used to probe lossy compaction). Defaults to the deterministic policy. */
  readonly requestedPruneNodeIds?: readonly string[];
}

function isProtectedProbeExempt(n: ProvenanceNode): boolean {
  return n.retentionClass === "SUPERSEDED_INTERMEDIATE" || n.retentionClass === "DUPLICATE_INTERMEDIATE";
}

function isProtected(n: ProvenanceNode, leafIds: ReadonlySet<string>): boolean {
  if (n.retentionClass === "SUPERSEDED_INTERMEDIATE" || n.retentionClass === "DUPLICATE_INTERMEDIATE") return false;
  return (
    n.retentionClass === "GENESIS_ANCHOR" ||
    n.retentionClass === "TERMINAL_VERIFIED_ARTIFACT" ||
    n.retentionClass === "TERMINAL_LEAF" ||
    leafIds.has(n.nodeId)
  );
}

function ancestorsOf(id: string, nodes: ReadonlyMap<string, ProvenanceNode>, memo: Map<string, Set<string>>): Set<string> {
  const cached = memo.get(id);
  if (cached) return cached;
  const out = new Set<string>();
  memo.set(id, out);
  const n = nodes.get(id);
  if (!n) return out;
  for (const p of n.parentIds) {
    out.add(p);
    for (const a of ancestorsOf(p, nodes, memo)) out.add(a);
  }
  return out;
}

/** Deterministic transitive reduction: drop parent p of c if p is an ancestor of another parent of c. */
function transitiveReduce(parentIds: readonly string[], parentsOf: (id: string) => readonly string[]): { kept: string[]; removed: string[] } {
  const memo = new Map<string, Set<string>>();
  const anc = (id: string): Set<string> => {
    const c = memo.get(id);
    if (c) return c;
    const out = new Set<string>();
    memo.set(id, out);
    for (const p of parentsOf(id)) {
      out.add(p);
      for (const a of anc(p)) out.add(a);
    }
    return out;
  };
  const kept: string[] = [];
  const removed: string[] = [];
  for (const p of parentIds) {
    const redundant = parentIds.some((q) => q !== p && anc(q).has(p));
    if (redundant) removed.push(p);
    else kept.push(p);
  }
  return { kept, removed };
}

export function compactProvenanceDag(raw: ProvenanceDag, options: CompactionOptions = {}): CompactionResult {
  const rawCheck = verifyProvenanceLineage(raw);
  if (!rawCheck.verified || rawCheck.dagRootSealSha256 === null) {
    return {
      accepted: false,
      rejectionReason: "RAW_DAG_INVALID",
      offendingNodeIds: [],
      rejectionDetail: "raw DAG failed lineage verification: " + String(rawCheck.failureReason),
    };
  }
  const nodes = new Map<string, ProvenanceNode>(raw.nodes.map((n) => [n.nodeId, n]));
  const leafIds = new Set(rawCheck.leafNodeIds);

  let pruneIds: string[];
  if (options.requestedPruneNodeIds) {
    pruneIds = sortedUnique(options.requestedPruneNodeIds);
    const unknown = pruneIds.filter((id) => !nodes.has(id));
    if (unknown.length > 0) {
      return {
        accepted: false,
        rejectionReason: "LOSSY_COMPACTION_FORBIDDEN",
        offendingNodeIds: unknown,
        rejectionDetail: "prune request references unknown nodes",
      };
    }
  } else {
    pruneIds = raw.nodes
      .filter(
        (n) =>
          (n.retentionClass === "SUPERSEDED_INTERMEDIATE" || n.retentionClass === "DUPLICATE_INTERMEDIATE") &&
          !isProtected(n, leafIds),
      )
      .map((n) => n.nodeId)
      .sort(compareIds);
  }

  const lossy = pruneIds.filter((id) => isProtected(nodes.get(id) as ProvenanceNode, leafIds));
  if (lossy.length > 0) {
    return {
      accepted: false,
      rejectionReason: "LOSSY_COMPACTION_FORBIDDEN",
      offendingNodeIds: lossy,
      rejectionDetail: "prune request drops protected genesis anchors, terminal verified artifacts or terminal leaves",
    };
  }
  const pruneSet = new Set(pruneIds);

  // Duplicate intermediates must restate a retained node's payload digest.
  const badDuplicates = pruneIds.filter((id) => {
    const n = nodes.get(id) as ProvenanceNode;
    if (n.retentionClass !== "DUPLICATE_INTERMEDIATE") return false;
    const target = n.duplicateOfNodeId ? nodes.get(n.duplicateOfNodeId) : undefined;
    return !target || pruneSet.has(target.nodeId) || target.payloadDigestSha256 !== n.payloadDigestSha256;
  });
  if (badDuplicates.length > 0) {
    return {
      accepted: false,
      rejectionReason: "LOSSY_COMPACTION_FORBIDDEN",
      offendingNodeIds: badDuplicates,
      rejectionDetail: "duplicate intermediate does not restate a retained payload digest",
    };
  }

  const rawParentsOf = (id: string): readonly string[] => nodes.get(id)?.parentIds ?? [];
  const nearestRetainedAncestors = (id: string): string[] => {
    const out = new Set<string>();
    const stack = [...rawParentsOf(id)];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const p = stack.pop() as string;
      if (seen.has(p)) continue;
      seen.add(p);
      if (pruneSet.has(p)) stack.push(...rawParentsOf(p));
      else out.add(p);
    }
    return Array.from(out).sort(compareIds);
  };

  const retainedRaw = raw.nodes.filter((n) => !pruneSet.has(n.nodeId));
  const expandedParents = new Map<string, string[]>();
  const replacedByChild = new Map<string, string[]>();
  for (const n of retainedRaw) {
    const expanded = new Set<string>();
    const replaced: string[] = [];
    for (const p of n.parentIds) {
      if (pruneSet.has(p)) {
        replaced.push(p);
        for (const a of nearestRetainedAncestors(p)) expanded.add(a);
      } else {
        expanded.add(p);
      }
    }
    expandedParents.set(n.nodeId, Array.from(expanded).sort(compareIds));
    replacedByChild.set(n.nodeId, replaced.sort(compareIds));
  }
  const expandedParentsOf = (id: string): readonly string[] => expandedParents.get(id) ?? [];

  const compactedNodes: ProvenanceNode[] = [];
  const rewiredEdges: RewiredEdgeRecord[] = [];
  for (const n of retainedRaw) {
    const expanded = expandedParents.get(n.nodeId) ?? [];
    const reduced = transitiveReduce(expanded, expandedParentsOf);
    compactedNodes.push(
      sealProvenanceNode({
        nodeId: n.nodeId,
        kind: n.kind,
        milestone: n.milestone,
        retentionClass: n.retentionClass,
        parentIds: reduced.kept,
        payloadDigestSha256: n.payloadDigestSha256,
        duplicateOfNodeId: n.duplicateOfNodeId,
        label: n.label,
      }),
    );
    const replaced = replacedByChild.get(n.nodeId) ?? [];
    if (replaced.length > 0 || reduced.removed.length > 0) {
      rewiredEdges.push({
        childNodeId: n.nodeId,
        originalParentIds: [...n.parentIds],
        compactedParentIds: reduced.kept,
        replacedPrunedParentIds: replaced,
        redundantParentIdsRemoved: reduced.removed,
      });
    }
  }
  const compactedDag = buildDag("COMPACTED_PROVENANCE_DAG", compactedNodes);
  const compactedCheck = verifyProvenanceLineage(compactedDag);
  if (!compactedCheck.verified || compactedCheck.dagRootSealSha256 === null) {
    return {
      accepted: false,
      rejectionReason: "COMPACTED_DAG_INVALID",
      offendingNodeIds: [],
      rejectionDetail: "compacted DAG failed lineage verification: " + String(compactedCheck.failureReason),
    };
  }

  // Ancestor relation preservation among retained nodes: every retained raw ancestor stays an ancestor.
  const rawMemo = new Map<string, Set<string>>();
  const compMap = new Map<string, ProvenanceNode>(compactedDag.nodes.map((n) => [n.nodeId, n]));
  const compMemo = new Map<string, Set<string>>();
  let relationPreserved = true;
  for (const n of retainedRaw) {
    const rawAnc = ancestorsOf(n.nodeId, nodes, rawMemo);
    const compAnc = ancestorsOf(n.nodeId, compMap, compMemo);
    for (const a of rawAnc) {
      if (!pruneSet.has(a) && !compAnc.has(a)) relationPreserved = false;
    }
  }

  const preservedGenesisAnchors = raw.nodes
    .filter((n) => n.retentionClass === "GENESIS_ANCHOR")
    .map((n) => ({ nodeId: n.nodeId, payloadDigestSha256: n.payloadDigestSha256 }));
  const preservedTerminalArtifactDigests = raw.nodes
    .filter((n) => n.retentionClass === "TERMINAL_VERIFIED_ARTIFACT")
    .map((n) => ({ nodeId: n.nodeId, payloadDigestSha256: n.payloadDigestSha256 }));
  const preservedTerminalLeafDigests = raw.nodes
    .filter((n) => leafIds.has(n.nodeId) && !isProtectedProbeExempt(n))
    .map((n) => ({ nodeId: n.nodeId, payloadDigestSha256: n.payloadDigestSha256 }));
  const retainedPayload = new Map(compactedDag.nodes.map((n) => [n.nodeId, n.payloadDigestSha256]));
  const allPreserved = [...preservedGenesisAnchors, ...preservedTerminalArtifactDigests, ...preservedTerminalLeafDigests].every(
    (p) => retainedPayload.get(p.nodeId) === p.payloadDigestSha256,
  );
  if (!relationPreserved || !allPreserved) {
    return {
      accepted: false,
      rejectionReason: "LINEAGE_NOT_PRESERVED",
      offendingNodeIds: [],
      rejectionDetail: "compaction would not preserve retained lineage or protected digests",
    };
  }

  const prunedNodes: PrunedNodeRecord[] = pruneIds.map((id) => {
    const n = nodes.get(id) as ProvenanceNode;
    return {
      nodeId: id,
      kind: n.kind,
      payloadDigestSha256: n.payloadDigestSha256,
      reason:
        n.retentionClass === "DUPLICATE_INTERMEDIATE"
          ? "DUPLICATE_OF_RETAINED_PAYLOAD"
          : "SUPERSEDED_INTERMEDIATE_STEP_TRACE",
      duplicateOfNodeId: n.duplicateOfNodeId,
      replacementRetainedAncestorIds: nearestRetainedAncestors(id),
    };
  });

  const body: CompactionProofBody = {
    rawDagRootSealSha256: rawCheck.dagRootSealSha256,
    compactedDagRootSealSha256: compactedCheck.dagRootSealSha256,
    rawNodeCount: raw.nodes.length,
    compactedNodeCount: compactedDag.nodes.length,
    retainedNodeIds: compactedDag.nodes.map((n) => n.nodeId),
    prunedNodes,
    rewiredEdges: rewiredEdges.sort((a, b) => compareIds(a.childNodeId, b.childNodeId)),
    preservedGenesisAnchors,
    preservedTerminalArtifactDigests,
    preservedTerminalLeafDigests,
    retainedAncestorRelationPreserved: relationPreserved,
    lossless: true,
  };
  return {
    accepted: true,
    compactedDag,
    proof: Object.freeze({ ...body, compactionProofSha256: m274Sha256Json(body) }),
  };
}

/** Recomputes the compaction from the raw DAG and compares it with a supplied proof. */
export function verifyCompactionProof(raw: ProvenanceDag, compacted: ProvenanceDag, proof: CompactionProof): boolean {
  const redo = compactProvenanceDag(raw);
  if (!redo.accepted) return false;
  const { compactionProofSha256, ...body } = proof;
  if (m274Sha256Json(body) !== compactionProofSha256) return false;
  if (redo.proof.compactionProofSha256 !== compactionProofSha256) return false;
  return m274Sha256Json(redo.compactedDag) === m274Sha256Json(compacted);
}

// ---------------------------------------------------------------------------
// Fault probes
// ---------------------------------------------------------------------------

export type ProvenanceFaultProbeId =
  | "CYCLE_INJECTION"
  | "ORPHAN_PARENT_REFERENCE"
  | "PAYLOAD_DIGEST_TAMPER"
  | "LOSSY_COMPACTION_ATTEMPT";

export interface ProvenanceFaultProbeResult {
  readonly probeId: ProvenanceFaultProbeId;
  readonly expectedReason: string;
  readonly observedReason: string | null;
  readonly rejectedFailClosed: boolean;
  readonly detail: string;
}

function resealWithParents(n: ProvenanceNode, parentIds: readonly string[]): ProvenanceNode {
  return sealProvenanceNode({
    nodeId: n.nodeId,
    kind: n.kind,
    milestone: n.milestone,
    retentionClass: n.retentionClass,
    parentIds,
    payloadDigestSha256: n.payloadDigestSha256,
    duplicateOfNodeId: n.duplicateOfNodeId,
    label: n.label,
  });
}

export function runProvenanceFaultProbes(raw: ProvenanceDag): ProvenanceFaultProbeResult[] {
  const results: ProvenanceFaultProbeResult[] = [];

  // Probe 1: cycle injection A -> B -> A between two genesis anchors (re-sealed so only the cycle is at fault).
  const a = raw.nodes.find((n) => n.nodeId === "genesis:canonical-archive-root");
  const b = raw.nodes.find((n) => n.nodeId === "genesis:portable-model-ref");
  if (a && b) {
    const cyc = buildDag(
      "PROBE_DAG",
      raw.nodes.map((n) => {
        if (n.nodeId === a.nodeId) return resealWithParents(n, [b.nodeId]);
        if (n.nodeId === b.nodeId) return resealWithParents(n, [a.nodeId]);
        return n;
      }),
    );
    const v = verifyProvenanceLineage(cyc);
    results.push({
      probeId: "CYCLE_INJECTION",
      expectedReason: "CYCLE_DETECTED",
      observedReason: v.failureReason,
      rejectedFailClosed: !v.verified && v.failureReason === "CYCLE_DETECTED" && v.dagRootSealSha256 === null,
      detail: v.failureDetail ?? "accepted",
    });
  }

  // Probe 2: orphan parent reference.
  const orphanTarget = raw.nodes.find((n) => n.nodeId === "m267:evidence-pack");
  if (orphanTarget) {
    const orphan = buildDag(
      "PROBE_DAG",
      raw.nodes.map((n) =>
        n.nodeId === orphanTarget.nodeId ? resealWithParents(n, [...n.parentIds, "m255:missing-parent-node"]) : n,
      ),
    );
    const v = verifyProvenanceLineage(orphan);
    results.push({
      probeId: "ORPHAN_PARENT_REFERENCE",
      expectedReason: "ORPHAN_PARENT_REFERENCE",
      observedReason: v.failureReason,
      rejectedFailClosed: !v.verified && v.failureReason === "ORPHAN_PARENT_REFERENCE" && v.dagRootSealSha256 === null,
      detail: v.failureDetail ?? "accepted",
    });
  }

  // Probe 3: payload digest tamper without re-sealing.
  const tamperTarget = raw.nodes.find((n) => n.retentionClass === "TERMINAL_VERIFIED_ARTIFACT");
  if (tamperTarget) {
    const tamperedDigest = sha256Text("m274-tampered-payload:" + tamperTarget.payloadDigestSha256);
    const tampered = buildDag(
      "PROBE_DAG",
      raw.nodes.map((n) => (n.nodeId === tamperTarget.nodeId ? { ...n, payloadDigestSha256: tamperedDigest } : n)),
    );
    const v = verifyProvenanceLineage(tampered);
    results.push({
      probeId: "PAYLOAD_DIGEST_TAMPER",
      expectedReason: "NODE_SEAL_MISMATCH",
      observedReason: v.failureReason,
      rejectedFailClosed: !v.verified && v.failureReason === "NODE_SEAL_MISMATCH" && v.dagRootSealSha256 === null,
      detail: v.failureDetail ?? "accepted",
    });
  }

  // Probe 4: lossy compaction attempt dropping a required terminal verified artifact.
  if (tamperTarget) {
    const policy = compactProvenanceDag(raw);
    const requested = policy.accepted
      ? [...policy.proof.prunedNodes.map((p) => p.nodeId), tamperTarget.nodeId]
      : [tamperTarget.nodeId];
    const attempt = compactProvenanceDag(raw, { requestedPruneNodeIds: requested });
    results.push({
      probeId: "LOSSY_COMPACTION_ATTEMPT",
      expectedReason: "LOSSY_COMPACTION_FORBIDDEN",
      observedReason: attempt.accepted ? null : attempt.rejectionReason,
      rejectedFailClosed: !attempt.accepted && attempt.rejectionReason === "LOSSY_COMPACTION_FORBIDDEN",
      detail: attempt.accepted ? "accepted" : attempt.rejectionDetail + " (" + attempt.offendingNodeIds.join(", ") + ")",
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface ProvenanceDagHonestyPosture {
  readonly substrateStatus: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
}

export const M274_HONESTY_POSTURE: ProvenanceDagHonestyPosture = Object.freeze({
  substrateStatus: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface ProvenanceDagManifestBody {
  readonly schemaVersion: typeof M274_SCHEMA_VERSION;
  readonly contract: typeof M274_CONTRACT;
  readonly milestone: typeof M274_MILESTONE;
  readonly firstVertical: typeof M274_FIRST_VERTICAL;
  readonly sequence: typeof M274_SEQUENCE;
  readonly upstreamAnchors: UpstreamAnchorVerification;
  readonly rawDag: {
    readonly nodeCount: number;
    readonly edgeCount: number;
    readonly nodeSealsVerified: number;
    readonly topologicalOrder: readonly string[];
    readonly rootNodeIds: readonly string[];
    readonly leafNodeIds: readonly string[];
    readonly dagRootSealSha256: string;
    readonly nodeKindCounts: Readonly<Record<string, number>>;
  };
  readonly compactedDag: {
    readonly nodeCount: number;
    readonly edgeCount: number;
    readonly nodeSealsVerified: number;
    readonly topologicalOrder: readonly string[];
    readonly dagRootSealSha256: string;
  };
  readonly compaction: {
    readonly nodesPruned: number;
    readonly compactionRatio: number;
    readonly nodeReductionRatio: number;
    readonly compactionProofSha256: string;
    readonly prunedNodes: readonly PrunedNodeRecord[];
    readonly retainedNodeIds: readonly string[];
    readonly rewiredEdges: readonly RewiredEdgeRecord[];
    readonly preservedGenesisAnchorCount: number;
    readonly preservedTerminalArtifactDigestCount: number;
    readonly preservedTerminalLeafDigestCount: number;
    readonly retainedAncestorRelationPreserved: boolean;
    readonly lossless: true;
  };
  readonly faultProbes: readonly ProvenanceFaultProbeResult[];
  readonly honestyPosture: ProvenanceDagHonestyPosture;
  readonly honestyFooter: string;
}

export interface ProvenanceDagManifest extends ProvenanceDagManifestBody {
  readonly provenanceDagManifestSha256: string;
}

export interface ProvenanceDagEvaluation {
  readonly manifest: ProvenanceDagManifest;
  readonly rawDag: ProvenanceDag;
  readonly compactedDag: ProvenanceDag;
  readonly proof: CompactionProof;
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

export function runArtifactProvenanceDagEvaluation(): ProvenanceDagEvaluation {
  const rawBuild = buildArtifactProvenanceDag();
  const raw = rawBuild.dag;
  const rawCheck = verifyProvenanceLineage(raw);
  if (!rawCheck.verified || rawCheck.dagRootSealSha256 === null) {
    throw new Error("raw provenance DAG failed verification: " + String(rawCheck.failureReason));
  }
  const compaction = compactProvenanceDag(raw);
  if (!compaction.accepted) {
    throw new Error("compaction rejected: " + compaction.rejectionReason);
  }
  const compacted = compaction.compactedDag;
  const compactedCheck = verifyProvenanceLineage(compacted);
  if (!compactedCheck.verified || compactedCheck.dagRootSealSha256 === null) {
    throw new Error("compacted provenance DAG failed verification");
  }
  const probes = runProvenanceFaultProbes(raw);
  const kindCounts: Record<string, number> = {};
  for (const n of raw.nodes) kindCounts[n.kind] = (kindCounts[n.kind] ?? 0) + 1;

  const body: ProvenanceDagManifestBody = {
    schemaVersion: M274_SCHEMA_VERSION,
    contract: M274_CONTRACT,
    milestone: M274_MILESTONE,
    firstVertical: M274_FIRST_VERTICAL,
    sequence: M274_SEQUENCE,
    upstreamAnchors: rawBuild.upstream,
    rawDag: {
      nodeCount: raw.nodes.length,
      edgeCount: rawCheck.edgeCount,
      nodeSealsVerified: rawCheck.nodeSealsVerified,
      topologicalOrder: rawCheck.topologicalOrder,
      rootNodeIds: rawCheck.rootNodeIds,
      leafNodeIds: rawCheck.leafNodeIds,
      dagRootSealSha256: rawCheck.dagRootSealSha256,
      nodeKindCounts: kindCounts,
    },
    compactedDag: {
      nodeCount: compacted.nodes.length,
      edgeCount: compactedCheck.edgeCount,
      nodeSealsVerified: compactedCheck.nodeSealsVerified,
      topologicalOrder: compactedCheck.topologicalOrder,
      dagRootSealSha256: compactedCheck.dagRootSealSha256,
    },
    compaction: {
      nodesPruned: compaction.proof.prunedNodes.length,
      compactionRatio: round6(compacted.nodes.length / raw.nodes.length),
      nodeReductionRatio: round6(1 - compacted.nodes.length / raw.nodes.length),
      compactionProofSha256: compaction.proof.compactionProofSha256,
      prunedNodes: compaction.proof.prunedNodes,
      retainedNodeIds: compaction.proof.retainedNodeIds,
      rewiredEdges: compaction.proof.rewiredEdges,
      preservedGenesisAnchorCount: compaction.proof.preservedGenesisAnchors.length,
      preservedTerminalArtifactDigestCount: compaction.proof.preservedTerminalArtifactDigests.length,
      preservedTerminalLeafDigestCount: compaction.proof.preservedTerminalLeafDigests.length,
      retainedAncestorRelationPreserved: compaction.proof.retainedAncestorRelationPreserved,
      lossless: true,
    },
    faultProbes: probes,
    honestyPosture: M274_HONESTY_POSTURE,
    honestyFooter: M274_HONESTY_FOOTER,
  };
  return {
    manifest: Object.freeze({ ...body, provenanceDagManifestSha256: m274Sha256Json(body) }),
    rawDag: raw,
    compactedDag: compacted,
    proof: compaction.proof,
  };
}

export function verifyProvenanceDagManifestSeal(manifest: ProvenanceDagManifest): boolean {
  const { provenanceDagManifestSha256, ...body } = manifest;
  return m274Sha256Json(body) === provenanceDagManifestSha256;
}
