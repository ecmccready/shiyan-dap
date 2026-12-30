import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { PLANE_BOUNDARY, PLANE_HONESTY_FOOTER } from "./m686-protocol";
import { M691_RECEIPT_REL_PATH } from "./m691-protocol";
import { M691_PILOT_RECEIPT_REL_PATH, M691_V2_RECEIPT_REL_PATH } from "./m691-v2-protocol";

export interface PlaneViewModel {
  readonly title: string;
  readonly stages: readonly { readonly id: string; readonly title: string; readonly detail: string }[];
  readonly latestLabel: string;
  readonly latestSummary: string;
  readonly virtualSiliconLabel: "SIMULATION_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly honestyFooter: string;
}

export function buildPlaneView(rootDir = process.cwd()): PlaneViewModel {
  const v2Path = path.join(rootDir, M691_V2_RECEIPT_REL_PATH);
  const pilotPath = path.join(rootDir, M691_PILOT_RECEIPT_REL_PATH);
  const receiptPath = existsSync(v2Path) ? v2Path : existsSync(pilotPath) ? pilotPath : path.join(rootDir, M691_RECEIPT_REL_PATH);
  let latestLabel = "NOT_MEASURED_YET";
  let latestSummary = "No sealed held-out receipt is present yet.";
  if (existsSync(receiptPath)) {
    try {
      const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
        overallLabel?: string;
        heldOutSeed?: number;
        winRate?: number;
        inconclusiveCases?: number;
        decisionGrade?: boolean;
      };
      const pilot = receipt.decisionGrade === false || receiptPath === pilotPath;
      latestLabel = pilot ? "PILOT_NOT_DECISION_GRADE" : (receipt.overallLabel ?? "INCONCLUSIVE");
      latestSummary = pilot
        ? `Pilot seed ${receipt.heldOutSeed ?? "unknown"} is preserved and is not a decision-grade result.`
        : `Decisive seed ${receipt.heldOutSeed ?? "unknown"}; label ${receipt.overallLabel ?? "INCONCLUSIVE"}; win rate ${receipt.winRate ?? "unknown"}; inconclusive cases ${receipt.inconclusiveCases ?? "unknown"}.`;
    } catch {
      latestLabel = "INCONCLUSIVE";
      latestSummary = "The receipt file could not be read.";
    }
  }
  return {
    title: "Shiyan optimization intelligence plane",
    stages: [
      {
        id: "workspace-a",
        title: "A — Workspace / Aethel Node",
        detail: "Chooses the objective, engines, budget split, stop, and next action. Every decision is recorded with its reason.",
      },
      {
        id: "workbench-b",
        title: "B — Workbench",
        detail: "Runs Optuna, LIBXSMM on small matrix kernels, the existing kernel search, and Virtual Silicon. Virtual Silicon is SIMULATION_ONLY.",
      },
      {
        id: "verification",
        title: "Independent verification and experience",
        detail: "A separate process rechecks answers and full cost. Only verified results become reusable priors.",
      },
    ],
    latestLabel,
    latestSummary,
    virtualSiliconLabel: "SIMULATION_ONLY",
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    honestyFooter: PLANE_HONESTY_FOOTER,
  };
}
