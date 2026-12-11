/**
 * TRC-1 + ACVR-2 Amendment F — Workspace oversight: #117's E3 refinement FROZEN. OversightE, its factor and its
 * hyperparameters are imported read-only from #117's sealed oversight-e.ts (pinned byte-identical) and used unchanged;
 * no re-selection among candidates. Prediction only.
 */
export { OversightE as OversightF, factorE as factorF, logFactorE as logFactorF, REFINE_LENGTH_RIDGE_E as REFINE_LENGTH_RIDGE_F, REFINE_MEDIAN_SHRINKAGE_E as REFINE_MEDIAN_SHRINKAGE_F, type RefineEntryE as RefineEntryF } from "@/lib/capability/engine/trc1e/workspace/oversight-e";
