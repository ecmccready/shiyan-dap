/**
 * Investigation: can TRC-1 provide a common recursive composition INTERFACE for the 4D-SCP STUB, without declaring them
 * the same algorithm? Adapter only. The 4D-SCP STUB (virtual-silicon/scp-stub.ts, imported read-only; hw/scp4d/rtl/** is
 * not touched) is a bit-exact lossless delta of four vertex integers plus a header. TRC-1 exposes a per-unit vertex codec
 * slot: any codec that maps a tetrahedron's four vertex states to an encoded form and back bit-exactly can sit there.
 */
import { scpStubRoundTrip, SCP_STUB_LABEL, SCP_STUB_OPS, SCP_STUB_ENCODED_INTEGERS, SCP_STUB_RAW_INTEGERS } from "../virtual-silicon/scp-stub";
import type { UnitTRC1 } from "./tetra-trc1";

/** The four vertex integers the codec sees: the (0,0) entry of each vertex's transformation (a residue < 2^26, exact). */
export function vertexIntegersTRC1(u: UnitTRC1): [number, number, number, number] {
  if (u.kind !== "tet") throw new Error("the vertex codec slot applies to tetrahedra");
  return [u.vertices[0].value[0]!, u.vertices[1].value[0]!, u.vertices[2].value[0]!, u.vertices[3].value[0]!];
}

export function scp4dVertexCodecTRC1(u: UnitTRC1) {
  const raw = vertexIntegersTRC1(u);
  const rt = scpStubRoundTrip(raw);
  return {
    label: rt.label, isRtlHardware: rt.isRtlHardware, wiredToProduction: rt.wiredToProduction, compressionBytesClaimed: rt.compressionBytesClaimed,
    ops: rt.ops, encodedIntegers: rt.encodedIntegers, rawIntegers: rt.rawIntegers,
    bitExact: rt.decoded.every((x, i) => x === raw[i]),
  };
}

export const SCP4D_INTERFACE_FINDING_TRC1 =
  `Finding: yes, as an interface; not the same algorithm. TRC-1's tetrahedron contract (four ordered vertices, six edges, a lossless reconstruction guarantee, counted operations) gives the ${SCP_STUB_LABEL.split(" —")[0]} a slot: its encode/decode round trip runs on a tetrahedron's four vertex integers bit-exactly through TRC-1's vertex codec adapter (${SCP_STUB_OPS} counted operations per round trip). The two are different algorithms: TRC-1 compression is structural (hash-consing identical four-vertex tuples across a recursive structure, with Merkle provenance), while the 4D-SCP STUB is a per-unit delta code that expands ${SCP_STUB_RAW_INTEGERS} integers to ${SCP_STUB_ENCODED_INTEGERS} and claims no saving. The common interface is the four-vertex unit and the bit-exact round trip; nothing here makes the stub recursive, and TRC-1's results are not 4D-SCP results. No hardware claim: the stub is not the RTL 4D-SCP hardware, hw/scp4d/rtl/** is untouched, power still needs a real board.`;
