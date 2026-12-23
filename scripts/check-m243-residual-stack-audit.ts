/**
 * M243 verification suite (S1-S10): cross-module residual virtual-chip hardening and invariance audit.
 *
 *   S1:  Contract, milestone, six canonical presets read from the live M238 / M240 modules
 *   S2:  Deterministic replay: identical auditDigestSha256 across repeated invocations
 *   S3:  All six presets finite and valid (no NaN / Infinity, non-negative magnitudes)
 *   S4:  M233 + M237 held-out calibration, disjointness, RMSE reduction, A > 0, coverage, non-degradation
 *   S5:  M234 + M235 connected warped graphs and non-bypassable verification floor
 *   S6:  M236 Bayesian information gain: active > baseline on every preset
 *   S7:  M238 + M240 read-only routes agree with composers; unknown presets 400; no mutation exports
 *   S8:  M239 dual-lane non-mixing, fail-closed negative proof and tamper rejection
 *   S9:  Canonical anchor digest pinning (M213 archive root, M218/M219 portable model ref)
 *   S10: Honesty boundary manifest + banned-term / any scan of the new files
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  RESIDUAL_STACK_AUDIT_CONTRACT,
  runResidualStackAudit,
  type ResidualStackAuditReport,
} from "../src/lib/orchestrator/residual-stack-audit";

const ROOT = join(__dirname, "..");
const NEW_FILES = ["src/lib/orchestrator/residual-stack-audit.ts", "scripts/check-m243-residual-stack-audit.ts"];

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function section(report: ResidualStackAuditReport, id: string): { ok: boolean; detail: string } {
  const c = report.checks.find((x) => x.id === id);
  return c ? { ok: c.ok, detail: c.detail } : { ok: false, detail: "missing check " + id };
}

async function main(): Promise<void> {
  const first = await runResidualStackAudit();
  const second = await runResidualStackAudit();

  // S1
  {
    const s = section(first, "PRESETS");
    check(
      "S1",
      first.contract === RESIDUAL_STACK_AUDIT_CONTRACT &&
        first.milestone === "M243" &&
        first.firstVertical === "COMPUTE_SILICON" &&
        first.presetCount === 6 &&
        s.ok &&
        first.verdict === "PASS",
      "contract=" + first.contract + " verdict=" + first.verdict + " " + s.detail,
    );
  }

  // S2
  check(
    "S2",
    /^[0-9a-f]{64}$/.test(first.auditDigestSha256) && first.auditDigestSha256 === second.auditDigestSha256,
    "auditDigestSha256=" + first.auditDigestSha256 + " replayMatch=" + String(first.auditDigestSha256 === second.auditDigestSha256),
  );

  // S3
  {
    const s = section(first, "FINITE");
    check("S3", s.ok && first.presets.every((p) => p.nonFiniteCount === 0), s.detail);
  }

  // S4
  {
    const h = first.heldOut;
    check(
      "S4",
      h.ok &&
        h.m233.zeroLeakage &&
        h.m237.zeroLeakage &&
        h.m233.riskAdjustedRelativeAdvantageA > 0 &&
        h.m237.riskAdjustedRelativeAdvantageA > 0 &&
        h.m233.positiveRmseReduction &&
        h.m237.positiveRmseReduction &&
        h.m237.allFamiliesNonDegraded,
      "m233 verdict=" +
        h.m233.verdict +
        " A=" +
        h.m233.riskAdjustedRelativeAdvantageA.toFixed(4) +
        " rmse " +
        h.m233.heldOutRmseReference.toFixed(4) +
        "->" +
        h.m233.heldOutRmseCalibrated.toFixed(4) +
        " cov95=" +
        String(h.m233.coverage95) +
        " | m237 verdict=" +
        h.m237.verdict +
        " A=" +
        h.m237.riskAdjustedRelativeAdvantageA.toFixed(4) +
        " families=" +
        String(h.m237.familyCount) +
        " zeroLeakage=" +
        String(h.m233.zeroLeakage && h.m237.zeroLeakage),
    );
  }

  // S5
  {
    const s = section(first, "TOPOLOGY_PARETO");
    check(
      "S5",
      s.ok && first.presets.every((p) => p.m234.bestConnectedGraphConnected && p.m235.verificationFloorHeld),
      s.detail +
        " bestConnected=" +
        first.presets.map((p) => p.m234.bestConnectedCandidate).join(",") +
        " pareto=" +
        first.presets.map((p) => p.workloadId + ":" + p.m235.paretoStatus).join(","),
    );
  }

  // S6
  {
    const s = section(first, "INFO_GAIN");
    check("S6", s.ok, s.detail);
  }

  // S7
  {
    const s = section(first, "ROUTES");
    check("S7", s.ok, s.detail);
  }

  // S8
  {
    const d = first.dualLane;
    check(
      "S8",
      d !== null &&
        d.ok &&
        d.lane1.substrateMode === "CPU_LIVE" &&
        d.lane2.substrateMode === "SIMULATION_ONLY" &&
        d.lane2.evidenceOnly === true &&
        d.lane2.mixedIntoCpuLiveMetrics === false &&
        d.packet.gateNonOverrideInvariant === true &&
        d.negativeProof.failingLane1Gate === "FAIL" &&
        d.negativeProof.failingGateRemainsFail,
      d === null
        ? "dual lane missing"
        : "lane1=" +
            d.lane1.substrateMode +
            " gate=" +
            d.lane1.cpuLiveGate +
            " lane2=" +
            d.lane2.substrateMode +
            " mixed=" +
            String(d.lane2.mixedIntoCpuLiveMetrics) +
            " negativeProof failingLane1=" +
            d.negativeProof.failingLane1Gate +
            " lane2HeldOut=" +
            d.negativeProof.lane2HeldOutVerdict +
            " combined=" +
            d.negativeProof.combinedVerdict +
            " tamperOverride=" +
            String(d.negativeProof.tamperedOverrideRejected) +
            " tamperMetric=" +
            String(d.negativeProof.tamperedMetricRejected) +
            " tamperMix=" +
            String(d.negativeProof.tamperedMixingRejected) +
            " provenance=" +
            String(d.negativeProof.simulationProvenanceRejected) +
            " parityFault=" +
            String(d.negativeProof.parityFaultRejected),
    );
  }

  // S9
  {
    const a = first.anchors;
    check(
      "S9",
      a.ok &&
        a.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        a.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      "archiveRootDigest=" + a.archiveRootDigest + " portableModelRefDigest=" + a.portableModelRefDigest,
    );
  }

  // S10
  {
    const h = first.honesty;
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas " + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const honestyOk =
      h.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      h.cpuSoleLiveCustomerSubstrate === true &&
      h.gpuTpu === "NOT_AVAILABLE" &&
      h.virtualSilicon === "SIMULATION_ONLY" &&
      h.scp4d === "STUB_ONLY" &&
      h.physicalChip === "NOT_ESTABLISHED" &&
      h.acquisitionGate === "LOCKED (0 of 5)" &&
      h.physicalBoard === "needs real board" &&
      h.measuredHardwareAdvantageClaimed === false;
    check("S10", honestyOk && hits === 0, "honesty manifest intact, banned-term/any hits " + String(hits));
  }

  console.log("M243 auditDigestSha256=" + first.auditDigestSha256);
  console.log("M243 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
