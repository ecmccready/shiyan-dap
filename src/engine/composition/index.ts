/** TRC-1 + ACVR-2: composition operators (PROMOTE four units into a tetrahedral unit, CLOSE two units), re-exported read-only from TRC-1 and the compression front end. */
export { promoteValuesTRC1, closeValuesTRC1 } from "@/lib/capability/engine/trc1/tetra-trc1";
export { internLeavesTRC1, internLevelTRC1, reconstructTRC1, compressionRatioTRC1 } from "@/lib/capability/engine/trc1/compress-trc1";
export type { CompressedTRC1 } from "@/lib/capability/engine/trc1/compress-trc1";
