/**
 * 4D-SCP STUB. Software placeholder only.
 * Bit-exact lossless delta of four vertex integers, plus a header.
 * This is not the RTL 4D-SCP hardware. It is not wired to a production route.
 * The encoded form is five integers (header, base, three deltas) and the raw form is four.
 * That is an expansion of one integer. This stub claims no byte, energy, or bandwidth saving.
 */
import type { VertexState } from "./cell";

export const SCP_STUB_LABEL =
  "4D-SCP STUB — bit-exact lossless delta placeholder. This is not the RTL 4D-SCP hardware.";

export const SCP_STUB_KIND = "bit-exact lossless delta placeholder";

/** Header + base + three deltas. Larger than the four raw vertex integers. */
export const SCP_STUB_ENCODED_INTEGERS = 5;
export const SCP_STUB_RAW_INTEGERS = 4;

/**
 * Counted operations in one encode/decode round trip:
 * emit header, emit base, three subtractions,
 * read header, compare header, seed the accumulator, write the first value,
 * three (add, write) pairs, four equality checks.
 */
export const SCP_STUB_OPS = 1 + 1 + 3 + 1 + 1 + 1 + 1 + 3 * 2 + 4;

export type ScpStubRoundTrip = {
  readonly label: typeof SCP_STUB_LABEL;
  readonly kind: typeof SCP_STUB_KIND;
  readonly isRtlHardware: false;
  readonly wiredToProduction: false;
  readonly compressionBytesClaimed: false;
  readonly ops: number;
  readonly encodedIntegers: number;
  readonly rawIntegers: number;
  readonly decoded: VertexState;
};

export function scpStubRoundTrip(state: VertexState): ScpStubRoundTrip {
  if (state.length !== 4 || state.some((value) => !Number.isInteger(value))) {
    throw new Error("4D-SCP stub input must be four integers");
  }
  let ops = 0;
  const header = 1;
  ops += 1;
  const base = state[0]!;
  ops += 1;
  const deltas = [0, 0, 0];
  for (let index = 1; index < 4; index += 1) {
    deltas[index - 1] = state[index]! - state[index - 1]!;
    ops += 1;
  }
  ops += 1;
  const headerRead = header;
  ops += 1;
  if (headerRead !== 1) throw new Error("4D-SCP stub header mismatch");
  let acc = base;
  ops += 1;
  const decoded: [number, number, number, number] = [0, 0, 0, 0];
  decoded[0] = acc;
  ops += 1;
  for (let index = 0; index < 3; index += 1) {
    acc += deltas[index]!;
    ops += 1;
    decoded[index + 1] = acc;
    ops += 1;
  }
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (decoded[index] !== state[index]) throw new Error("4D-SCP stub round trip is not bit-exact");
  }
  if (ops !== SCP_STUB_OPS) throw new Error(`4D-SCP stub counted ${ops} operations, declared ${SCP_STUB_OPS}`);
  return {
    label: SCP_STUB_LABEL,
    kind: SCP_STUB_KIND,
    isRtlHardware: false,
    wiredToProduction: false,
    compressionBytesClaimed: false,
    ops,
    encodedIntegers: SCP_STUB_ENCODED_INTEGERS,
    rawIntegers: SCP_STUB_RAW_INTEGERS,
    decoded,
  };
}
