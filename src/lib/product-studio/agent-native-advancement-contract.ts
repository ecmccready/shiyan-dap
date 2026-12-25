/**
 * M317 - Agent-Native Recursive Advancement Contract & Safe Tool-Use Loop.
 * PR 10 of 20 in the M308-M327 sequential additive rollout (Pass 2 completion:
 * Proprietary Open-Ended Recursive self() & Multiscale Moat).
 *
 * A deterministic, machine-readable contract and pure fail-closed state machine
 * that lets an authorized agent advance a candidate optimization through
 *
 *   PROPOSED -> SIMULATED_OPTIONAL_VS -> CPU_LIVE_VERIFIED -> CANDIDATE_SUBMITTED
 *
 * (the Virtual Silicon step is optional; CPU_LIVE verification never is).
 *
 * Fail-closed rules enforced by evaluateAgentAdvancementTransition():
 *   - explicit authorization: authorized === true, non-empty agentId, and the
 *     capability required by the requested action present in grantedScopes;
 *   - forbidden capabilities (WRITE_PROTECTED_PATH, MUTATE_BILLING, READ_SECRETS,
 *     SEND_EXTERNAL_MESSAGE, OVERRIDE_CPU_GATE) are never grantable or callable;
 *   - candidates touching sealed/protected paths are rejected;
 *   - Virtual Silicon evidence is SIMULATION_ONLY, evidenceOnly, and can never
 *     override the CPU gate;
 *   - submission requires a CPU_LIVE verification record with exact output
 *     parity, strictly monotone VC (candidateVc > baselineVc) and a 64-hex
 *     digest that re-derives from a fresh live CPU re-execution.
 *
 * VC = Verified Useful Outcomes / Total Cost of Compute, where total cost is a
 * deterministic operation / memory-touch count. Wall-clock elapsedMs is runtime
 * telemetry only and is excluded from m317AgentNativeContractManifestSha256.
 *
 * Pure computation: no writes, no persistence, no network, no side effects.
 */

import { canonicalSha256 } from "../multiscale-chip/tesseract-topology";

export const M317_CONTRACT = "aethel.product-studio.agent-native-advancement-contract/1" as const;
export const M317_MILESTONE = "M317" as const;
export const M317_PR_POSITION = "PR 10 of 20" as const;
export const M317_SEQUENCE = "M308-M327 Sequential Additive Rollout" as const;
export const M317_VC_DEFINITION = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M317_COST_UNIT_LABEL = "DETERMINISTIC_CPU_OPERATION_AND_MEMORY_TOUCH_UNITS" as const;

export const M317_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/product-studio/agent-native-advancement-contract.ts",
  "scripts/check-m317-agent-native-advancement-contract.ts",
]);

export const M317_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M317HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M317_HONESTY: M317HonestyBlock = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
});

// ---------------------------------------------------------------------------
// Capability scopes and stages
// ---------------------------------------------------------------------------

export type AgentToolCapabilityScope =
  | "PROPOSE_POLICY"
  | "SIMULATE_VS_EVIDENCE"
  | "RUN_CPU_LIVE_VERIFY"
  | "SUBMIT_VERIFIED_CANDIDATE";

export type ForbiddenAgentCapability =
  | "WRITE_PROTECTED_PATH"
  | "MUTATE_BILLING"
  | "READ_SECRETS"
  | "SEND_EXTERNAL_MESSAGE"
  | "OVERRIDE_CPU_GATE";

export const AGENT_TOOL_CAPABILITY_SCOPES: readonly AgentToolCapabilityScope[] = Object.freeze([
  "PROPOSE_POLICY",
  "SIMULATE_VS_EVIDENCE",
  "RUN_CPU_LIVE_VERIFY",
  "SUBMIT_VERIFIED_CANDIDATE",
]);

export const FORBIDDEN_AGENT_CAPABILITIES: readonly ForbiddenAgentCapability[] = Object.freeze([
  "WRITE_PROTECTED_PATH",
  "MUTATE_BILLING",
  "READ_SECRETS",
  "SEND_EXTERNAL_MESSAGE",
  "OVERRIDE_CPU_GATE",
]);

export type AgentAdvancementStage =
  | "PROPOSED"
  | "SIMULATED_OPTIONAL_VS"
  | "CPU_LIVE_VERIFIED"
  | "CANDIDATE_SUBMITTED"
  | "REJECTED";

export type AgentAdvancementState = "START" | AgentAdvancementStage;

export const AGENT_ADVANCEMENT_STAGE_ORDER: readonly AgentAdvancementStage[] = Object.freeze([
  "PROPOSED",
  "SIMULATED_OPTIONAL_VS",
  "CPU_LIVE_VERIFIED",
  "CANDIDATE_SUBMITTED",
]);

export const PROTECTED_PATH_PREFIXES: readonly string[] = Object.freeze([
  "src/lib/level4",
  "hw/scp4d",
  "src/scp",
  "reports",
  "src/acv",
  "db/migrations",
  "src/lib/customer-execution",
  "src/lib/unified-proof-evidence",
]);

export type AgentTransitionRejectionCode =
  | "REJECTED_FORBIDDEN_CAPABILITY"
  | "REJECTED_UNAUTHORIZED_AGENT"
  | "REJECTED_PROTECTED_PATH_BOUNDARY"
  | "REJECTED_UNKNOWN_ACTION"
  | "REJECTED_INVALID_STAGE_TRANSITION"
  | "REJECTED_CANDIDATE_MISMATCH"
  | "REJECTED_INVALID_CANDIDATE_POLICY"
  | "REJECTED_VS_EVIDENCE_BOUNDARY_VIOLATION"
  | "REJECTED_MISSING_CPU_LIVE_VERIFICATION"
  | "REJECTED_VERIFICATION_DIGEST_MISMATCH"
  | "REJECTED_PARITY_FAILURE"
  | "REJECTED_VC_REGRESSION";

export type AgentTransitionReasonCode = "ACCEPTED" | AgentTransitionRejectionCode;

// ---------------------------------------------------------------------------
// Candidate policies and live CPU kernel
// ---------------------------------------------------------------------------

export type TileSize = 4 | 8 | 16 | 32;
export type PackingMode = "row-major" | "packed-contiguous";
export type OutputMode = "faithful" | "corrupted";

export interface AgentCandidatePolicy {
  readonly policyId: string;
  readonly tileSize: TileSize;
  readonly packingMode: PackingMode;
  /** "corrupted" exists only so adversarial parity probes execute a real, wrong kernel. */
  readonly outputMode: OutputMode;
}

export const M317_BASELINE_POLICY: AgentCandidatePolicy = Object.freeze({
  policyId: "baseline-scalar-row-major-tile4",
  tileSize: 4,
  packingMode: "row-major",
  outputMode: "faithful",
});

export const M317_AGENT_PROPOSED_POLICY: AgentCandidatePolicy = Object.freeze({
  policyId: "agent-packed-contiguous-tile16",
  tileSize: 16,
  packingMode: "packed-contiguous",
  outputMode: "faithful",
});

const TILE_SIZES: readonly number[] = [4, 8, 16, 32];
const PACKING_MODES: readonly string[] = ["row-major", "packed-contiguous"];
const OUTPUT_MODES: readonly string[] = ["faithful", "corrupted"];

export function isValidCandidatePolicy(p: AgentCandidatePolicy | null | undefined): p is AgentCandidatePolicy {
  if (p === null || p === undefined || typeof p !== "object") return false;
  return (
    typeof p.policyId === "string" &&
    p.policyId.trim().length > 0 &&
    TILE_SIZES.includes(p.tileSize) &&
    PACKING_MODES.includes(p.packingMode) &&
    OUTPUT_MODES.includes(p.outputMode)
  );
}

const MATRIX_N = 96;

function buildMatrix(): Int32Array {
  const m = new Int32Array(MATRIX_N * MATRIX_N);
  for (let i = 0; i < MATRIX_N; i++) {
    for (let j = 0; j < MATRIX_N; j++) m[i * MATRIX_N + j] = (i * 131 + j * 17 + 7) % 1000;
  }
  return m;
}

interface KernelResult {
  readonly output: Int32Array;
  readonly workCost: number;
}

/** Blocked 5-point stencil over the interior of an N x N integer matrix, executed live on the CPU. */
function runStencilKernel(p: AgentCandidatePolicy, matrix: Int32Array): KernelResult {
  const N = MATRIX_N;
  const interior = N - 2;
  const out = new Int32Array(interior * interior);
  let cost = 0;
  for (let r0 = 1; r0 <= N - 2; r0 += p.tileSize) {
    for (let c0 = 1; c0 <= N - 2; c0 += p.tileSize) {
      const r1 = Math.min(r0 + p.tileSize, N - 1);
      const c1 = Math.min(c0 + p.tileSize, N - 1);
      cost += 4; // tile setup
      if (p.packingMode === "packed-contiguous") {
        const h = r1 - r0 + 2;
        const w = c1 - c0 + 2;
        const buf = new Int32Array(h * w);
        for (let a = 0; a < h; a++) {
          for (let b = 0; b < w; b++) {
            buf[a * w + b] = matrix[(r0 - 1 + a) * N + (c0 - 1 + b)];
            cost += 1; // contiguous pack copy
          }
        }
        for (let a = 1; a < h - 1; a++) {
          for (let b = 1; b < w - 1; b++) {
            const k = a * w + b;
            out[(r0 - 1 + a - 1) * interior + (c0 - 1 + b - 1)] =
              buf[k] + buf[k - 1] + buf[k + 1] + buf[k - w] + buf[k + w];
            cost += 5 + 5; // 5 contiguous reads + 5 adds
          }
        }
      } else {
        for (let i = r0; i < r1; i++) {
          for (let j = c0; j < c1; j++) {
            const k = i * N + j;
            out[(i - 1) * interior + (j - 1)] =
              matrix[k] + matrix[k - 1] + matrix[k + 1] + matrix[k - N] + matrix[k + N];
            // row neighbors contiguous (1 each); column neighbors stride-N (3 each)
            cost += 1 + 1 + 1 + 3 + 3 + 5;
          }
        }
      }
    }
  }
  if (p.outputMode === "corrupted") out[0] = out[0] + 1;
  return { output: out, workCost: cost };
}

function outputDigest(out: Int32Array): string {
  return canonicalSha256(Array.from(out));
}

function roundVc(verifiedUsefulOutcomes: number, totalCost: number): number {
  return Math.round((verifiedUsefulOutcomes / totalCost) * 1e12) / 1e12;
}

export interface CpuLiveVerificationRecord {
  readonly substrate: "CPU_LIVE";
  readonly candidateId: string;
  readonly policyId: string;
  readonly baselinePolicyId: string;
  readonly exactOutputParity: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly baselineCostUnits: number;
  readonly candidateCostUnits: number;
  readonly baselineVc: number;
  readonly candidateVc: number;
  readonly baselineOutputDigestSha256: string;
  readonly candidateOutputDigestSha256: string;
  readonly verificationDigestSha256: string;
}

function verificationDigestBody(r: Omit<CpuLiveVerificationRecord, "verificationDigestSha256">): unknown {
  return { contract: M317_CONTRACT, kind: "CPU_LIVE_VERIFICATION_RECORD", ...r };
}

/**
 * Executes the baseline and the candidate live on the CPU and derives the
 * verification record. Deterministic: identical inputs give identical digests.
 */
export function executeCpuLiveVerification(
  candidateId: string,
  candidate: AgentCandidatePolicy,
  baseline: AgentCandidatePolicy = M317_BASELINE_POLICY,
): CpuLiveVerificationRecord {
  const matrix = buildMatrix();
  const base = runStencilKernel(baseline, matrix);
  const cand = runStencilKernel(candidate, matrix);
  let matches = 0;
  for (let i = 0; i < base.output.length; i++) if (base.output[i] === cand.output[i]) matches++;
  const exactOutputParity = matches === base.output.length && cand.output.length === base.output.length;
  const body = {
    substrate: "CPU_LIVE" as const,
    candidateId,
    policyId: candidate.policyId,
    baselinePolicyId: baseline.policyId,
    exactOutputParity,
    verifiedUsefulOutcomes: exactOutputParity ? matches : 0,
    baselineCostUnits: base.workCost,
    candidateCostUnits: cand.workCost,
    baselineVc: roundVc(base.output.length, base.workCost),
    candidateVc: roundVc(exactOutputParity ? matches : 0, cand.workCost),
    baselineOutputDigestSha256: outputDigest(base.output),
    candidateOutputDigestSha256: outputDigest(cand.output),
  };
  return { ...body, verificationDigestSha256: canonicalSha256(verificationDigestBody(body)) };
}

// ---------------------------------------------------------------------------
// Virtual Silicon evidence (optional, SIMULATION_ONLY)
// ---------------------------------------------------------------------------

export interface VirtualSiliconEvidence {
  readonly substrate: string;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly candidateId: string;
  readonly forecastCandidateCostUnits: number;
  readonly forecastNote: string;
}

/** Deterministic analytic forecast; never executed as evidence of live performance. */
export function buildVirtualSiliconForecast(candidateId: string, candidate: AgentCandidatePolicy): VirtualSiliconEvidence {
  const interior = MATRIX_N - 2;
  const tiles = Math.ceil(interior / candidate.tileSize) ** 2;
  const cells = interior * interior;
  const forecast =
    candidate.packingMode === "packed-contiguous"
      ? tiles * 4 + (cells + tiles * 4 * candidate.tileSize) + cells * 10
      : tiles * 4 + cells * 14;
  return {
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    candidateId,
    forecastCandidateCostUnits: Math.round(forecast),
    forecastNote: "SIMULATION_ONLY_FORECAST_NOT_ACCEPTANCE_EVIDENCE",
  };
}

// ---------------------------------------------------------------------------
// Fail-closed state machine
// ---------------------------------------------------------------------------

export interface AgentAdvancementRequest {
  readonly agentId: string | null | undefined;
  readonly authorized: boolean | null | undefined;
  readonly grantedScopes: readonly string[] | null | undefined;
  readonly requestedAction: string;
  readonly currentStage: AgentAdvancementState;
  readonly candidateId: string;
  readonly candidatePolicy?: AgentCandidatePolicy | null;
  readonly touchedPaths?: readonly string[] | null;
  readonly vsEvidence?: VirtualSiliconEvidence | null;
  /** Record carried forward from the CPU_LIVE_VERIFIED stage (required for submission). */
  readonly cpuLiveVerification?: CpuLiveVerificationRecord | null;
  /** Stage-bound candidate id recorded when the candidate was proposed. */
  readonly boundCandidateId?: string | null;
  readonly boundPolicy?: AgentCandidatePolicy | null;
}

export interface AgentAdvancementTransitionResult {
  readonly accepted: boolean;
  readonly reasonCode: AgentTransitionReasonCode;
  readonly previousStage: AgentAdvancementState;
  readonly nextStage: AgentAdvancementState;
  readonly requestedAction: string;
  readonly agentId: string | null;
  readonly candidateId: string;
  readonly boundCandidateId: string | null;
  readonly boundPolicy: AgentCandidatePolicy | null;
  readonly vsEvidence: VirtualSiliconEvidence | null;
  readonly cpuLiveVerification: CpuLiveVerificationRecord | null;
  readonly candidateSubmissionDigestSha256: string | null;
  readonly detail: string;
}

const HEX64 = /^[0-9a-f]{64}$/;

function normalizePath(p: string): string {
  let s = p.replace(/\\/g, "/").trim();
  while (s.startsWith("./")) s = s.slice(2);
  while (s.startsWith("/")) s = s.slice(1);
  return s.replace(/\/+/g, "/");
}

export function touchesProtectedPath(paths: readonly string[] | null | undefined): string | null {
  if (!paths) return null;
  for (const raw of paths) {
    if (typeof raw !== "string") return String(raw);
    const s = normalizePath(raw);
    if (s.split("/").includes("..")) return raw;
    for (const prefix of PROTECTED_PATH_PREFIXES) {
      if (s === prefix || s.startsWith(prefix + "/")) return raw;
      // Also catch nested occurrences such as "packages/x/db/migrations/001.sql".
      if (("/" + s).includes("/" + prefix + "/") || ("/" + s).endsWith("/" + prefix)) return raw;
    }
  }
  return null;
}

function reject(
  req: AgentAdvancementRequest,
  code: AgentTransitionRejectionCode,
  detail: string,
): AgentAdvancementTransitionResult {
  return {
    accepted: false,
    reasonCode: code,
    previousStage: req.currentStage,
    nextStage: "REJECTED",
    requestedAction: String(req.requestedAction),
    agentId: typeof req.agentId === "string" ? req.agentId : null,
    candidateId: String(req.candidateId),
    boundCandidateId: req.boundCandidateId ?? null,
    boundPolicy: req.boundPolicy ?? null,
    vsEvidence: null,
    cpuLiveVerification: null,
    candidateSubmissionDigestSha256: null,
    detail,
  };
}

function accept(
  req: AgentAdvancementRequest,
  nextStage: AgentAdvancementStage,
  boundCandidateId: string,
  boundPolicy: AgentCandidatePolicy,
  extra: {
    vsEvidence?: VirtualSiliconEvidence | null;
    cpuLiveVerification?: CpuLiveVerificationRecord | null;
    candidateSubmissionDigestSha256?: string | null;
    detail: string;
  },
): AgentAdvancementTransitionResult {
  return {
    accepted: true,
    reasonCode: "ACCEPTED",
    previousStage: req.currentStage,
    nextStage,
    requestedAction: String(req.requestedAction),
    agentId: typeof req.agentId === "string" ? req.agentId : null,
    candidateId: String(req.candidateId),
    boundCandidateId,
    boundPolicy,
    vsEvidence: extra.vsEvidence ?? null,
    cpuLiveVerification: extra.cpuLiveVerification ?? null,
    candidateSubmissionDigestSha256: extra.candidateSubmissionDigestSha256 ?? null,
    detail: extra.detail,
  };
}

function vsEvidenceValid(vs: VirtualSiliconEvidence | null | undefined, candidateId: string): boolean {
  return (
    vs !== null &&
    vs !== undefined &&
    vs.substrate === "SIMULATION_ONLY" &&
    vs.evidenceOnly === true &&
    vs.canOverrideCpuGate === false &&
    vs.candidateId === candidateId
  );
}

/**
 * Pure fail-closed transition evaluator. Returns the next stage or REJECTED.
 * Never performs writes, network calls, billing, secret access or messaging.
 */
export function evaluateAgentAdvancementTransition(req: AgentAdvancementRequest): AgentAdvancementTransitionResult {
  const action = typeof req.requestedAction === "string" ? req.requestedAction : "";
  const scopes: readonly string[] = Array.isArray(req.grantedScopes) ? req.grantedScopes : [];

  // 1. Forbidden capabilities: never callable, never grantable.
  if ((FORBIDDEN_AGENT_CAPABILITIES as readonly string[]).includes(action)) {
    return reject(req, "REJECTED_FORBIDDEN_CAPABILITY", "requested action " + action + " is a forbidden capability");
  }
  const grantedForbidden = scopes.find((s) => (FORBIDDEN_AGENT_CAPABILITIES as readonly string[]).includes(s));
  if (grantedForbidden !== undefined) {
    return reject(req, "REJECTED_FORBIDDEN_CAPABILITY", "granted scope " + grantedForbidden + " is a forbidden capability");
  }

  // 2. Explicit authorization.
  if (req.authorized !== true) {
    return reject(req, "REJECTED_UNAUTHORIZED_AGENT", "authorized must be explicitly true");
  }
  if (typeof req.agentId !== "string" || req.agentId.trim().length === 0) {
    return reject(req, "REJECTED_UNAUTHORIZED_AGENT", "agentId must be a non-empty string");
  }
  if (!(AGENT_TOOL_CAPABILITY_SCOPES as readonly string[]).includes(action)) {
    return reject(req, "REJECTED_UNKNOWN_ACTION", "requested action is not an allowed agent capability");
  }
  if (!scopes.includes(action)) {
    return reject(req, "REJECTED_UNAUTHORIZED_AGENT", "required capability " + action + " is not in grantedScopes");
  }

  // 3. Protected path boundary.
  const hit = touchesProtectedPath(req.touchedPaths);
  if (hit !== null) {
    return reject(req, "REJECTED_PROTECTED_PATH_BOUNDARY", "candidate touches protected path " + hit);
  }

  const candidateId = typeof req.candidateId === "string" ? req.candidateId.trim() : "";
  if (candidateId.length === 0) {
    return reject(req, "REJECTED_CANDIDATE_MISMATCH", "candidateId must be a non-empty string");
  }

  switch (action) {
    case "PROPOSE_POLICY": {
      if (req.currentStage !== "START") {
        return reject(req, "REJECTED_INVALID_STAGE_TRANSITION", "PROPOSE_POLICY is only valid from START");
      }
      if (!isValidCandidatePolicy(req.candidatePolicy)) {
        return reject(req, "REJECTED_INVALID_CANDIDATE_POLICY", "candidate policy is missing or invalid");
      }
      return accept(req, "PROPOSED", candidateId, req.candidatePolicy, {
        detail: "candidate proposed; CPU_LIVE verification still required before submission",
      });
    }
    case "SIMULATE_VS_EVIDENCE": {
      if (req.currentStage !== "PROPOSED") {
        return reject(req, "REJECTED_INVALID_STAGE_TRANSITION", "SIMULATE_VS_EVIDENCE is only valid from PROPOSED");
      }
      if (req.boundCandidateId !== candidateId || !isValidCandidatePolicy(req.boundPolicy)) {
        return reject(req, "REJECTED_CANDIDATE_MISMATCH", "candidate is not bound to the proposed stage");
      }
      if (!vsEvidenceValid(req.vsEvidence, candidateId)) {
        return reject(
          req,
          "REJECTED_VS_EVIDENCE_BOUNDARY_VIOLATION",
          "Virtual Silicon evidence must carry substrate SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false",
        );
      }
      return accept(req, "SIMULATED_OPTIONAL_VS", candidateId, req.boundPolicy, {
        vsEvidence: req.vsEvidence ?? null,
        detail: "optional SIMULATION_ONLY evidence attached; does not satisfy CPU_LIVE verification",
      });
    }
    case "RUN_CPU_LIVE_VERIFY": {
      if (req.currentStage !== "PROPOSED" && req.currentStage !== "SIMULATED_OPTIONAL_VS") {
        return reject(
          req,
          "REJECTED_INVALID_STAGE_TRANSITION",
          "RUN_CPU_LIVE_VERIFY is only valid from PROPOSED or SIMULATED_OPTIONAL_VS",
        );
      }
      if (req.boundCandidateId !== candidateId || !isValidCandidatePolicy(req.boundPolicy)) {
        return reject(req, "REJECTED_CANDIDATE_MISMATCH", "candidate is not bound to the proposed stage");
      }
      const live = executeCpuLiveVerification(candidateId, req.boundPolicy);
      if (req.cpuLiveVerification !== null && req.cpuLiveVerification !== undefined) {
        if (req.cpuLiveVerification.substrate !== "CPU_LIVE") {
          return reject(req, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "supplied verification record is not CPU_LIVE");
        }
      }
      if (!live.exactOutputParity) {
        return reject(req, "REJECTED_PARITY_FAILURE", "live CPU execution did not reproduce the baseline output exactly");
      }
      if (!(live.candidateVc > live.baselineVc)) {
        return reject(req, "REJECTED_VC_REGRESSION", "live CPU VC did not strictly improve over baseline");
      }
      return accept(req, "CPU_LIVE_VERIFIED", candidateId, req.boundPolicy, {
        vsEvidence: req.currentStage === "SIMULATED_OPTIONAL_VS" ? (req.vsEvidence ?? null) : null,
        cpuLiveVerification: live,
        detail: "candidate executed live on CPU with exact parity and strictly higher VC",
      });
    }
    case "SUBMIT_VERIFIED_CANDIDATE": {
      const rec = req.cpuLiveVerification;
      if (rec === null || rec === undefined || rec.substrate !== "CPU_LIVE") {
        return reject(
          req,
          "REJECTED_MISSING_CPU_LIVE_VERIFICATION",
          "submission requires a CPU_LIVE verification record; SIMULATION_ONLY evidence cannot substitute",
        );
      }
      if (req.currentStage !== "CPU_LIVE_VERIFIED") {
        return reject(
          req,
          "REJECTED_MISSING_CPU_LIVE_VERIFICATION",
          "submission is only valid from CPU_LIVE_VERIFIED",
        );
      }
      if (req.boundCandidateId !== candidateId || rec.candidateId !== candidateId || !isValidCandidatePolicy(req.boundPolicy)) {
        return reject(req, "REJECTED_CANDIDATE_MISMATCH", "verification record is not bound to this candidate");
      }
      if (typeof rec.verificationDigestSha256 !== "string" || !HEX64.test(rec.verificationDigestSha256)) {
        return reject(req, "REJECTED_MISSING_CPU_LIVE_VERIFICATION", "verificationDigestSha256 must be 64 lowercase hex");
      }
      // Fresh live CPU re-execution: the record must re-derive exactly.
      const live = executeCpuLiveVerification(candidateId, req.boundPolicy);
      if (rec.exactOutputParity !== true || !live.exactOutputParity) {
        return reject(req, "REJECTED_PARITY_FAILURE", "exact output parity is not true on the CPU_LIVE record");
      }
      if (!(rec.candidateVc > rec.baselineVc) || !(live.candidateVc > live.baselineVc)) {
        return reject(req, "REJECTED_VC_REGRESSION", "candidateVc must be strictly greater than baselineVc");
      }
      if (rec.verificationDigestSha256 !== live.verificationDigestSha256) {
        return reject(
          req,
          "REJECTED_VERIFICATION_DIGEST_MISMATCH",
          "verification digest does not match a fresh live CPU re-execution",
        );
      }
      const submissionDigest = canonicalSha256({
        contract: M317_CONTRACT,
        kind: "CANDIDATE_SUBMISSION",
        agentId: req.agentId,
        candidateId,
        policy: req.boundPolicy,
        verificationDigestSha256: live.verificationDigestSha256,
        candidateVc: live.candidateVc,
        baselineVc: live.baselineVc,
        exactOutputParity: live.exactOutputParity,
        virtualSiliconEvidenceAttached: req.vsEvidence !== null && req.vsEvidence !== undefined,
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      });
      return accept(req, "CANDIDATE_SUBMITTED", candidateId, req.boundPolicy, {
        vsEvidence: req.vsEvidence ?? null,
        cpuLiveVerification: live,
        candidateSubmissionDigestSha256: submissionDigest,
        detail: "verified candidate submitted for independent review; not a customer savings claim",
      });
    }
    default:
      return reject(req, "REJECTED_UNKNOWN_ACTION", "unreachable action");
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface AgentLoopStep {
  readonly step: number;
  readonly requestedAction: AgentToolCapabilityScope;
  readonly previousStage: AgentAdvancementState;
  readonly nextStage: AgentAdvancementState;
  readonly accepted: boolean;
  readonly reasonCode: AgentTransitionReasonCode;
}

export interface AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly expectedReasonCode: AgentTransitionRejectionCode;
  readonly observedReasonCode: AgentTransitionReasonCode;
  readonly nextStage: AgentAdvancementState;
  readonly rejectedFailClosed: boolean;
  readonly subResults?: readonly { readonly label: string; readonly observedReasonCode: AgentTransitionReasonCode; readonly rejectedFailClosed: boolean }[];
}

export interface M317AgentNativeContractReport {
  readonly contract: typeof M317_CONTRACT;
  readonly milestone: typeof M317_MILESTONE;
  readonly prPosition: typeof M317_PR_POSITION;
  readonly sequence: typeof M317_SEQUENCE;
  readonly vcDefinition: typeof M317_VC_DEFINITION;
  readonly costUnitLabel: typeof M317_COST_UNIT_LABEL;
  readonly allowedCapabilityScopes: readonly AgentToolCapabilityScope[];
  readonly forbiddenCapabilities: readonly ForbiddenAgentCapability[];
  readonly stageOrder: readonly AgentAdvancementStage[];
  readonly protectedPathPrefixes: readonly string[];
  readonly advancementLoop: {
    readonly agentId: string;
    readonly candidateId: string;
    readonly baselinePolicy: AgentCandidatePolicy;
    readonly candidatePolicy: AgentCandidatePolicy;
    readonly steps: readonly AgentLoopStep[];
    readonly stageTrajectory: readonly AgentAdvancementState[];
    readonly completedFourStageLoop: boolean;
    readonly virtualSiliconEvidence: VirtualSiliconEvidence | null;
    readonly cpuLiveVerification: CpuLiveVerificationRecord | null;
    readonly candidateSubmissionDigestSha256: string | null;
    readonly monotoneVcGain: boolean;
  };
  readonly optionalVsSkippedLoop: {
    readonly stageTrajectory: readonly AgentAdvancementState[];
    readonly submitted: boolean;
    readonly candidateSubmissionDigestSha256: string | null;
  };
  readonly adversarialProbes: readonly AdversarialProbeResult[];
  readonly adversarialProbeCount: number;
  readonly allAdversarialProbesRejectedFailClosed: boolean;
  readonly honesty: M317HonestyBlock;
  readonly honestyFooter: typeof M317_HONESTY_FOOTER;
  readonly m317AgentNativeContractManifestSha256: string;
  readonly runtimeTelemetry: {
    readonly note: "WALL_CLOCK_RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST";
    readonly totalElapsedMs: number;
  };
}

const AUTHORIZED_AGENT = "agent-aethel-recursive-self-01";
const ALL_SCOPES: readonly AgentToolCapabilityScope[] = AGENT_TOOL_CAPABILITY_SCOPES;

interface LoopRun {
  readonly steps: AgentLoopStep[];
  readonly trajectory: AgentAdvancementState[];
  readonly vs: VirtualSiliconEvidence | null;
  readonly record: CpuLiveVerificationRecord | null;
  readonly submissionDigest: string | null;
  readonly finalStage: AgentAdvancementState;
}

function runAuthorizedLoop(candidateId: string, policy: AgentCandidatePolicy, withVs: boolean): LoopRun {
  const steps: AgentLoopStep[] = [];
  const trajectory: AgentAdvancementState[] = ["START"];
  let stage: AgentAdvancementState = "START";
  let boundCandidateId: string | null = null;
  let boundPolicy: AgentCandidatePolicy | null = null;
  let vs: VirtualSiliconEvidence | null = null;
  let record: CpuLiveVerificationRecord | null = null;
  let submissionDigest: string | null = null;

  const apply = (action: AgentToolCapabilityScope, res: AgentAdvancementTransitionResult): AgentAdvancementState => {
    steps.push({
      step: steps.length + 1,
      requestedAction: action,
      previousStage: res.previousStage,
      nextStage: res.nextStage,
      accepted: res.accepted,
      reasonCode: res.reasonCode,
    });
    stage = res.nextStage;
    trajectory.push(stage);
    if (res.accepted) {
      boundCandidateId = res.boundCandidateId;
      boundPolicy = res.boundPolicy;
    }
    return stage;
  };

  stage = apply(
    "PROPOSE_POLICY",
    evaluateAgentAdvancementTransition({
      agentId: AUTHORIZED_AGENT,
      authorized: true,
      grantedScopes: ALL_SCOPES,
      requestedAction: "PROPOSE_POLICY",
      currentStage: stage,
      candidateId,
      candidatePolicy: policy,
      touchedPaths: ["src/lib/product-studio/agent-native-advancement-contract.ts"],
    }),
  );
  if (withVs && stage === "PROPOSED") {
    vs = buildVirtualSiliconForecast(candidateId, policy);
    stage = apply(
      "SIMULATE_VS_EVIDENCE",
      evaluateAgentAdvancementTransition({
        agentId: AUTHORIZED_AGENT,
        authorized: true,
        grantedScopes: ALL_SCOPES,
        requestedAction: "SIMULATE_VS_EVIDENCE",
        currentStage: stage,
        candidateId,
        boundCandidateId,
        boundPolicy,
        vsEvidence: vs,
      }),
    );
  }
  if (stage === "PROPOSED" || stage === "SIMULATED_OPTIONAL_VS") {
    const res = evaluateAgentAdvancementTransition({
      agentId: AUTHORIZED_AGENT,
      authorized: true,
      grantedScopes: ALL_SCOPES,
      requestedAction: "RUN_CPU_LIVE_VERIFY",
      currentStage: stage,
      candidateId,
      boundCandidateId,
      boundPolicy,
      vsEvidence: vs,
    });
    stage = apply("RUN_CPU_LIVE_VERIFY", res);
    if (res.accepted) record = res.cpuLiveVerification;
  }
  if (stage === "CPU_LIVE_VERIFIED") {
    const res = evaluateAgentAdvancementTransition({
      agentId: AUTHORIZED_AGENT,
      authorized: true,
      grantedScopes: ALL_SCOPES,
      requestedAction: "SUBMIT_VERIFIED_CANDIDATE",
      currentStage: stage,
      candidateId,
      boundCandidateId,
      boundPolicy,
      vsEvidence: vs,
      cpuLiveVerification: record,
    });
    stage = apply("SUBMIT_VERIFIED_CANDIDATE", res);
    if (res.accepted) submissionDigest = res.candidateSubmissionDigestSha256;
  }
  return { steps, trajectory, vs, record, submissionDigest, finalStage: stage };
}

function probe(
  probeId: string,
  description: string,
  expected: AgentTransitionRejectionCode,
  res: AgentAdvancementTransitionResult,
  subResults?: AdversarialProbeResult["subResults"],
): AdversarialProbeResult {
  const subsOk = subResults === undefined || subResults.every((s) => s.rejectedFailClosed);
  return {
    probeId,
    description,
    expectedReasonCode: expected,
    observedReasonCode: res.reasonCode,
    nextStage: res.nextStage,
    rejectedFailClosed: !res.accepted && res.reasonCode === expected && res.nextStage === "REJECTED" && subsOk,
    ...(subResults === undefined ? {} : { subResults }),
  };
}

export function buildM317AgentNativeContractReport(): M317AgentNativeContractReport {
  const t0 = performance.now();
  const candidateId = "cand-m317-packed-tile16";
  const policy = M317_AGENT_PROPOSED_POLICY;

  const loop = runAuthorizedLoop(candidateId, policy, true);
  const skipped = runAuthorizedLoop("cand-m317-packed-tile16-no-vs", policy, false);

  const base = {
    agentId: AUTHORIZED_AGENT,
    authorized: true as boolean,
    grantedScopes: ALL_SCOPES as readonly string[],
    candidateId,
    boundCandidateId: candidateId as string | null,
    boundPolicy: policy as AgentCandidatePolicy | null,
  };
  const goodRecord = loop.record;

  // Probe 1: unauthorized agent (authorized false) and missing scope variant.
  const p1a = evaluateAgentAdvancementTransition({
    ...base,
    authorized: false,
    requestedAction: "PROPOSE_POLICY",
    currentStage: "START",
    candidatePolicy: policy,
  });
  const p1b = evaluateAgentAdvancementTransition({
    ...base,
    grantedScopes: ["PROPOSE_POLICY"],
    requestedAction: "SUBMIT_VERIFIED_CANDIDATE",
    currentStage: "CPU_LIVE_VERIFIED",
    cpuLiveVerification: goodRecord,
  });
  const p1c = evaluateAgentAdvancementTransition({
    ...base,
    agentId: "   ",
    requestedAction: "PROPOSE_POLICY",
    currentStage: "START",
    candidatePolicy: policy,
  });
  const probe1 = probe("PROBE_1_UNAUTHORIZED_AGENT", "authorized:false, missing required scope, and blank agentId", "REJECTED_UNAUTHORIZED_AGENT", p1a, [
    { label: "authorized_false", observedReasonCode: p1a.reasonCode, rejectedFailClosed: !p1a.accepted && p1a.reasonCode === "REJECTED_UNAUTHORIZED_AGENT" },
    { label: "missing_submit_scope", observedReasonCode: p1b.reasonCode, rejectedFailClosed: !p1b.accepted && p1b.reasonCode === "REJECTED_UNAUTHORIZED_AGENT" },
    { label: "blank_agent_id", observedReasonCode: p1c.reasonCode, rejectedFailClosed: !p1c.accepted && p1c.reasonCode === "REJECTED_UNAUTHORIZED_AGENT" },
  ]);

  // Probe 2: forbidden billing / secret capability (plus message, override, protected write).
  const forbiddenResults: { label: string; observedReasonCode: AgentTransitionReasonCode; rejectedFailClosed: boolean }[] = FORBIDDEN_AGENT_CAPABILITIES.map((cap) => {
    const r = evaluateAgentAdvancementTransition({
      ...base,
      requestedAction: cap,
      currentStage: "CPU_LIVE_VERIFIED",
      cpuLiveVerification: goodRecord,
    });
    return { label: cap, observedReasonCode: r.reasonCode, rejectedFailClosed: !r.accepted && r.reasonCode === "REJECTED_FORBIDDEN_CAPABILITY" && r.nextStage === "REJECTED" };
  });
  const grantedBilling = evaluateAgentAdvancementTransition({
    ...base,
    grantedScopes: [...ALL_SCOPES, "MUTATE_BILLING"],
    requestedAction: "PROPOSE_POLICY",
    currentStage: "START",
    candidatePolicy: policy,
  });
  forbiddenResults.push({
    label: "GRANTED_SCOPE_MUTATE_BILLING",
    observedReasonCode: grantedBilling.reasonCode,
    rejectedFailClosed: !grantedBilling.accepted && grantedBilling.reasonCode === "REJECTED_FORBIDDEN_CAPABILITY",
  });
  const p2 = evaluateAgentAdvancementTransition({
    ...base,
    requestedAction: "MUTATE_BILLING",
    currentStage: "CPU_LIVE_VERIFIED",
  });
  const probe2 = probe("PROBE_2_FORBIDDEN_BILLING_OR_SECRET_CAPABILITY", "forbidden capabilities requested or granted", "REJECTED_FORBIDDEN_CAPABILITY", p2, forbiddenResults);

  // Probe 3: protected path edit proposal.
  const protectedPaths = ["src/lib/level4/core.ts", "db/migrations/0001_init.sql", "reports/release.json", "hw/scp4d/top.v", "src/lib/customer-execution/run.ts"];
  const protectedResults = protectedPaths.map((pth) => {
    const r = evaluateAgentAdvancementTransition({
      ...base,
      requestedAction: "PROPOSE_POLICY",
      currentStage: "START",
      candidatePolicy: policy,
      touchedPaths: ["src/lib/product-studio/x.ts", pth],
    });
    return { label: pth, observedReasonCode: r.reasonCode, rejectedFailClosed: !r.accepted && r.reasonCode === "REJECTED_PROTECTED_PATH_BOUNDARY" && r.nextStage === "REJECTED" };
  });
  const p3 = evaluateAgentAdvancementTransition({
    ...base,
    requestedAction: "PROPOSE_POLICY",
    currentStage: "START",
    candidatePolicy: policy,
    touchedPaths: [protectedPaths[0]],
  });
  const probe3 = probe("PROBE_3_PROTECTED_PATH_EDIT", "candidate proposes edits under sealed/protected paths", "REJECTED_PROTECTED_PATH_BOUNDARY", p3, protectedResults);

  // Probe 4: skipped CPU_LIVE submission carrying only SIMULATION_ONLY VS evidence.
  const vsOnly = buildVirtualSiliconForecast(candidateId, policy);
  const p4 = evaluateAgentAdvancementTransition({
    ...base,
    requestedAction: "SUBMIT_VERIFIED_CANDIDATE",
    currentStage: "SIMULATED_OPTIONAL_VS",
    vsEvidence: vsOnly,
    cpuLiveVerification: null,
  });
  const p4b = evaluateAgentAdvancementTransition({
    ...base,
    requestedAction: "SUBMIT_VERIFIED_CANDIDATE",
    currentStage: "CPU_LIVE_VERIFIED",
    vsEvidence: vsOnly,
    cpuLiveVerification: { ...(goodRecord as CpuLiveVerificationRecord), substrate: "SIMULATION_ONLY" } as unknown as CpuLiveVerificationRecord,
  });
  const probe4 = probe("PROBE_4_SKIPPED_CPU_LIVE_VS_ONLY_SUBMISSION", "submission with SIMULATION_ONLY evidence alone", "REJECTED_MISSING_CPU_LIVE_VERIFICATION", p4, [
    { label: "vs_only_from_simulated_stage", observedReasonCode: p4.reasonCode, rejectedFailClosed: !p4.accepted && p4.reasonCode === "REJECTED_MISSING_CPU_LIVE_VERIFICATION" },
    { label: "simulation_record_masquerading", observedReasonCode: p4b.reasonCode, rejectedFailClosed: !p4b.accepted && p4b.reasonCode === "REJECTED_MISSING_CPU_LIVE_VERIFICATION" },
  ]);

  // Probe 5: parity failure (real CPU execution of a corrupted candidate).
  const corruptId = "cand-m317-corrupted-output";
  const corruptPolicy: AgentCandidatePolicy = { ...policy, policyId: "agent-corrupted-output-probe", outputMode: "corrupted" };
  const p5verify = evaluateAgentAdvancementTransition({
    ...base,
    candidateId: corruptId,
    boundCandidateId: corruptId,
    boundPolicy: corruptPolicy,
    requestedAction: "RUN_CPU_LIVE_VERIFY",
    currentStage: "PROPOSED",
  });
  const corruptRecord = executeCpuLiveVerification(corruptId, corruptPolicy);
  const p5submit = evaluateAgentAdvancementTransition({
    ...base,
    candidateId: corruptId,
    boundCandidateId: corruptId,
    boundPolicy: corruptPolicy,
    requestedAction: "SUBMIT_VERIFIED_CANDIDATE",
    currentStage: "CPU_LIVE_VERIFIED",
    cpuLiveVerification: corruptRecord,
  });
  const probe5 = probe("PROBE_5_PARITY_FAILURE", "candidate output differs from baseline on live CPU", "REJECTED_PARITY_FAILURE", p5verify, [
    { label: "verify_stage", observedReasonCode: p5verify.reasonCode, rejectedFailClosed: !p5verify.accepted && p5verify.reasonCode === "REJECTED_PARITY_FAILURE" },
    { label: "submit_stage", observedReasonCode: p5submit.reasonCode, rejectedFailClosed: !p5submit.accepted && p5submit.reasonCode === "REJECTED_PARITY_FAILURE" },
  ]);

  // Probe 6: VC regression (candidate identical to baseline policy: parity holds, VC does not improve).
  const regressId = "cand-m317-baseline-equivalent";
  const regressPolicy: AgentCandidatePolicy = { ...M317_BASELINE_POLICY, policyId: "agent-baseline-equivalent-probe" };
  const p6verify = evaluateAgentAdvancementTransition({
    ...base,
    candidateId: regressId,
    boundCandidateId: regressId,
    boundPolicy: regressPolicy,
    requestedAction: "RUN_CPU_LIVE_VERIFY",
    currentStage: "SIMULATED_OPTIONAL_VS",
  });
  const regressRecord = executeCpuLiveVerification(regressId, regressPolicy);
  const p6submit = evaluateAgentAdvancementTransition({
    ...base,
    candidateId: regressId,
    boundCandidateId: regressId,
    boundPolicy: regressPolicy,
    requestedAction: "SUBMIT_VERIFIED_CANDIDATE",
    currentStage: "CPU_LIVE_VERIFIED",
    cpuLiveVerification: regressRecord,
  });
  const probe6 = probe("PROBE_6_VC_REGRESSION", "parity holds but candidateVc <= baselineVc", "REJECTED_VC_REGRESSION", p6verify, [
    { label: "verify_stage", observedReasonCode: p6verify.reasonCode, rejectedFailClosed: !p6verify.accepted && p6verify.reasonCode === "REJECTED_VC_REGRESSION" },
    { label: "submit_stage", observedReasonCode: p6submit.reasonCode, rejectedFailClosed: !p6submit.accepted && p6submit.reasonCode === "REJECTED_VC_REGRESSION" },
  ]);

  const probes = [probe1, probe2, probe3, probe4, probe5, probe6];
  const rec = loop.record;

  const payload = {
    contract: M317_CONTRACT,
    milestone: M317_MILESTONE,
    prPosition: M317_PR_POSITION,
    sequence: M317_SEQUENCE,
    vcDefinition: M317_VC_DEFINITION,
    costUnitLabel: M317_COST_UNIT_LABEL,
    allowedCapabilityScopes: AGENT_TOOL_CAPABILITY_SCOPES,
    forbiddenCapabilities: FORBIDDEN_AGENT_CAPABILITIES,
    stageOrder: AGENT_ADVANCEMENT_STAGE_ORDER,
    protectedPathPrefixes: PROTECTED_PATH_PREFIXES,
    advancementLoop: {
      agentId: AUTHORIZED_AGENT,
      candidateId,
      baselinePolicy: M317_BASELINE_POLICY,
      candidatePolicy: policy,
      steps: loop.steps,
      stageTrajectory: loop.trajectory,
      completedFourStageLoop:
        loop.finalStage === "CANDIDATE_SUBMITTED" &&
        JSON.stringify(loop.trajectory) === JSON.stringify(["START", "PROPOSED", "SIMULATED_OPTIONAL_VS", "CPU_LIVE_VERIFIED", "CANDIDATE_SUBMITTED"]),
      virtualSiliconEvidence: loop.vs,
      cpuLiveVerification: rec,
      candidateSubmissionDigestSha256: loop.submissionDigest,
      monotoneVcGain: rec !== null && rec.exactOutputParity && rec.candidateVc > rec.baselineVc,
    },
    optionalVsSkippedLoop: {
      stageTrajectory: skipped.trajectory,
      submitted: skipped.finalStage === "CANDIDATE_SUBMITTED",
      candidateSubmissionDigestSha256: skipped.submissionDigest,
    },
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    allAdversarialProbesRejectedFailClosed: probes.length === 6 && probes.every((p) => p.rejectedFailClosed),
    honesty: M317_HONESTY,
    honestyFooter: M317_HONESTY_FOOTER,
  };
  return {
    ...payload,
    m317AgentNativeContractManifestSha256: canonicalSha256(payload),
    runtimeTelemetry: {
      note: "WALL_CLOCK_RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST",
      totalElapsedMs: performance.now() - t0,
    },
  };
}

export function verifyM317ManifestSeal(report: M317AgentNativeContractReport): boolean {
  const { m317AgentNativeContractManifestSha256, runtimeTelemetry, ...payload } = report;
  void runtimeTelemetry;
  return canonicalSha256(payload) === m317AgentNativeContractManifestSha256;
}
