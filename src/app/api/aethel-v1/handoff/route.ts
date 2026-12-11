/**
 * Aethel Node v1.0 — Workbench B hand-off endpoint. Workspace A (the /workbench/workspace section) POSTs a serialized
 * objective contract; Workbench B verifies its hash, runs the four agents on the CPU substrate, and returns a result
 * contract that Workspace A verifies in turn. Memory is per server process and ephemeral (a sandbox, not the acceptance
 * evidence). Every governed action comes back PENDING_HUMAN_APPROVAL: this endpoint never commits, spends or deploys.
 * GET describes the contract and the six compute substrates with their boundary statements.
 */
import { NextResponse } from "next/server";
import { runObjective } from "@/lib/aethel-v1/agents";
import { makeRegistry, SUBSTRATE_IDS, SUBSTRATES } from "@/lib/aethel-v1/compute-abstraction";
import { AethelDecisionEngine } from "@/lib/aethel-v1/decision-engine";
import { acceptAtWorkbenchB, OBJECTIVE_CONTRACT, RESULT_CONTRACT, serializeContract } from "@/lib/aethel-v1/handoff";
import { CostLedger } from "@/lib/aethel-v1/ledger";
import { VerifiedMemory } from "@/lib/aethel-v1/memory";
import { CostPredictor } from "@/lib/aethel-v1/prediction";
import { ENGINE_CONFIG_BASE } from "@/lib/aethel-v1/acv1-protocol";
import { leavesOf } from "@/lib/aethel-v1/fixtures";
import { NON_CERTIFICATION_NOTICE } from "@/lib/aethel-v1/pathway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_LEAVES = 16;

let engine: AethelDecisionEngine | null = null;
function sandboxEngine(): AethelDecisionEngine {
  if (!engine) engine = new AethelDecisionEngine(new VerifiedMemory(), new CostLedger(), makeRegistry(() => performance.now()), new CostPredictor(), { ...ENGINE_CONFIG_BASE, environment: "api-sandbox" });
  return engine;
}

export function GET() {
  return NextResponse.json({
    objectiveContract: OBJECTIVE_CONTRACT,
    resultContract: RESULT_CONTRACT,
    substrates: SUBSTRATE_IDS.map((id) => ({ id, name: SUBSTRATES[id].name, status: SUBSTRATES[id].status, boundary: SUBSTRATES[id].boundary })),
    governance: "Customer commitments, spending and production deployment stay with a human; every proposal returns PENDING_HUMAN_APPROVAL.",
    notice: NON_CERTIFICATION_NOTICE,
  });
}

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ ok: false, error: "contract too large" }, { status: 413 });
  let contractText: string;
  try {
    const body: unknown = JSON.parse(text);
    if (!body || typeof body !== "object" || typeof (body as { contract?: unknown }).contract !== "string") return NextResponse.json({ ok: false, error: "expected { contract: string }" }, { status: 400 });
    contractText = (body as { contract: string }).contract;
  } catch {
    return NextResponse.json({ ok: false, error: "body is not valid JSON" }, { status: 400 });
  }
  const accepted = acceptAtWorkbenchB(contractText);
  if (!accepted.ok) return NextResponse.json({ ok: false, error: accepted.error }, { status: 422 });
  const workload = accepted.value.objective.workload;
  if (workload && typeof workload === "object" && leavesOf("api", workload).length > MAX_LEAVES) return NextResponse.json({ ok: false, error: `at most ${MAX_LEAVES} leaves per hand-off` }, { status: 422 });
  const e = sandboxEngine();
  const run = runObjective(e, accepted.value.objective);
  if (run.accepted && run.contractHash !== accepted.value.contractHash) return NextResponse.json({ ok: false, error: "re-issued contract hash differs" }, { status: 500 });
  return NextResponse.json({
    ok: run.accepted,
    error: run.error,
    resultContract: run.resultContract ? serializeContract(run.resultContract) : null,
    trace: run.trace,
    executions: run.executions.map((x) => ({ leafId: x.leafId, mode: x.decision.mode, deliveredArm: x.deliveredArm, substrate: x.substrateExecuted, verified: x.verified, fallback: x.fallback })),
    refusals: run.refusals.map((r) => ({ substrate: r.substrate, code: r.code, timingMs: r.timingMs, message: r.message })),
    experiments: run.experiments.map((x) => ({ substrate: x.substrate, status: x.status, executed: x.executed, evidenceClass: x.evidenceClass, leafId: x.leafId, bitExactVsCpu: x.simulationBitExactVsCpu, boundary: x.boundary })),
    proposals: run.proposals.map((p) => ({ proposalId: p.proposal.proposalId, action: p.proposal.action, allowed: p.gate.allowed, status: "PENDING_HUMAN_APPROVAL" })),
    ledgerMs: e.ledger.byCategory(run.objectiveId),
    sandbox: "per-process ephemeral memory; not acceptance evidence",
  }, { status: run.accepted ? 200 : 422 });
}
