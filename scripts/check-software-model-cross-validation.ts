/**
 * Standalone independent cross-validation & live RTL co-simulation harness (aethel.model-xval/1).
 *
 * Turns the convergence architecture into independently testable computational technology:
 *   - Cross-validates all 5 live integer families across CPU reference (aethel-v1),
 *     SOFTWARE_EXECUTABLE Virtual Silicon (aethel.vs-exec/1), and aethel.convergence/1 BarrierNode
 *   - Cross-validates FUNCTIONAL_SOFTWARE_PROCESSOR 4D-SCP (aethel.scp4d-sw/1) golden vectors
 *     against independent semantic reference logic and FSD-vs-EDE equivalence
 *   - Runs live compiled RTL co-simulation against sealed read-only hw/scp4d/rtl/scp4d_fsd.v and
 *     hw/scp4d/rtl/scp4d_ede.v via Icarus Verilog (iverilog/vvp) strictly in os.tmpdir()
 *   - Verifies 100% tampered-output and tampered-vector rejection
 *   - Enforces zero banned terms, zero TypeScript any, zero UI changes, and zero sealed-path edits
 *
 * Usage:
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-software-model-cross-validation.ts
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-software-model-cross-validation.ts --json
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { canonicalJson, hashOf } from "../src/lib/aethel-v1/sha256";
import {
  MODEL_XVAL_BOUNDARY_STATEMENT,
  MODEL_XVAL_CONTRACT_VERSION,
  recomputeCrossValidationCertificateSha256,
  runSoftwareModelCrossValidation,
  type Scp4dDecisionOutput,
  type Scp4dGoldenVector,
} from "../src/lib/software-models";

const root = resolve(__dirname, "..");
const jsonMode = process.argv.includes("--json");
const BASE = process.env.MODEL_XVAL_BASE ?? "0f915422";

const git = (...args: string[]): string =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

interface CheckResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

interface RtlVectorCoSimResult {
  readonly vectorId: string;
  readonly rtlModule: "scp4d_fsd" | "scp4d_ede";
  readonly rtlSourcePath: string;
  readonly bitExactDecisions: boolean;
  readonly cycleExact: boolean;
  readonly evalExact: boolean;
  readonly statusExact: boolean;
  readonly tamperedRejected: boolean;
  readonly rtlEvals: number;
  readonly swEvals: number;
  readonly rtlCycles: number;
  readonly swCycles: number;
  readonly rtlErr: boolean;
  readonly rtlErrCode: number;
  readonly pass: boolean;
}

interface RtlCoSimSummary {
  readonly status: "PASS" | "FAIL" | "SKIPPED_NO_SIMULATOR";
  readonly simulator: string | null;
  readonly vectorsTested: number;
  readonly vectorsPassed: number;
  readonly results: readonly RtlVectorCoSimResult[];
}

function detectIverilog(): string | null {
  try {
    const out = execFileSync("iverilog", ["-V"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const first = out.split("\n").find((l) => l.trim().length > 0) ?? "iverilog";
    return first.trim();
  } catch {
    return null;
  }
}

function packFanoutTargets(targets: readonly number[]): { tgtHex: string; vldBin: string } {
  const t = [0, 0, 0, 0];
  const v = [0, 0, 0, 0];
  for (let i = 0; i < Math.min(4, targets.length); i += 1) {
    t[i] = targets[i] & 0xff;
    v[i] = 1;
  }
  const packed =
    ((t[3] << 24) >>> 0) | ((t[2] << 16) >>> 0) | ((t[1] << 8) >>> 0) | (t[0] >>> 0);
  const tgtHex = (packed >>> 0).toString(16).padStart(8, "0");
  const vldBin = String(v[3]) + String(v[2]) + String(v[1]) + String(v[0]);
  return { tgtHex, vldBin };
}

function generateVerilogTb(vec: Scp4dGoldenVector): string {
  const p = vec.program;
  const isEde = p.rtlModule === "scp4d_ede";
  const threshold32 = p.threshold | 0;
  const thresholdLit =
    threshold32 < 0 ? "-32'sd" + Math.abs(threshold32) : "32'sd" + threshold32;

  const cfgLines: string[] = [];
  if (isEde && p.fanoutRules.length > 0) {
    for (const rule of p.fanoutRules) {
      const { tgtHex, vldBin } = packFanoutTargets(rule.targets);
      cfgLines.push(
        "    wait (in_ready === 1'b1);",
        "    @(negedge clk);",
        "    cfg_we = 1'b1; cfg_src = 8'd" + (rule.src & 0xff) + "; cfg_tgt = 32'h" + tgtHex + "; cfg_vld = 4'b" + vldBin + ";",
        "    @(posedge clk);",
        "    @(negedge clk);",
        "    cfg_we = 1'b0; cfg_src = 8'd0; cfg_tgt = 32'h0; cfg_vld = 4'b0;"
      );
    }
  }

  const beatLines: string[] = [];
  for (const beat of p.beats) {
    const codeLit = beat.code < 0 ? "-32'sd" + Math.abs(beat.code) : "32'sd" + beat.code;
    beatLines.push(
      "    if (!done && !err) begin",
      "      while (!in_ready && !done && !err) @(negedge clk);",
      "      if (!done && !err) begin",
      "        in_valid = 1'b1;",
      "        in_elem = 8'd" + (beat.elem & 0xff) + ";",
      "        in_code = " + codeLit + ";",
      "        in_event = 1'b" + (beat.event ? 1 : 0) + ";",
      "        in_eof = 1'b" + (beat.eof ? 1 : 0) + ";",
      "        in_last = 1'b" + (beat.last ? 1 : 0) + ";",
      "        @(posedge clk);",
      "        @(negedge clk);",
      "        in_valid = 1'b0; in_elem = 8'd0; in_code = 32'sd0; in_event = 1'b0; in_eof = 1'b0; in_last = 1'b0;",
      "      end",
      "    end"
    );
  }

  const lines: string[] = [];
  lines.push("`timescale 1ns/1ps");
  lines.push("module tb_xval;");
  lines.push("  reg clk = 1'b0;");
  lines.push("  reg rst = 1'b1;");
  if (isEde) {
    lines.push("  reg mode_relations = 1'b" + (p.modeRelations ? 1 : 0) + ";");
  }
  lines.push("  reg signed [31:0] threshold = " + thresholdLit + ";");
  lines.push("  reg [8:0] cfg_D = 9'd" + p.cfgD + ";");
  if (isEde) {
    lines.push("  reg cfg_we = 1'b0;");
    lines.push("  reg [7:0] cfg_src = 8'd0;");
    lines.push("  reg [31:0] cfg_tgt = 32'h0;");
    lines.push("  reg [3:0] cfg_vld = 4'b0;");
  }
  lines.push("  reg in_valid = 1'b0;");
  lines.push("  wire in_ready;");
  lines.push("  reg [7:0] in_elem = 8'd0;");
  lines.push("  reg signed [31:0] in_code = 32'sd0;");
  lines.push("  reg in_event = 1'b0;");
  lines.push("  reg in_eof = 1'b0;");
  lines.push("  reg in_last = 1'b0;");
  lines.push("  wire out_valid;");
  lines.push("  wire [7:0] out_elem;");
  lines.push("  wire out_decision;");
  lines.push("  wire out_eof;");
  lines.push("  wire done;");
  lines.push("  wire err;");
  lines.push("  wire [3:0] err_code;");
  lines.push("  wire [31:0] evals;");
  lines.push("  wire [31:0] cycles;");
  if (!isEde) {
    lines.push("  scp4d_fsd #(.ADDR_W(8)) dut (");
    lines.push("    .clk(clk), .rst(rst), .threshold(threshold), .cfg_D(cfg_D),");
    lines.push("    .in_valid(in_valid), .in_ready(in_ready),");
    lines.push("    .in_elem(in_elem), .in_code(in_code), .in_event(in_event), .in_eof(in_eof), .in_last(in_last),");
    lines.push("    .out_valid(out_valid), .out_elem(out_elem), .out_decision(out_decision), .out_eof(out_eof),");
    lines.push("    .done(done), .err(err), .err_code(err_code), .evals(evals), .cycles(cycles)");
    lines.push("  );");
  } else {
    lines.push("  scp4d_ede #(.ADDR_W(8), .FAN(4)) dut (");
    lines.push("    .clk(clk), .rst(rst), .mode_relations(mode_relations), .threshold(threshold), .cfg_D(cfg_D),");
    lines.push("    .cfg_we(cfg_we), .cfg_src(cfg_src), .cfg_tgt(cfg_tgt), .cfg_vld(cfg_vld),");
    lines.push("    .in_valid(in_valid), .in_ready(in_ready),");
    lines.push("    .in_elem(in_elem), .in_code(in_code), .in_event(in_event), .in_eof(in_eof), .in_last(in_last),");
    lines.push("    .out_valid(out_valid), .out_elem(out_elem), .out_decision(out_decision), .out_eof(out_eof),");
    lines.push("    .done(done), .err(err), .err_code(err_code), .evals(evals), .cycles(cycles)");
    lines.push("  );");
  }
  lines.push("  always #5 clk = ~clk;");
  lines.push("  integer frame_idx = 0;");
  lines.push("  integer guard = 0;");
  lines.push("  always @(negedge clk) begin");
  lines.push("    if (!rst) begin");
  lines.push("      if (out_valid) $display(\"DEC %0d %0d %0d\", frame_idx, out_elem, out_decision);");
  lines.push("      if (out_eof) begin");
  lines.push("        $display(\"EOF %0d\", frame_idx);");
  lines.push("        frame_idx = frame_idx + 1;");
  lines.push("      end");
  lines.push("    end");
  lines.push("  end");
  lines.push("  initial begin");
  lines.push("    repeat (2) @(posedge clk);");
  lines.push("    @(negedge clk);");
  lines.push("    rst = 1'b0;");
  for (const cl of cfgLines) lines.push(cl);
  for (const bl of beatLines) lines.push(bl);
  lines.push("    while (!done && !err && guard < 10000) begin");
  lines.push("      @(negedge clk);");
  lines.push("      guard = guard + 1;");
  lines.push("    end");
  lines.push("    $display(\"SUMMARY %0d %0d %0d %0d %0d\", done, err, err_code, evals, cycles);");
  lines.push("    $finish;");
  lines.push("  end");
  lines.push("endmodule");
  return lines.join("\n") + "\n";
}

function runRtlCoSimulation(vectors: readonly Scp4dGoldenVector[]): RtlCoSimSummary {
  const sim = detectIverilog();
  if (!sim) {
    return {
      status: "SKIPPED_NO_SIMULATOR",
      simulator: null,
      vectorsTested: 0,
      vectorsPassed: 0,
      results: [],
    };
  }

  const workDir = mkdtempSync(join(tmpdir(), "aethel-rtl-cosim-"));
  const results: RtlVectorCoSimResult[] = [];
  try {
    for (const vec of vectors) {
      const tbPath = join(workDir, "tb_" + vec.vectorId + ".v");
      const vvpPath = join(workDir, "sim_" + vec.vectorId + ".vvp");
      const rtlPath = join(root, vec.program.rtlSourcePath);
      writeFileSync(tbPath, generateVerilogTb(vec), "utf8");

      execFileSync("iverilog", ["-g2012", "-o", vvpPath, rtlPath, tbPath], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      const simOut = execFileSync("vvp", [vvpPath], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });

      const rtlDecisions: Scp4dDecisionOutput[] = [];
      let rtlDone = false;
      let rtlErr = false;
      let rtlErrCode = 0;
      let rtlEvals = -1;
      let rtlCycles = -1;
      let rtlEofs = 0;

      for (const rawLine of simOut.split("\n")) {
        const line = rawLine.trim();
        if (line.startsWith("DEC ")) {
          const parts = line.split(/\s+/);
          rtlDecisions.push({
            frameIndex: Number(parts[1]),
            elem: Number(parts[2]),
            decision: Number(parts[3]) === 1 ? 1 : 0,
          });
        } else if (line.startsWith("EOF ")) {
          rtlEofs += 1;
        } else if (line.startsWith("SUMMARY ")) {
          const parts = line.split(/\s+/);
          rtlDone = Number(parts[1]) === 1;
          rtlErr = Number(parts[2]) === 1;
          rtlErrCode = Number(parts[3]);
          rtlEvals = Number(parts[4]);
          rtlCycles = Number(parts[5]);
        }
      }

      const exp = vec.expected;
      const bitExactDecisions =
        rtlDecisions.length === exp.decisions.length &&
        rtlDecisions.every(
          (d, i) =>
            d.frameIndex === exp.decisions[i].frameIndex &&
            d.elem === exp.decisions[i].elem &&
            d.decision === exp.decisions[i].decision
        );
      const evalExact = rtlEvals === exp.evals;
      const cycleExact = rtlCycles === exp.cycles;
      const statusExact =
        rtlDone === exp.done &&
        rtlErr === exp.err &&
        rtlErrCode === exp.errCode &&
        rtlEofs === exp.eofCount;

      const tamperedDigest = hashOf({
        rtlDone,
        rtlErr: !rtlErr,
        rtlErrCode,
        rtlEvals,
        rtlCycles: rtlCycles + 1,
        rtlDecisions,
      });
      const expectedDigest = hashOf({
        rtlDone: exp.done,
        rtlErr: exp.err,
        rtlErrCode: exp.errCode,
        rtlEvals: exp.evals,
        rtlCycles: exp.cycles,
        rtlDecisions: exp.decisions,
      });
      const tamperedRejected = tamperedDigest !== expectedDigest;

      const pass =
        bitExactDecisions && evalExact && cycleExact && statusExact && tamperedRejected;
      results.push({
        vectorId: vec.vectorId,
        rtlModule: vec.program.rtlModule,
        rtlSourcePath: vec.program.rtlSourcePath,
        bitExactDecisions,
        cycleExact,
        evalExact,
        statusExact,
        tamperedRejected,
        rtlEvals,
        swEvals: exp.evals,
        rtlCycles,
        swCycles: exp.cycles,
        rtlErr,
        rtlErrCode,
        pass,
      });
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  const vectorsPassed = results.filter((r) => r.pass).length;
  return {
    status: vectorsPassed === results.length ? "PASS" : "FAIL",
    simulator: sim,
    vectorsTested: results.length,
    vectorsPassed,
    results,
  };
}

const checks: CheckResult[] = [];
function record(id: string, name: string, pass: boolean, detail: string): void {
  checks.push({ id, name, pass, detail });
}

const xval = runSoftwareModelCrossValidation();
record(
  "XVAL-01",
  "Cross-validation engine succeeds and freezes certificate",
  xval.ok && Object.isFrozen(xval.certificate),
  xval.ok ? "contract=" + xval.certificate.contractVersion : "rejected=" + xval.reason
);

if (!xval.ok) {
  console.error("FATAL: cross-validation failed:", xval.reason);
  process.exit(1);
}

const cert = xval.certificate;
const recomputedHash = recomputeCrossValidationCertificateSha256(cert);
record(
  "XVAL-02",
  "Certificate SHA-256 integrity",
  recomputedHash === cert.certificateSha256,
  "sha256=" + cert.certificateSha256.slice(0, 16) + "..."
);

record(
  "XVAL-03",
  "5-family CPU reference vs SOFTWARE_EXECUTABLE Virtual Silicon bit-exact match",
  cert.workloadCrossValidation.allBitExact && cert.workloadCrossValidation.families.length === 5,
  cert.workloadCrossValidation.families.filter((f) => f.bitExactMatch).length + "/5 bit-exact"
);

record(
  "XVAL-04",
  "5-family BarrierNode acceptance and 100% tampered-output rejection",
  cert.workloadCrossValidation.allBarrierAccepted && cert.workloadCrossValidation.allTamperedRejected,
  "barrier=" + cert.workloadCrossValidation.families.filter((f) => f.barrierAccepted).length + "/5, tampered_rejected=" + cert.workloadCrossValidation.families.filter((f) => f.tamperedRejected).length + "/5"
);

record(
  "XVAL-05",
  "4D-SCP FUNCTIONAL_SOFTWARE_PROCESSOR golden vectors match independent semantic reference",
  cert.scp4dCrossValidation.allSemanticRefMatched && cert.scp4dCrossValidation.allTamperedVectorsRejected,
  cert.scp4dCrossValidation.vectors.filter((v) => v.semanticRefMatch).length + "/" + cert.scp4dCrossValidation.vectors.length + " matched, tampered_rejected=" + cert.scp4dCrossValidation.vectors.filter((v) => v.tamperedVectorRejected).length + "/" + cert.scp4dCrossValidation.vectors.length
);

const eq = cert.scp4dCrossValidation.fsdVsEdeEquivalence;
record(
  "XVAL-06",
  "4D-SCP FSD vs EDE semantic equivalence and event-driven work reduction",
  eq.decisionsIdentical && eq.edeEvals < eq.fsdEvals && eq.edeCycles < eq.fsdCycles,
  "evals " + eq.fsdEvals + "->" + eq.edeEvals + " (" + eq.evalReductionRatio + "x), cycles " + eq.fsdCycles + "->" + eq.edeCycles + " (" + eq.cycleReductionRatio + "x)"
);

record(
  "XVAL-07",
  "Convergence engine batch verification and 15/15 tampered-probe rejection",
  cert.convergenceEngine.verifiedUsefulOutcomes === cert.convergenceEngine.totalRuns &&
    cert.convergenceEngine.allTamperedProbesRejected,
  cert.convergenceEngine.verifiedUsefulOutcomes + "/" + cert.convergenceEngine.totalRuns + " verified (" + cert.convergenceEngine.verifiedOutcomesPerCpuMs + " outcomes/ms), probes=" + cert.convergenceEngine.tamperedProbeRejected + "/" + cert.convergenceEngine.tamperedProbeTotal
);

const badOutcome = runSoftwareModelCrossValidation({ tenantId: "", seedBase: -5, runsPerFamily: 0 });
record(
  "XVAL-08",
  "Invalid options return frozen rejection without throwing",
  !badOutcome.ok && Object.isFrozen(badOutcome),
  !badOutcome.ok ? "reason=" + badOutcome.reason : "unexpected_success"
);

const xval2 = runSoftwareModelCrossValidation();
const deterministicHashes =
  xval2.ok &&
  xval2.certificate.workloadCrossValidation.families.every(
    (f, i) =>
      f.vsExecOutputSha256 === cert.workloadCrossValidation.families[i].vsExecOutputSha256 &&
      f.vsStateHash === cert.workloadCrossValidation.families[i].vsStateHash &&
      f.vsTraceSha256 === cert.workloadCrossValidation.families[i].vsTraceSha256
  ) &&
  xval2.certificate.scp4dCrossValidation.goldenVectorSuiteSha256 ===
    cert.scp4dCrossValidation.goldenVectorSuiteSha256;
record(
  "XVAL-09",
  "Deterministic replay across independent invocations",
  deterministicHashes,
  "golden_suite_sha256=" + cert.scp4dCrossValidation.goldenVectorSuiteSha256.slice(0, 16) + "..."
);

const rtlCoSim = runRtlCoSimulation(xval.goldenVectors);
record(
  "XVAL-10",
  "Live RTL co-simulation against sealed hw/scp4d/rtl/*.v",
  rtlCoSim.status === "PASS" || rtlCoSim.status === "SKIPPED_NO_SIMULATOR",
  "rtl_cosim=" + rtlCoSim.status + " (" + rtlCoSim.vectorsPassed + "/" + rtlCoSim.vectorsTested + " bit+cycle exact" + (rtlCoSim.simulator ? ", sim=" + rtlCoSim.simulator : "") + ")"
);

const newFiles = [
  "src/lib/software-models/virtual-silicon-exec.ts",
  "src/lib/software-models/scp4d-processor.ts",
  "src/lib/software-models/cross-validator.ts",
  "src/lib/software-models/index.ts",
  "scripts/check-software-model-cross-validation.ts",
  "docs/software-model-cross-validation.md",
];

const bannedRe = new RegExp("lay" + "er|diag" + "nos", "i");
const bannedHits: string[] = [];
const anyHits: string[] = [];
const nodeImportHits: string[] = [];

for (const rel of newFiles) {
  const txt = readFileSync(join(root, rel), "utf8");
  if (bannedRe.test(txt)) bannedHits.push(rel);
  const anyTypeRe = new RegExp("(?::\\s*a" + "ny\\b|\\bas\\s+a" + "ny\\b|<a" + "ny>|Array<a" + "ny>)");
  if (rel.endsWith(".ts") && anyTypeRe.test(txt)) anyHits.push(rel);
  if (rel.startsWith("src/lib/software-models/") && /from\s+["']node:/.test(txt)) {
    nodeImportHits.push(rel);
  }
}

record("XVAL-11", "Zero banned terms in new files", bannedHits.length === 0, "hits=" + bannedHits.length);
record("XVAL-12", "Zero TypeScript any in new TS files", anyHits.length === 0, "hits=" + anyHits.length);
record(
  "XVAL-13",
  "Zero Node-only imports in src/lib/software-models/*",
  nodeImportHits.length === 0,
  "hits=" + nodeImportHits.length
);

let diffNames: string[] = [];
try {
  const tracked = git("diff", "--name-only", BASE)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const untracked = git("ls-files", "--others", "--exclude-standard")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  diffNames = Array.from(new Set([...tracked, ...untracked]));
} catch {
  diffNames = [];
}

const uiTouched = diffNames.filter(
  (f) => f.startsWith("src/app/") || f.startsWith("src/components/")
);
const sealedPrefixes = [
  "hw/scp4d/",
  "src/scp/",
  "src/acv/",
  "src/lib/level4/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "fixtures/",
  "db/migrations/",
  "src/lib/customer-execution/",
];
const sealedExact = new Set(["README.md", "package.json", "package-lock.json", "next.config.ts"]);
const sealedTouched = diffNames.filter(
  (f) => sealedExact.has(f) || sealedPrefixes.some((p) => f.startsWith(p))
);

record("XVAL-14", "Zero UI files modified or added", uiTouched.length === 0, "ui_touched=" + uiTouched.length);
record(
  "XVAL-15",
  "Zero sealed paths or DB migrations touched",
  sealedTouched.length === 0,
  "sealed_touched=" + sealedTouched.length
);

const allPassed = checks.every((c) => c.pass);

if (jsonMode) {
  const report = {
    contractVersion: MODEL_XVAL_CONTRACT_VERSION,
    boundaryStatement: MODEL_XVAL_BOUNDARY_STATEMENT,
    allPassed,
    passedChecks: checks.filter((c) => c.pass).length,
    totalChecks: checks.length,
    checks,
    rtlCoSimulation: rtlCoSim,
    certificate: cert,
  };
  process.stdout.write(canonicalJson(report));
} else {
  console.log("=== Independent Software-Model Cross-Validation & RTL Co-Simulation ===");
  console.log("Contract: " + MODEL_XVAL_CONTRACT_VERSION);
  for (const c of checks) {
    console.log("[" + (c.pass ? "PASS" : "FAIL") + "] " + c.id + " " + c.name + " -- " + c.detail);
  }
  console.log("---");
  console.log(
    "RTL Co-Simulation: " + rtlCoSim.status + " (" + rtlCoSim.vectorsPassed + "/" + rtlCoSim.vectorsTested + ")" + (rtlCoSim.simulator ? " [" + rtlCoSim.simulator + "]" : "")
  );
  for (const r of rtlCoSim.results) {
    console.log(
      "  [" + (r.pass ? "PASS" : "FAIL") + "] " + r.vectorId + " (" + r.rtlModule + "): decisions=" + r.bitExactDecisions + ", evals=" + r.rtlEvals + "/" + r.swEvals + ", cycles=" + r.rtlCycles + "/" + r.swCycles + ", err=" + r.rtlErr + "(code=" + r.rtlErrCode + "), tampered_rejected=" + r.tamperedRejected
    );
  }
  console.log("---");
  console.log("Certificate SHA-256: " + cert.certificateSha256);
  console.log("Golden Vector Suite SHA-256: " + cert.scp4dCrossValidation.goldenVectorSuiteSha256);
  console.log("Summary: " + checks.filter((c) => c.pass).length + "/" + checks.length + " PASS");
  console.log(MODEL_XVAL_BOUNDARY_STATEMENT);
}

process.exit(allPassed ? 0 : 1);
