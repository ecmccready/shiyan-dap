/** TRC-1 + ACVR-2: content addressing and Merkle provenance of units (re-exported read-only from TRC-1) and of policy-memory events (src/engine/memory). */
export { leafProvenanceTRC1, tetProvenanceTRC1 } from "@/lib/capability/engine/trc1/tetra-trc1";
export { merkleRootTRC1 } from "@/lib/capability/engine/trc1/compress-trc1";
export { merkleOfHashesACVR2, contentIdACVR2 } from "@/engine/memory/policy-memory";
