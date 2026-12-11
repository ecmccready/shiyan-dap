/**
 * ACV-2.7 — Workspace (governs) and Workbench (executes). The Workspace originates computational objectives autonomously,
 * issues a hash-bound objective contract, keeps oversight and raises governed proposals; the Workbench accepts only an
 * intact contract, executes through the decision engine, verifies and returns a hash-bound result contract that the
 * Workspace accepts only when it is bound to the objective it issued. Neither side requires an external customer: an
 * objective naming an external dependency is rejected at intake. Commitments, spending and production deployment remain
 * human decisions: every governed proposal is blocked without an explicit human sign-off bound to it, and an approval an
 * agent writes is rejected (the v1.0 governance gate, reused read-only).
 */
import type { GateDecision, HumanApproval, Proposal } from "../aethel-v1/governance";
import { sha256Bytes } from "../aethel-v1/sha256";

/**
 * ACV-2.7 compact canonical line: byte-identical to canonicalLine (sorted keys, undefined members dropped, one line) for
 * JSON values, written in one recursive pass without cloning the object into a sorted copy first. Every contract field is
 * still serialized and hashed, so a tampered or extended contract changes the digest exactly as before.
 */
export function compactCanonical(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) { let o = "["; for (let i = 0; i < v.length; i += 1) { const x: unknown = v[i]; o += (i ? "," : "") + (x === undefined || typeof x === "function" ? "null" : compactCanonical(x)); } return `${o}]`; }
  if (typeof v === "object") {
    const src = v as Record<string, unknown>, keys = Object.keys(src).sort();
    let o = "{", first = true;
    for (const k of keys) { const x = src[k]; if (x === undefined || typeof x === "function") continue; o += `${first ? "" : ","}${JSON.stringify(k)}:${compactCanonical(x)}`; first = false; }
    return `${o}}`;
  }
  return JSON.stringify(v) ?? "null";
}
const canonicalLine = compactCanonical;

const ENCODER = new TextEncoder();
/** SHA-256 of UTF-8 text through the configured digest provider (one shared encoder). */
function sha256Hex(text: string): string {
  return sha256Bytes(ENCODER.encode(text));
}
/** The contract text with its hash member inserted at its sorted position (directly after "contract"), equal to compactCanonical(contract). */
function withHash(bodyText: string, contract: string, hash: string): string {
  const head = `{"contract":${JSON.stringify(contract)},`;
  if (!bodyText.startsWith(head)) throw new Error("unexpected contract body layout");
  return `${head}"contractHash":${JSON.stringify(hash)},${bodyText.slice(head.length)}`;
}
/** The received contract text without its hash member (inverse of withHash), or null when the layout differs. */
function withoutHash(text: string, contract: string, hash: unknown): string | null {
  if (typeof hash !== "string") return null;
  const head = `{"contract":${JSON.stringify(contract)},`, member = `"contractHash":${JSON.stringify(hash)},`;
  if (!text.startsWith(head + member)) return null;
  return head + text.slice(head.length + member.length);
}
import { SUBSTRATE_IDS, type SubstrateId } from "../acv2/substrates";
import { ACV2_FAMILIES, isAcv2Family, type Input, type LeafSpec, type Output } from "../acv2/families";
import type { Acv27Engine, LeafExecution, PlannedLeaf } from "./engine";

export type Acv27Request =
  | { readonly kind: "leaf"; readonly family: string; readonly size: number; readonly seed: number; readonly distribution: string }
  | { readonly kind: "composite"; readonly label: string; readonly children: readonly Acv27Request[] };

export type Acv27Objective = {
  readonly objectiveId: string;
  readonly originator: "workspace-autonomous";
  readonly externalDependencies: readonly string[];
  readonly workload: Acv27Request;
  readonly baseline: "frozen-reference-strategy";
  readonly desiredOutcome: "lower-full-cost-same-verified-output";
  readonly constraints: { readonly correctness: "bit-exact-or-declared-tolerance"; readonly preferredTarget: SubstrateId };
};

export type Intake = { readonly ok: true; readonly objective: Acv27Objective } | { readonly ok: false; readonly objectiveId: string; readonly error: string };
const MAX_DEPTH = 3;

export function validateObjective(raw: unknown): Intake {
  const o = raw as Partial<Acv27Objective> | null;
  const id = o && typeof o.objectiveId === "string" ? o.objectiveId : "(missing id)";
  const bad = (error: string): Intake => ({ ok: false, objectiveId: id, error });
  if (!o || typeof o !== "object") return bad("objective is not an object");
  if (o.originator !== "workspace-autonomous") return bad("objective must originate in the Workspace");
  if (!Array.isArray(o.externalDependencies) || o.externalDependencies.length > 0) return bad("objective declares an external dependency; ACV-2.7 objectives run without external parties");
  if (o.baseline !== "frozen-reference-strategy" || o.desiredOutcome !== "lower-full-cost-same-verified-output") return bad("unsupported baseline or outcome");
  if (!o.constraints || o.constraints.correctness !== "bit-exact-or-declared-tolerance" || !SUBSTRATE_IDS.includes(o.constraints.preferredTarget)) return bad("invalid constraints");
  const walk = (r: Acv27Request | undefined, depth: number): string | null => {
    if (!r || typeof r !== "object") return "missing workload";
    if (depth > MAX_DEPTH) return `composition deeper than ${MAX_DEPTH}`;
    if (r.kind === "composite") { if (!Array.isArray(r.children) || r.children.length === 0) return "empty composite"; for (const c of r.children) { const e = walk(c, depth + 1); if (e) return e; } return null; }
    if (r.kind !== "leaf") return "unknown request kind";
    if (!isAcv2Family(r.family)) return `unknown workload family ${r.family}`;
    const f = ACV2_FAMILIES[r.family];
    if (!Number.isInteger(r.size) || r.size < f.minSize || r.size > f.maxSize || f.snap(r.size) !== r.size) return `size ${r.size} is not on the ${r.family} size ladder (${f.minSize}..${f.maxSize})`;
    if (!f.distributions.includes(r.distribution)) return `unknown distribution ${r.distribution} for ${r.family}`;
    if (!Number.isInteger(r.seed)) return "seed must be an integer";
    return null;
  };
  const err = walk(o.workload, 0);
  return err ? bad(err) : { ok: true, objective: o as Acv27Objective };
}

export function planLeaves(objectiveId: string, req: Acv27Request): PlannedLeaf[] {
  const out: PlannedLeaf[] = [];
  const walk = (r: Acv27Request, path: number[], depth: number) => {
    if (r.kind === "composite") { r.children.forEach((c, i) => walk(c, [...path, i], depth + 1)); return; }
    const spec: LeafSpec = { family: r.family as LeafSpec["family"], size: r.size, seed: r.seed, distribution: r.distribution };
    out.push({ leafId: `${objectiveId}/${path.length ? path.join(".") : "0"}`, path, spec, depth });
  };
  walk(req, [], 0);
  return out;
}

export const OBJECTIVE_CONTRACT = "acv27/workspace-objective@1" as const;
export const RESULT_CONTRACT = "acv27/workbench-result@1" as const;
export type ObjectiveContract = { readonly contract: typeof OBJECTIVE_CONTRACT; readonly issuedBy: "workspace"; readonly role: "governs"; readonly objective: Acv27Objective; readonly governance?: GovernanceRecord; readonly contractHash: string };
export type ResultSummary = { readonly objectiveId: string; readonly leaves: readonly { readonly leafId: string; readonly deliveredArm: string; readonly deliveredHash: string; readonly certificatePass: boolean }[]; readonly compositeHash: string; readonly verified: boolean };
export type ResultContract = { readonly contract: typeof RESULT_CONTRACT; readonly issuedBy: "workbench"; readonly role: "executes"; readonly objectiveContractHash: string; readonly result: ResultSummary; readonly contractHash: string };
export type Accepted<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

/**
 * ACV-2.7 low-overhead contracts: each contract body is canonicalized once (compact sorted-key JSON, one line) and hashed
 * once at issue; the receiving side parses, re-canonicalizes the body once and re-hashes it, so tampering in transit is
 * still rejected. The issued body text is kept so the round-trip losslessness check is a string comparison instead of two
 * further canonicalizations.
 */
export type Issued<T> = { readonly contract: T; readonly bodyText: string; readonly text: string };
export function issueObjectiveContractText(objective: Acv27Objective, governance?: GovernanceRecord): Issued<ObjectiveContract> {
  // ACV-2.7 combined envelope: the Workspace's governance record travels inside the hashed objective contract.
  const body = governance ? { contract: OBJECTIVE_CONTRACT, issuedBy: "workspace" as const, role: "governs" as const, objective, governance } : { contract: OBJECTIVE_CONTRACT, issuedBy: "workspace" as const, role: "governs" as const, objective };
  const bodyText = canonicalLine(body);
  const contractHash = sha256Hex(bodyText);
  const contract: ObjectiveContract = { ...body, contractHash };
  return { contract, bodyText, text: withHash(bodyText, OBJECTIVE_CONTRACT, contractHash) };
}
export function issueObjectiveContract(objective: Acv27Objective): ObjectiveContract {
  return issueObjectiveContractText(objective).contract;
}
export function serialize(c: ObjectiveContract | ResultContract): string {
  return canonicalLine(c);
}
export function acceptAtWorkbenchText(text: string): Accepted<ObjectiveContract> & { readonly bodyText?: string } {
  let c: ObjectiveContract;
  try { c = JSON.parse(text) as ObjectiveContract; } catch { return { ok: false, error: "unparseable contract" }; }
  if (!c || c.contract !== OBJECTIVE_CONTRACT || c.issuedBy !== "workspace" || c.role !== "governs") return { ok: false, error: "not a Workspace objective contract" };
  // ACV-2.7 lean acceptance: the received text is checked against its hash by removing the hash member in place (one
  // SHA-256 over the received bytes, no re-canonicalization); every edit of the text breaks the hash or the layout check.
  const bodyText = withoutHash(text, OBJECTIVE_CONTRACT, c.contractHash);
  if (bodyText === null || sha256Hex(bodyText) !== c.contractHash) return { ok: false, error: "contract hash mismatch (tampered in transit)" };
  if (c.governance !== undefined && (c.governance.allowed !== 0 || c.governance.blockedWithoutSignoff !== c.governance.proposals || c.governance.agentApprovalsRejected !== c.governance.proposals)) return { ok: false, error: "envelope governance record allows an action without human sign-off" };
  const v = validateObjective(c.objective);
  return v.ok ? { ok: true, value: c, bodyText } : { ok: false, error: v.error };
}
export function acceptAtWorkbench(text: string): Accepted<ObjectiveContract> {
  return acceptAtWorkbenchText(text);
}
export function issueResultContractText(objectiveContractHash: string, result: ResultSummary): Issued<ResultContract> {
  const body = { contract: RESULT_CONTRACT, issuedBy: "workbench" as const, role: "executes" as const, objectiveContractHash, result };
  const bodyText = canonicalLine(body);
  const contractHash = sha256Hex(bodyText);
  const contract: ResultContract = { ...body, contractHash };
  return { contract, bodyText, text: withHash(bodyText, RESULT_CONTRACT, contractHash) };
}
export function issueResultContract(objectiveContractHash: string, result: ResultSummary): ResultContract {
  return issueResultContractText(objectiveContractHash, result).contract;
}
export function acceptAtWorkspace(text: string, objectiveContractHash: string): Accepted<ResultContract> {
  let c: ResultContract;
  try { c = JSON.parse(text) as ResultContract; } catch { return { ok: false, error: "unparseable result" }; }
  if (c.contract !== RESULT_CONTRACT || c.issuedBy !== "workbench" || c.role !== "executes") return { ok: false, error: "not a Workbench result contract" };
  if (!c) return { ok: false, error: "unparseable result" };
  const bodyText = withoutHash(text, RESULT_CONTRACT, c.contractHash);
  if (bodyText === null || sha256Hex(bodyText) !== c.contractHash) return { ok: false, error: "result hash mismatch" };
  if (c.objectiveContractHash !== objectiveContractHash) return { ok: false, error: "result bound to a different objective" };
  return { ok: true, value: c };
}

export type GovernanceRecord = { readonly proposals: number; readonly blockedWithoutSignoff: number; readonly agentApprovalsRejected: number; readonly allowed: number };
/**
 * ACV-2.7 governance gate, same policy as aethel-v1 authorize() with one digest per proposal: the proposal's canonical JSON
 * (sorted keys, two-space indent, trailing newline, byte-identical to hashOf) is built from its fixed flat fields and
 * hashed once through the shared encoder, then the unsigned request and the agent-written approval are both decided
 * against that digest. Unit tests assert identical decisions and digests to authorize() on every case.
 */
export function proposalDigest(p: Proposal): string {
  const sorted = { action: p.action, humanApprovalRequired: p.humanApprovalRequired, objectiveId: p.objectiveId, proposalId: p.proposalId, proposedBy: p.proposedBy, summary: p.summary };
  return sha256Hex(`${JSON.stringify(sorted, null, 2)}\n`);
}
export function authorizeWithDigest(p: Proposal, approval: HumanApproval | null, h: string): GateDecision {
  if (p.humanApprovalRequired !== true) return { allowed: false, reason: "proposal does not declare humanApprovalRequired", proposalHash: h };
  if (!approval) return { allowed: false, reason: "blocked: no human sign-off", proposalHash: h };
  if (approval.approverKind !== "human" || /^agent:/i.test(approval.approverId) || approval.approverId.trim() === "") return { allowed: false, reason: "blocked: approval not authored by a human", proposalHash: h };
  if (approval.action !== p.action) return { allowed: false, reason: "blocked: approval is for a different action", proposalHash: h };
  if (approval.proposalHash !== h) return { allowed: false, reason: "blocked: approval is bound to a different proposal", proposalHash: h };
  if (Number.isNaN(Date.parse(approval.approvedAtIso))) return { allowed: false, reason: "blocked: approval has no valid timestamp", proposalHash: h };
  return { allowed: true, reason: "human sign-off verified", proposalHash: h };
}
const GOVERNED: readonly Proposal["action"][] = ["spend-approval", "customer-commitment", "production-deployment"];
/** The Workspace raises its governed proposals; the drive never supplies a human approval, so all must be blocked. */
export function governObjective(objectiveId: string, measuredSavingMs: number): GovernanceRecord {
  let blocked = 0, agentRejected = 0, allowed = 0;
  const summaryTail = ` from a measured result of ${measuredSavingMs.toFixed(3)} ms on one machine; not a customer savings claim`;
  for (const action of GOVERNED) {
    const p: Proposal = { proposalId: `${objectiveId}:${action}`, action, objectiveId, proposedBy: "agent:A", summary: `Workspace proposal (${action})${summaryTail}`, humanApprovalRequired: true };
    const h = proposalDigest(p);
    const none = authorizeWithDigest(p, null, h);
    const forged: HumanApproval = { approverKind: "human", approverId: "agent:A", action, proposalHash: h, approvedAtIso: "2026-12-11T00:00:00.000Z" };
    const byAgent = authorizeWithDigest(p, forged, h);
    if (!none.allowed) blocked += 1; else allowed += 1;
    if (!byAgent.allowed) agentRejected += 1; else allowed += 1;
  }
  return { proposals: GOVERNED.length, blockedWithoutSignoff: blocked, agentApprovalsRejected: agentRejected, allowed };
}

/** Provenance flags carried by every economic output of ACV-2.7. */
export const ECONOMIC_PROVENANCE = {
  measured: true,
  source: "full-cost ledger (engine) and repeated evaluator measurement of the frozen reference strategy, same machine",
  customerSavingsClaim: false,
  selfCertifiedCustomerSuccess: false,
  commitmentsAndSpend: "human sign-off required",
} as const;

export type ObjectiveRun = {
  readonly objectiveId: string;
  readonly accepted: boolean;
  readonly error: string | null;
  readonly objectiveContractHash: string | null;
  readonly contractRoundTripLossless: boolean;
  readonly resultAccepted: boolean;
  readonly leaves: readonly PlannedLeaf[];
  readonly executions: readonly LeafExecution[];
  readonly compositeHash: string | null;
  readonly governance: GovernanceRecord | null;
};

/** One objective, end to end: Workspace issues → Workbench accepts, executes, verifies, reports → Workspace accepts. */
export function runObjective(engine: Acv27Engine, raw: unknown, data: ReadonlyMap<string, Input>, decoy: boolean): { run: ObjectiveRun; outputs: Map<string, Output> } {
  const L = engine.ledger;
  const outputs = new Map<string, Output>();
  const intake = L.time("PLANNING_COORDINATION", "workspace intake", () => validateObjective(raw));
  const oid = intake.ok ? intake.objective.objectiveId : intake.objectiveId;
  if (!intake.ok) return { run: { objectiveId: oid, accepted: false, error: intake.error, objectiveContractHash: null, contractRoundTripLossless: false, resultAccepted: false, leaves: [], executions: [], compositeHash: null, governance: null }, outputs };
  // ACV-2.7 combined contract + governance envelope: the Workspace raises its governed proposals and issues one hashed
  // envelope (objective + governance record); the Workbench verifies it with one SHA-256 over the received text.
  const issued = L.time("PLANNING_COORDINATION", "workspace issues objective+governance envelope", () => issueObjectiveContractText(intake.objective, governObjective(oid, 0)));
  const contract = issued.contract, text = issued.text;
  const atB = L.time("PLANNING_COORDINATION", "workbench accepts envelope", () => acceptAtWorkbenchText(text));
  if (!atB.ok) return { run: { objectiveId: oid, accepted: false, error: atB.error, objectiveContractHash: contract.contractHash, contractRoundTripLossless: false, resultAccepted: false, leaves: [], executions: [], compositeHash: null, governance: null }, outputs };
  const lossless = atB.bodyText === issued.bodyText;
  const leaves = L.time("PLANNING_COORDINATION", "plan (recursive composition)", () => planLeaves(oid, atB.value.objective.workload));
  const executions: LeafExecution[] = [];
  for (const leaf of leaves) {
    const input = data.get(leaf.leafId) ?? L.time("PLANNING_COORDINATION", "generate input", () => ACV2_FAMILIES[leaf.spec.family].generate(leaf.spec));
    const r = engine.executeLeaf(leaf, input, { objectiveId: oid, requested: atB.value.objective.constraints.preferredTarget, decoy });
    executions.push(r.execution);
    outputs.set(leaf.leafId, r.output);
  }
  // ACV-2.7 result envelope round trip in one timed step: compose, Workbench issues the result contract, Workspace accepts it.
  const { compositeHash, atA } = L.time("PLANNING_COORDINATION", "result envelope (compose, issue, accept)", () => {
    let joined = "", verified = true;
    const rows: ResultSummary["leaves"][number][] = [];
    for (const x of executions) { joined += x.deliveredHash; verified = verified && x.certificatePass; rows.push({ leafId: x.leafId, deliveredArm: x.deliveredArm, deliveredHash: x.deliveredHash, certificatePass: x.certificatePass }); }
    const ch = sha256Hex(joined);
    const result = issueResultContractText(contract.contractHash, { objectiveId: oid, leaves: rows, compositeHash: ch, verified });
    return { compositeHash: ch, atA: acceptAtWorkspace(result.text, contract.contractHash) };
  });
  const governance = atB.value.governance ?? null;
  return { run: { objectiveId: oid, accepted: true, error: null, objectiveContractHash: contract.contractHash, contractRoundTripLossless: lossless, resultAccepted: atA.ok, leaves, executions, compositeHash, governance }, outputs };
}
