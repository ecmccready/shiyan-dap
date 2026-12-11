/**
 * Aethel Node v1.0 — silicon-to-compute integration: one common compute interface (ComputeTargetAdapter) over six
 * substrates, each with its honest current position and its final-acceptance criterion. Only the CPU substrate executes
 * customer workloads. Virtual Silicon runs a deterministic software simulation (research evidence, never a hardware
 * measurement). GPU and TPU are architecture targets with no device adapter; 4D-SCP is an RTL research prototype exposed
 * here as a 4D-SCP STUB; the physical chip is not established. Every non-executing substrate returns a structured refusal
 * with a null timing, and dispatch falls back to the CPU explicitly. No timing is ever fabricated.
 */
import { sha256Typed } from "./sha256";
import { armOf, FAMILIES, type LeafSpec, type WorkloadInput } from "./workloads";

export type SubstrateId = "cpu" | "gpu" | "tpu" | "virtual-silicon" | "4d-scp" | "physical-chip";
export const SUBSTRATE_IDS: readonly SubstrateId[] = ["cpu", "gpu", "tpu", "virtual-silicon", "4d-scp", "physical-chip"];

export type SubstrateStatus = "LIVE_EXECUTABLE" | "ARCHITECTURE_TARGET" | "SIMULATION_ONLY" | "STUB_ONLY" | "NOT_ESTABLISHED";
export type RefusalCode = "NOT_AVAILABLE" | "STUB_ONLY" | "NOT_ESTABLISHED" | "UNSUPPORTED_WORKLOAD";
export type EvidenceClass = "MEASURED_CPU_WALL_CLOCK" | "SOFTWARE_SIMULATION_RESEARCH" | "NONE";

export type SubstrateDescriptor = {
  readonly id: SubstrateId;
  readonly name: string;
  readonly status: SubstrateStatus;
  readonly currentPosition: string;
  readonly finalAcceptance: string;
  readonly evidenceClass: EvidenceClass;
  readonly boundary: string;
};

export const SUBSTRATES: Readonly<Record<SubstrateId, SubstrateDescriptor>> = {
  cpu: {
    id: "cpu", name: "CPU", status: "LIVE_EXECUTABLE",
    currentPosition: "Experimental execution established",
    finalAcceptance: "Reproducible workload dispatch",
    evidenceClass: "MEASURED_CPU_WALL_CLOCK",
    boundary: "Executes seeded workloads on this machine's CPU in Node; timings are measured wall-clock milliseconds on this machine only.",
  },
  gpu: {
    id: "gpu", name: "GPU", status: "ARCHITECTURE_TARGET",
    currentPosition: "Architecture target",
    finalAcceptance: "Real device adapter and measurements",
    evidenceClass: "NONE",
    boundary: "No GPU device adapter exists in this build. Requests return NOT_AVAILABLE with a null timing and fall back to the CPU. No GPU result or GPU timing is claimed.",
  },
  tpu: {
    id: "tpu", name: "TPU", status: "ARCHITECTURE_TARGET",
    currentPosition: "Architecture target",
    finalAcceptance: "Provider/device adapter",
    evidenceClass: "NONE",
    boundary: "No TPU provider or device adapter exists in this build. Requests return NOT_AVAILABLE with a null timing and fall back to the CPU. No TPU result or TPU timing is claimed.",
  },
  "virtual-silicon": {
    id: "virtual-silicon", name: "Virtual Silicon", status: "SIMULATION_ONLY",
    currentPosition: "Software and simulation research",
    finalAcceptance: "Reproducible synthesis and verification",
    evidenceClass: "SOFTWARE_SIMULATION_RESEARCH",
    boundary: "A deterministic software simulation of a 4x4 output-stationary systolic array running on the CPU. Cycle counts are simulator model counts and energy figures are proxies; neither is a hardware measurement. No synthesis was run.",
  },
  "4d-scp": {
    id: "4d-scp", name: "4D-SCP", status: "STUB_ONLY",
    currentPosition: "RTL research prototype",
    finalAcceptance: "Bit-exact hardware validation",
    evidenceClass: "NONE",
    boundary: "4D-SCP STUB: the RTL research prototype is not executed by this build. Power: needs real board. Acquisition gate LOCKED (0 of 5). Requests return STUB_ONLY with a null timing and fall back to the CPU.",
  },
  "physical-chip": {
    id: "physical-chip", name: "Physical chip", status: "NOT_ESTABLISHED",
    currentPosition: "Not established",
    finalAcceptance: "Future fabrication and board validation",
    evidenceClass: "NONE",
    boundary: "No fabricated Aethel processor exists. No physical power savings and no production silicon advantage are demonstrated. Requests return NOT_ESTABLISHED with a null timing and fall back to the CPU.",
  },
};

export type DispatchJob = { readonly leaf: LeafSpec; readonly input: WorkloadInput; readonly arm: string };

export type SimulationReport = {
  readonly model: "output-stationary-systolic-4x4";
  readonly cycles: number;
  readonly macs: number;
  readonly tiles: number;
  readonly energyProxyUnits: number;
  readonly energyProxyNote: string;
};

export type DispatchOk = {
  readonly ok: true;
  readonly substrate: SubstrateId;
  readonly status: SubstrateStatus;
  readonly evidenceClass: EvidenceClass;
  readonly output: Int32Array;
  readonly outputHash: string;
  /** CPU: measured wall-clock of the arm. Virtual Silicon: wall-clock of the simulator on the CPU (not hardware time). */
  readonly timingMs: number;
  readonly timingKind: "cpu-wall-clock" | "simulator-wall-clock-on-cpu";
  readonly simulation: SimulationReport | null;
};
export type DispatchRefusal = {
  readonly ok: false;
  readonly substrate: SubstrateId;
  readonly status: SubstrateStatus;
  readonly evidenceClass: "NONE";
  readonly code: RefusalCode;
  readonly message: string;
  readonly timingMs: null;
};
export type DispatchResult = DispatchOk | DispatchRefusal;

export interface ComputeTargetAdapter {
  readonly descriptor: SubstrateDescriptor;
  canExecute(job: DispatchJob): boolean;
  dispatch(job: DispatchJob): DispatchResult;
}

export type Clock = () => number;

function refusal(id: SubstrateId, code: RefusalCode, message: string): DispatchRefusal {
  return { ok: false, substrate: id, status: SUBSTRATES[id].status, evidenceClass: "NONE", code, message, timingMs: null };
}

export class CpuAdapter implements ComputeTargetAdapter {
  readonly descriptor = SUBSTRATES.cpu;
  constructor(private readonly clock: Clock) {}
  canExecute(job: DispatchJob): boolean {
    return armOf(job.leaf.family, job.arm) !== null;
  }
  dispatch(job: DispatchJob): DispatchResult {
    const arm = armOf(job.leaf.family, job.arm);
    if (!arm) return refusal("cpu", "UNSUPPORTED_WORKLOAD", `unknown arm ${job.arm} for ${job.leaf.family}`);
    const t0 = this.clock();
    const output = arm.run(job.input);
    const timingMs = this.clock() - t0;
    return { ok: true, substrate: "cpu", status: "LIVE_EXECUTABLE", evidenceClass: "MEASURED_CPU_WALL_CLOCK", output, outputHash: sha256Typed(output), timingMs, timingKind: "cpu-wall-clock", simulation: null };
  }
}

/** Functional, cycle-stepped simulation of a P×P output-stationary systolic array computing C = X·Y (wrapping mod 2^32). */
export function simulateSystolic(n: number, x: Int32Array, y: Int32Array, p = 4): { output: Int32Array; report: SimulationReport } {
  const c = new Int32Array(n * n);
  let cycles = 0, macs = 0, tiles = 0;
  const acc = new Int32Array(p * p);
  for (let ti = 0; ti < n; ti += p) {
    for (let tj = 0; tj < n; tj += p) {
      acc.fill(0);
      tiles += 1;
      const steps = n + 2 * (p - 1);
      for (let t = 0; t < steps; t += 1) {
        for (let i = 0; i < p; i += 1) {
          for (let j = 0; j < p; j += 1) {
            const k = t - i - j;
            const row = ti + i, col = tj + j;
            if (k >= 0 && k < n && row < n && col < n) { acc[i * p + j] = (acc[i * p + j] + Math.imul(x[row * n + k], y[k * n + col])) | 0; macs += 1; }
          }
        }
      }
      cycles += steps;
      for (let i = 0; i < p; i += 1) for (let j = 0; j < p; j += 1) { const row = ti + i, col = tj + j; if (row < n && col < n) c[row * n + col] = acc[i * p + j]; }
    }
  }
  return { output: c, report: { model: "output-stationary-systolic-4x4", cycles, macs, tiles, energyProxyUnits: macs + 0.25 * cycles * p * p, energyProxyNote: "dimensionless proxy: 1 unit per MAC plus 0.25 per PE-cycle; not a measured or modelled joule figure" } };
}

export const VS_MAX_SIZE = 32;

export class VirtualSiliconAdapter implements ComputeTargetAdapter {
  readonly descriptor = SUBSTRATES["virtual-silicon"];
  constructor(private readonly clock: Clock) {}
  canExecute(job: DispatchJob): boolean {
    return (job.input.kind === "matrix-pair" || job.input.kind === "matrix") && job.input.n <= VS_MAX_SIZE;
  }
  dispatch(job: DispatchJob): DispatchResult {
    if (!this.canExecute(job)) return refusal("virtual-silicon", "UNSUPPORTED_WORKLOAD", `Virtual Silicon simulates dense integer kernels up to n=${VS_MAX_SIZE} only`);
    const t0 = this.clock();
    let sim: { output: Int32Array; report: SimulationReport };
    if (job.input.kind === "matrix-pair") sim = simulateSystolic(job.input.n, job.input.a, job.input.b);
    else if (job.input.kind === "matrix") {
      const n = job.input.n, a = job.input.a, t = new Int32Array(n * n);
      for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) t[j * n + i] = a[i * n + j];
      sim = simulateSystolic(n, t, a);
    } else return refusal("virtual-silicon", "UNSUPPORTED_WORKLOAD", "unsupported input");
    const timingMs = this.clock() - t0;
    return { ok: true, substrate: "virtual-silicon", status: "SIMULATION_ONLY", evidenceClass: "SOFTWARE_SIMULATION_RESEARCH", output: sim.output, outputHash: sha256Typed(sim.output), timingMs, timingKind: "simulator-wall-clock-on-cpu", simulation: sim.report };
  }
}

export type DeviceProbe = { readonly probed: boolean; readonly found: boolean; readonly detail: string };

export class UnavailableAdapter implements ComputeTargetAdapter {
  readonly descriptor: SubstrateDescriptor;
  constructor(id: "gpu" | "tpu" | "4d-scp" | "physical-chip", readonly probe: DeviceProbe = { probed: false, found: false, detail: "not probed" }) {
    this.descriptor = SUBSTRATES[id];
  }
  canExecute(): boolean {
    return false;
  }
  dispatch(): DispatchResult {
    const id = this.descriptor.id;
    const code: RefusalCode = id === "4d-scp" ? "STUB_ONLY" : id === "physical-chip" ? "NOT_ESTABLISHED" : "NOT_AVAILABLE";
    return refusal(id, code, `${this.descriptor.boundary} Device probe: ${this.probe.detail}.`);
  }
}

export type ComputeRegistry = Readonly<Record<SubstrateId, ComputeTargetAdapter>>;

export function makeRegistry(clock: Clock, probes: Partial<Record<"gpu" | "tpu", DeviceProbe>> = {}): ComputeRegistry {
  return {
    cpu: new CpuAdapter(clock),
    gpu: new UnavailableAdapter("gpu", probes.gpu),
    tpu: new UnavailableAdapter("tpu", probes.tpu),
    "virtual-silicon": new VirtualSiliconAdapter(clock),
    "4d-scp": new UnavailableAdapter("4d-scp"),
    "physical-chip": new UnavailableAdapter("physical-chip"),
  };
}

export type FallbackDispatch = { readonly requested: SubstrateId; readonly refusal: DispatchRefusal | null; readonly result: DispatchResult };

/** Dispatch to the requested substrate; on refusal, record it and execute on the CPU (the only customer-execution substrate). */
export function dispatchWithFallback(registry: ComputeRegistry, requested: SubstrateId, job: DispatchJob): FallbackDispatch {
  if (requested === "cpu") return { requested, refusal: null, result: registry.cpu.dispatch(job) };
  const first = registry[requested].dispatch(job);
  if (first.ok && requested !== "virtual-silicon") return { requested, refusal: null, result: first };
  // Virtual Silicon results are research evidence, never the delivered customer output: always execute on the CPU too.
  const refused: DispatchRefusal | null = first.ok ? null : first;
  return { requested, refusal: refused, result: registry.cpu.dispatch(job) };
}

export function familyCanSimulate(family: LeafSpec["family"]): boolean {
  return FAMILIES[family].kernelClass === "dense-linear-algebra";
}
