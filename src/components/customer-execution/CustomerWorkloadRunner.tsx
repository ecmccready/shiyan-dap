/**
 * Customer Execution v1, Phase 6 — server wrapper for "Run your workload" on Workbench B (/workbench). Reads the accepted
 * families, size ranges, int-sort distributions and seed range from the existing contract code (import only) and passes
 * them as plain props, so the client bundle never imports the workload engine. Added evidence only.
 */
import { SIZE_LIMITS } from "@/lib/aethel-v1/decision-engine";
import { FAMILY_IDS } from "@/lib/aethel-v1/workloads";
import { SORT_DISTRIBUTIONS, WORKLOAD_LIMITS } from "@/lib/customer-execution/contract";
import { submitOptionsOf } from "@/lib/customer-execution/runner-view";
import { CustomerWorkloadRunnerPanel } from "./CustomerWorkloadRunnerPanel";

export function CustomerWorkloadRunner() {
  return <CustomerWorkloadRunnerPanel options={submitOptionsOf(FAMILY_IDS, SIZE_LIMITS, SORT_DISTRIBUTIONS, WORKLOAD_LIMITS.maxSeed)} />;
}
