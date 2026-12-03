/**
 * Place-and-route and Icarus Verilog for the experimental V0.3 face-sum fragment.
 * Numbers are copied from tool output. A missing tool records no area or frequency number.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stableJson } from "../src/lib/capability/engine/hash";
import {
  PNR_DISCLOSURE,
  V03_REPLAY_COMMAND,
  type HardwareCompanion,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v03";
import { buildFaceSumVectorText } from "../src/lib/capability/engine/virtual-silicon/rtl-vectors-v03";

const RTL = "hw/virtual-silicon-exp/rtl/face_sum_recovery_v03.v";
const TB = "hw/virtual-silicon-exp/tb/tb_face_sum_recovery_v03.v";
const VECTORS = "hw/virtual-silicon-exp/tb/vectors.txt";
const WORK = join(tmpdir(), "virtual-silicon-v0.3-pnr");

function toolLine(bin: string, args: string[]): string | null {
  const ran = spawnSync(bin, args, { encoding: "utf8" });
  if (ran.error && "code" in ran.error && ran.error.code === "ENOENT") return null;
  const text = `${ran.stdout ?? ""}${ran.stderr ?? ""}`.trim().split("\n")[0] ?? "";
  return text.length > 0 ? text : null;
}

function insufficient(
  preregistrationHash: string,
  softwareVerdict: "MET" | "NOT MET",
  reason: string,
  tools: HardwareCompanion["tools"],
): HardwareCompanion {
  return {
    format: "virtual-silicon-v0.3-rtl",
    milestone: "V0.3",
    preregistrationHash,
    software_verdict: softwareVerdict,
    gate_status: "INSUFFICIENT_EVIDENCE",
    reason,
    disclosure: PNR_DISCLOSURE,
    power: "needs real board",
    physical_chip_claim: false,
    acquisition_gate: "LOCKED, 0 of 5",
    rtl_generated: softwareVerdict === "MET",
    rtl_path: softwareVerdict === "MET" ? RTL : null,
    tb_path: softwareVerdict === "MET" ? TB : null,
    target: null,
    tools,
    place_and_route: null,
    rtl_simulation: null,
    replay_command: V03_REPLAY_COMMAND,
  };
}

type Util = { used?: number; available?: number };
type Report = {
  fmax?: Record<string, { achieved?: number }>;
  utilization?: Record<string, Util>;
};

function usedOf(report: Report, key: string): number | null {
  const value = report.utilization?.[key]?.used;
  return typeof value === "number" ? value : null;
}

function fmaxOf(report: Report): number | null {
  const values = Object.values(report.fmax ?? {})
    .map((row) => row.achieved)
    .filter((value): value is number => typeof value === "number" && value > 0);
  return values.length > 0 ? Math.min(...values) : null;
}

function simulate(root: string): { mismatches: number; vectors: number } | { error: string } {
  const vectors = buildFaceSumVectorText();
  writeFileSync(join(root, VECTORS), vectors.text);
  const out = join(WORK, "tb.vvp");
  const compiled = spawnSync("iverilog", ["-g2012", "-o", out, join(root, RTL), join(root, TB)], {
    cwd: root,
    encoding: "utf8",
  });
  if (compiled.status !== 0) {
    return { error: `iverilog exit ${compiled.status}: ${(compiled.stderr || compiled.stdout || "").trim().slice(0, 500)}` };
  }
  const ran = spawnSync("vvp", [out], { cwd: root, encoding: "utf8" });
  const text = `${ran.stdout ?? ""}\n${ran.stderr ?? ""}`;
  const vectorsMatch = text.match(/RTL_SIM_VECTORS\s+(\d+)/);
  const mismatchMatch = text.match(/RTL_SIM_MISMATCHES\s+(\d+)/);
  if (!vectorsMatch || !mismatchMatch) {
    return { error: `iverilog simulation did not report a mismatch count: ${text.trim().slice(0, 500)}` };
  }
  return { mismatches: Number(mismatchMatch[1]), vectors: Number(vectorsMatch[1]) };
}

export function measureVirtualSiliconV03Rtl(
  root: string,
  preregistrationHash: string,
  softwareVerdict: "MET" | "NOT MET",
): HardwareCompanion {
  const tools = {
    yosys: toolLine("yosys", ["-V"]),
    nextpnr_ecp5: toolLine("nextpnr-ecp5", ["--version"]),
    iverilog: toolLine("iverilog", ["-V"]),
  };
  if (softwareVerdict !== "MET") {
    return insufficient(
      preregistrationHash,
      softwareVerdict,
      "Move 1 software verdict is NOT MET, so the hardware translation gate is INSUFFICIENT_EVIDENCE and RTL place-and-route was not run.",
      tools,
    );
  }
  if (!tools.yosys || !tools.nextpnr_ecp5) {
    return insufficient(
      preregistrationHash,
      softwareVerdict,
      `Yosys or nextpnr-ecp5 is not available. yosys=${tools.yosys ?? "missing"}; nextpnr-ecp5=${tools.nextpnr_ecp5 ?? "missing"}.`,
      tools,
    );
  }
  mkdirSync(WORK, { recursive: true });
  const json = join(WORK, "n.json");
  const script = `read_verilog ${join(root, RTL)}; hierarchy -top face_sum_recovery_v03; synth_ecp5 -top face_sum_recovery_v03 -json ${json}`;
  const yosys = spawnSync("yosys", ["-q", "-p", script], { cwd: root, encoding: "utf8" });
  if (yosys.status !== 0) {
    return insufficient(
      preregistrationHash,
      softwareVerdict,
      `yosys exit ${yosys.status}: ${(yosys.stderr || yosys.stdout || "").trim().slice(0, 500)}`,
      tools,
    );
  }
  const seeds: NonNullable<HardwareCompanion["place_and_route"]>["seeds"][number][] = [];
  for (const seed of [1, 2, 3, 4, 5]) {
    const reportPath = join(WORK, `seed${seed}.report.json`);
    const args = [
      "--um-45k",
      "--package",
      "CABGA381",
      "--json",
      json,
      "--lpf-allow-unconstrained",
      "--freq",
      "100",
      "--router",
      "router2",
      "--seed",
      String(seed),
      "--timing-allow-fail",
      "--report",
      reportPath,
    ];
    const ran = spawnSync("nextpnr-ecp5", args, { cwd: root, encoding: "utf8" });
    if (ran.status !== 0) {
      return insufficient(
        preregistrationHash,
        softwareVerdict,
        `nextpnr-ecp5 seed ${seed} exit ${ran.status}: ${(ran.stderr || ran.stdout || "").trim().slice(0, 500)}`,
        tools,
      );
    }
    const report = JSON.parse(readFileSync(reportPath, "utf8")) as Report;
    const fmax = fmaxOf(report);
    const lut = usedOf(report, "TRELLIS_COMB");
    const ff = usedOf(report, "TRELLIS_FF");
    const bram = usedOf(report, "DP16KD");
    if (fmax === null || lut === null || ff === null || bram === null) {
      return insufficient(
        preregistrationHash,
        softwareVerdict,
        `nextpnr-ecp5 seed ${seed} report is missing Fmax, TRELLIS_COMB, TRELLIS_FF, or DP16KD.`,
        tools,
      );
    }
    seeds.push({ seed, fmax_mhz: fmax, lut_trellis_comb: lut, ff_trellis_ff: ff, bram_dp16kd: bram });
  }
  const ordered = [...seeds].sort((left, right) => left.fmax_mhz - right.fmax_mhz || left.seed - right.seed);
  const chosen = ordered[2];
  if (!chosen) {
    return insufficient(preregistrationHash, softwareVerdict, "place-and-route produced no median seed.", tools);
  }
  let rtlSimulation: HardwareCompanion["rtl_simulation"] = null;
  if (tools.iverilog) {
    const sim = simulate(root);
    if ("error" in sim) {
      return insufficient(preregistrationHash, softwareVerdict, sim.error, tools);
    }
    rtlSimulation = sim;
  }
  return {
    format: "virtual-silicon-v0.3-rtl",
    milestone: "V0.3",
    preregistrationHash,
    software_verdict: softwareVerdict,
    gate_status: "MEASURED",
    reason: null,
    disclosure: PNR_DISCLOSURE,
    power: "needs real board",
    physical_chip_claim: false,
    acquisition_gate: "LOCKED, 0 of 5",
    rtl_generated: true,
    rtl_path: RTL,
    tb_path: TB,
    target: {
      device: "LFE5UM-45F",
      device_flag: "--um-45k",
      package: "CABGA381",
      router: "router2",
      freq_arg_mhz: 100,
    },
    tools,
    place_and_route: {
      chosen_seed: chosen.seed,
      fmax_mhz: chosen.fmax_mhz,
      lut_trellis_comb: chosen.lut_trellis_comb,
      ff_trellis_ff: chosen.ff_trellis_ff,
      bram_dp16kd: chosen.bram_dp16kd,
      seeds,
    },
    rtl_simulation: rtlSimulation,
    replay_command: V03_REPLAY_COMMAND,
  };
}

export function hardwareCompanionText(companion: HardwareCompanion): string {
  return stableJson(companion);
}
