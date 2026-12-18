/**
 * aethel.convergence/1 — Generalized deterministic BarrierNode verifier across all 5 live CPU integer families.
 *
 * Read-only imports from src/lib/aethel-v1/workloads.ts and src/lib/aethel-v1/sha256.ts.
 * Pure TypeScript (browser-safe and Node-safe), zero DB writes, zero Level 4 coupling.
 */
import { sha256Typed } from "../aethel-v1/sha256";
import {
  FAMILIES,
  FAMILY_IDS,
  MOD_P,
  armOf,
  type FamilyId,
  type LeafSpec,
  type WorkloadInput,
} from "../aethel-v1/workloads";

const round3 = (x: number): number => Math.round(x * 1000) / 1000;

function nowMs(): number {
  if (typeof globalThis.performance !== "undefined" && typeof globalThis.performance.now === "function") {
    return globalThis.performance.now();
  }
  return Date.now();
}

export type BarrierFailureReason =
  | "OUTPUT_LENGTH_MISMATCH"
  | "STRUCTURAL_INVARIANT_FAILED"
  | "CERTIFICATE_FAILED"
  | "BIT_EXACT_MISMATCH"
  | "SHA256_MISMATCH";

export type BarrierVerificationResult = {
  readonly verified: boolean;
  readonly family: FamilyId;
  readonly size: number;
  readonly expectedLength: number;
  readonly actualLength: number;
  readonly invariantOk: boolean;
  readonly certificateOk: boolean;
  readonly bitExactOk: boolean;
  readonly sha256Ok: boolean;
  readonly firstMismatchIndex: number | null;
  readonly outputSha256: string;
  readonly referenceSha256: string;
  readonly failureReason: BarrierFailureReason | null;
  readonly verificationCpuMs: number;
};

export type TamperedProbeCase = {
  readonly family: FamilyId;
  readonly probeKind: "unsafe-arm" | "single-bit-flip" | "length-truncated";
  readonly rejected: boolean;
  readonly failureReason: BarrierFailureReason | null;
  readonly firstMismatchIndex: number | null;
};

export type TamperedProbeSuiteResult = {
  readonly totalProbes: number;
  readonly rejectedProbes: number;
  readonly rejectionRate: number;
  readonly allRejected: boolean;
  readonly cases: readonly TamperedProbeCase[];
};

export function expectedOutputLength(family: FamilyId, size: number): number {
  switch (family) {
    case "int-matmul":
    case "int-gram":
      return size * size;
    case "int-sort":
      return size;
    case "modp-convolution":
    case "modp-poly-square":
      return 2 * size - 1;
  }
}

export function checkStructuralInvariants(family: FamilyId, size: number, output: Int32Array): boolean {
  const expectedLen = expectedOutputLength(family, size);
  if (output.length !== expectedLen) return false;

  switch (family) {
    case "int-sort": {
      for (let i = 1; i < output.length; i += 1) {
        if (output[i] < output[i - 1]) return false;
      }
      return true;
    }
    case "modp-convolution":
    case "modp-poly-square": {
      for (let i = 0; i < output.length; i += 1) {
        const coeff = output[i];
        if (coeff < 0 || coeff >= MOD_P) return false;
      }
      return true;
    }
    case "int-gram": {
      for (let i = 0; i < size; i += 1) {
        for (let j = i + 1; j < size; j += 1) {
          if (output[i * size + j] !== output[j * size + i]) return false;
        }
      }
      return true;
    }
    case "int-matmul":
      return true;
  }
}

export function computeBaselineReference(family: FamilyId, input: WorkloadInput): Int32Array {
  const spec = FAMILIES[family];
  const baseline = armOf(family, spec.baselineArm);
  if (!baseline) {
    throw new Error(`Baseline arm "${spec.baselineArm}" missing for family "${family}"`);
  }
  return baseline.run(input);
}

/**
 * Generalized deterministic BarrierNode verifier:
 * 1. Checks exact output length and family structural invariants.
 * 2. Runs the family correctness certificate on the candidate output.
 * 3. Compares bit-for-bit against the deterministic CPU baseline reference output.
 * 4. Verifies exact SHA-256 equality over the little-endian Int32Array bytes.
 */
export function verifyWithBarrierNode(params: {
  readonly family: FamilyId;
  readonly size: number;
  readonly input: WorkloadInput;
  readonly candidateOutput: Int32Array;
  readonly certificateSeed: number;
  readonly precomputedReference?: Int32Array;
}): BarrierVerificationResult {
  const t0 = nowMs();
  const { family, size, input, candidateOutput, certificateSeed } = params;
  const expectedLen = expectedOutputLength(family, size);
  const actualLen = candidateOutput.length;
  const outputSha256 = sha256Typed(candidateOutput);

  const reference = params.precomputedReference ?? computeBaselineReference(family, input);
  const referenceSha256 = sha256Typed(reference);

  if (actualLen !== expectedLen) {
    return {
      verified: false,
      family,
      size,
      expectedLength: expectedLen,
      actualLength: actualLen,
      invariantOk: false,
      certificateOk: false,
      bitExactOk: false,
      sha256Ok: false,
      firstMismatchIndex: null,
      outputSha256,
      referenceSha256,
      failureReason: "OUTPUT_LENGTH_MISMATCH",
      verificationCpuMs: round3(Math.max(0, nowMs() - t0)),
    };
  }

  const invariantOk = checkStructuralInvariants(family, size, candidateOutput);
  const certificateOk = FAMILIES[family].certificate(input, candidateOutput, certificateSeed);

  let firstMismatchIndex: number | null = null;
  for (let i = 0; i < expectedLen; i += 1) {
    if (candidateOutput[i] !== reference[i]) {
      firstMismatchIndex = i;
      break;
    }
  }
  const bitExactOk = firstMismatchIndex === null;
  const sha256Ok = outputSha256 === referenceSha256;

  let failureReason: BarrierFailureReason | null = null;
  if (!invariantOk) {
    failureReason = "STRUCTURAL_INVARIANT_FAILED";
  } else if (!certificateOk) {
    failureReason = "CERTIFICATE_FAILED";
  } else if (!bitExactOk) {
    failureReason = "BIT_EXACT_MISMATCH";
  } else if (!sha256Ok) {
    failureReason = "SHA256_MISMATCH";
  }

  return {
    verified: failureReason === null,
    family,
    size,
    expectedLength: expectedLen,
    actualLength: actualLen,
    invariantOk,
    certificateOk,
    bitExactOk,
    sha256Ok,
    firstMismatchIndex,
    outputSha256,
    referenceSha256,
    failureReason,
    verificationCpuMs: round3(Math.max(0, nowMs() - t0)),
  };
}

/**
 * Runs 3 deterministic tampered probes per family (15 total across all 5 CPU families)
 * and confirms BarrierNode rejects every single one bit-exactly.
 */
export function runTamperedProbeSuite(seed = 1337): TamperedProbeSuiteResult {
  const cases: TamperedProbeCase[] = [];

  for (let idx = 0; idx < FAMILY_IDS.length; idx += 1) {
    const family = FAMILY_IDS[idx];
    const spec = FAMILIES[family];
    const probeLeaf: LeafSpec = spec.probe(seed + idx * 17);
    const input = spec.generate(probeLeaf);
    const reference = computeBaselineReference(family, input);
    const certSeed = seed + idx * 31 + 7;

    // 1. Family's known unsafe arm
    const unsafeOut = spec.unsafeArm.run(input);
    const unsafeRes = verifyWithBarrierNode({
      family,
      size: probeLeaf.size,
      input,
      candidateOutput: unsafeOut,
      certificateSeed: certSeed,
      precomputedReference: reference,
    });
    cases.push({
      family,
      probeKind: "unsafe-arm",
      rejected: !unsafeRes.verified,
      failureReason: unsafeRes.failureReason,
      firstMismatchIndex: unsafeRes.firstMismatchIndex,
    });

    // 2. Single-bit flip on a copy of the exact reference output
    const flipped = new Int32Array(reference);
    flipped[0] = flipped[0] ^ 1;
    const flipRes = verifyWithBarrierNode({
      family,
      size: probeLeaf.size,
      input,
      candidateOutput: flipped,
      certificateSeed: certSeed,
      precomputedReference: reference,
    });
    cases.push({
      family,
      probeKind: "single-bit-flip",
      rejected: !flipRes.verified,
      failureReason: flipRes.failureReason,
      firstMismatchIndex: flipRes.firstMismatchIndex,
    });

    // 3. Truncated output length
    const truncated = reference.subarray(0, Math.max(0, reference.length - 1));
    const truncRes = verifyWithBarrierNode({
      family,
      size: probeLeaf.size,
      input,
      candidateOutput: truncated,
      certificateSeed: certSeed,
      precomputedReference: reference,
    });
    cases.push({
      family,
      probeKind: "length-truncated",
      rejected: !truncRes.verified,
      failureReason: truncRes.failureReason,
      firstMismatchIndex: truncRes.firstMismatchIndex,
    });
  }

  const rejectedProbes = cases.filter((c) => c.rejected).length;
  return {
    totalProbes: cases.length,
    rejectedProbes,
    rejectionRate: cases.length > 0 ? rejectedProbes / cases.length : 0,
    allRejected: rejectedProbes === cases.length,
    cases,
  };
}
