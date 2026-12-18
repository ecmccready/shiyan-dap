/**
 * Software-native substrate execution contracts.
 * CPU-hosted models only: no RTL, FPGA, ASIC, silicon, board or customer-execution claim.
 * The legacy production substrate registry remains unchanged until hardware gates are met.
 */
import { sha256Typed } from "./sha256";
import { simulateSystolic, type SimulationReport } from "./compute-abstraction";
import { runScpShadowAdvisory, type ScpShadowResponse } from "../aethel-scp-shadow";

export const SOFTWARE_NATIVE_SUBSTRATE_VERSION = "aethel.software-native-substrates/1" as const;
export type SoftwareNativeStatus = "CPU_EXECUTABLE_SIMULATOR" | "SOFTWARE_REFERENCE_EXECUTABLE";
export type SoftwareNativeBoundary = {
  readonly status: SoftwareNativeStatus;
  readonly execution_host: "cpu";
  readonly customer_execution: false;
  readonly hardware_execution: false;
  readonly physical_measurement: false;
  readonly board_required_for_power: true;
};
export type VirtualSiliconSoftwareResult = {
  readonly ok: true;
  readonly contract_version: typeof SOFTWARE_NATIVE_SUBSTRATE_VERSION;
  readonly substrate: "virtual-silicon";
  readonly status: "CPU_EXECUTABLE_SIMULATOR";
  readonly boundary: SoftwareNativeBoundary;
  readonly n: number;
  readonly output: readonly number[];
  readonly output_sha256: string;
  readonly simulation: SimulationReport;
};
export type ScpSoftwareReferenceResult = {
  readonly ok: true;
  readonly contract_version: typeof SOFTWARE_NATIVE_SUBSTRATE_VERSION;
  readonly substrate: "4d-scp-software-reference";
  readonly status: "SOFTWARE_REFERENCE_EXECUTABLE";
  readonly boundary: SoftwareNativeBoundary;
  readonly model_contract: "aethel.scp-shadow/1";
  readonly response: ScpShadowResponse;
  readonly response_sha256: string;
};
export type SoftwareNativeRejection = {
  readonly ok: false;
  readonly code: "INVALID_MATRIX" | "MODEL_REJECTED";
  readonly message: string;
};
const boundary = (status: SoftwareNativeStatus): SoftwareNativeBoundary => Object.freeze({
  status, execution_host: "cpu", customer_execution: false, hardware_execution: false,
  physical_measurement: false, board_required_for_power: true,
});
function validMatrix(n: number, a: Int32Array, b: Int32Array): boolean {
  return Number.isSafeInteger(n) && n >= 1 && n <= 32 &&
    a instanceof Int32Array && b instanceof Int32Array && a.length === n * n && b.length === n * n;
}
/** Run the existing deterministic 4x4 systolic-array model on CPU. */
export function executeVirtualSiliconSoftware(n: number, a: Int32Array, b: Int32Array): VirtualSiliconSoftwareResult | SoftwareNativeRejection {
  if (!validMatrix(n, a, b)) return Object.freeze({
    ok: false, code: "INVALID_MATRIX", message: "Expected two n×n Int32Array matrices with 1 ≤ n ≤ 32.",
  });
  const run = simulateSystolic(n, a, b);
  return Object.freeze({
    ok: true, contract_version: SOFTWARE_NATIVE_SUBSTRATE_VERSION, substrate: "virtual-silicon",
    status: "CPU_EXECUTABLE_SIMULATOR", boundary: boundary("CPU_EXECUTABLE_SIMULATOR"), n,
    output: Object.freeze(Array.from(run.output)), output_sha256: sha256Typed(run.output),
    simulation: Object.freeze({ ...run.report }),
  });
}
/**
 * Run the existing 4D-SCP shadow/reference model on CPU. This is not RTL execution
 * and does not make the physical 4D-SCP substrate available.
 */
export function execute4dScpSoftwareReference(requestId: string, eventsPerFrame: readonly number[]): ScpSoftwareReferenceResult | SoftwareNativeRejection {
  const outcome = runScpShadowAdvisory({ request_id: requestId, events_per_frame: eventsPerFrame });
  if (!outcome.ok) return Object.freeze({ ok: false, code: "MODEL_REJECTED", message: outcome.error });
  return Object.freeze({
    ok: true, contract_version: SOFTWARE_NATIVE_SUBSTRATE_VERSION, substrate: "4d-scp-software-reference",
    status: "SOFTWARE_REFERENCE_EXECUTABLE", boundary: boundary("SOFTWARE_REFERENCE_EXECUTABLE"),
    model_contract: "aethel.scp-shadow/1", response: outcome.body, response_sha256: outcome.body.shadow_sha256,
  });
}
