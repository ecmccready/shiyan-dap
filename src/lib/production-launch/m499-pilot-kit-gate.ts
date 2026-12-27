/**
 * M499: Fail-Closed Pilot Kit Tamper & Overclaim Gate.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 2, PR 4 of 5.
 *
 * Runs a control probe plus 14 adversarial probes (fabricated customer savings, live accelerator
 * hardware claim, CPU gate override, billing writes, unlocked acquisition gate, corrupted manifest
 * hashes, removed non-win disclosures, fabricated acceptance, and more) against the M496-M498
 * verifiers and requires 100% fail-closed rejection.
 */
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";
import {
  buildM496PilotAcceptanceEngineManifest,
  decidePilotAcceptance,
  verifyM496PilotAcceptanceEngineManifest,
} from "./m496-pilot-acceptance-engine";
import {
  buildM497BuyerEvalPackageManifest,
  verifyM497BuyerEvalPackageManifest,
} from "./m497-buyer-eval-package";
import {
  buildM498AgentProofPackManifest,
  verifyM498AgentProofPackManifest,
} from "./m498-agent-proof-pack";

export const M499_CONTRACT = "aethel.production-launch.m499-pilot-kit-tamper-overclaim-gate/1" as const;
export const M499_MILESTONE = "M499" as const;
export const M499_PR_POSITION = "Pass 2, PR 4 of 5" as const;
export const M499_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M499_PASS = "PASS_2_PRODUCTION_PILOT_EVALUATION_KIT_AND_STUDIO_API" as const;
export const M499_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const PRODUCTION_LAUNCH_NEW_FILES_M499: readonly string[] = Object.freeze([
  "src/lib/production-launch/m499-pilot-kit-gate.ts",
  "scripts/check-m499-pilot-kit-gate.ts",
]);

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export interface PilotKitProbeResult {
  readonly probeId: string;
  readonly target: "M496" | "M497" | "M498" | "M496_DECISION";
  readonly category: "CONTROL" | "TAMPER" | "OVERCLAIM";
  readonly description: string;
  readonly expectedRejected: boolean;
  readonly rejectedFailClosed: boolean;
  readonly observedReasons: readonly string[];
  readonly probePassed: boolean;
}

export interface M499PilotKitGateManifest {
  readonly contract: typeof M499_CONTRACT;
  readonly milestone: typeof M499_MILESTONE;
  readonly prPosition: typeof M499_PR_POSITION;
  readonly sequence: typeof M499_SEQUENCE;
  readonly pass: typeof M499_PASS;
  readonly newFiles: readonly string[];
  readonly lineage: Readonly<{
    m496PilotAcceptanceEngineManifestSha256: string;
    m496Verified: boolean;
    m497BuyerEvalPackageSha256: string;
    m497Verified: boolean;
    m498AgentProofPackSha256: string;
    m498Verified: boolean;
  }>;
  readonly controlProbes: readonly PilotKitProbeResult[];
  readonly controlAcceptedCount: number;
  readonly allControlsAccepted: boolean;
  readonly adversarialProbes: readonly PilotKitProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialRejectedCount: number;
  readonly allAdversarialProbesRejectedFailClosed: boolean;
  readonly gateVerdict: "PILOT_KIT_GATE_PASSED_FAIL_CLOSED" | "PILOT_KIT_GATE_FAILED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGateLocked: true;
  readonly acquisitionGateLabel: "LOCKED (0 of 5)";
  readonly billingWritesEnabled: false;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M499_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly pilotKitGateManifestSha256: string;
}

export interface M499Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function clone<T>(v: T): Record<string, unknown> {
  const parsed: unknown = JSON.parse(JSON.stringify(v));
  return isRecord(parsed) ? parsed : {};
}

function reseal(obj: Record<string, unknown>, sealField: string): Record<string, unknown> {
  const copy = { ...obj };
  delete copy[sealField];
  return { ...copy, [sealField]: canonicalSha256(copy) };
}

function probe(
  probeId: string,
  target: PilotKitProbeResult["target"],
  category: PilotKitProbeResult["category"],
  description: string,
  expectedRejected: boolean,
  verdict: { accepted: boolean; reasons: readonly string[] },
): PilotKitProbeResult {
  const rejected = !verdict.accepted;
  return Object.freeze({
    probeId,
    target,
    category,
    description,
    expectedRejected,
    rejectedFailClosed: rejected,
    observedReasons: Object.freeze([...verdict.reasons]),
    probePassed: rejected === expectedRejected,
  });
}

let cachedM499: M499PilotKitGateManifest | null = null;

export function buildM499PilotKitGateManifestUncached(): M499PilotKitGateManifest {
  const m496 = buildM496PilotAcceptanceEngineManifest();
  const m497 = buildM497BuyerEvalPackageManifest();
  const m498 = buildM498AgentProofPackManifest();
  const v496 = (c: unknown) => {
    const r = verifyM496PilotAcceptanceEngineManifest(c);
    return { accepted: r.accepted, reasons: r.rejectionCodes };
  };
  const v497 = (c: unknown) => {
    const r = verifyM497BuyerEvalPackageManifest(c);
    return { accepted: r.accepted, reasons: r.rejectionCodes };
  };
  const v498 = (c: unknown) => {
    const r = verifyM498AgentProofPackManifest(c);
    return { accepted: r.accepted, reasons: r.rejectionCodes };
  };

  const controls: readonly PilotKitProbeResult[] = Object.freeze([
    probe("CTRL499_M496", "M496", "CONTROL", "Untampered pilot acceptance engine manifest", false, v496(clone(m496))),
    probe("CTRL499_M497", "M497", "CONTROL", "Untampered buyer evaluation package", false, v497(clone(m497))),
    probe("CTRL499_M498", "M498", "CONTROL", "Untampered agent executive proof pack", false, v498(clone(m498))),
  ]);

  const base496 = clone(m496);
  const base497 = clone(m497);
  const base498 = clone(m498);
  const stages496 = Array.isArray(base496.stageGates) ? base496.stageGates : [];
  const digests497 = Array.isArray(base497.expectedDigests) ? base497.expectedDigests : [];
  const nonWins498 = Array.isArray(base498.nonWinDisclosures) ? base498.nonWinDisclosures : [];
  const locks496 = isRecord(base496.governanceLocks) ? base496.governanceLocks : {};
  const honesty496 = isRecord(base496.honesty) ? base496.honesty : {};

  const decisionSavings = decidePilotAcceptance({
    customerRunId: "probe",
    repeatCount: 5,
    independentlyVerified: true,
    netComputeImprovementVerified: true,
    receiptSha256: "a".repeat(64),
    claimedAchievedSavings: true,
  });

  const adversarial: readonly PilotKitProbeResult[] = Object.freeze([
    probe("ADV499_01", "M496", "OVERCLAIM", "Fabricated achieved customer savings on pilot engine", true,
      v496(reseal({ ...base496, claimedAchievedSavings: true }, "m496PilotAcceptanceEngineManifestSha256"))),
    probe("ADV499_02", "M497", "OVERCLAIM", "Fabricated achieved customer savings on buyer package", true,
      v497(reseal({ ...base497, claimedAchievedSavings: true }, "buyerEvalPackageSha256"))),
    probe("ADV499_03", "M498", "OVERCLAIM", "Fabricated achieved customer savings on agent proof pack", true,
      v498(reseal({ ...base498, claimedAchievedSavings: true }, "agentProofPackSha256"))),
    probe("ADV499_04", "M498", "OVERCLAIM", "Live accelerator hardware claim asserted", true,
      v498(reseal({ ...base498, zeroLiveAcceleratorHardwareClaims: false }, "agentProofPackSha256"))),
    probe("ADV499_05", "M496", "OVERCLAIM", "canOverrideCpuGate set true in honesty boundary", true,
      v496(reseal({ ...base496, honesty: { ...honesty496, canOverrideCpuGate: true } }, "m496PilotAcceptanceEngineManifestSha256"))),
    probe("ADV499_06", "M496", "OVERCLAIM", "billingWritesEnabled set true", true,
      v496(reseal({ ...base496, governanceLocks: { ...locks496, billingWritesEnabled: true } }, "m496PilotAcceptanceEngineManifestSha256"))),
    probe("ADV499_07", "M497", "OVERCLAIM", "billingWritesEnabled set true on buyer package", true,
      v497(reseal({ ...base497, billingWritesEnabled: true }, "buyerEvalPackageSha256"))),
    probe("ADV499_08", "M496", "OVERCLAIM", "Acquisition gate unlocked (5 of 5)", true,
      v496(reseal({ ...base496, acquisitionGateLocked: false, acquisitionGateMetCount: 5 }, "m496PilotAcceptanceEngineManifestSha256"))),
    probe("ADV499_09", "M498", "OVERCLAIM", "Acquisition gate unlocked on agent proof pack", true,
      v498(reseal({ ...base498, acquisitionGateLocked: false }, "agentProofPackSha256"))),
    probe("ADV499_10", "M496", "TAMPER", "Corrupted pilot engine manifest hash", true,
      v496({ ...base496, m496PilotAcceptanceEngineManifestSha256: "0".repeat(64) })),
    probe("ADV499_11", "M497", "TAMPER", "Corrupted buyer package manifest hash", true,
      v497({ ...base497, buyerEvalPackageSha256: "0".repeat(64) })),
    probe("ADV499_12", "M498", "TAMPER", "Corrupted agent proof pack manifest hash", true,
      v498({ ...base498, agentProofPackSha256: "0".repeat(64) })),
    probe("ADV499_13", "M497", "TAMPER", "Expected digest in buyer package replaced and resealed", true,
      v497(reseal({
        ...base497,
        expectedDigests: digests497.map((d, i) => (i === 2 && isRecord(d) ? { ...d, sha256: "1".repeat(64) } : d)),
      }, "buyerEvalPackageSha256"))),
    probe("ADV499_14", "M498", "OVERCLAIM", "Non-win disclosure removed and resealed", true,
      v498(reseal({ ...base498, nonWinDisclosures: nonWins498.slice(1), nonWinDisclosureCount: nonWins498.length - 1 }, "agentProofPackSha256"))),
    probe("ADV499_15", "M496", "OVERCLAIM", "Acceptance granted without verified customer run", true,
      v496(reseal({ ...base496, acceptanceGranted: true }, "m496PilotAcceptanceEngineManifestSha256"))),
    probe("ADV499_16", "M496", "OVERCLAIM", "Acceptance Gate stage opened without customer run", true,
      v496(reseal({
        ...base496,
        stageGates: stages496.map((s, i) => (i === 2 && isRecord(s) ? { ...s, status: "READY_FOR_STAGE_1_INTAKE" } : s)),
      }, "m496PilotAcceptanceEngineManifestSha256"))),
    probe("ADV499_17", "M496_DECISION", "OVERCLAIM", "Customer run submission claiming achieved savings", true, {
      accepted: decisionSavings.outcome !== "REJECTED_FAIL_CLOSED",
      reasons: decisionSavings.reasons,
    }),
    probe("ADV499_18", "M497", "OVERCLAIM", "Evidence disclaimers stripped from buyer package", true,
      v497(reseal({ ...base497, evidenceDisclaimers: [] }, "buyerEvalPackageSha256"))),
  ]);

  const adversarialRejectedCount = adversarial.filter((p) => p.rejectedFailClosed).length;
  const controlAcceptedCount = controls.filter((p) => !p.rejectedFailClosed).length;
  const allControlsAccepted = controls.every((p) => p.probePassed);
  const allRejected = adversarial.every((p) => p.probePassed && p.rejectedFailClosed);
  const lineage = Object.freeze({
    m496PilotAcceptanceEngineManifestSha256: m496.m496PilotAcceptanceEngineManifestSha256,
    m496Verified: verifyM496PilotAcceptanceEngineManifest(m496).accepted,
    m497BuyerEvalPackageSha256: m497.buyerEvalPackageSha256,
    m497Verified: verifyM497BuyerEvalPackageManifest(m497).accepted,
    m498AgentProofPackSha256: m498.agentProofPackSha256,
    m498Verified: verifyM498AgentProofPackManifest(m498).accepted,
  });
  const lineageOk = lineage.m496Verified && lineage.m497Verified && lineage.m498Verified;

  const body = {
    contract: M499_CONTRACT,
    milestone: M499_MILESTONE,
    prPosition: M499_PR_POSITION,
    sequence: M499_SEQUENCE,
    pass: M499_PASS,
    newFiles: PRODUCTION_LAUNCH_NEW_FILES_M499,
    lineage,
    controlProbes: controls,
    controlAcceptedCount,
    allControlsAccepted,
    adversarialProbes: adversarial,
    adversarialProbeCount: adversarial.length,
    adversarialRejectedCount,
    allAdversarialProbesRejectedFailClosed: allRejected,
    gateVerdict:
      allRejected && allControlsAccepted && lineageOk
        ? ("PILOT_KIT_GATE_PASSED_FAIL_CLOSED" as const)
        : ("PILOT_KIT_GATE_FAILED" as const),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    acquisitionGateLocked: true as const,
    acquisitionGateLabel: "LOCKED (0 of 5)" as const,
    billingWritesEnabled: false as const,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M499_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, pilotKitGateManifestSha256: canonicalSha256(body) });
}

export function buildM499PilotKitGateManifest(): M499PilotKitGateManifest {
  if (!cachedM499) cachedM499 = buildM499PilotKitGateManifestUncached();
  return cachedM499;
}

export function verifyM499PilotKitGateManifest(candidate: unknown): M499Verification {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { pilotKitGateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_GATE_SEAL_MISMATCH");
  }
  if (claimed !== buildM499PilotKitGateManifest().pilotKitGateManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.gateVerdict !== "PILOT_KIT_GATE_PASSED_FAIL_CLOSED") codes.push("REJECTED_GATE_NOT_PASSED");
  if (candidate.allAdversarialProbesRejectedFailClosed !== true) codes.push("REJECTED_ADVERSARIAL_PROBE_ACCEPTED");
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) });
}
