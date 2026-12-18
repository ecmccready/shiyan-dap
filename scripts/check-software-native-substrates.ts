import { execute4dScpSoftwareReference, executeVirtualSiliconSoftware } from "../src/lib/aethel-v1/software-native-substrates";
let passed = 0, failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) { passed++; console.log("PASS " + name); } else { failed++; console.error("FAIL " + name); }
}
const a = new Int32Array([1,2,3,4,5,6,7,8,9]), b = new Int32Array([9,8,7,6,5,4,3,2,1]);
const vs = executeVirtualSiliconSoftware(3, a, b);
check("Virtual Silicon CPU simulator executes", vs.ok);
if (vs.ok) {
  check("Virtual Silicon status is CPU_EXECUTABLE_SIMULATOR", vs.status === "CPU_EXECUTABLE_SIMULATOR");
  check("Virtual Silicon output SHA-256 is present", /^[a-f0-9]{64}$/.test(vs.output_sha256));
  check("Virtual Silicon model counters are consistent", vs.simulation.macs === 27 && vs.simulation.tiles === 1);
  check("Virtual Silicon disclaims hardware/customer execution", !vs.boundary.hardware_execution && !vs.boundary.customer_execution && !vs.boundary.physical_measurement);
}
const badVs = executeVirtualSiliconSoftware(3, a, new Int32Array(2));
check("Virtual Silicon rejects malformed dimensions", !badVs.ok && badVs.code === "INVALID_MATRIX");
const scp = execute4dScpSoftwareReference("software-native-check", [3,40,2,44,3,38]);
check("4D-SCP software reference executes", scp.ok);
if (scp.ok) {
  check("4D-SCP status is SOFTWARE_REFERENCE_EXECUTABLE", scp.status === "SOFTWARE_REFERENCE_EXECUTABLE");
  check("4D-SCP model is bit exact", scp.response.bit_exact && scp.response.bit_mismatches === 0);
  check("4D-SCP response SHA-256 is present", /^[a-f0-9]{64}$/.test(scp.response_sha256));
  check("4D-SCP disclaims hardware/customer execution", !scp.boundary.hardware_execution && !scp.boundary.customer_execution && !scp.boundary.physical_measurement);
  check("4D-SCP physical availability remains STUB_ONLY", scp.response.availability === "STUB_ONLY" && !scp.response.executed);
}
const badScp = execute4dScpSoftwareReference("bad", []);
check("4D-SCP reference rejects invalid trace", !badScp.ok && badScp.code === "MODEL_REJECTED");
console.log(`Software-native substrate checks: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exitCode = 1;
