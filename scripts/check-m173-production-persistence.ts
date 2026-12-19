/**
 * Standalone verification CLI for M173 production persistence, accounting, and operator protocol
 * integration (aethel.execution-store/1, Option A: zero UI, zero DB migration, zero new API route).
 *
 * Runs gates P1-P7. Zero silent downgrades: a gate that is not PASS forces certified = false and exit 1.
 *
 * Usage:
 *   npx tsx scripts/check-m173-production-persistence.ts
 *   npx tsx scripts/check-m173-production-persistence.ts --json
 *
 * Internal child modes (spawned by P1 as isolated OS processes):
 *   --child-round1 <dir>   writes Round 1 receipts + Workspace A policy, prints summary JSON
 *   --child-round2 <dir>   cold-restarts from <dir> only, runs Round 2 warm self() selections
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  CPU_FAMILY_IDS,
  HARDWARE_BOUNDARY,
  VIRTUAL_FAMILY_IDS,
  VIRTUAL_REGIMES,
  deepFreeze,
  hashOf,
  type CpuFamilyId,
  type DeclaredWorkload,
  type ExecutionObjective,
  type VirtualFamilyId,
  type VirtualRegime,
} from "../src/lib/execution-protocol/contract";
import type { ExecutionReceipt } from "../src/lib/execution-protocol/receipt";
import {
  buildCpuLiveLedger,
  buildVirtualResearchLedger,
  verifyLedgerSeal,
  LedgerSeparationError,
  type CpuLiveLedgerCertification,
  type VirtualResearchLedgerCertification,
} from "../src/lib/execution-protocol-store/accounting";
import {
  ExecutionStoreError,
  FileSystemExecutionRepository,
  InMemoryExecutionRepository,
} from "../src/lib/execution-protocol-store/repository";
import { DEFAULT_RESOURCE_BUDGET, enforceResourceBudget } from "../src/lib/execution-protocol-store/limits";
import { OperatorExecutionBridge, type OperatorExecutionResult } from "../src/lib/customer-execution-operator/execution-protocol-bridge";

type GateStatus = "PASS" | "FAIL" | "SKIPPED";
interface GateVerdict {
  readonly gateId: "P1" | "P2" | "P3" | "P4" | "P5" | "P6" | "P7";
  readonly label: string;
  readonly status: GateStatus;
  readonly detail: string;
}

const COST: ExecutionObjective = "verified_outcomes_per_total_compute_cost";
const REPO_ROOT = resolve(__dirname, "..");

function cpuWorkload(family: CpuFamilyId, suffix: string): DeclaredWorkload {
  const size = family === "int-sort" ? 4000 : family === "int-matmul" || family === "int-gram" ? 64 : 192;
  return {
    workloadId: "cpu-" + family + "-" + suffix,
    familyId: family,
    providerClass: "CPU_LIVE",
    objective: COST,
    problemSize: size,
    determinismSeed: 1720 + CPU_FAMILY_IDS.indexOf(family),
    ...(family === "int-sort" ? { distribution: "uniform" as const } : {}),
  };
}

function virtualWorkload(family: VirtualFamilyId, regime: VirtualRegime): DeclaredWorkload {
  return {
    workloadId: "virtual-" + family + "-" + regime + "-cost",
    familyId: family,
    providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY",
    objective: COST,
    problemSize: 256,
    determinismSeed: 9101,
    regime,
  };
}

interface Round1Row {
  readonly familyId: string;
  readonly baselineStrategyId: string;
  readonly baselineMetric: number;
}
interface Round1Summary {
  readonly policySha256: string;
  readonly policySequence: number | null;
  readonly cpuReceipts: number;
  readonly rows: readonly Round1Row[];
  readonly pid: number;
}
interface Round2Row {
  readonly familyId: string;
  readonly strategyId: string;
  readonly selectionSource: string;
  readonly metric: number;
  readonly verified: boolean;
  readonly stageTraceCanonical: boolean;
}
interface Round2Summary {
  readonly loadedPolicySha256: string;
  readonly policyAfterRound2Sha256: string;
  readonly rows: readonly Round2Row[];
  readonly cpuReceipts: number;
  readonly pid: number;
}

async function childRound1(dir: string): Promise<void> {
  const repo = new FileSystemExecutionRepository(dir);
  const bridge = OperatorExecutionBridge.create(repo);
  const rows: Round1Row[] = [];
  for (const f of CPU_FAMILY_IDS) {
    const r = await bridge.exploreAndCommit({ declared: cpuWorkload(f, "cost"), round: 1 }, "CPU_LIVE");
    if (!r.ok || !r.baseline || !r.baseline.ok) throw new Error("round 1 exploration failed for " + f);
    rows.push({ familyId: f, baselineStrategyId: r.baseline.receipt.selectedStrategyId, baselineMetric: r.baseline.receipt.verifiedUsefulOutcomesPerTotalComputeCost });
  }
  const snap = await bridge.getOperationalSnapshot();
  const out: Round1Summary = { policySha256: snap.policySha256, policySequence: snap.policySequence, cpuReceipts: snap.cpuLiveCert.totalReceipts, rows, pid: process.pid };
  process.stdout.write(JSON.stringify(out) + "\n");
}

async function childRound2(dir: string): Promise<void> {
  const repo = new FileSystemExecutionRepository(dir);
  const bridge = await OperatorExecutionBridge.coldRestartFromRepository(repo);
  const loadedPolicySha256 = bridge.policySha256();
  const rows: Round2Row[] = [];
  for (const f of CPU_FAMILY_IDS) {
    const r = await bridge.executeCustomerWorkload({ declared: cpuWorkload(f, "cost"), round: 2, mode: "POLICY" });
    if (!r.ok) throw new Error("round 2 failed for " + f + ": " + r.code);
    rows.push({
      familyId: f,
      strategyId: r.receipt.selectedStrategyId,
      selectionSource: r.receipt.selectionSource,
      metric: r.receipt.verifiedUsefulOutcomesPerTotalComputeCost,
      verified: r.receipt.verified,
      stageTraceCanonical: r.stageTraceCanonical,
    });
  }
  const snap = await bridge.getOperationalSnapshot();
  const out: Round2Summary = { loadedPolicySha256, policyAfterRound2Sha256: snap.policySha256, rows, cpuReceipts: snap.cpuLiveCert.totalReceipts, pid: process.pid };
  process.stdout.write(JSON.stringify(out) + "\n");
}

function spawnChild<T>(mode: string, dir: string): T {
  const out = execFileSync(process.execPath, [...process.execArgv, resolve(__dirname, "check-m173-production-persistence.ts"), mode, dir], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(out.trim()) as T;
}

function runJsonScript(script: string): { json: Record<string, unknown>; exitCode: number } {
  try {
    const out = execFileSync(process.execPath, [...process.execArgv, script, "--json"], { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    return { json: JSON.parse(out) as Record<string, unknown>, exitCode: 0 };
  } catch (err) {
    const e = err as { status?: number; stdout?: string };
    if (typeof e.stdout === "string" && e.stdout.trim().startsWith("{")) return { json: JSON.parse(e.stdout) as Record<string, unknown>, exitCode: e.status ?? 1 };
    throw err;
  }
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

interface P1Proof {
  readonly parentPid: number;
  readonly round1ChildPid: number;
  readonly round2ChildPid: number;
  readonly distinctProcesses: boolean;
  readonly round1PolicySha256: string;
  readonly childLoadedPolicySha256: string;
  readonly policyBitExact: boolean;
  readonly round1CpuReceipts: number;
  readonly round2CpuReceipts: number;
  readonly rows: readonly { familyId: string; round1StrategyId: string; round1Metric: number; round2StrategyId: string; round2SelectionSource: string; round2Metric: number; improved: boolean }[];
  readonly allImproved: boolean;
}

async function gateP1(dirs: string[]): Promise<{ verdict: GateVerdict; proof: P1Proof }> {
  const dir = mkdtempSync(join(tmpdir(), "m173-p1-"));
  dirs.push(dir);
  const r1 = spawnChild<Round1Summary>("--child-round1", dir);
  const r2 = spawnChild<Round2Summary>("--child-round2", dir);
  const rows = r1.rows.map((a) => {
    const b = r2.rows.find((x) => x.familyId === a.familyId);
    const m2 = b ? b.metric : 0;
    return {
      familyId: a.familyId,
      round1StrategyId: a.baselineStrategyId,
      round1Metric: a.baselineMetric,
      round2StrategyId: b ? b.strategyId : "",
      round2SelectionSource: b ? b.selectionSource : "",
      round2Metric: m2,
      improved: !!b && b.verified && b.stageTraceCanonical && m2 > a.baselineMetric,
    };
  });
  const distinct = r1.pid !== r2.pid && r1.pid !== process.pid && r2.pid !== process.pid;
  const bitExact = r1.policySha256 === r2.loadedPolicySha256;
  const allImproved = rows.length === 5 && rows.every((r) => r.improved);
  const proof: P1Proof = {
    parentPid: process.pid,
    round1ChildPid: r1.pid,
    round2ChildPid: r2.pid,
    distinctProcesses: distinct,
    round1PolicySha256: r1.policySha256,
    childLoadedPolicySha256: r2.loadedPolicySha256,
    policyBitExact: bitExact,
    round1CpuReceipts: r1.cpuReceipts,
    round2CpuReceipts: r2.cpuReceipts,
    rows,
    allImproved,
  };
  const ok = distinct && bitExact && allImproved && r2.cpuReceipts === r1.cpuReceipts + 5;
  return {
    proof,
    verdict: {
      gateId: "P1",
      label: "Durable filesystem persistence across a real isolated child-process restart",
      status: ok ? "PASS" : "FAIL",
      detail:
        "child pids " + String(r1.pid) + " (round 1) and " + String(r2.pid) + " (round 2) distinct=" + String(distinct) +
        "; policySha256 " + r1.policySha256.slice(0, 8) + " reloaded bit-exact=" + String(bitExact) +
        "; round2 improved verifiedUsefulOutcomesPerTotalComputeCost on " + String(rows.filter((r) => r.improved).length) + "/5 CPU families; cpu receipts " +
        String(r1.cpuReceipts) + " -> " + String(r2.cpuReceipts),
    },
  };
}

interface TamperProof {
  readonly scenario: string;
  readonly rejected: boolean;
  readonly code: string;
}

async function gateP2(dirs: string[]): Promise<{ verdict: GateVerdict; proofs: TamperProof[] }> {
  const proofs: TamperProof[] = [];
  const fresh = async (): Promise<{ dir: string; receipt: ExecutionReceipt }> => {
    const dir = mkdtempSync(join(tmpdir(), "m173-p2-"));
    dirs.push(dir);
    const bridge = OperatorExecutionBridge.create(new FileSystemExecutionRepository(dir));
    const r = await bridge.executeCustomerWorkload({ declared: cpuWorkload("int-matmul", "tamper"), round: 1, mode: "COLD_BASELINE" });
    if (!r.ok) throw new Error("setup failed");
    await bridge.executeVirtualResearchWorkload({ declared: virtualWorkload("scp4d_fsd", "sparse"), round: 1, mode: "COLD_BASELINE" });
    return { dir, receipt: r.receipt };
  };
  const attempt = async (scenario: string, dir: string, fn: (repo: FileSystemExecutionRepository) => Promise<unknown>): Promise<void> => {
    try {
      const repo = new FileSystemExecutionRepository(dir);
      await fn(repo);
      // Cold restart must also refuse.
      await OperatorExecutionBridge.coldRestartFromRepository(new FileSystemExecutionRepository(dir));
      proofs.push({ scenario, rejected: false, code: "NOT_REJECTED" });
    } catch (err) {
      const code = err instanceof ExecutionStoreError ? err.code : "ERROR";
      proofs.push({ scenario, rejected: err instanceof ExecutionStoreError, code });
    }
  };

  // 1. Mutate a persisted CPU receipt line on disk.
  {
    const { dir } = await fresh();
    const p = join(dir, "cpu-live-receipts.jsonl");
    const text = readFileSync(p, "utf8");
    const mutated = text.replace(/"totalComputeCost":(\d+)/, (_m, n: string) => '"totalComputeCost":' + String(Number(n) + 1));
    writeFileSync(p, mutated === text ? text.replace("verified", "verifieD") : mutated, "utf8");
    await attempt("cpu_live_receipt_line_mutated_on_disk", dir, (repo) => repo.listReceipts({ providerClass: "CPU_LIVE" }));
  }
  // 2. Mutate a persisted virtual research receipt line on disk.
  {
    const { dir } = await fresh();
    const p = join(dir, "virtual-research-receipts.jsonl");
    const text = readFileSync(p, "utf8");
    writeFileSync(p, text.replace(/"outputSha256":"([0-9a-f])/, (_m, c: string) => '"outputSha256":"' + (c === "0" ? "1" : "0")), "utf8");
    await attempt("virtual_research_receipt_line_mutated_on_disk", dir, (repo) => repo.listReceipts({ providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" }));
  }
  // 3. Mutate the persisted policy snapshot JSON on disk.
  {
    const { dir } = await fresh();
    const p = join(dir, "policy-snapshots", "policy-00000001.json");
    const text = readFileSync(p, "utf8");
    const mutated = text.replace(/\\"generation\\": (\d+)/, (_m, n: string) => '\\"generation\\": ' + String(Number(n) + 7));
    writeFileSync(p, mutated === text ? text.replace("policySha256", "policySha257") : mutated, "utf8");
    await attempt("policy_snapshot_mutated_on_disk", dir, (repo) => repo.loadLatestPolicySnapshot());
  }
  // 4. Move a CPU receipt line into the virtual research log (cross-partition tamper).
  {
    const { dir } = await fresh();
    const cpu = readFileSync(join(dir, "cpu-live-receipts.jsonl"), "utf8");
    const vp = join(dir, "virtual-research-receipts.jsonl");
    writeFileSync(vp, readFileSync(vp, "utf8") + cpu, "utf8");
    await attempt("cpu_receipt_line_moved_into_virtual_log", dir, (repo) => repo.listReceipts({ providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" }));
  }
  // 5. Untampered control still loads.
  {
    const { dir } = await fresh();
    const repo = new FileSystemExecutionRepository(dir);
    const list = await repo.listReceipts();
    const pol = await repo.loadLatestPolicySnapshot();
    const controlOk = list.length === 2 && pol !== null;
    proofs.push({ scenario: "untampered_control_loads", rejected: controlOk, code: controlOk ? "LOADED_OK" : "CONTROL_FAILED" });
  }
  const ok = proofs.length === 5 && proofs.every((p) => p.rejected);
  return {
    proofs,
    verdict: {
      gateId: "P2",
      label: "Tamper detection and rejection on disk",
      status: ok ? "PASS" : "FAIL",
      detail: proofs.map((p) => p.scenario + " -> " + p.code).join("; "),
    },
  };
}

interface SeparationProof {
  readonly scenario: string;
  readonly expected: string;
  readonly observed: string;
  readonly ok: boolean;
}

async function gateP3(dirs: string[]): Promise<{ verdict: GateVerdict; proofs: SeparationProof[]; cpu: CpuLiveLedgerCertification; virt: VirtualResearchLedgerCertification }> {
  const dir = mkdtempSync(join(tmpdir(), "m173-p3-"));
  dirs.push(dir);
  const repo = new FileSystemExecutionRepository(dir);
  const bridge = OperatorExecutionBridge.create(repo);
  const proofs: SeparationProof[] = [];
  let cpuReceipt: ExecutionReceipt | null = null;
  let virtReceipt: ExecutionReceipt | null = null;
  for (const f of CPU_FAMILY_IDS) {
    const r = await bridge.executeCustomerWorkload({ declared: cpuWorkload(f, "sep"), round: 1 });
    if (r.ok && !cpuReceipt) cpuReceipt = r.receipt;
  }
  for (const regime of VIRTUAL_REGIMES) {
    for (const f of VIRTUAL_FAMILY_IDS) {
      const r = await bridge.executeVirtualResearchWorkload({ declared: virtualWorkload(f, regime), round: 1 });
      if (r.ok && !virtReceipt) virtReceipt = r.receipt;
    }
  }
  if (!cpuReceipt || !virtReceipt) throw new Error("separation setup failed");

  const custVirtual = await bridge.executeCustomerWorkload({ declared: virtualWorkload("tetrix_cavity_hubbed", "relational"), round: 1 });
  proofs.push({ scenario: "virtual_workload_through_executeCustomerWorkload", expected: "REJECTED_PROVIDER_CLASS_NOT_CPU_LIVE", observed: custVirtual.ok ? "ACCEPTED" : custVirtual.code, ok: !custVirtual.ok && custVirtual.code === "REJECTED_PROVIDER_CLASS_NOT_CPU_LIVE" });
  const virtCpu = await bridge.executeVirtualResearchWorkload({ declared: cpuWorkload("int-sort", "sep"), round: 1 });
  proofs.push({ scenario: "cpu_workload_through_executeVirtualResearchWorkload", expected: "REJECTED_PROVIDER_CLASS_NOT_VIRTUAL_RESEARCH", observed: virtCpu.ok ? "ACCEPTED" : virtCpu.code, ok: !virtCpu.ok && virtCpu.code === "REJECTED_PROVIDER_CLASS_NOT_VIRTUAL_RESEARCH" });
  const claimed = await bridge.executeVirtualResearchWorkload({ declared: { ...virtualWorkload("scp4d_ede", "dense"), claimedAsLiveCustomerExecution: true }, round: 1 });
  proofs.push({ scenario: "virtual_research_claimed_as_live_customer_execution", expected: "REJECTED_VIRTUAL_RESEARCH_CLAIMED_AS_LIVE_CUSTOMER_EXECUTION", observed: claimed.ok ? "ACCEPTED" : claimed.code, ok: !claimed.ok });
  const routed = await bridge.executeCustomerWorkload({ declared: cpuWorkload("int-gram", "routed"), round: 1, requestedProviderClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" });
  proofs.push({ scenario: "cpu_live_routed_to_virtual_research_provider", expected: "REJECTED_CROSS_SUBSTRATE_ROUTING", observed: routed.ok ? "ACCEPTED" : routed.code, ok: !routed.ok && routed.code === "REJECTED_CROSS_SUBSTRATE_ROUTING" });

  const a1 = await repo.appendReceipt(virtReceipt, { expectedPartition: "CPU_LIVE" });
  proofs.push({ scenario: "append_virtual_receipt_to_cpu_ledger", expected: "REJECTED_LEDGER_PARTITION_MISMATCH", observed: a1.ok ? "ACCEPTED" : a1.code, ok: !a1.ok && a1.code === "REJECTED_LEDGER_PARTITION_MISMATCH" });
  const a2 = await repo.appendReceipt(cpuReceipt, { expectedPartition: "VIRTUAL_RESEARCH_SIMULATION_ONLY" });
  proofs.push({ scenario: "append_cpu_receipt_to_virtual_ledger", expected: "REJECTED_LEDGER_PARTITION_MISMATCH", observed: a2.ok ? "ACCEPTED" : a2.code, ok: !a2.ok && a2.code === "REJECTED_LEDGER_PARTITION_MISMATCH" });
  const dup = await repo.appendReceipt(cpuReceipt);
  proofs.push({ scenario: "identical_duplicate_receipt_idempotent", expected: "IDEMPOTENT_DUPLICATE", observed: dup.ok ? dup.status : dup.code, ok: dup.ok && dup.status === "IDEMPOTENT_DUPLICATE" });
  const conflict = await repo.appendReceipt({ ...cpuReceipt, receiptSha256: "0".repeat(64) });
  proofs.push({ scenario: "tampered_receipt_append_rejected", expected: "REJECTED_RECEIPT_SEAL_MISMATCH", observed: conflict.ok ? "ACCEPTED" : conflict.code, ok: !conflict.ok && conflict.code === "REJECTED_RECEIPT_SEAL_MISMATCH" });

  let crossA = "NOT_REJECTED";
  try {
    buildCpuLiveLedger([cpuReceipt, virtReceipt]);
  } catch (err) {
    crossA = err instanceof LedgerSeparationError ? err.code : "ERROR";
  }
  proofs.push({ scenario: "virtual_receipt_in_cpu_ledger_accounting", expected: "REJECTED_CROSS_LEDGER_CONTAMINATION", observed: crossA, ok: crossA === "REJECTED_CROSS_LEDGER_CONTAMINATION" });
  let crossB = "NOT_REJECTED";
  try {
    buildVirtualResearchLedger([virtReceipt, cpuReceipt]);
  } catch (err) {
    crossB = err instanceof LedgerSeparationError ? err.code : "ERROR";
  }
  proofs.push({ scenario: "cpu_receipt_in_virtual_ledger_accounting", expected: "REJECTED_CROSS_LEDGER_CONTAMINATION", observed: crossB, ok: crossB === "REJECTED_CROSS_LEDGER_CONTAMINATION" });

  const snap = await bridge.getOperationalSnapshot();
  const cpuList = await repo.listReceipts({ providerClass: "CPU_LIVE" });
  const virtList = await repo.listReceipts({ providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" });
  const cpuPure = cpuList.length === 5 && cpuList.every((r) => r.providerClass === "CPU_LIVE");
  const virtPure = virtList.length === 16 && virtList.every((r) => r.providerClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY" && r.liveCustomerEligible === false);
  proofs.push({ scenario: "stored_partitions_pure", expected: "cpu=5 virtual=16 pure", observed: "cpu=" + String(cpuList.length) + " virtual=" + String(virtList.length), ok: cpuPure && virtPure });
  const seals = snap.ledgerSealsValid && verifyLedgerSeal(snap.cpuLiveCert) && verifyLedgerSeal(snap.virtualResearchCert) && snap.cpuLiveCert.ledgerSha256 !== snap.virtualResearchCert.ledgerSha256;
  proofs.push({ scenario: "separate_ledger_certification_seals_valid", expected: "valid distinct seals", observed: snap.cpuLiveCert.ledgerSha256.slice(0, 8) + " / " + snap.virtualResearchCert.ledgerSha256.slice(0, 8), ok: seals });
  const tags = snap.virtualResearchCert.liveCustomerEligible === false && snap.virtualResearchCert.physicalHardwareExcludedFromAcceptance === true && snap.virtualResearchCert.physicalBoardStatus === "needs real board";
  proofs.push({ scenario: "virtual_ledger_boundary_tags", expected: "liveCustomerEligible=false, needs real board", observed: String(snap.virtualResearchCert.liveCustomerEligible) + ", " + snap.virtualResearchCert.physicalBoardStatus, ok: tags });

  const ok = proofs.every((p) => p.ok);
  return {
    proofs,
    cpu: snap.cpuLiveCert,
    virt: snap.virtualResearchCert,
    verdict: { gateId: "P3", label: "Strict CPU_LIVE vs VIRTUAL_RESEARCH_SIMULATION_ONLY ledger separation and separate SHA-256 certifications", status: ok ? "PASS" : "FAIL", detail: String(proofs.filter((p) => p.ok).length) + "/" + String(proofs.length) + " separation proofs OK" },
  };
}

interface LimitProof {
  readonly scenario: string;
  readonly expected: string;
  readonly observed: string;
  readonly stateUnchanged: boolean;
  readonly ok: boolean;
}

async function stateFingerprint(repo: FileSystemExecutionRepository): Promise<string> {
  const cpu = await repo.listReceipts({ providerClass: "CPU_LIVE" });
  const virt = await repo.listReceipts({ providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" });
  const seqs = await repo.listPolicySnapshotSequences();
  const pol = await repo.loadLatestPolicySnapshot();
  return hashOf({ cpu: cpu.map((r) => r.receiptSha256), virt: virt.map((r) => r.receiptSha256), seqs, pol: pol ? pol.snapshotSha256 : null });
}

async function gateP4(dirs: string[]): Promise<{ verdict: GateVerdict; proofs: LimitProof[] }> {
  const proofs: LimitProof[] = [];
  const setup = async (budget: Partial<typeof DEFAULT_RESOURCE_BUDGET>): Promise<{ repo: FileSystemExecutionRepository; bridge: OperatorExecutionBridge }> => {
    const dir = mkdtempSync(join(tmpdir(), "m173-p4-"));
    dirs.push(dir);
    const repo = new FileSystemExecutionRepository(dir);
    const seed = OperatorExecutionBridge.create(repo);
    await seed.executeCustomerWorkload({ declared: cpuWorkload("int-matmul", "seed"), round: 1 });
    const bridge = await OperatorExecutionBridge.coldRestartFromRepository(repo, budget);
    return { repo, bridge };
  };
  const check = async (scenario: string, expected: string, budget: Partial<typeof DEFAULT_RESOURCE_BUDGET>, run: (b: OperatorExecutionBridge) => Promise<OperatorExecutionResult>): Promise<void> => {
    const { repo, bridge } = await setup(budget);
    const before = await stateFingerprint(repo);
    const policyBefore = bridge.policySha256();
    const r = await run(bridge);
    const after = await stateFingerprint(repo);
    const observed = r.ok ? "ACCEPTED" : r.code;
    const stateUnchanged = before === after && policyBefore === bridge.policySha256();
    proofs.push({ scenario, expected, observed, stateUnchanged, ok: observed === expected && stateUnchanged });
  };
  await check("problem_size_exceeded", "REJECTED_PROBLEM_SIZE_EXCEEDED", { maxProblemSize: 32 }, (b) => b.executeCustomerWorkload({ declared: cpuWorkload("int-matmul", "lim"), round: 1 }));
  await check("batch_limit_exceeded", "REJECTED_BATCH_LIMIT_EXCEEDED", { maxBatchWorkloads: 2 }, (b) => b.executeCustomerWorkload({ declared: cpuWorkload("int-gram", "lim"), round: 1, batchSize: 3 }));
  await check("receipt_payload_bytes_exceeded", "REJECTED_PAYLOAD_BYTES_EXCEEDED", { maxReceiptBytes: 256 }, (b) => b.executeCustomerWorkload({ declared: cpuWorkload("int-sort", "lim"), round: 1 }));
  await check("policy_payload_bytes_exceeded", "REJECTED_PAYLOAD_BYTES_EXCEEDED", { maxPolicyBytes: 64 }, (b) => b.executeCustomerWorkload({ declared: cpuWorkload("modp-convolution", "lim"), round: 1 }));
  await check("ledger_capacity_exceeded", "REJECTED_LEDGER_CAPACITY_EXCEEDED", { maxStoredReceiptsPerLedger: 1 }, (b) => b.executeCustomerWorkload({ declared: cpuWorkload("modp-poly-square", "lim"), round: 1 }));
  await check("virtual_problem_size_exceeded", "REJECTED_PROBLEM_SIZE_EXCEEDED", { maxProblemSize: 100 }, (b) => b.executeVirtualResearchWorkload({ declared: virtualWorkload("tetrix_vertex_bridged", "sparse"), round: 1 }));
  // Pure guard determinism and wall-clock guard.
  const g1 = enforceResourceBudget(DEFAULT_RESOURCE_BUDGET, { phase: "PRE_PERSISTENCE", wallClockMs: DEFAULT_RESOURCE_BUDGET.maxWallClockMs + 1 });
  const g2 = enforceResourceBudget(DEFAULT_RESOURCE_BUDGET, { phase: "PRE_PERSISTENCE", wallClockMs: DEFAULT_RESOURCE_BUDGET.maxWallClockMs + 1 });
  proofs.push({ scenario: "wall_clock_budget_guard_deterministic", expected: "REJECTED_WALL_CLOCK_EXCEEDED", observed: g1.ok ? "ALLOWED" : g1.code, stateUnchanged: JSON.stringify(g1) === JSON.stringify(g2), ok: !g1.ok && g1.code === "REJECTED_WALL_CLOCK_EXCEEDED" && JSON.stringify(g1) === JSON.stringify(g2) });
  // Within-budget control succeeds.
  {
    const { repo, bridge } = await setup({});
    const before = await stateFingerprint(repo);
    const r = await bridge.executeCustomerWorkload({ declared: cpuWorkload("int-gram", "ok"), round: 1 });
    const after = await stateFingerprint(repo);
    proofs.push({ scenario: "within_budget_control_persists", expected: "ACCEPTED", observed: r.ok ? "ACCEPTED" : r.code, stateUnchanged: before !== after, ok: r.ok && before !== after });
  }
  const ok = proofs.length === 8 && proofs.every((p) => p.ok);
  return { proofs, verdict: { gateId: "P4", label: "Bounded resource-limit enforcement without corrupting persisted state", status: ok ? "PASS" : "FAIL", detail: proofs.map((p) => p.scenario + " -> " + p.observed).join("; ") } };
}

interface P5Row {
  readonly workloadId: string;
  readonly providerClass: string;
  readonly ok: boolean;
  readonly verified: boolean;
  readonly strategyId: string;
  readonly partition: string;
}

async function gateP5(dirs: string[]): Promise<{ verdict: GateVerdict; rows: P5Row[]; cpu: CpuLiveLedgerCertification; virt: VirtualResearchLedgerCertification; memParity: boolean }> {
  const dir = mkdtempSync(join(tmpdir(), "m173-p5-"));
  dirs.push(dir);
  const repo = new FileSystemExecutionRepository(dir);
  const bridge = OperatorExecutionBridge.create(repo);
  const mem = new InMemoryExecutionRepository();
  const memBridge = OperatorExecutionBridge.create(mem);
  const rows: P5Row[] = [];
  const record = (workloadId: string, r: OperatorExecutionResult): void => {
    rows.push({ workloadId, providerClass: r.ok ? r.receipt.providerClass : "", ok: r.ok, verified: r.ok ? r.receipt.verified : false, strategyId: r.ok ? r.receipt.selectedStrategyId : "", partition: r.ok && r.persistence.ok ? r.persistence.partition : "" });
  };
  for (const f of CPU_FAMILY_IDS) {
    const d = cpuWorkload(f, "e2e");
    const e = await bridge.exploreAndCommit({ declared: d, round: 1 }, "CPU_LIVE");
    await memBridge.exploreAndCommit({ declared: d, round: 1 }, "CPU_LIVE");
    record(d.workloadId + "#baseline", e.baseline ?? { ok: false, code: "", reason: "", resourceRejection: null, persistedStateMutated: false });
    for (const x of e.explored) record(d.workloadId + "#explore", x);
    const r2 = await bridge.executeCustomerWorkload({ declared: d, round: 2 });
    await memBridge.executeCustomerWorkload({ declared: d, round: 2 });
    record(d.workloadId + "#round2", r2);
  }
  for (const regime of VIRTUAL_REGIMES) {
    for (const f of VIRTUAL_FAMILY_IDS) {
      const d = virtualWorkload(f, regime);
      const e = await bridge.exploreAndCommit({ declared: d, round: 1 }, "VIRTUAL_RESEARCH_SIMULATION_ONLY");
      await memBridge.exploreAndCommit({ declared: d, round: 1 }, "VIRTUAL_RESEARCH_SIMULATION_ONLY");
      record(d.workloadId + "#baseline", e.baseline ?? { ok: false, code: "", reason: "", resourceRejection: null, persistedStateMutated: false });
      for (const x of e.explored) record(d.workloadId + "#explore", x);
      const r2 = await bridge.executeVirtualResearchWorkload({ declared: d, round: 2 });
      await memBridge.executeVirtualResearchWorkload({ declared: d, round: 2 });
      record(d.workloadId + "#round2", r2);
    }
  }
  const restarted = await OperatorExecutionBridge.coldRestartFromRepository(new FileSystemExecutionRepository(dir));
  const snap = await restarted.getOperationalSnapshot();
  const memSnap = await memBridge.getOperationalSnapshot();
  const memParity =
    memSnap.cpuLiveCert.ledgerSha256 === snap.cpuLiveCert.ledgerSha256 &&
    memSnap.virtualResearchCert.ledgerSha256 === snap.virtualResearchCert.ledgerSha256 &&
    memSnap.policySha256 === snap.policySha256;
  const families = new Set(snap.cpuLiveCert.perFamily.filter((r) => r.verifiedRuns > 0).map((r) => r.familyId));
  const regimesOk = VIRTUAL_FAMILY_IDS.every((f) => (snap.virtualResearchCert.perFamily.find((r) => r.familyId === f)?.verifiedRuns ?? 0) > 0);
  const partitionOk = rows.every((r) => r.partition === r.providerClass);
  const ok = rows.length > 0 && rows.every((r) => r.ok && r.verified) && families.size === 5 && regimesOk && partitionOk && memParity && snap.ledgerSealsValid && restarted.policySha256() === snap.policySha256;
  return {
    rows,
    cpu: snap.cpuLiveCert,
    virt: snap.virtualResearchCert,
    memParity,
    verdict: {
      gateId: "P5",
      label: "Operator bridge end-to-end across 5 live CPU/BYOB families and 4 virtual-research regimes",
      status: ok ? "PASS" : "FAIL",
      detail: String(rows.filter((r) => r.ok && r.verified).length) + "/" + String(rows.length) + " bridge runs verified and persisted to the matching partition; cpu families " + String(families.size) + "/5; virtual families covered=" + String(regimesOk) + "; in-memory/filesystem parity=" + String(memParity) + "; cold restart policy " + snap.policySha256.slice(0, 8),
    },
  };
}

interface SealedCheck {
  readonly script: string;
  readonly expectedPrefix: string;
  readonly observedSha256: string;
  readonly ok: boolean;
}

async function gateP7(): Promise<{ verdict: GateVerdict; checks: SealedCheck[] }> {
  const specs = [
    { script: "scripts/check-execution-protocol-v1.ts", key: "certificationBundleSha256", prefix: "8ba70d98" },
    { script: "scripts/check-v15-virtual-sufficiency.ts", key: "certificationBundleSha256", prefix: "1568b0c7" },
    { script: "scripts/check-sierpinski-tetrix-fabric.ts", key: "bundleSha256", prefix: "0f25c0bd" },
    { script: "scripts/check-tetrahedral-compute-fabric.ts", key: "bundleSha256", prefix: "822f611f" },
  ];
  const checks: SealedCheck[] = specs.map((s) => {
    try {
      const { json, exitCode } = runJsonScript(s.script);
      const observed = str(json[s.key]);
      return { script: s.script, expectedPrefix: s.prefix, observedSha256: observed, ok: exitCode === 0 && observed.startsWith(s.prefix) };
    } catch {
      return { script: s.script, expectedPrefix: s.prefix, observedSha256: "", ok: false };
    }
  });
  const boundaryOk =
    HARDWARE_BOUNDARY.soleLiveSubstrate === "CPU" &&
    HARDWARE_BOUNDARY.virtualSiliconMode === "SIMULATION_ONLY" &&
    HARDWARE_BOUNDARY.physicalHardwareExcludedFromAcceptance === true &&
    HARDWARE_BOUNDARY.physicalBoardStatus === "needs real board";
  const ok = checks.every((c) => c.ok) && boundaryOk;
  return {
    checks,
    verdict: {
      gateId: "P7",
      label: "Zero regression of M172, V1.5, Tetrix, PR #169 and hardware-boundary metadata",
      status: ok ? "PASS" : "FAIL",
      detail: checks.map((c) => c.script.replace("scripts/", "") + "=" + (c.observedSha256.slice(0, 8) || "none") + (c.ok ? " OK" : " MISMATCH")).join("; ") + "; hardwareBoundary intact=" + String(boundaryOk),
    },
  };
}

interface Bundle {
  readonly contractVersion: "aethel.execution-store/1";
  readonly certified: boolean;
  readonly passedGateCount: number;
  readonly totalGateCount: 7;
  readonly gates: readonly GateVerdict[];
  readonly p1ChildRestartProof: P1Proof;
  readonly p2TamperProofs: readonly TamperProof[];
  readonly p3SeparationProofs: readonly SeparationProof[];
  readonly p3CpuLiveLedger: CpuLiveLedgerCertification;
  readonly p3VirtualResearchLedger: VirtualResearchLedgerCertification;
  readonly p4LimitProofs: readonly LimitProof[];
  readonly p5Rows: readonly P5Row[];
  readonly p5CpuLiveLedger: CpuLiveLedgerCertification;
  readonly p5VirtualResearchLedger: VirtualResearchLedgerCertification;
  readonly p5InMemoryFilesystemParity: boolean;
  readonly p7SealedChecks: readonly SealedCheck[];
  readonly resourceBudgetDefaults: typeof DEFAULT_RESOURCE_BUDGET;
  readonly hardwareBoundary: typeof HARDWARE_BOUNDARY;
  readonly deterministicPayloadSha256: string;
  readonly certificationBundleSha256: string;
  readonly repeatCertificationBundleSha256: string | null;
  readonly telemetry: { readonly totalWallClockMs: number; readonly note: string };
}

async function buildOnce(dirs: string[], includeP7: boolean): Promise<Omit<Bundle, "gates" | "certified" | "passedGateCount" | "certificationBundleSha256" | "repeatCertificationBundleSha256"> & { gates: GateVerdict[] }> {
  const t0 = Date.now();
  const p1 = await gateP1(dirs);
  const p2 = await gateP2(dirs);
  const p3 = await gateP3(dirs);
  const p4 = await gateP4(dirs);
  const p5 = await gateP5(dirs);
  const gates: GateVerdict[] = [p1.verdict, p2.verdict, p3.verdict, p4.verdict, p5.verdict];
  if (includeP7) gates.push((await gateP7()).verdict);
  const p7 = includeP7 ? await gateP7() : null;
  const payload = {
    p1: p1.proof.rows.map((r) => ({ ...r })),
    p1Policy: [p1.proof.round1PolicySha256, p1.proof.childLoadedPolicySha256],
    p2: p2.proofs,
    p3: p3.proofs,
    p3Ledgers: [p3.cpu.ledgerSha256, p3.virt.ledgerSha256],
    p4: p4.proofs,
    p5: p5.rows,
    p5Ledgers: [p5.cpu.ledgerSha256, p5.virt.ledgerSha256, p5.memParity],
    gates: gates.filter((g) => g.gateId !== "P7").map((g) => ({ gateId: g.gateId, status: g.status })),
    budget: DEFAULT_RESOURCE_BUDGET,
    hardwareBoundary: HARDWARE_BOUNDARY,
  };
  return {
    contractVersion: "aethel.execution-store/1",
    totalGateCount: 7 as const,
    gates,
    p1ChildRestartProof: { ...p1.proof, parentPid: 0, round1ChildPid: 0, round2ChildPid: 0 },
    p2TamperProofs: p2.proofs,
    p3SeparationProofs: p3.proofs,
    p3CpuLiveLedger: p3.cpu,
    p3VirtualResearchLedger: p3.virt,
    p4LimitProofs: p4.proofs,
    p5Rows: p5.rows,
    p5CpuLiveLedger: p5.cpu,
    p5VirtualResearchLedger: p5.virt,
    p5InMemoryFilesystemParity: p5.memParity,
    p7SealedChecks: p7 ? p7.checks : [],
    resourceBudgetDefaults: DEFAULT_RESOURCE_BUDGET,
    hardwareBoundary: HARDWARE_BOUNDARY,
    deterministicPayloadSha256: hashOf(payload),
    telemetry: { totalWallClockMs: Date.now() - t0, note: "wall-clock telemetry, process ids and temp paths excluded from certificationBundleSha256" },
  };
}

async function main(): Promise<void> {
  const argv = process.argv;
  const ci = argv.indexOf("--child-round1");
  if (ci >= 0) return childRound1(argv[ci + 1]);
  const cj = argv.indexOf("--child-round2");
  if (cj >= 0) return childRound2(argv[cj + 1]);
  const jsonMode = argv.includes("--json");
  const dirs: string[] = [];
  try {
    const first = await buildOnce(dirs, true);
    const repeat = await buildOnce(dirs, false);
    const deterministic = first.deterministicPayloadSha256 === repeat.deterministicPayloadSha256;
    const p6: GateVerdict = {
      gateId: "P6",
      label: "Cross-run determinism",
      status: deterministic ? "PASS" : "FAIL",
      detail: "repeated full P1-P5 run reproduced deterministicPayloadSha256 " + first.deterministicPayloadSha256.slice(0, 8) + " bit-exact: " + String(deterministic),
    };
    const gates = [...first.gates.slice(0, 5), p6, ...first.gates.slice(5)];
    const passed = gates.filter((g) => g.status === "PASS").length;
    const certified = gates.length === 7 && passed === 7;
    const certificationBundleSha256 = hashOf({ deterministicPayloadSha256: first.deterministicPayloadSha256, gates: gates.map((g) => ({ gateId: g.gateId, status: g.status })), certified });
    const bundle: Bundle = deepFreeze({ ...first, certified, passedGateCount: passed, totalGateCount: 7 as const, gates, certificationBundleSha256, repeatCertificationBundleSha256: repeat.deterministicPayloadSha256 });
    if (jsonMode) {
      process.stdout.write(JSON.stringify(bundle, null, 2) + "\n");
    } else {
      console.log("M173 aethel.execution-store/1 production persistence, accounting, operator protocol integration");
      console.log("");
      console.log("--- P1 child-process cold restart ---");
      const p = bundle.p1ChildRestartProof;
      console.log("  distinctProcesses=" + String(p.distinctProcesses) + " policyBitExact=" + String(p.policyBitExact) + " policySha256=" + p.round1PolicySha256);
      for (const r of p.rows) console.log("  " + r.familyId.padEnd(20) + " r1 " + r.round1StrategyId.padEnd(22) + r.round1Metric.toExponential(4) + " -> r2 " + r.round2StrategyId.padEnd(24) + r.round2SelectionSource.padEnd(18) + r.round2Metric.toExponential(4) + (r.improved ? " improved" : " NOT improved"));
      console.log("");
      console.log("--- P2 tamper proofs ---");
      for (const t of bundle.p2TamperProofs) console.log("  " + (t.rejected ? "OK " : "BAD") + " " + t.scenario + " -> " + t.code);
      console.log("");
      console.log("--- P3 ledger separation proofs ---");
      for (const s of bundle.p3SeparationProofs) console.log("  " + (s.ok ? "OK " : "BAD") + " " + s.scenario + " -> " + s.observed);
      const c = bundle.p5CpuLiveLedger;
      const v = bundle.p5VirtualResearchLedger;
      console.log("");
      console.log("--- P5 CPU_LIVE ledger ---");
      console.log("  receipts=" + String(c.totalReceipts) + " verified=" + String(c.verifiedRuns) + " outcomes=" + String(c.totalVerifiedUsefulOutcomes) + " cost=" + String(c.totalComputeCost) + " metric=" + String(c.verifiedUsefulOutcomesPerTotalComputeCost) + " ledgerSha256=" + c.ledgerSha256);
      for (const f of c.perFamily) console.log("    " + f.familyId.padEnd(20) + " verified=" + String(f.verifiedRuns) + " metric=" + String(f.verifiedUsefulOutcomesPerTotalComputeCost) + " strategies=[" + f.strategiesUsed.join(", ") + "]");
      console.log("--- P5 VIRTUAL_RESEARCH_SIMULATION_ONLY ledger ---");
      console.log("  receipts=" + String(v.totalReceipts) + " verified=" + String(v.verifiedRuns) + " cycleCost=" + String(v.totalCycleCost) + " liveCustomerEligible=" + String(v.liveCustomerEligible) + " ledgerSha256=" + v.ledgerSha256);
      for (const f of v.perFamily) console.log("    " + f.familyId.padEnd(24) + " verified=" + String(f.verifiedRuns) + " cycleCost=" + String(f.totalCycleCost));
      console.log("");
      console.log("--- P4 resource limits ---");
      for (const l of bundle.p4LimitProofs) console.log("  " + (l.ok ? "OK " : "BAD") + " " + l.scenario + " -> " + l.observed + " stateUnchanged=" + String(l.stateUnchanged));
      console.log("");
      console.log("--- P7 sealed stack ---");
      for (const s of bundle.p7SealedChecks) console.log("  " + (s.ok ? "OK " : "BAD") + " " + s.script + " " + s.observedSha256);
      console.log("");
      console.log("--- Gates (" + String(bundle.passedGateCount) + "/7) ---");
      for (const g of bundle.gates) console.log("  [" + g.status + "] " + g.gateId + ": " + g.label + " - " + g.detail);
      console.log("");
      console.log("Deterministic Payload SHA-256:  " + bundle.deterministicPayloadSha256);
      console.log("Certification Bundle SHA-256:   " + bundle.certificationBundleSha256);
      console.log("CERTIFIED: " + String(bundle.certified));
      console.log('Physical board remains "needs real board".');
    }
    process.exitCode = bundle.certified ? 0 : 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
