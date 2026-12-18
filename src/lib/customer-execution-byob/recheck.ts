/**
 * Customer Execution v1, Phase 9 — deterministic server-side exact integer output recheck across all 5 checked families.
 *
 * Read-only imports from src/lib/aethel-v1/workloads.ts and src/lib/aethel-v1/sha256.ts.
 * No BYOB run is ever marked VERIFIED on trust or hash-only self-attestation.
 */
import { performance } from "node:perf_hooks";
import { hashOf, sha256Typed } from "../aethel-v1/sha256";
import { FAMILIES, type FamilyId, type WorkloadInput } from "../aethel-v1/workloads";
import type { WorkloadRecord } from "../customer-execution/record";
import { BYOB_LIMITS, BYOB_RECHECK_SIZE_LIMITS, type ByobFailureCode, type ByobResultOutcome } from "./contract";

const round3 = (x: number) => Math.round(x * 1000) / 1000;

function inputParts(input: WorkloadInput): Int32Array[] {
  switch (input.kind) {
    case "matrix-pair": return [input.a, input.b];
    case "matrix": return [input.a];
    case "vector": return [input.data];
    case "poly-pair": return [input.a, input.b];
    case "poly": return [input.a];
  }
}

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

export function isWithinRecheckBudget(family: FamilyId, size: number): boolean {
  const bounds = BYOB_RECHECK_SIZE_LIMITS[family];
  if (!bounds) return false;
  if (!Number.isInteger(size) || size < bounds[0] || size > bounds[1]) return false;
  const maxBytes = maxSubmitBodyBytesFor(family, size);
  return maxBytes <= BYOB_LIMITS.maxSubmitHardBytes;
}

export function maxSubmitBodyBytesFor(family: FamilyId, size: number): number {
  const rawBytes = expectedOutputLength(family, size) * 4;
  const base64Bytes = Math.ceil(rawBytes / 3) * 4;
  return Math.min(BYOB_LIMITS.maxSubmitHardBytes, base64Bytes + BYOB_LIMITS.submitEnvelopeBytes);
}

export function encodeInt32LeBase64(values: Int32Array): string {
  const buf = Buffer.allocUnsafe(values.length * 4);
  for (let i = 0; i < values.length; i += 1) {
    buf.writeInt32LE(values[i], i * 4);
  }
  return buf.toString("base64");
}

export type DecodedInt32Output =
  | { readonly ok: true; readonly output: Int32Array; readonly outputSha256: string }
  | { readonly ok: false; readonly error: string };

export function decodeInt32LeBase64(base64: string, expectedLength: number): DecodedInt32Output {
  if (typeof base64 !== "string" || base64.length === 0) {
    return { ok: false, error: "output_base64 must be a non-empty base64 string" };
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) {
    return { ok: false, error: "output_base64 is not valid base64" };
  }
  const buf = Buffer.from(base64, "base64");
  const expectedBytes = expectedLength * 4;
  if (buf.length !== expectedBytes) {
    return { ok: false, error: `decoded output byte length ${buf.length} does not match expected ${expectedBytes}` };
  }
  const output = new Int32Array(expectedLength);
  for (let i = 0; i < expectedLength; i += 1) {
    output[i] = buf.readInt32LE(i * 4);
  }
  return { ok: true, output, outputSha256: sha256Typed(output) };
}

export type ByobRecheckOutcome = {
  readonly outcome: ByobResultOutcome;
  readonly failure_code: ByobFailureCode | null;
  readonly expected_output_sha256: string;
  readonly submitted_output_sha256: string;
  readonly server_recheck_ms: number;
};

/**
 * Deterministic server-side integer recheck:
 * 1. Regenerates input from stored aethel.workload/1 spec and asserts input_sha256 match.
 * 2. Computes deterministic reference Int32Array via the family baseline arm on Shiyan CPU.
 * 3. Runs the family correctness certificate on the submitted Int32Array.
 * 4. Asserts bit-for-bit exact integer equality across every element AND SHA-256 equality.
 */
export function recheckByobOutput(
  record: WorkloadRecord,
  submitted: Int32Array,
  submittedSha256: string,
): ByobRecheckOutcome {
  const t0 = performance.now();
  const familySpec = FAMILIES[record.workload.family];
  const leaf = {
    family: record.workload.family,
    size: record.workload.size,
    seed: record.workload.seed,
    ...(record.workload.distribution ? { distribution: record.workload.distribution } : {}),
  };
  const input = familySpec.generate(leaf);
  const parts = inputParts(input).map((part) => sha256Typed(part));
  const regeneratedInputHash = hashOf({ input_kind: input.kind, input_part_sha256: parts });
  if (regeneratedInputHash !== record.evidence.input_sha256) {
    return {
      outcome: "FAILED",
      failure_code: "BYOB_INPUT_INTEGRITY_FAILED",
      expected_output_sha256: "0".repeat(64),
      submitted_output_sha256: submittedSha256,
      server_recheck_ms: round3(Math.max(0, performance.now() - t0)),
    };
  }

  const baselineArm = familySpec.arms.find((a) => a.id === familySpec.baselineArm) ?? familySpec.arms[0];
  const expected = baselineArm.run(input);
  const expectedSha256 = sha256Typed(expected);

  let exactEqual = submitted.length === expected.length;
  if (exactEqual) {
    for (let i = 0; i < expected.length; i += 1) {
      if (submitted[i] !== expected[i]) {
        exactEqual = false;
        break;
      }
    }
  }

  const certPassed = exactEqual && familySpec.certificate(input, submitted, record.workload.seed);
  const hashEqual = exactEqual && submittedSha256 === expectedSha256;
  const elapsedMs = round3(Math.max(0, performance.now() - t0));

  if (!exactEqual || !hashEqual) {
    return {
      outcome: "FAILED",
      failure_code: "BYOB_OUTPUT_MISMATCH",
      expected_output_sha256: expectedSha256,
      submitted_output_sha256: submittedSha256,
      server_recheck_ms: elapsedMs,
    };
  }

  if (!certPassed) {
    return {
      outcome: "FAILED",
      failure_code: "BYOB_CERTIFICATE_FAILED",
      expected_output_sha256: expectedSha256,
      submitted_output_sha256: submittedSha256,
      server_recheck_ms: elapsedMs,
    };
  }

  return {
    outcome: "VERIFIED",
    failure_code: null,
    expected_output_sha256: expectedSha256,
    submitted_output_sha256: submittedSha256,
    server_recheck_ms: elapsedMs,
  };
}
