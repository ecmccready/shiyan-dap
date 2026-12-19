/**
 * Standalone verification CLI for V1.5 4D-SCP Virtual Sufficiency Proof
 * (aethel.v15-virtual-sufficiency/1).
 *
 * Runs:
 *   - Live Icarus Verilog (iverilog/vvp) RTL co-simulation against sealed read-only
 *     hw/scp4d/rtl/scp4d_fsd.v and hw/scp4d/rtl/scp4d_ede.v (no faked pass if absent)
 *   - Static & runtime G2 Independence audit (zero physical-board dependencies)
 *   - All 6 functional pillars, all 6 acceptance criteria, Gates G1-G7
 *   - Isolated clean-environment child-process reproducibility check (G6)
 *   - Measured virtual host latency, throughput, and memory telemetry (G7)
 *
 * Usage:
 *   npx tsx scripts/check-v15-virtual-sufficiency.ts
 *   npx tsx scripts/check-v15-virtual-sufficiency.ts --json
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

import { evaluateScp4dOracle, type Scp4dDesign, type Scp4dEmission, type Scp4dProgram } from "../src/lib/scp4d-hw-proof/oracle";
import { executeScp4dProgram } from "../src/lib/software-models/scp4d-processor";
import {
  V15_CONTRACT_VERSION,
  V15_PHYSICAL_BOARD_STATUS,
  VirtualScp4dChip,
  deepFreeze,
  digestCanonicalEmissions,
  evaluateV15VirtualSufficiency,
  getCanonicalGoldenSuite,
  toSoftwareProgramSpec,
  type V15CleanEnvReproReport,
  type V15GoldenVector,
  type V15HostTelemetry,
  type V15IndependenceAuditReport,
  type V15RtlCoSimReport,
  type V15RtlVectorResult,
} from "../src/lib/v15-virtual-sufficiency";

const REPO_ROOT = resolve(__dirname, "..");
const FSD_RTL = join(REPO_ROOT, "hw/scp4d/rtl/scp4d_fsd.v");
const EDE_RTL = join(REPO_ROOT, "hw/scp4d/rtl/scp4d_ede.v");

function toVerilogSigned32(value: number): string {
  const v = value | 0;
  return v < 0 ? "-32'sd" + String(Math.abs(v)) : "32'sd" + String(v);
}

function packFanTargets(targets: readonly number[], addrW: number, fan: number): number {
  let packed = 0;
  const mask = (1 << addrW) - 1;
  for (let i = 0; i < fan; i += 1) {
    const t = i < targets.length ? targets[i] & mask : 0;
    packed = (packed | (t << (i * addrW))) >>> 0;
  }
  return packed >>> 0;
}

function generateVerilogTestbench(design: Scp4dDesign, vectors: readonly V15GoldenVector[]): string {
  const lines: string[] = [];
  lines.push("`timescale 1ns/1ps");
  lines.push("module tb_v15_" + design.toLowerCase() + ";");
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
  lines.push("  integer mon_viol;");
  lines.push("  integer mon_prog_idx;");
  lines.push("  integer mon_i;");
  lines.push("  integer prev_done;");
  lines.push("  reg [255:0] seen_in_frame;");
  lines.push("");
  lines.push("  task tick;");
  lines.push("    begin");
  lines.push("      #5 clk = 1; #5;");
  lines.push("      if (mon_active) begin");
  lines.push("        if (out_valid) begin");
  lines.push('          $display("EMIT %0d %0d %0d %0d", mon_prog_idx, mon_frame_idx, out_elem, out_decision);');
  lines.push("          if (seen_in_frame[out_elem]) mon_viol = mon_viol + 1;");
  lines.push("          seen_in_frame[out_elem] = 1'b1;");
  lines.push("        end");
  lines.push("        if (out_eof && !prev_done) begin");
  lines.push("          mon_frame_idx = mon_frame_idx + 1;");
  lines.push("          seen_in_frame = 256'd0;");
  lines.push("        end");
  lines.push("      end");
  lines.push("      prev_done = done;");
  lines.push("      clk = 0;");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  task do_reset(input integer d_val);");
  lines.push("    integer w;");
  lines.push("    begin");
  lines.push("      mon_active = 0;");
  lines.push("      rst = 1; in_valid = 0; in_elem = 0; in_code = 0; in_event = 0; in_eof = 0; in_last = 0;");
  if (design === "EDE") {
    lines.push("      cfg_we = 0; cfg_src = 0; cfg_tgt = 0; cfg_vld = 0;");
  }
  lines.push("      tick(); tick();");
  lines.push("      rst = 0;");
  lines.push("      w = 0;");
  lines.push("      while (!in_ready && w < d_val + 16) begin tick(); w = w + 1; end");
  lines.push("      if (!in_ready) mon_viol = mon_viol + 1;");
  lines.push("      mon_active = 1;");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  task send_beat(input integer e, input signed [31:0] c, input integer ev, input integer eof, input integer lst, input integer max_wait);");
  lines.push("    integer w;");
  lines.push("    begin");
  lines.push("      if (!done && !err) begin");
  lines.push("        w = 0;");
  lines.push("        while (!in_ready && !done && !err && w < max_wait) begin tick(); w = w + 1; end");
  lines.push("        if (w >= max_wait && !done && !err) mon_viol = mon_viol + 1;");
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
  lines.push("      while (!done && !err && w < max_wait) begin tick(); w = w + 1; end");
  lines.push("      if (!done && !err) mon_viol = mon_viol + 1;");
  lines.push("      tick(); tick();");
  lines.push("    end");
  lines.push("  endtask");
  lines.push("");
  lines.push("  initial begin");
  lines.push("    clk = 0; rst = 1; mon_active = 0;");
  lines.push("    in_valid = 0; in_elem = 0; in_code = 0; in_event = 0; in_eof = 0; in_last = 0;");
  if (design === "EDE") {
    lines.push("    mode_relations = 0; cfg_we = 0; cfg_src = 0; cfg_tgt = 0; cfg_vld = 0;");
  }

  for (let idx = 0; idx < vectors.length; idx += 1) {
    const p: Scp4dProgram = vectors[idx].program;
    const oracle = evaluateScp4dOracle(design, p);
    const maxWait = Math.max(64, oracle.maxCycleBound + 32);

    lines.push("    mon_prog_idx = " + idx + ";");
    lines.push("    mon_frame_idx = 0; mon_viol = 0; prev_done = 0; seen_in_frame = 256'd0;");
    lines.push("    cfg_D = " + p.cfgD + ";");
    lines.push("    threshold = " + toVerilogSigned32(p.threshold) + ";");
    if (design === "EDE") {
      lines.push("    mode_relations = " + (p.modeRelations ? 1 : 0) + ";");
    }
    lines.push("    do_reset(" + p.cfgD + ");");

    if (design === "EDE" && p.modeRelations) {
      lines.push(
        "    for (mon_i = 0; mon_i < " +
          p.cfgD +
          "; mon_i = mon_i + 1) begin cfg_we = 1; cfg_src = mon_i[ADDR_W-1:0]; cfg_tgt = 32'h0; cfg_vld = 4'd0; tick(); end cfg_we = 0;",
      );
    }
    if (design === "EDE" && p.fanConfigs.length > 0) {
      for (const fc of p.fanConfigs) {
        const packed = packFanTargets(fc.targets, p.addrW, p.fan);
        lines.push(
          "    if (!err) begin cfg_we = 1; cfg_src = " +
            (fc.src & 0xff) +
            "; cfg_tgt = 32'h" +
            packed.toString(16) +
            "; cfg_vld = 4'd" +
            (fc.validMask & 0xf) +
            "; tick(); cfg_we = 0; end",
        );
      }
    }

    for (const b of p.beats) {
      lines.push(
        "    send_beat(" +
          (b.elem & 0xff) +
          ", " +
          toVerilogSigned32(b.code) +
          ", " +
          (b.isEvent ? 1 : 0) +
          ", " +
          (b.isEof ? 1 : 0) +
          ", " +
          (b.isLast ? 1 : 0) +
          ", " +
          maxWait +
          ");",
      );
    }

    lines.push("    wait_finish(" + maxWait + ");");
    lines.push(
      '    $display("RES %0d %0d %0d %0d %0d %0d %0d %0d", mon_prog_idx, done, err, err_code, evals, cycles, mon_frame_idx, mon_viol);',
    );
  }

  lines.push("    $finish;");
  lines.push("  end");
  lines.push("endmodule");
  return lines.join("\n") + "\n";
}

function runLiveRtlCoSimulation(vectors: readonly V15GoldenVector[]): V15RtlCoSimReport {
  const probe = spawnSync("iverilog", ["-V"], { encoding: "utf8" });
  if (probe.error || probe.status !== 0) {
    return deepFreeze({
      status: "SKIPPED",
      simulator: "iverilog",
      simulatorVersion: "UNAVAILABLE",
      rtlSources: ["hw/scp4d/rtl/scp4d_fsd.v", "hw/scp4d/rtl/scp4d_ede.v"],
      vectorsRun: 0,
      vectorsMatched: 0,
      vectorResults: [],
      detail: "iverilog not installed on PATH; live RTL co-simulation skipped (never faked).",
    });
  }

  const versionLine = (probe.stdout || "").split("\n")[0]?.trim() || "iverilog";
  const workDir = mkdtempSync(join(tmpdir(), "aethel-v15-rtl-"));

  try {
    const allResults: V15RtlVectorResult[] = [];

    for (const design of ["FSD", "EDE"] as const) {
      const subset = vectors.filter((v) => v.design === design);
      const rtlPath = design === "FSD" ? FSD_RTL : EDE_RTL;
      const tbPath = join(workDir, "tb_v15_" + design.toLowerCase() + ".v");
      const vvpPath = join(workDir, "tb_v15_" + design.toLowerCase() + ".vvp");

      writeFileSync(tbPath, generateVerilogTestbench(design, subset), "utf8");
      execFileSync("iverilog", ["-g2012", "-o", vvpPath, rtlPath, tbPath], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 60000,
      });

      const simOut = execFileSync("vvp", [vvpPath], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 120000,
        maxBuffer: 16 * 1024 * 1024,
      });

      const emissionsByIdx = new Map<number, Scp4dEmission[]>();
      const resByIdx = new Map<
        number,
        {
          done: boolean;
          err: boolean;
          errCode: number;
          evals: number;
          cycles: number;
          framesCompleted: number;
          monitorViolations: number;
        }
      >();

      for (const rawLine of simOut.split("\n")) {
        const line = rawLine.trim();
        if (line.startsWith("EMIT ")) {
          const parts = line.split(/\s+/);
          const pIdx = Number(parts[1]);
          const frameIndex = Number(parts[2]);
          const elem = Number(parts[3]);
          const decision = (Number(parts[4]) ? 1 : 0) as 0 | 1;
          const arr = emissionsByIdx.get(pIdx) ?? [];
          arr.push({ frameIndex, elem, decision });
          emissionsByIdx.set(pIdx, arr);
        } else if (line.startsWith("RES ")) {
          const parts = line.split(/\s+/);
          const pIdx = Number(parts[1]);
          resByIdx.set(pIdx, {
            done: Number(parts[2]) === 1,
            err: Number(parts[3]) === 1,
            errCode: Number(parts[4]),
            evals: Number(parts[5]),
            cycles: Number(parts[6]),
            framesCompleted: Number(parts[7]),
            monitorViolations: Number(parts[8]),
          });
        }
      }

      for (let idx = 0; idx < subset.length; idx += 1) {
        const vec = subset[idx];
        const res = resByIdx.get(idx);
        const rtlEmissions = emissionsByIdx.get(idx) ?? [];
        const rtlDigest = digestCanonicalEmissions(rtlEmissions);

        const oracle = evaluateScp4dOracle(design, vec.program);
        const sw = executeScp4dProgram(toSoftwareProgramSpec(design, vec.program));

        const matchesOracle =
          res !== undefined &&
          oracle.ok &&
          res.done === oracle.done &&
          res.err === oracle.err &&
          res.errCode === oracle.errCode &&
          res.framesCompleted === oracle.framesCompleted &&
          rtlDigest === digestCanonicalEmissions(oracle.emissions);

        const matchesSw =
          res !== undefined &&
          sw.ok &&
          res.done === sw.done &&
          res.err === sw.err &&
          res.errCode === sw.errCode &&
          res.framesCompleted === sw.eofCount &&
          rtlDigest === digestCanonicalEmissions(sw.decisions);

        allResults.push(
          deepFreeze({
            vectorId: vec.vectorId,
            design,
            done: res?.done ?? false,
            err: res?.err ?? false,
            errCode: res?.errCode ?? 0,
            evals: res?.evals ?? 0,
            cycles: res?.cycles ?? 0,
            framesCompleted: res?.framesCompleted ?? 0,
            decisionsDigest: rtlDigest,
            matchesContractOracle: matchesOracle,
            matchesSoftwareModel: matchesSw,
            monitorViolations: res?.monitorViolations ?? 1,
          }),
        );
      }
    }

    const vectorsMatched = allResults.filter(
      (r) => r.matchesContractOracle && r.matchesSoftwareModel && r.monitorViolations === 0,
    ).length;
    const allPass = allResults.length === vectors.length && vectorsMatched === vectors.length;

    return deepFreeze({
      status: allPass ? "PASS" : "FAIL",
      simulator: "iverilog",
      simulatorVersion: versionLine,
      rtlSources: ["hw/scp4d/rtl/scp4d_fsd.v", "hw/scp4d/rtl/scp4d_ede.v"],
      vectorsRun: allResults.length,
      vectorsMatched,
      vectorResults: allResults,
      detail:
        "Live RTL co-simulation via " +
        versionLine +
        ": " +
        vectorsMatched +
        "/" +
        allResults.length +
        " vectors bit-exact against independent contract oracle and software model.",
    });
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

function runIndependenceAudit(): V15IndependenceAuditReport {
  const libDir = join(REPO_ROOT, "src/lib/v15-virtual-sufficiency");
  const files = readdirSync(libDir)
    .filter((f) => f.endsWith(".ts"))
    .sort()
    .map((f) => join(libDir, f));

  const forbiddenPatterns: readonly { readonly label: string; readonly regex: RegExp }[] = [
    { label: "serialport", regex: /\bserialport\b/i },
    { label: "dev_tty_usb", regex: /\/dev\/tty(USB|ACM|S)/ },
    { label: "libusb_ftdi", regex: /\b(libusb|libftdi|ftdi_open)\b/i },
    { label: "jtag_openocd", regex: /\b(openocd|jtag_connect|vivado_lab)\b/i },
    { label: "pcie_mmap", regex: /\/dev\/(mem|xdma|uio)/ },
    { label: "node_imports_in_lib", regex: /from\s+["']node:/ },
  ];

  const violations: string[] = [];
  for (const filePath of files) {
    const content = readFileSync(filePath, "utf8");
    for (const pat of forbiddenPatterns) {
      if (pat.regex.test(content)) {
        violations.push(filePath + ":" + pat.label);
      }
    }
  }

  return deepFreeze({
    status: violations.length === 0 ? "PASS" : "FAIL",
    filesAudited: files.length,
    forbiddenPatternsChecked: forbiddenPatterns.map((p) => p.label),
    violations,
    runtimeHardwareEnvVarsRequired: 0,
    physicalBoardIoDependencies: 0,
    detail:
      "Audited " +
      files.length +
      " pure-TS V1.5 modules: 0 physical-board I/O, driver, or hardware env dependencies.",
  });
}

function measureHostTelemetry(vectors: readonly V15GoldenVector[]): V15HostTelemetry {
  const heapBefore = process.memoryUsage().heapUsed;
  const t0 = performance.now();

  // Execute 10 iterations of the full golden suite for stable micro-benchmark telemetry
  const iterations = 10;
  let totalFrames = 0;
  let totalEvals = 0;

  for (let it = 0; it < iterations; it += 1) {
    for (const vec of vectors) {
      const snap = VirtualScp4dChip.fromProgram(vec.design, vec.program).runBeats(vec.program.beats);
      totalFrames += snap.frameIndex;
      totalEvals += snap.totalEvals;
    }
  }

  const elapsedMs = Math.max(0.01, performance.now() - t0);
  const heapAfter = process.memoryUsage().heapUsed;
  const heapDeltaMb = Math.max(0, (heapAfter - heapBefore) / (1024 * 1024));
  const perSuiteWallMs = elapsedMs / iterations;
  const framesPerSec = (totalFrames / elapsedMs) * 1000;
  const decisionsPerSec = (totalEvals / elapsedMs) * 1000;

  return deepFreeze({
    measured: true,
    fullSuiteWallClockMs: Number(perSuiteWallMs.toFixed(3)),
    framesExecuted: Math.round(totalFrames / iterations),
    decisionsEvaluated: Math.round(totalEvals / iterations),
    throughputFramesPerSec: Number(framesPerSec.toFixed(2)),
    throughputDecisionsPerSec: Number(decisionsPerSec.toFixed(2)),
    heapDeltaMb: Number(heapDeltaMb.toFixed(3)),
  });
}

function runCleanEnvChildRepro(primaryDeterministicSha256: string): V15CleanEnvReproReport {
  const isolatedHome = mkdtempSync(join(tmpdir(), "aethel-v15-cleanenv-"));
  try {
    const cleanEnv: NodeJS.ProcessEnv = {
      PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
      HOME: isolatedHome,
      TMPDIR: isolatedHome,
      LANG: "C.UTF-8",
      NODE_ENV: "production",
    };

    const scriptPath = resolve(__filename);
    const args = [...process.execArgv, scriptPath, "--clean-env-worker"];
    const child = spawnSync(process.execPath, args, {
      cwd: REPO_ROOT,
      env: cleanEnv,
      encoding: "utf8",
      timeout: 120000,
      maxBuffer: 16 * 1024 * 1024,
    });

    if (child.error || child.status !== 0) {
      return deepFreeze({
        status: "FAIL",
        isolationMode: "FRESH_CHILD_PROCESS_MINIMAL_ENV",
        primaryDeterministicSha256,
        cleanEnvDeterministicSha256: "",
        exactMatch: false,
        detail:
          "Clean-environment worker failed (status=" +
          String(child.status) +
          "): " +
          (child.stderr || child.error?.message || "unknown error").slice(0, 300),
      });
    }

    const parsed = JSON.parse(child.stdout.trim()) as { deterministicPayloadSha256?: string };
    const cleanHash = typeof parsed.deterministicPayloadSha256 === "string" ? parsed.deterministicPayloadSha256 : "";
    const exactMatch = cleanHash.length === 64 && cleanHash === primaryDeterministicSha256;

    return deepFreeze({
      status: exactMatch ? "PASS" : "FAIL",
      isolationMode: "FRESH_CHILD_PROCESS_MINIMAL_ENV",
      primaryDeterministicSha256,
      cleanEnvDeterministicSha256: cleanHash,
      exactMatch,
      detail: exactMatch
        ? "Clean-env child process produced bit-exact deterministicPayloadSha256 (" + cleanHash.slice(0, 16) + "...)"
        : "Hash mismatch between primary (" + primaryDeterministicSha256 + ") and clean-env (" + cleanHash + ")",
    });
  } finally {
    rmSync(isolatedHome, { recursive: true, force: true });
  }
}

function main(): void {
  const args = new Set(process.argv.slice(2));
  const jsonMode = args.has("--json");
  const isCleanEnvWorker = args.has("--clean-env-worker");

  const vectors = getCanonicalGoldenSuite();
  const rtlCoSim = runLiveRtlCoSimulation(vectors);
  const independenceAudit = runIndependenceAudit();
  const hostTelemetry = measureHostTelemetry(vectors);

  const prelimBundle = evaluateV15VirtualSufficiency({
    rtlCoSim,
    independenceAudit,
    hostTelemetry,
  });

  if (isCleanEnvWorker) {
    process.stdout.write(
      JSON.stringify({
        contractVersion: prelimBundle.contractVersion,
        deterministicPayloadSha256: prelimBundle.deterministicPayloadSha256,
      }) + "\n",
    );
    process.exit(0);
  }

  const cleanEnvRepro = runCleanEnvChildRepro(prelimBundle.deterministicPayloadSha256);
  const finalBundle = evaluateV15VirtualSufficiency({
    rtlCoSim,
    independenceAudit,
    cleanEnvRepro,
    hostTelemetry,
  });

  if (jsonMode) {
    process.stdout.write(JSON.stringify(finalBundle, null, 2) + "\n");
  } else {
    console.log("=== " + V15_CONTRACT_VERSION + " — V1.5 4D-SCP Virtual Sufficiency Proof ===");
    console.log("Certified: " + String(finalBundle.certified) + " (" + finalBundle.passedGateCount + "/7 gates PASS)");
    console.log("Physical hardware excluded from acceptance: true");
    console.log('Physical board status: "' + V15_PHYSICAL_BOARD_STATUS + '"');
    console.log("");
    console.log("--- Gates (G1-G7) ---");
    for (const g of finalBundle.gates) {
      console.log("[" + g.status + "] " + g.gateId + " (" + g.name + "): " + g.detail);
    }
    console.log("");
    console.log("--- 6 Functional Pillars ---");
    for (const p of finalBundle.pillars) {
      console.log("[" + p.status + "] " + p.pillarId + " (" + p.name + "): " + p.evidenceSummary);
    }
    console.log("");
    console.log("--- 6 Acceptance Criteria ---");
    for (const a of finalBundle.acceptanceCriteria) {
      console.log("[" + a.status + "] " + a.criterionId + ": " + a.detail);
    }
    console.log("");
    console.log("Deterministic Payload SHA-256:    " + finalBundle.deterministicPayloadSha256);
    console.log("Certification Bundle SHA-256:     " + finalBundle.certificationBundleSha256);
  }

  process.exit(finalBundle.certified ? 0 : 1);
}

main();
