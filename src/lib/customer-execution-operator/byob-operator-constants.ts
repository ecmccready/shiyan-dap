/**
 * Customer Execution v1, Phase 9 — client-safe BYOB operator display constants.
 *
 * Kept apart from byob-operator.ts so the client panel can show them without pulling the
 * BYOB store (node:fs, pg) into the browser bundle. No storage, token, or environment access.
 */
import { BYOB_PROVENANCE_LABEL } from "../customer-execution-byob/contract";

export const BYOB_OPERATOR_PANEL_ID = "operator-byob-panel";
export const BYOB_OPERATOR_NOTE =
  "Customer-hosted BYOB CPU runners only. Verified runs carry '" +
  BYOB_PROVENANCE_LABEL +
  "', contribute 0 ms to Shiyan-hosted metered CPU, and are excluded from Phase 8 hosted CSV usage statements.";
