/** TRC-1 + ACVR-2: independent one-level unit verification (randomized check of a computed unit against its four children), re-exported read-only from TRC-1, plus the lean store's admission and journal verification (M2). */
export { verifyLeafValueTRC1 } from "@/lib/capability/engine/trc1/tetra-trc1";
export { admitTRC1A, verifyJournalTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
export type { AdmissionTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
