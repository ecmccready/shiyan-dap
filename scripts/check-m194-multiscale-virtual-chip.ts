/**
 * M194 Verification Suite (M1-M8): Multiscale Virtual Silicon Differentiation Workbench
 * Cell -> Cluster -> Global (aethel.multiscale-virtual-chip/1).
 *
 *   M1: Topology contract & honesty enforcement
 *   M2: Full 5/5 CPU_LIVE families with bit-exact baselines + 15 CELL -> CLUSTER -> GLOBAL profiles
 *   M3: Strict determinism & reproducibility of the SIMULATION_ONLY model
 *   M4: Multiscale differentiation sanity (interconnect / synchronization overhead accounted)
 *   M5: M191 Proof/Acceptance annex integration
 *   M6: SHA-256 report seal & 1-byte tamper rejection
 *   M7: Additive HTTP route handler verification
 *   M8: Sealed-path / banned-term / TS any / honest-scope self-check
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  GET as evaluateGetRoute,
  POST as evaluatePostRoute,
} from "../src/app/api/v1/orchestrator/multiscale-virtual-chip/evaluate/route";
import {
  BOUNDARY_STRIP,
  HARDWARE_PATHWAY_REQUIREMENTS,
  HONEST_BOUNDARIES,
  MULTISCALE_TOPOLOGY,
  MULTISCALE_VIRTUAL_CHIP_CONTRACT,
  MultiscaleError,
  MultiscaleVirtualChipRuntime,
  MultiscaleVirtualChipWorkbench,
  SCALE_TIERS,
  VALID_CPU_FAMILIES,
  canonicalJson,
  deterministicModelProjection,
  setActiveMultiscaleVirtualChipRuntime,
  type MultiscaleDifferentiationReport,
  type MultiscaleFamilyProfile,
} from "../src/lib/multiscale-virtual-chip";
import {
  CommercialProgressionService,
  ProgressionError,
  type ProgressionActor,
} from "../src/lib/commercial-progression";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const SIGNING_SECRET = "aethel-m194-ci-verification-secret-2026";
const TENANT_A = "tenant-alpha";
const TENANT_B = "tenant-beta";
const opA: ProgressionActor = { agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR" };

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error("Assertion failed: " + message);
}

function expectMultiscaleError(fn: () => unknown, code: string): MultiscaleError {
  try {
    fn();
  } catch (err) {
    if (err instanceof MultiscaleError) {
      assert(err.code === code, "Expected " + code + " but got " + err.code + " (" + err.message + ")");
      return err;
    }
    throw err;
  }
  throw new Error("Expected error " + code + " but call succeeded");
}

async function expectProgressionError(fn: () => Promise<unknown>, codes: readonly string[]): Promise<string> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof ProgressionError) {
      assert(codes.includes(err.code), "Expected one of " + codes.join("/") + " but got " + err.code);
      return err.code;
    }
    throw err;
  }
  throw new Error("Expected progression rejection " + codes.join("/") + " but call succeeded");
}

function makeReq(url: string, method: "GET" | "POST", token: string | null, body?: Record<string, unknown>): NextRequest {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = "Bearer " + token;
  if (body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}

async function readJson(r: Response): Promise<Record<string, unknown>> {
  const v: unknown = await r.json();
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

function errCode(body: Record<string, unknown>): string {
  const e = body.error;
  if (typeof e === "object" && e !== null && "code" in e) {
    const c = (e as Record<string, unknown>).code;
    return typeof c === "string" ? c : "";
  }
  return "";
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function familyLine(f: MultiscaleFamilyProfile): string {
  const s = f.scales;
  return (
    f.workloadFamily +
    " CPU_LIVE " +
    String(f.cpuLiveBaseline.verifiedOutcomes) +
    "/" +
    String(f.cpuLiveBaseline.totalComputeCostCpuMs) +
    "ms=" +
    String(f.cpuLiveBaseline.outcomesPerSec) +
    " outcomes/s | SIMULATION_ONLY_MODEL CELL " +
    String(s[0].modeledRelativeScalingFactor) +
    " (" +
    s[0].bottleneckClassification +
    ") CLUSTER " +
    String(s[1].modeledRelativeScalingFactor) +
    " (" +
    s[1].bottleneckClassification +
    ") GLOBAL " +
    String(s[2].modeledRelativeScalingFactor) +
    " (" +
    s[2].bottleneckClassification +
    ")"
  );
}

async function main(): Promise<void> {
  const gates: GateResult[] = [];
  const summary: string[] = [];
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m194-"));
  const wb = new MultiscaleVirtualChipWorkbench();
  try {
    const report = wb.evaluatePortfolio(TENANT_A);

    // -----------------------------------------------------------------------
    // M1
    // -----------------------------------------------------------------------
    {
      assert(MULTISCALE_VIRTUAL_CHIP_CONTRACT === "aethel.multiscale-virtual-chip/1", "contract id");
      assert(SCALE_TIERS.join(">") === "CELL>CLUSTER>GLOBAL", "scale tier order");
      const t = MULTISCALE_TOPOLOGY;
      assert(t.CELL.laneCount > 0 && t.CELL.localSramBytes > 0 && t.CELL.cycleModelArithmeticIntensityOpsPerByte > 0 && t.CELL.localityFactor > 0, "CELL params");
      assert(t.CLUSTER.cellCount > 1 && t.CLUSTER.sharedScratchpadBytes > t.CELL.localSramBytes && t.CLUSTER.interCellHopPenalty > 0 && t.CLUSTER.synchronizationOverhead > 0, "CLUSTER params incl. overhead");
      assert(t.GLOBAL.clusterCount > 1 && t.GLOBAL.fabricBisectionFactor > 0 && t.GLOBAL.fabricBisectionFactor < 1 && t.GLOBAL.globalCoordinationOverhead > 0 && t.GLOBAL.faultContainmentDomainCount > 0, "GLOBAL params incl. overhead");
      let profiles = 0;
      for (const f of report.families) {
        for (const s of f.scales) {
          profiles += 1;
          assert(s.substrate === "SIMULATION_ONLY" && s.evidenceOnly === true, "profile SIMULATION_ONLY evidenceOnly");
          assert(s.hardwareReadiness === "NOT_ESTABLISHED" && s.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" && s.modelLabel === "SIMULATION_ONLY_MODEL", "profile honesty labels");
          assert(s.pairedCpuLiveBaselineSha256 === f.cpuLiveBaseline.cpuLiveBaselineSha256 && f.cpuLiveBaseline.substrate === "CPU_LIVE", "profile paired with CPU_LIVE baseline");
          assert(s.hardwarePathwayRequirements.some((h) => h.requirement.includes("needs real board")), "hardware pathway lists needs real board");
          assert(s.hardwarePathwayRequirements.every((h) => h.status === "NOT_ESTABLISHED"), "hardware pathway NOT_ESTABLISHED");
        }
      }
      assert(profiles === 15, "15 profiles");
      assert(HARDWARE_PATHWAY_REQUIREMENTS.length >= 5, "hardware pathway checklist");
      assert(HONEST_BOUNDARIES.physicalChip === "NOT_ESTABLISHED" && HONEST_BOUNDARIES.physicalBoard === "needs real board", "honest boundaries");
      assert(BOUNDARY_STRIP.includes("Physical chip NOT_ESTABLISHED") && BOUNDARY_STRIP.includes('Physical board remains "needs real board"'), "boundary strip");
      assert(BOUNDARY_STRIP.includes("Acquisition gate LOCKED (0 of 5)"), "acquisition gate locked in strip");
      const noBaseline = expectMultiscaleError(() => wb.evaluateFamily({ tenantId: TENANT_A, workloadFamily: "int-matmul", includeCpuBaseline: false }), "CPU_LIVE_BASELINE_REQUIRED");
      expectMultiscaleError(() => wb.evaluateFamily({ tenantId: TENANT_A, workloadFamily: "gpu-matmul" }), "INVALID_FAMILY");
      expectMultiscaleError(() => wb.evaluatePortfolio(""), "INVALID_TENANT");
      gates.push({
        id: "M1",
        name: "Topology Contract & Honesty Enforcement",
        pass: true,
        detail:
          "CELL/CLUSTER/GLOBAL specs valid with explicit overhead parameters; all " +
          String(profiles) +
          " profiles SIMULATION_ONLY + evidenceOnly: true + NOT_A_PHYSICAL_CHIP_BENCHMARK + SIMULATION_ONLY_MODEL and paired with CPU_LIVE baselines; includeCpuBaseline: false rejected (" +
          noBaseline.code +
          "); Physical chip NOT_ESTABLISHED; Physical board remains \"needs real board\"",
      });
    }

    // -----------------------------------------------------------------------
    // M2
    // -----------------------------------------------------------------------
    {
      assert(report.families.length === 5, "5 families");
      assert(report.families.map((f) => f.workloadFamily).join(",") === VALID_CPU_FAMILIES.join(","), "family order");
      assert(report.multiscaleProfileCount === 15, "15 multiscale profiles");
      for (const f of report.families) {
        const b = f.cpuLiveBaseline;
        assert(b.verified && b.bitExact && b.digestMatch && b.expectedSha256 === b.actualSha256, f.workloadFamily + " bit-exact CPU_LIVE baseline");
        assert(b.verifiedOutcomes === b.repeats && b.totalComputeCostCpuMs > 0 && b.outcomesPerSec > 0, f.workloadFamily + " measured CPU_LIVE cost");
        assert(f.scales.length === 3 && f.scales.map((s) => s.scaleTier).join(">") === "CELL>CLUSTER>GLOBAL", f.workloadFamily + " three tiers");
        assert(f.scales[0].modeledRelativeScalingFactor === 1, f.workloadFamily + " CELL normalized to 1.0");
        summary.push("M2 " + familyLine(f));
      }
      const p = report.cpuLivePortfolioBaseline;
      assert(p.verifiedFamilies === 5 && p.verifiedOutcomes === 15 && p.unverifiedAdmissions === 0, "portfolio reconciled");
      assert(report.simulationModelSeparation.simulationOutcomesCountedInCpuLive === 0, "simulation never counted as CPU_LIVE");
      summary.push(
        "M2 CPU_LIVE portfolio baseline: " +
          String(p.verifiedOutcomes) +
          " verified outcomes / " +
          String(p.totalComputeCostCpuMs) +
          " CPU ms = " +
          String(p.reconciledOutcomesPerSec) +
          " outcomes/s (reconciled separately from SIMULATION_ONLY models)"
      );
      gates.push({
        id: "M2",
        name: "5/5 CPU_LIVE Families + 15 Multiscale Profiles",
        pass: true,
        detail:
          "5/5 families bit-exact verified against the independent M172 oracle; 15 (5 x 3) deterministic CELL -> CLUSTER -> GLOBAL profiles; CPU_LIVE " +
          String(p.verifiedOutcomes) +
          " verified outcomes / " +
          String(p.totalComputeCostCpuMs) +
          " CPU ms = " +
          String(p.reconciledOutcomesPerSec) +
          " outcomes/s",
      });
    }

    // -----------------------------------------------------------------------
    // M3
    // -----------------------------------------------------------------------
    {
      const a = wb.evaluatePortfolio(TENANT_A);
      const b = wb.evaluatePortfolio(TENANT_A);
      const pa = deterministicModelProjection(a);
      const pb = deterministicModelProjection(b);
      assert(pa === pb, "two consecutive SIMULATION_ONLY evaluations byte-identical");
      const single1 = wb.evaluateFamily({ tenantId: TENANT_A, workloadFamily: "int-sort" });
      const single2 = wb.evaluateFamily({ tenantId: TENANT_A, workloadFamily: "int-sort" });
      const modelOnly = (f: MultiscaleFamilyProfile): string =>
        canonicalJson(
          f.scales.map((s) => ({
            scaleTier: s.scaleTier,
            topology: s.topology,
            modeledRelativeScalingFactor: s.modeledRelativeScalingFactor,
            modeledParallelEfficiency: s.modeledParallelEfficiency,
            modeledMemoryLocalityRatio: s.modeledMemoryLocalityRatio,
            modeledInterconnectOverheadRatio: s.modeledInterconnectOverheadRatio,
            modeledCostBreakdown: s.modeledCostBreakdown,
            bottleneckClassification: s.bottleneckClassification,
          }))
        );
      assert(modelOnly(single1) === modelOnly(single2), "single-family scale model records byte-identical");
      assert(canonicalJson(single1.workloadStructure) === canonicalJson(single2.workloadStructure), "structure byte-identical");
      assert(a.families.every((f, i) => f.cpuLiveBaseline.cpuLiveBaselineSha256 === b.families[i].cpuLiveBaseline.cpuLiveBaselineSha256), "CPU_LIVE correctness seals reproducible");
      const other = wb.evaluatePortfolio(TENANT_B);
      assert(other.families.every((f, i) => canonicalJson(f.scales.map((s) => s.modeledRelativeScalingFactor)) === canonicalJson(a.families[i].scales.map((s) => s.modeledRelativeScalingFactor))), "model independent of tenant");
      gates.push({
        id: "M3",
        name: "Strict Determinism & Reproducibility",
        pass: true,
        detail:
          "Two consecutive portfolio evaluations produced byte-identical scaling factors, bottleneck classifications, CELL/CLUSTER/GLOBAL parameters and CPU_LIVE correctness seals (" +
          String(pa.length) +
          " canonical bytes); single-family int-sort scale records byte-identical; model tenant-independent",
      });
    }

    // -----------------------------------------------------------------------
    // M4
    // -----------------------------------------------------------------------
    {
      const byClass = new Map<string, number[]>();
      for (const f of report.families) {
        const [, cluster, global] = f.scales;
        assert(cluster.modeledInterconnectOverheadRatio > 0 && global.modeledInterconnectOverheadRatio > cluster.modeledInterconnectOverheadRatio, f.workloadFamily + " interconnect/sync overhead grows CELL < CLUSTER < GLOBAL");
        assert(cluster.modeledCostBreakdown.modeledInterconnectShare + cluster.modeledCostBreakdown.modeledSynchronizationShare > 0, f.workloadFamily + " CLUSTER overhead accounted");
        assert(global.modeledCostBreakdown.modeledSynchronizationShare > cluster.modeledCostBreakdown.modeledSynchronizationShare, f.workloadFamily + " GLOBAL coordination overhead accounted");
        assert(cluster.modeledRelativeScalingFactor < MULTISCALE_TOPOLOGY.CLUSTER.cellCount, f.workloadFamily + " CLUSTER sub-linear vs 16 cells");
        assert(global.modeledRelativeScalingFactor < MULTISCALE_TOPOLOGY.CLUSTER.cellCount * MULTISCALE_TOPOLOGY.GLOBAL.clusterCount, f.workloadFamily + " GLOBAL sub-linear vs 256 cells");
        assert(f.differentiation.clusterSubLinear && f.differentiation.globalSubLinear, f.workloadFamily + " sub-linear flags");
        assert(cluster.modeledParallelEfficiency < 1 && global.modeledParallelEfficiency < cluster.modeledParallelEfficiency, f.workloadFamily + " efficiency decreases with scale");
        const list = byClass.get(f.workloadStructure.structureClass) ?? [];
        list.push(cluster.modeledRelativeScalingFactor, global.modeledRelativeScalingFactor);
        byClass.set(f.workloadStructure.structureClass, list);
      }
      assert(byClass.size === 3, "three structure classes present");
      const signatures = [...byClass.entries()].map(([k, v]) => k + ":" + v.map((x) => x.toFixed(6)).join("/"));
      const distinct = new Set([...byClass.values()].map((v) => v.map((x) => x.toFixed(6)).join("/")));
      assert(distinct.size === 3, "differentiated envelopes across compute-dense, comparison/memory and modular-polynomial classes");
      const sortGlobal = report.families.find((f) => f.workloadFamily === "int-sort");
      assert(sortGlobal !== undefined && sortGlobal.scales[2].modeledCostBreakdown.modeledInterconnectShare > report.families[0].scales[2].modeledCostBreakdown.modeledInterconnectShare, "int-sort all-to-all exchange costs more interconnect at GLOBAL than tiled matmul");
      summary.push("M4 envelopes by class: " + signatures.join("; "));
      gates.push({
        id: "M4",
        name: "Multiscale Differentiation Sanity",
        pass: true,
        detail:
          "CLUSTER and GLOBAL account for interconnect + synchronization/coordination overhead (overhead ratio grows with scale, efficiency falls, sub-linear vs nominal 16x / 256x capacity); differentiated envelopes: " +
          signatures.join("; "),
      });
    }

    // -----------------------------------------------------------------------
    // M5
    // -----------------------------------------------------------------------
    {
      const storePath = path.join(tmpRoot, "m5", "store.json");
      const svc = new CommercialProgressionService({ storePath, signingSecret: SIGNING_SECRET });
      const id = "eng-m194-int-matmul";
      await svc.createEngagement(opA, { engagement: { engagementId: id }, idempotencyKey: "m194-" + id });
      await svc.advanceToWorkspaceA(opA, { engagementId: id, familyId: "int-matmul", repeats: 3, budgetCeilingCpuMs: 120000 });

      // Before any CPU_LIVE proof exists, annex export without a proof hash is rejected.
      expectMultiscaleError(() => wb.toProofAcceptanceAnnex(report, {}), "CPU_LIVE_BASELINE_REQUIRED");

      const ex = await svc.executeWorkbenchB(opA, { engagementId: id });
      assert(ex.engagement.stage === "PROOF_EVIDENCE" && ex.proof.verified && ex.proof.executionSubstrate === "CPU_LIVE", "live M191 engagement at PROOF_EVIDENCE with CPU_LIVE proof");
      const proofSha = ex.proof.proofSha256;

      expectMultiscaleError(() => wb.toProofAcceptanceAnnex(report, { cpuLiveProofSha256: proofSha, evidenceOnly: false }), "VIRTUAL_SILICON_ANNEX_REJECTED");
      expectMultiscaleError(() => wb.toProofAcceptanceAnnex(report, { cpuLiveProofSha256: proofSha, substrate: "CPU_LIVE" }), "VIRTUAL_SILICON_ANNEX_REJECTED");
      expectMultiscaleError(() => wb.toProofAcceptanceAnnex(report, { cpuLiveProofSha256: "not-a-sha" }), "CPU_LIVE_BASELINE_REQUIRED");
      expectMultiscaleError(() => wb.toProofAcceptanceAnnex(report, { cpuLiveProofSha256: proofSha, cpuLiveProofVerified: false }), "CPU_LIVE_BASELINE_NOT_VERIFIED");

      const annex = wb.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: proofSha,
        cpuLiveProofVerified: ex.proof.verified,
        cpuLiveProofSubstrate: ex.proof.executionSubstrate,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
      });
      assert(annex.substrate === "SIMULATION_ONLY" && annex.evidenceOnly === true && annex.boundCpuLiveProofSha256 === proofSha, "annex bound to M191 CPU_LIVE proof");
      assert(annex.multiscaleReportSha256 === report.reportSha256 && annex.boundCpuLiveBaselineSha256s.length === 5, "annex references report and 5 baselines");
      const attached = await svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: annex });
      assert(attached.stage === "PROOF_EVIDENCE", "annex attaches in PROOF_EVIDENCE");
      assert(attached.virtualSiliconAdvisory?.substrate === "SIMULATION_ONLY" && attached.virtualSiliconAdvisory?.evidenceOnly === true, "attached advisory SIMULATION_ONLY evidenceOnly");
      assert(attached.virtualSiliconAdvisory?.boundCpuLiveProofSha256 === proofSha, "attached advisory bound to CPU_LIVE proof");
      assert(attached.workbenchExecutionProof?.proofSha256 === proofSha, "CPU_LIVE proof unchanged by annex");

      const spoofCode = await expectProgressionError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { ...annex, substrate: "CPU_LIVE" } }),
        ["VIRTUAL_SILICON_EVIDENCE_REJECTED"]
      );
      const notEvidenceCode = await expectProgressionError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { ...annex, evidenceOnly: false } }),
        ["VIRTUAL_SILICON_EVIDENCE_REJECTED"]
      );
      const wrongProofCode = await expectProgressionError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { ...annex, boundCpuLiveProofSha256: "f".repeat(64) } }),
        ["VIRTUAL_SILICON_EVIDENCE_REJECTED"]
      );

      const id2 = "eng-m194-no-proof";
      await svc.createEngagement(opA, { engagement: { engagementId: id2 }, idempotencyKey: "m194-" + id2 });
      const earlyCode = await expectProgressionError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id2, evidence: annex }),
        ["VIRTUAL_SILICON_EVIDENCE_REJECTED", "INVALID_TRANSITION", "CPU_LIVE_PROOF_REQUIRED"]
      );

      const acc = await svc.submitForAcceptance(opA, { engagementId: id });
      assert(acc.stage === "ACCEPTANCE_REVIEW" && acc.acceptanceRecord?.virtualSiliconEvidenceSha256 === attached.virtualSiliconAdvisory?.evidenceSha256, "acceptance review references annex advisory");
      const gate = await svc.getAcquisitionGate();
      assert(gate.note === "Acquisition gate LOCKED (0 of 5)" && gate.verifiedExternalCustomerProofs === 0, "gate stays locked");
      gates.push({
        id: "M5",
        name: "M191 Proof/Acceptance Annex Integration",
        pass: true,
        detail:
          "Annex exported bound to live M191 CPU_LIVE proof " +
          proofSha.slice(0, 12) +
          "... and attached in PROOF_EVIDENCE (SIMULATION_ONLY, evidenceOnly: true); carried into ACCEPTANCE_REVIEW; export rejected for missing proof, evidenceOnly: false, substrate CPU_LIVE spoof and unverified proof; M191 rejected spoof (" +
          spoofCode +
          "), evidenceOnly: false (" +
          notEvidenceCode +
          "), mismatched proof (" +
          wrongProofCode +
          ") and attach without CPU_LIVE proof (" +
          earlyCode +
          "); " +
          gate.note,
      });
    }

    // -----------------------------------------------------------------------
    // M6
    // -----------------------------------------------------------------------
    {
      const ok = wb.verifyReportIntegrity(report);
      assert(ok.ok && ok.code === "OK", "report seal verifies");
      const tamperedFactor = clone(report) as unknown as { families: { scales: { modeledRelativeScalingFactor: number }[] }[] };
      tamperedFactor.families[2].scales[1].modeledRelativeScalingFactor += 0.000001;
      const t1 = wb.verifyReportIntegrity(tamperedFactor as unknown as MultiscaleDifferentiationReport);
      assert(!t1.ok && t1.code === "MULTISCALE_REPORT_TAMPER", "factor tamper rejected");

      const tamperedFlag = clone(report) as unknown as { families: { scales: { evidenceOnly: boolean }[] }[] };
      tamperedFlag.families[0].scales[0].evidenceOnly = false;
      const t2 = wb.verifyReportIntegrity(tamperedFlag as unknown as MultiscaleDifferentiationReport);
      assert(!t2.ok && t2.code === "MULTISCALE_REPORT_TAMPER", "evidenceOnly tamper rejected");

      const text = JSON.stringify(report);
      const idx = text.indexOf('"int-gram"');
      assert(idx > 0, "tamper target present");
      const oneByte = text.slice(0, idx + 1) + "X" + text.slice(idx + 2);
      assert(oneByte.length === text.length && oneByte !== text, "exactly one byte changed");
      const t3 = wb.verifyReportIntegrity(JSON.parse(oneByte) as MultiscaleDifferentiationReport);
      assert(!t3.ok && t3.code === "MULTISCALE_REPORT_TAMPER", "1-byte tamper rejected");

      const tamperedCpu = clone(report) as unknown as { families: { cpuLiveBaseline: { verifiedOutcomes: number } }[] };
      tamperedCpu.families[1].cpuLiveBaseline.verifiedOutcomes = 99;
      const t4 = wb.verifyReportIntegrity(tamperedCpu as unknown as MultiscaleDifferentiationReport);
      assert(!t4.ok && t4.code === "MULTISCALE_REPORT_TAMPER", "CPU_LIVE baseline tamper rejected");

      expectMultiscaleError(() => wb.toProofAcceptanceAnnex(tamperedFactor as unknown as MultiscaleDifferentiationReport, { cpuLiveProofSha256: "a".repeat(64) }), "MULTISCALE_REPORT_TAMPER");
      gates.push({
        id: "M6",
        name: "SHA-256 Report Seal & 1-Byte Tamper Rejection",
        pass: true,
        detail:
          "reportSha256 " +
          report.reportSha256.slice(0, 12) +
          "... verified; scaling-factor tamper, evidenceOnly flag tamper, 1-byte family-name tamper and CPU_LIVE baseline tamper all rejected with MULTISCALE_REPORT_TAMPER; annex export from a tampered report rejected",
      });
    }

    // -----------------------------------------------------------------------
    // M7
    // -----------------------------------------------------------------------
    {
      const runtime = new MultiscaleVirtualChipRuntime({ signingSecret: SIGNING_SECRET });
      setActiveMultiscaleVirtualChipRuntime(runtime);
      const alphaOp = runtime.identity.issueToken({ agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const betaAdmin = runtime.identity.issueToken({ agentId: "beta-admin", tenantId: TENANT_B, role: "ADMIN", ttlSeconds: 3600 }).token;
      const alphaAuditor = runtime.identity.issueToken({ agentId: "alpha-auditor", tenantId: TENANT_A, role: "AUDITOR", ttlSeconds: 3600 }).token;
      const base = "http://localhost/api/v1/orchestrator/multiscale-virtual-chip/evaluate";

      assert((await evaluateGetRoute(makeReq(base, "GET", null))).status === 401, "unauthenticated GET 401");
      assert((await evaluatePostRoute(makeReq(base, "POST", null, {}))).status === 401, "unauthenticated POST 401");
      assert((await evaluateGetRoute(makeReq(base, "GET", "aethel_ag_v1.forged.token"))).status === 401, "forged bearer 401");

      const crossGet = await evaluateGetRoute(makeReq(base + "?tenantId=" + TENANT_A, "GET", betaAdmin));
      assert(crossGet.status === 403, "cross-tenant GET 403, got " + String(crossGet.status));
      const crossPost = await evaluatePostRoute(makeReq(base, "POST", betaAdmin, { tenantId: TENANT_A, workloadFamily: "int-sort" }));
      assert(crossPost.status === 403, "cross-tenant POST 403, got " + String(crossPost.status));
      const auditorPost = await evaluatePostRoute(makeReq(base, "POST", alphaAuditor, { workloadFamily: "int-sort" }));
      assert(auditorPost.status === 403, "AUDITOR POST 403, got " + String(auditorPost.status));

      const badFamily = await evaluatePostRoute(makeReq(base, "POST", alphaOp, { workloadFamily: "gpu-fft" }));
      assert(badFamily.status === 422 && errCode(await readJson(badFamily)) === "INVALID_FAMILY", "invalid family 422");
      const noBaseline = await evaluatePostRoute(makeReq(base, "POST", alphaOp, { workloadFamily: "int-sort", includeCpuBaseline: false }));
      assert(noBaseline.status === 422 && errCode(await readJson(noBaseline)) === "CPU_LIVE_BASELINE_REQUIRED", "includeCpuBaseline false 422");

      const getOk = await evaluateGetRoute(makeReq(base, "GET", alphaOp));
      const getBody = await readJson(getOk);
      assert(getOk.status === 200 && getBody.contract === MULTISCALE_VIRTUAL_CHIP_CONTRACT, "GET 200");
      const topo = getBody.topology as Record<string, unknown>;
      assert(topo.CELL !== undefined && topo.CLUSTER !== undefined && topo.GLOBAL !== undefined, "GET topology specs");

      const famRes = await evaluatePostRoute(makeReq(base, "POST", alphaOp, { workloadFamily: "modp-convolution" }));
      const famBody = await readJson(famRes);
      assert(famRes.status === 200 && famBody.mode === "FAMILY", "POST family 200");
      const profile = famBody.profile as MultiscaleFamilyProfile;
      assert(profile.cpuLiveBaseline.substrate === "CPU_LIVE" && profile.cpuLiveBaseline.verified, "POST family CPU_LIVE baseline verified");
      assert(profile.scales.length === 3 && profile.scales.every((s) => s.substrate === "SIMULATION_ONLY" && s.evidenceOnly === true), "POST family 3 SIMULATION_ONLY tiers");
      assert(profile.tenantId === TENANT_A, "POST family tenant scoped");

      const portRes = await evaluatePostRoute(makeReq(base, "POST", alphaOp, {}));
      const portBody = await readJson(portRes);
      assert(portRes.status === 200 && portBody.mode === "PORTFOLIO", "POST portfolio 200");
      const httpReport = portBody.report as MultiscaleDifferentiationReport;
      assert(httpReport.multiscaleProfileCount === 15 && httpReport.cpuLivePortfolioBaseline.verifiedFamilies === 5, "HTTP portfolio 15 profiles, 5/5 verified");
      assert(wb.verifyReportIntegrity(httpReport).ok, "HTTP report integrity");
      assert(deterministicModelProjection(httpReport) === deterministicModelProjection(report), "HTTP model identical to library model");
      gates.push({
        id: "M7",
        name: "Additive HTTP Route Handlers",
        pass: true,
        detail:
          "401 unauthenticated GET/POST and forged bearer; 403 cross-tenant GET/POST and AUDITOR POST; 422 invalid family and includeCpuBaseline: false; 200 GET returns schema, honest boundaries and CELL/CLUSTER/GLOBAL specs; 200 POST family (modp-convolution) and portfolio return real bit-exact CPU_LIVE baselines + SIMULATION_ONLY multiscale differentiation with verified report seal",
      });
    }

    // -----------------------------------------------------------------------
    // M8
    // -----------------------------------------------------------------------
    {
      const repoRoot = process.cwd();
      const expectedFiles = [
        "src/lib/multiscale-virtual-chip/contract.ts",
        "src/lib/multiscale-virtual-chip/evaluator.ts",
        "src/lib/multiscale-virtual-chip/http.ts",
        "src/lib/multiscale-virtual-chip/index.ts",
        "src/app/api/v1/orchestrator/multiscale-virtual-chip/evaluate/route.ts",
        "scripts/check-m194-multiscale-virtual-chip.ts",
        "docs/m194-multiscale-virtual-chip.md",
      ];
      const bannedLayerRe = new RegExp("\\blay" + "er\\b", "i");
      const bannedDiagRe = new RegExp("diag" + "nos", "i");
      const tsAnyRe = new RegExp("(:\\s*an" + "y\\b|<an" + "y>|\\bas\\s+an" + "y\\b)");
      let bannedHits = 0;
      let anyHits = 0;
      for (const rel of expectedFiles) {
        const abs = path.join(repoRoot, rel);
        assert(fs.existsSync(abs), "Expected M194 file missing: " + rel);
        const content = fs.readFileSync(abs, "utf8");
        if (bannedLayerRe.test(content) || bannedDiagRe.test(content)) bannedHits += 1;
        if (rel.endsWith(".ts") && tsAnyRe.test(content)) anyHits += 1;
      }
      if (!isMilestoneRegressionMode()) {
        const status = execSync("git status --porcelain", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        const modifiedTracked = status.filter((l) => !l.startsWith("??") && !l.startsWith("A ") && !l.endsWith("tsconfig.tsbuildinfo"));
        assert(modifiedTracked.length === 0, "Strictly additive PR must modify 0 tracked files: " + modifiedTracked.join(", "));
        const diffNames = execSync("git diff --name-status origin/main", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        assert(diffNames.every((l) => l.startsWith("A")), "Diff vs origin/main must contain only added files: " + diffNames.join(", "));
      }
      assert(bannedHits === 0, "Banned terms found in M194 files");
      assert(anyHits === 0, "TypeScript any found in M194 files");
      assert(BOUNDARY_STRIP.includes("CPU is the sole live customer execution substrate"), "Boundary strip CPU_LIVE honesty");
      gates.push({
        id: "M8",
        name: "Sealed-Path, Banned-Term, TS any & Honest-Scope Self-Check",
        pass: true,
        detail: "0 modified/deleted tracked files, only additive files vs origin/main, 0 banned terms, 0 TS any across all 7 M194 files; honest boundary strip intact",
      });
    }

    console.log("=== M194 Multiscale Virtual Silicon Differentiation Workbench: Cell -> Cluster -> Global (M1-M8) ===");
    for (const g of gates) console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    for (const s of summary) console.log(s);
    const passed = gates.filter((g) => g.pass).length;
    console.log("RESULT: " + String(passed) + "/8 PASS");
    if (passed !== 8 || gates.length !== 8) process.exitCode = 1;
  } finally {
    setActiveMultiscaleVirtualChipRuntime(null);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M194 VERIFICATION FAILED:", err);
  process.exit(1);
});
