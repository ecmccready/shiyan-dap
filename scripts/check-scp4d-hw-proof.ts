/**
 * Standalone 4D-SCP Independent Formal Verification, Differential RTL Co-Simulation,
 * EDE Workload-Challenge & Yosys/nextpnr Synthesis Harness (aethel.scp4d-hw-proof/1).
 *
 * Strictly read-only against hw/scp4d/rtl/*.v; all temporary Verilog testbenches,
 * compiled .vvp binaries, Yosys JSONs, and nextpnr reports live inside os.tmpdir().
 *
 * Usage:
 *   npx tsx scripts/check-scp4d-hw-proof.ts
 *   npx tsx scripts/check-scp4d-hw-proof.ts --json
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { canonicalJson } from "../src/lib/aethel-v1/sha256";
import {
  buildDifferentialSuite,
  buildEdeWorkloadChallengeSuite,
  buildExhaustivePrograms,
  composeHardwareProofBundle,
  computeOverallStatus,
  evaluateFormalPropertyReport,
  evaluateScp4dOracle,
  isFsdEdeEquivalenceDomain,
  runExhaustiveOracleSuite,
  summarizeDifferentialResults,
  type CertificationGate,
  type DesignSynthesisEstimate,
  type RtlMonitorObservation,
  type Scp4dDesign,
  type Scp4dProgram,
  type ToolVersionRecord,
  type WorkloadChallengeMeasurement,
} from "../src/lib/scp4d-hw-proof";

const REPO_ROOT = resolve(__dirname, "..");
const FSD_RTL = join(REPO_ROOT, "hw", "scp4d", "rtl", "scp4d_fsd.v");
const EDE_RTL = join(REPO_ROOT, "hw", "scp4d", "rtl", "scp4d_ede.v");
const JSON_MODE = process.argv.includes("--json");

interface RtlEmissionRecord {
  readonly frameIndex: number;
  readonly elem: number;
  readonly decision: 0 | 1;
}

interface RtlProgramRunResult {
  readonly programId: string;
  readonly design: Scp4dDesign;
  readonly done: boolean;
  readonly err: boolean;
  readonly errCode: number;
  readonly evals: number;
  readonly cycles: number;
  readonly framesCompleted: number;
  readonly emissions: readonly RtlEmissionRecord[];
  readonly handshakeViolations: number;
  readonly duplicateEmissionViolations: number;
  readonly eofViolations: number;
  readonly boundedCompletionViolations: number;
  readonly errorSafetyViolations: number;
}

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function getToolVersion(bin: string, args: readonly string[]): string | null {
  try {
    const out = execFileSync("sh", ["-c", `${bin} ${args.join(" ")} 2>&1`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15000,
    });
    const first = out.trim().split(/\r?\n/)[0]?.trim() ?? "";
    return first.length > 0 ? first : "installed";
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string };
    const combined = `${e.stdout ?? ""}\n${e.stderr ?? ""}`.trim();
    const first = combined.split(/\r?\n/)[0]?.trim() ?? "";
    if (first.length > 0 && !first.includes("ENOENT")) return first;
    return null;
  }
}

function toVerilogSigned32(value: number): string {
  const u32 = value >>> 0;
  return `$signed(32'h${u32.toString(16).padStart(8, "0")})`;
}

function packFanTargets(targets: readonly number[], addrW: number, fan: number): number {
  let packed = 0;
  const mask = (1 << addrW) - 1;
  for (let i = 0; i < fan; i += 1) {
    const t = (targets[i] ?? 0) & mask;
    packed = (packed | (t << (i * addrW))) >>> 0;
  }
  return packed >>> 0;
}

function generateVerilogTestbench(design: Scp4dDesign, programs: readonly Scp4dProgram[]): string {
  const lines: string[] = [];
  lines.push("`timescale 1ns/1ps");
  lines.push(`module tb_${design.toLowerCase()}_proof;`);
  lines.push("  localparam integer ADDR_W = 8;");
  lines.push("  localparam integer FAN = 4;");
  lines.push("  reg clk;");
  lines.push("  reg rst;");
  lines.push("  reg signed [31:0] threshold;");
  lines.push("  reg [ADDR_W:0] cfg_D;");
  if (design === "EDE") {
    lines.push("  reg mode_relations;");
    lines.push("  reg cfg_we;");
    lines.push("  reg [ADDR_W-1:0] cfg_src;");
    lines.push("  reg [FAN*ADDR_W-1:0] cfg_tgt;");
    lines.push("  reg [FAN-1:0] cfg_vld;");
  }
  lines.push("  reg in_valid;");
  lines.push("  wire in_ready;");
  lines.push("  reg [ADDR_W-1:0] in_elem;");
  lines.push("  reg signed [31:0] in_code;");
  lines.push("  reg in_event;");
  lines.push("  reg in_eof;");
  lines.push("  reg in_last;");
  lines.push("  wire out_valid;");
  lines.push("  wire [ADDR_W-1:0] out_elem;");
  lines.push("  wire out_decision;");
  lines.push("  wire out_eof;");
  lines.push("  wire done;");
  lines.push("  wire err;");
  lines.push("  wire [3:0] err_code;");
  lines.push("  wire [31:0] evals;");
  lines.push("  wire [31:0] cycles;");
  lines.push("");

  if (design === "FSD") {
    lines.push("  scp4d_fsd #(.ADDR_W(ADDR_W)) dut (");
    lines.push("    .clk(clk), .rst(rst), .threshold(threshold), .cfg_D(cfg_D),");
    lines.push("    .in_valid(in_valid), .in_ready(in_ready), .in_elem(in_elem), .in_code(in_code),");
    lines.push("    .in_event(in_event), .in_eof(in_eof), .in_last(in_last),");
    lines.push("    .out_valid(out_valid), .out_elem(out_elem), .out_decision(out_decision),");
    lines.push("    .out_eof(out_eof), .done(done), .err(err), .err_code(err_code),");
    lines.push("    .evals(evals), .cycles(cycles)");
    lines.push("  );");
  } else {
    lines.push("  scp4d_ede #(.ADDR_W(ADDR_W), .FAN(FAN)) dut (");
    lines.push("    .clk(clk), .rst(rst), .mode_relations(mode_relations), .threshold(threshold), .cfg_D(cfg_D),");
    lines.push("    .cfg_we(cfg_we), .cfg_src(cfg_src), .cfg_tgt(cfg_tgt), .cfg_vld(cfg_vld),");
    lines.push("    .in_valid(in_valid), .in_ready(in_ready), .in_elem(in_elem), .in_code(in_code),");
    lines.push("    .in_event(in_event), .in_eof(in_eof), .in_last(in_last),");
    lines.push("    .out_valid(out_valid), .out_elem(out_elem), .out_decision(out_decision),");
    lines.push("    .out_eof(out_eof), .done(done), .err(err), .err_code(err_code),");
    lines.push("    .evals(evals), .cycles(cycles)");
    lines.push("  );");
  }

  lines.push("");
  lines.push("  integer mon_active;");
  lines.push("  integer mon_frame_idx;");
  lines.push("  integer mon_handshake_viol;");
  lines.push("  integer mon_dup_viol;");
  lines.push("  integer mon_eof_viol;");
  lines.push("  integer mon_bound_viol;");
  lines.push("  integer mon_err_viol;");
  lines.push("  integer mon_prog_idx;");
  lines.push("  integer mon_i;");
  lines.push("  integer prev_done;");
  lines.push("  integer prev_err;");
  lines.push("  reg [255:0] seen_in_frame;");
  lines.push("");
  lines.push("  task clear_monitors;");
  lines.push("    begin");
  lines.push("      mon_frame_idx = 0;");
  lines.push("      mon_handshake_viol = 0;");
  lines.push("      mon_dup_viol = 0;");
  lines.push("      mon_eof_viol = 0;");
  lines.push("      mon_bound_viol = 0;");
  lines.push("      mon_err_viol = 0;");
  lines.push("      prev_done = 0;");
  lines.push("      prev_err = 0;");
  lines.push("      seen_in_frame = 256'd0;");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  task tick;");
  lines.push("    begin");
  lines.push("      clk = 0; #5;");
  lines.push("      clk = 1; #5;");
  lines.push("      if (mon_active && !rst) begin");
  lines.push("        // P5: Error state safety (err and done mutually exclusive; no out_valid while err)");
  lines.push("        if (err && (done || out_valid || in_ready)) mon_err_viol = mon_err_viol + 1;");
  lines.push("        if (prev_err && !err) mon_err_viol = mon_err_viol + 1;");
  lines.push("        // P1: Handshake check during cfg_we (EDE)");
  if (design === "EDE") {
    lines.push("        if (cfg_we && in_ready) mon_handshake_viol = mon_handshake_viol + 1;");
  }
  lines.push("        // P2: No duplicate element emission within a frame (while active, before done)");
  lines.push("        if (out_valid && !prev_done) begin");
  lines.push("          if (seen_in_frame[out_elem]) mon_dup_viol = mon_dup_viol + 1;");
  lines.push("          seen_in_frame[out_elem] = 1'b1;");
  lines.push('          $display("EMIT %0d %0d %0d %0d", mon_prog_idx, mon_frame_idx, out_elem, out_decision);');
  lines.push("        end");
  lines.push("        // P3: Active out_eof pulse increments frame count and clears seen_in_frame");
  lines.push("        if (out_eof && !prev_done) begin");
  lines.push("          mon_frame_idx = mon_frame_idx + 1;");
  lines.push("          seen_in_frame = 256'd0;");
  lines.push("        end");
  lines.push("        prev_done = done;");
  lines.push("        prev_err = err;");
  lines.push("      end");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  task do_reset(input [ADDR_W:0] d_val);");
  lines.push("    integer k;");
  lines.push("    begin");
  lines.push("      mon_active = 0;");
  lines.push("      rst = 1;");
  lines.push("      in_valid = 0; in_elem = 0; in_code = 0; in_event = 0; in_eof = 0; in_last = 0;");
  if (design === "EDE") {
    lines.push("      cfg_we = 0; cfg_src = 0; cfg_tgt = 0; cfg_vld = 0;");
  }
  lines.push("      tick();");
  lines.push("      rst = 0;");
  lines.push("      prev_done = 0;");
  lines.push("      prev_err = 0;");
  lines.push("      seen_in_frame = 256'd0;");
  lines.push("      mon_active = 1;");
  lines.push("      // Wait for S_CLEAR to finish (in_ready asserted)");
  lines.push("      k = 0;");
  lines.push("      while (!in_ready && !err && k < (d_val + 8)) begin");
  lines.push("        tick();");
  lines.push("        k = k + 1;");
  lines.push("      end");
  lines.push("      if (!in_ready && !err) mon_handshake_viol = mon_handshake_viol + 1;");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  task send_beat(input [ADDR_W-1:0] e, input signed [31:0] c, input ev, input eof, input lst, input integer max_wait);");
  lines.push("    integer w;");
  lines.push("    begin");
  lines.push("      if (!done && !err) begin");
  lines.push("        w = 0;");
  lines.push("        while (!in_ready && !done && !err && w < max_wait) begin");
  lines.push("          tick();");
  lines.push("          w = w + 1;");
  lines.push("        end");
  lines.push("        if (w >= max_wait && !done && !err) mon_bound_viol = mon_bound_viol + 1;");
  lines.push("        if (!done && !err && in_ready) begin");
  lines.push("          in_valid = 1; in_elem = e; in_code = c; in_event = ev; in_eof = eof; in_last = lst;");
  lines.push("          tick();");
  lines.push("          in_valid = 0; in_elem = 0; in_code = 0; in_event = 0; in_eof = 0; in_last = 0;");
  lines.push("        end");
  lines.push("      end");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  task wait_finish(input integer max_wait);");
  lines.push("    integer w;");
  lines.push("    begin");
  lines.push("      w = 0;");
  lines.push("      while (!done && !err && w < max_wait) begin");
  lines.push("        tick();");
  lines.push("        w = w + 1;");
  lines.push("      end");
  lines.push("      if (!done && !err) mon_bound_viol = mon_bound_viol + 1;");
  lines.push("      // Two settle ticks to verify error/done latching safety");
  lines.push("      tick();");
  lines.push("      tick();");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  initial begin");
  lines.push("    clk = 0; rst = 1; mon_active = 0;");
  lines.push("    in_valid = 0; in_elem = 0; in_code = 0; in_event = 0; in_eof = 0; in_last = 0;");
  if (design === "EDE") {
    lines.push("    mode_relations = 0; cfg_we = 0; cfg_src = 0; cfg_tgt = 0; cfg_vld = 0;");
  }

  for (let pIdx = 0; pIdx < programs.length; pIdx += 1) {
    const p = programs[pIdx];
    const oracle = evaluateScp4dOracle(design, p);
    const maxWait = Math.max(64, oracle.maxCycleBound + 32);

    lines.push(`    // Program ${pIdx}: ${p.id}`);
    lines.push(`    mon_prog_idx = ${pIdx};`);
    lines.push("    clear_monitors();");
    lines.push(`    cfg_D = ${p.cfgD};`);
    lines.push(`    threshold = ${toVerilogSigned32(p.threshold)};`);
    if (design === "EDE") {
      lines.push(`    mode_relations = ${p.modeRelations ? 1 : 0};`);
    }
    lines.push(`    do_reset(${p.cfgD});`);

    if (design === "EDE" && p.modeRelations) {
      lines.push(`    for (mon_i = 0; mon_i < ${p.cfgD}; mon_i = mon_i + 1) begin cfg_we = 1; cfg_src = mon_i[ADDR_W-1:0]; cfg_tgt = 32'h0; cfg_vld = 4'd0; tick(); end cfg_we = 0;`);
    }
    if (design === "EDE" && p.fanConfigs.length > 0) {
      for (const fc of p.fanConfigs) {
        const packed = packFanTargets(fc.targets, p.addrW, p.fan);
        lines.push(
          `    if (!err) begin cfg_we = 1; cfg_src = ${fc.src & 0xff}; cfg_tgt = 32'h${packed.toString(16)}; cfg_vld = 4'd${fc.validMask & 0xf}; tick(); cfg_we = 0; end`,
        );
      }
    }

    for (let bIdx = 0; bIdx < p.beats.length; bIdx += 1) {
      if (p.midStreamResetAtBeat !== undefined && bIdx === p.midStreamResetAtBeat) {
        // Wait for prior frame EOF to complete before mid-stream reset
        lines.push(`    begin integer rw; rw = 0; while (!in_ready && !done && !err && rw < ${maxWait}) begin tick(); rw = rw + 1; end end`);
        lines.push(`    do_reset(${p.cfgD});`);
      }
      const b = p.beats[bIdx];
      lines.push(
        `    send_beat(${b.elem & 0xff}, ${toVerilogSigned32(b.code)}, ${b.isEvent ? 1 : 0}, ${b.isEof ? 1 : 0}, ${b.isLast ? 1 : 0}, ${maxWait});`,
      );
    }

    lines.push(`    wait_finish(${maxWait});`);
    lines.push(
      '    $display("RES %0d %0d %0d %0d %0d %0d %0d %0d %0d %0d %0d %0d", mon_prog_idx, done, err, err_code, evals, cycles, mon_frame_idx, mon_handshake_viol, mon_dup_viol, mon_eof_viol, mon_bound_viol, mon_err_viol);',
    );
  }

  lines.push("    $finish;");
  lines.push("  end");
  lines.push("endmodule");
  return lines.join("\n") + "\n";
}

function runCompiledRtlBatch(
  design: Scp4dDesign,
  programs: readonly Scp4dProgram[],
  workDir: string,
): readonly RtlProgramRunResult[] {
  const rtlPath = design === "FSD" ? FSD_RTL : EDE_RTL;
  const tbPath = join(workDir, `tb_${design.toLowerCase()}.v`);
  const vvpPath = join(workDir, `tb_${design.toLowerCase()}.vvp`);
  writeFileSync(tbPath, generateVerilogTestbench(design, programs), "utf8");

  execFileSync("iverilog", ["-g2012", "-o", vvpPath, rtlPath, tbPath], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 60000,
  });

  const simOut = execFileSync("vvp", [vvpPath], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 120000,
    maxBuffer: 32 * 1024 * 1024,
  });

  const emissionsByProg = new Map<number, RtlEmissionRecord[]>();
  const resultsByProg = new Map<number, RtlProgramRunResult>();

  for (const rawLine of simOut.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("EMIT ")) {
      const parts = line.split(/\s+/);
      const pIdx = Number(parts[1]);
      const frameIndex = Number(parts[2]);
      const elem = Number(parts[3]);
      const decision: 0 | 1 = Number(parts[4]) === 1 ? 1 : 0;
      const list = emissionsByProg.get(pIdx) ?? [];
      list.push({ frameIndex, elem, decision });
      emissionsByProg.set(pIdx, list);
    } else if (line.startsWith("RES ")) {
      const parts = line.split(/\s+/);
      const pIdx = Number(parts[1]);
      const prog = programs[pIdx];
      resultsByProg.set(pIdx, {
        programId: prog.id,
        design,
        done: Number(parts[2]) === 1,
        err: Number(parts[3]) === 1,
        errCode: Number(parts[4]),
        evals: Number(parts[5]),
        cycles: Number(parts[6]),
        framesCompleted: Number(parts[7]),
        emissions: emissionsByProg.get(pIdx) ?? [],
        handshakeViolations: Number(parts[8]),
        duplicateEmissionViolations: Number(parts[9]),
        eofViolations: Number(parts[10]),
        boundedCompletionViolations: Number(parts[11]),
        errorSafetyViolations: Number(parts[12]),
      });
    }
  }

  return programs.map((p, idx) => {
    const found = resultsByProg.get(idx);
    if (!found) {
      throw new Error(`Missing RTL simulation result for ${design} program ${p.id}`);
    }
    return found;
  });
}

function canonicalizeEmissions(
  emissions: readonly RtlEmissionRecord[],
  frameCount: number,
): readonly (readonly { elem: number; decision: 0 | 1 }[])[] {
  const frames: { elem: number; decision: 0 | 1 }[][] = Array.from({ length: frameCount }, () => []);
  for (const em of emissions) {
    if (em.frameIndex >= 0 && em.frameIndex < frameCount) {
      frames[em.frameIndex].push({ elem: em.elem, decision: em.decision });
    }
  }
  for (const f of frames) f.sort((a, b) => a.elem - b.elem);
  return frames;
}

function runYosysAndNextpnr(
  design: Scp4dDesign,
  topModule: "scp4d_fsd" | "scp4d_ede",
  rtlPath: string,
  workDir: string,
  hasYosys: boolean,
  hasNextpnr: boolean,
): DesignSynthesisEstimate {
  const targetDevice = "Lattice ECP5 LFE5U-85F-6BG756C (--85k CABGA756)";
  if (!hasYosys) {
    return {
      design,
      topModule,
      targetDevice,
      status: "SKIPPED_TOOL_UNAVAILABLE",
      yosysCellCount: null,
      trellisCombCells: null,
      trellisFfCells: null,
      dp16kdBramBlocks: null,
      longestTopologicalPathLevels: null,
      nextpnrEstimatedMaxClockMhz: null,
      nextpnrCriticalPathNs: null,
      note: "yosys not installed on host; synthesis gate marked SKIPPED_TOOL_UNAVAILABLE (never PASS).",
    };
  }

  try {
    const jsonOut = join(workDir, `${topModule}.json`);
    const cfgOut = join(workDir, `${topModule}.config`);
    const yosysOut = execFileSync(
      "yosys",
      ["-p", `read_verilog ${rtlPath}; synth_ecp5 -top ${topModule} -json ${jsonOut}; stat; ltp`],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 120000,
        maxBuffer: 16 * 1024 * 1024,
      },
    );

    const cellMatch = yosysOut.match(/Number of cells:\s+(\d+)/);
    const yosysCellCount = cellMatch ? Number(cellMatch[1]) : null;
    const ltpMatch = yosysOut.match(/Longest topological path in [^\n]+\(length=(\d+)\)/);
    const longestTopologicalPathLevels = ltpMatch ? Number(ltpMatch[1]) : null;

    let trellisCombCells: number | null = null;
    let trellisFfCells: number | null = null;
    let dp16kdBramBlocks: number | null = null;
    let nextpnrEstimatedMaxClockMhz: number | null = null;
    let nextpnrCriticalPathNs: number | null = null;

    if (hasNextpnr) {
      let pnrLog = "";
      try {
        pnrLog = execFileSync(
          "nextpnr-ecp5",
          [
            "--85k",
            "--package",
            "CABGA756",
            "--json",
            jsonOut,
            "--textcfg",
            cfgOut,
            "--lpf-allow-unconstrained",
            "--seed",
            "1",
          ],
          {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
            timeout: 120000,
            maxBuffer: 16 * 1024 * 1024,
          },
        );
      } catch (pnrErr: unknown) {
        const e = pnrErr as { stdout?: string; stderr?: string; status?: number };
        pnrLog = `${e.stdout ?? ""}\n${e.stderr ?? ""}`;
        if (e.status !== 0) {
          throw new Error(`nextpnr-ecp5 exited with status ${e.status}`);
        }
      }

      // nextpnr writes Info logs to stderr; capture via combined execution using bash or stderr fallback
      if (!pnrLog.includes("Max frequency")) {
        const pnrCombined = execFileSync(
          "sh",
          [
            "-c",
            `nextpnr-ecp5 --85k --package CABGA756 --json "${jsonOut}" --textcfg "${cfgOut}" --lpf-allow-unconstrained --seed 1 2>&1`,
          ],
          {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
            timeout: 120000,
            maxBuffer: 16 * 1024 * 1024,
          },
        );
        pnrLog = pnrCombined;
      }

      const combM = pnrLog.match(/TRELLIS_COMB:\s+(\d+)\s*\//);
      const ffM = pnrLog.match(/TRELLIS_FF:\s+(\d+)\s*\//);
      const bramM = pnrLog.match(/DP16KD:\s+(\d+)\s*\//);
      // Take the final post-routing Max frequency report
      const fmaxMatches = Array.from(pnrLog.matchAll(/Max frequency for clock[^:]+:\s+([0-9.]+)\s+MHz/g));
      const lastFmax = fmaxMatches.length > 0 ? Number(fmaxMatches[fmaxMatches.length - 1][1]) : null;
      const critPathNs = lastFmax && lastFmax > 0 ? Math.round((1000 / lastFmax) * 100) / 100 : null;

      trellisCombCells = combM ? Number(combM[1]) : null;
      trellisFfCells = ffM ? Number(ffM[1]) : null;
      dp16kdBramBlocks = bramM ? Number(bramM[1]) : null;
      nextpnrEstimatedMaxClockMhz = lastFmax;
      nextpnrCriticalPathNs = critPathNs;
    }

    return {
      design,
      topModule,
      targetDevice,
      status: "SYNTHESIS_ESTIMATE_ONLY",
      yosysCellCount,
      trellisCombCells,
      trellisFfCells,
      dp16kdBramBlocks,
      longestTopologicalPathLevels,
      nextpnrEstimatedMaxClockMhz,
      nextpnrCriticalPathNs,
      note: hasNextpnr
        ? "SYNTHESIS_ESTIMATE_ONLY from live Yosys synth_ecp5 + nextpnr-ecp5 place-and-route; distinct from physical board measurements."
        : "SYNTHESIS_ESTIMATE_ONLY from live Yosys synth_ecp5 (nextpnr-ecp5 unavailable).",
    };
  } catch (err: unknown) {
    return {
      design,
      topModule,
      targetDevice,
      status: "FAILED",
      yosysCellCount: null,
      trellisCombCells: null,
      trellisFfCells: null,
      dp16kdBramBlocks: null,
      longestTopologicalPathLevels: null,
      nextpnrEstimatedMaxClockMhz: null,
      nextpnrCriticalPathNs: null,
      note: `Synthesis failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function main(): void {
  const rtlSourceHashes = {
    scp4dFsdSha256: sha256File(FSD_RTL),
    scp4dEdeSha256: sha256File(EDE_RTL),
  };

  const toolVersions: ToolVersionRecord = {
    iverilog: getToolVersion("iverilog", ["-V"]),
    yosys: getToolVersion("yosys", ["-V"]),
    nextpnrEcp5: getToolVersion("nextpnr-ecp5", ["--version"]),
  };

  const hasIverilog = toolVersions.iverilog !== null;
  const hasYosys = toolVersions.yosys !== null;
  const hasNextpnr = toolVersions.nextpnrEcp5 !== null;

  // 1. Strict status-algebra self-test (failed/skipped NEVER becomes PASS)
  const failCheck = computeOverallStatus([
    { id: "a", name: "a", status: "PASS", detail: "ok" },
    { id: "b", name: "b", status: "FAIL", detail: "bad" },
  ]);
  const skipCheck = computeOverallStatus([
    { id: "a", name: "a", status: "PASS", detail: "ok" },
    { id: "b", name: "b", status: "SKIPPED_TOOL_UNAVAILABLE", detail: "missing" },
  ]);
  const statusAlgebraPassed =
    failCheck.overallStatus === "FAIL" &&
    !failCheck.allGatesPassed &&
    skipCheck.overallStatus === "PARTIAL_SKIPPED" &&
    !skipCheck.allGatesPassed;

  // 2. Independent exhaustive oracle suite
  const exhaustiveReport = runExhaustiveOracleSuite();
  const exhaustivePrograms = buildExhaustivePrograms();
  const diffSpecs = buildDifferentialSuite();
  const challengeSpecs = buildEdeWorkloadChallengeSuite();

  const allPrograms: Scp4dProgram[] = [
    ...exhaustivePrograms,
    ...diffSpecs.map((d) => d.program),
    ...challengeSpecs.map((c) => c.program),
  ];

  const workDir = mkdtempSync(join(tmpdir(), "scp4d-hw-proof-"));
  const observations: RtlMonitorObservation[] = [];
  let rtlExhaustivePassed = false;
  let rtlExhaustiveMismatches = 0;
  let equivalenceChecked = 0;
  let equivalenceViolations = 0;
  const failingSeeds: number[] = [];
  const workloadChallenges: WorkloadChallengeMeasurement[] = [];
  let fsdSynth: DesignSynthesisEstimate;
  let edeSynth: DesignSynthesisEstimate;

  try {
    if (hasIverilog) {
      const fsdRuns = runCompiledRtlBatch("FSD", allPrograms, workDir);
      const edeRuns = runCompiledRtlBatch("EDE", allPrograms, workDir);

      const fsdById = new Map(fsdRuns.map((r) => [r.programId, r]));
      const edeById = new Map(edeRuns.map((r) => [r.programId, r]));

      const checkAgainstOracle = (prog: Scp4dProgram, run: RtlProgramRunResult): boolean => {
        const oracle = evaluateScp4dOracle(run.design, prog);
        const rtlCanon = canonicalizeEmissions(run.emissions, run.framesCompleted);
        const match =
          oracle.ok &&
          run.done === oracle.done &&
          run.err === oracle.err &&
          run.errCode === oracle.errCode &&
          run.evals === oracle.expectedEvals &&
          run.framesCompleted === oracle.framesCompleted &&
          JSON.stringify(rtlCanon) === JSON.stringify(oracle.canonicalEmissionsByFrame);

        const eofMismatch = run.framesCompleted !== oracle.framesCompleted ? 1 : 0;
        const errCodeMismatch = run.err !== oracle.err || run.errCode !== oracle.errCode ? 1 : 0;

        observations.push({
          programId: prog.id,
          design: run.design,
          handshakeViolations: run.handshakeViolations,
          duplicateEmissionViolations: run.duplicateEmissionViolations,
          eofViolations: run.eofViolations + eofMismatch,
          boundedCompletionViolations: run.boundedCompletionViolations,
          errorSafetyViolations: run.errorSafetyViolations + errCodeMismatch,
          cyclesObserved: run.cycles,
          maxCycleBound: oracle.maxCycleBound,
          evalsObserved: run.evals,
          doneObserved: run.done,
          errObserved: run.err,
          errCodeObserved: run.errCode,
          oracleMatch: match,
        });
        return match;
      };

      // Check exhaustive RTL runs
      for (const prog of exhaustivePrograms) {
        const fRun = fsdById.get(prog.id)!;
        const eRun = edeById.get(prog.id)!;
        const fOk = checkAgainstOracle(prog, fRun);
        const eOk = checkAgainstOracle(prog, eRun);
        if (!fOk || !eOk) rtlExhaustiveMismatches += 1;

        if (isFsdEdeEquivalenceDomain(prog)) {
          equivalenceChecked += 1;
          const fCanon = canonicalizeEmissions(fRun.emissions, fRun.framesCompleted);
          const eCanon = canonicalizeEmissions(eRun.emissions, eRun.framesCompleted);
          const eqOk =
            fRun.done === eRun.done &&
            fRun.err === eRun.err &&
            fRun.errCode === eRun.errCode &&
            fRun.framesCompleted === eRun.framesCompleted &&
            JSON.stringify(fCanon) === JSON.stringify(eCanon);
          if (!eqOk) equivalenceViolations += 1;
        }
      }
      rtlExhaustivePassed = rtlExhaustiveMismatches === 0;

      // Check seeded randomized differential RTL runs
      for (const ds of diffSpecs) {
        const fRun = fsdById.get(ds.program.id)!;
        const eRun = edeById.get(ds.program.id)!;
        const fOk = checkAgainstOracle(ds.program, fRun);
        const eOk = checkAgainstOracle(ds.program, eRun);
        let eqOk = true;
        if (isFsdEdeEquivalenceDomain(ds.program)) {
          equivalenceChecked += 1;
          const fCanon = canonicalizeEmissions(fRun.emissions, fRun.framesCompleted);
          const eCanon = canonicalizeEmissions(eRun.emissions, eRun.framesCompleted);
          eqOk =
            fRun.done === eRun.done &&
            fRun.err === eRun.err &&
            fRun.framesCompleted === eRun.framesCompleted &&
            JSON.stringify(fCanon) === JSON.stringify(eCanon);
          if (!eqOk) equivalenceViolations += 1;
        }
        if (!fOk || !eOk || !eqOk) {
          failingSeeds.push(ds.seed);
        }
      }

      // Measure EDE Workload-Challenge Suite on live RTL
      for (const cs of challengeSpecs) {
        const fRun = fsdById.get(cs.program.id)!;
        const eRun = edeById.get(cs.program.id)!;
        const fOk = checkAgainstOracle(cs.program, fRun);
        const eOk = checkAgainstOracle(cs.program, eRun);
        equivalenceChecked += 1;
        const fCanon = canonicalizeEmissions(fRun.emissions, fRun.framesCompleted);
        const eCanon = canonicalizeEmissions(eRun.emissions, eRun.framesCompleted);
        const eqOk = JSON.stringify(fCanon) === JSON.stringify(eCanon);
        if (!eqOk) equivalenceViolations += 1;

        const winnerByCycles =
          eRun.cycles < fRun.cycles ? "EDE" : eRun.cycles > fRun.cycles ? "FSD" : "TIE";
        const winnerByEvals =
          eRun.evals < fRun.evals ? "EDE" : eRun.evals > fRun.evals ? "FSD" : "TIE";

        workloadChallenges.push({
          regimeId: cs.regimeId,
          label: cs.label,
          seed: cs.seed,
          cfgD: cs.cfgD,
          frames: cs.frames,
          modeRelations: cs.modeRelations,
          fsdCycles: fRun.cycles,
          edeCycles: eRun.cycles,
          fsdEvals: fRun.evals,
          edeEvals: eRun.evals,
          cycleRatioFsdOverEde: eRun.cycles > 0 ? round3(fRun.cycles / eRun.cycles) : 0,
          evalRatioFsdOverEde: eRun.evals > 0 ? round3(fRun.evals / eRun.evals) : 0,
          winnerByCycles,
          winnerByEvals,
          decisionsEquivalent: eqOk,
          oracleVerified: fOk && eOk,
        });
      }
    }

    // 3. Live Yosys + nextpnr-ecp5 synthesis estimates
    fsdSynth = runYosysAndNextpnr("FSD", "scp4d_fsd", FSD_RTL, workDir, hasYosys, hasNextpnr);
    edeSynth = runYosysAndNextpnr("EDE", "scp4d_ede", EDE_RTL, workDir, hasYosys, hasNextpnr);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  const formalReport = evaluateFormalPropertyReport(
    observations,
    equivalenceChecked,
    equivalenceViolations,
  );

  const totalDiffBeats = diffSpecs.reduce((acc, s) => acc + s.program.beats.length, 0);
  const totalDiffFrames = diffSpecs.reduce(
    (acc, s) => acc + s.program.beats.filter((b) => b.isEof).length,
    0,
  );
  const diffSummary = summarizeDifferentialResults(
    diffSpecs.map((d) => d.seed),
    failingSeeds,
    totalDiffBeats,
    totalDiffFrames,
  );

  const challengeAllVerified =
    workloadChallenges.length === challengeSpecs.length &&
    workloadChallenges.every((w) => w.decisionsEquivalent && w.oracleVerified);

  const gates: CertificationGate[] = [
    {
      id: "G1_STATUS_ALGEBRA",
      name: "Certification Bundle Status Algebra (Failed/Skipped Never Pass)",
      status: statusAlgebraPassed ? "PASS" : "FAIL",
      detail: statusAlgebraPassed
        ? "Verified FAIL -> FAIL and SKIPPED_TOOL_UNAVAILABLE -> PARTIAL_SKIPPED."
        : "Status algebra invariant violated.",
    },
    {
      id: "G2_EXHAUSTIVE_ORACLE",
      name: "Independent Exhaustive Small-State & Boundary Oracle Suite",
      status: exhaustiveReport.passed ? "PASS" : "FAIL",
      detail: `${exhaustiveReport.validPrograms} valid + ${exhaustiveReport.invalidBoundaryPrograms} invalid boundary programs; FSD=EDE ${exhaustiveReport.fsdEdeEquivalencePassed}/${exhaustiveReport.fsdEdeEquivalenceChecked}; deterministic rerun=${exhaustiveReport.deterministicRerunMatch}.`,
    },
    {
      id: "G3_EXHAUSTIVE_RTL_COSIM",
      name: "Live Compiled RTL Exhaustive Co-Simulation (iverilog/vvp)",
      status: !hasIverilog
        ? "SKIPPED_TOOL_UNAVAILABLE"
        : rtlExhaustivePassed
          ? "PASS"
          : "FAIL",
      detail: !hasIverilog
        ? "iverilog unavailable."
        : `${exhaustivePrograms.length} exhaustive programs x 2 designs (FSD & EDE); mismatches=${rtlExhaustiveMismatches}.`,
    },
    {
      id: "G4_FORMAL_PROPERTIES",
      name: "Formal Property Monitors P1-P6 Directly on RTL",
      status: !hasIverilog
        ? "SKIPPED_TOOL_UNAVAILABLE"
        : formalReport.allPropertiesPassed
          ? "PASS"
          : "FAIL",
      detail: !hasIverilog
        ? "iverilog unavailable."
        : `6/6 formal properties checked across ${formalReport.totalRunsChecked} live RTL runs (${equivalenceChecked} FSD-vs-EDE equivalence pairs).`,
    },
    {
      id: "G5_RANDOMIZED_DIFFERENTIAL",
      name: "Seeded Randomized Differential Testing (Oracle vs Live RTL)",
      status: !hasIverilog
        ? "SKIPPED_TOOL_UNAVAILABLE"
        : diffSummary.allPassed
          ? "PASS"
          : "FAIL",
      detail: !hasIverilog
        ? "iverilog unavailable."
        : `${diffSummary.seedsPassed}/${diffSummary.totalSeedsRun} seeds passed (${diffSummary.totalBeatsTested} beats, ${diffSummary.totalFramesTested} frames); failingSeeds=[${diffSummary.failingSeeds.join(",")}].`,
    },
    {
      id: "G6_EDE_WORKLOAD_CHALLENGE",
      name: "EDE Workload-Challenge Suite (Sparse, Medium, Dense, Adversarial Fan-Out)",
      status: !hasIverilog
        ? "SKIPPED_TOOL_UNAVAILABLE"
        : challengeAllVerified
          ? "PASS"
          : "FAIL",
      detail: !hasIverilog
        ? "iverilog unavailable."
        : `${workloadChallenges.length}/4 regimes verified bit-exact on live RTL; EDE wins ${workloadChallenges.filter((w) => w.winnerByCycles === "EDE").length} regimes by cycles, FSD wins ${workloadChallenges.filter((w) => w.winnerByCycles === "FSD").length} regimes by cycles.`,
    },
    {
      id: "G7_YOSYS_SYNTHESIS",
      name: "Live Yosys synth_ecp5 Resource Estimates (SYNTHESIS_ESTIMATE_ONLY)",
      status: !hasYosys
        ? "SKIPPED_TOOL_UNAVAILABLE"
        : fsdSynth.status === "SYNTHESIS_ESTIMATE_ONLY" && edeSynth.status === "SYNTHESIS_ESTIMATE_ONLY"
          ? "PASS"
          : "FAIL",
      detail: !hasYosys
        ? "yosys unavailable."
        : `FSD cells=${fsdSynth.yosysCellCount} (ltp=${fsdSynth.longestTopologicalPathLevels}); EDE cells=${edeSynth.yosysCellCount} (ltp=${edeSynth.longestTopologicalPathLevels}).`,
    },
    {
      id: "G8_NEXTPNR_TIMING",
      name: "Live nextpnr-ecp5 Place-and-Route Timing Estimates (SYNTHESIS_ESTIMATE_ONLY)",
      status: !hasNextpnr || !hasYosys
        ? "SKIPPED_TOOL_UNAVAILABLE"
        : fsdSynth.nextpnrEstimatedMaxClockMhz !== null && edeSynth.nextpnrEstimatedMaxClockMhz !== null
          ? "PASS"
          : "FAIL",
      detail:
        !hasNextpnr || !hasYosys
          ? "nextpnr-ecp5 or yosys unavailable."
          : `FSD Fmax=${fsdSynth.nextpnrEstimatedMaxClockMhz} MHz (${fsdSynth.nextpnrCriticalPathNs} ns, ${fsdSynth.dp16kdBramBlocks} DP16KD); EDE Fmax=${edeSynth.nextpnrEstimatedMaxClockMhz} MHz (${edeSynth.nextpnrCriticalPathNs} ns, ${edeSynth.dp16kdBramBlocks} DP16KD).`,
    },
  ];

  const bundle = composeHardwareProofBundle({
    rtlSourceHashes,
    toolVersions,
    gates,
    exhaustive: exhaustiveReport,
    formal: formalReport,
    differential: diffSummary,
    workloadChallenges,
    synthesisEstimates: { fsd: fsdSynth, ede: edeSynth },
  });

  if (JSON_MODE) {
    process.stdout.write(canonicalJson(bundle));
  } else {
    console.log("========================================================================");
    console.log(`4D-SCP Independent Hardware Proof Bundle (${bundle.schema})`);
    console.log(`Overall Status: ${bundle.overallStatus} | All Gates Passed: ${bundle.allGatesPassed}`);
    console.log(`Bundle SHA-256: ${bundle.bundleHash}`);
    console.log("========================================================================");
    console.log("Tool Versions:", JSON.stringify(bundle.toolVersions));
    console.log("Gates:");
    for (const g of bundle.gates) {
      console.log(`  [${g.status}] ${g.id}: ${g.detail}`);
    }
    console.log("Workload-Challenge Efficiency (Live RTL — FSD vs EDE):");
    for (const w of bundle.machineDesignComparison.workloadRegimeEfficiency) {
      console.log(
        `  - ${w.regimeId}: FSD=${w.fsdCycles} cyc/${w.fsdEvals} evals vs EDE=${w.edeCycles} cyc/${w.edeEvals} evals | cycleRatio=${w.cycleRatioFsdOverEde}x (${w.winnerByCycles}) | evalRatio=${w.evalRatioFsdOverEde}x (${w.winnerByEvals})`,
      );
    }
    console.log("Synthesis Estimates (SYNTHESIS_ESTIMATE_ONLY — NOT Physical Silicon):");
    console.log(
      `  - scp4d_fsd: cells=${fsdSynth.yosysCellCount}, COMB=${fsdSynth.trellisCombCells}, FF=${fsdSynth.trellisFfCells}, DP16KD=${fsdSynth.dp16kdBramBlocks}, ltp=${fsdSynth.longestTopologicalPathLevels}, Fmax=${fsdSynth.nextpnrEstimatedMaxClockMhz} MHz (${fsdSynth.nextpnrCriticalPathNs} ns)`,
    );
    console.log(
      `  - scp4d_ede: cells=${edeSynth.yosysCellCount}, COMB=${edeSynth.trellisCombCells}, FF=${edeSynth.trellisFfCells}, DP16KD=${edeSynth.dp16kdBramBlocks}, ltp=${edeSynth.longestTopologicalPathLevels}, Fmax=${edeSynth.nextpnrEstimatedMaxClockMhz} MHz (${edeSynth.nextpnrCriticalPathNs} ns)`,
    );
    console.log(`Boundary: physicalSilicon=${bundle.substrateBoundaries.physicalSiliconStatus} | physicalBoard=${bundle.substrateBoundaries.physicalBoardStatus}`);
  }

  if (bundle.overallStatus !== "PASS") {
    process.exit(1);
  }
}

main();
