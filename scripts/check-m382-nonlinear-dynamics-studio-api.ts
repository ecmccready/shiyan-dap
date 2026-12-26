/**
 * M382 verification suite (ND382_1-ND382_9): Nonlinear Compute Dynamics Studio API.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  M382_BOUNDARIES,
  M382_CONTRACT,
  M382_NEW_FILES,
  M382_ROUTE,
  buildNonlinearDynamicsStudioPayload,
  buildNonlinearDynamicsStudioPayloadUncached,
  canonicalSha256,
  parseNonlinearDynamicsStudioQuery,
  verifyNonlinearDynamicsStudioPayload,
} from "../src/lib/nonlinear-compute-dynamics/m382-nonlinear-dynamics-studio-api";
import * as Route from "../src/app/api/v1/orchestrator/nonlinear-compute-dynamics/route";

// Inlined copy of the fail-closed payload validator from the open M386 mount (PR #401), which is not on origin/main.
export const NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT = "aethel.nonlinear-compute-dynamics.m382-nonlinear-compute-dynamics-studio-api/1" as const;

export const DYNAMICS_SECTION_LABEL = "Multiscale Virtual Chip · Nonlinear Compute Dynamics Studio" as const;
export const DYNAMICS_EYEBROW = "Multiscale Virtual Chip · Nonlinear Compute Dynamics" as const;
export const DYNAMICS_HEADLINE = "Model the contention. Verify the improvement on CPU_LIVE." as const;
export const DYNAMICS_SUBLINE =
  "Five interacting scales, Blackwell-reference calibration, and a recursive predict, execute, measure, learn loop, shown only from a confirmed read-only record." as const;
export const DYNAMICS_UNAVAILABLE_TITLE = "Nonlinear compute dynamics unavailable" as const;
export const DYNAMICS_UNAVAILABLE_BODY =
  "The nonlinear compute dynamics record could not be confirmed, so no state, calibration, or improvement figures are shown. Refresh the studio view, or return once the read-only dynamics record is available." as const;
export const DYNAMICS_LOADING_TEXT = "Loading the nonlinear compute dynamics." as const;
export const DYNAMICS_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const DYNAMICS_TABS = ["state_coupling", "blackwell_calibration", "predict_execute_learn"] as const;
export type DynamicsTab = (typeof DYNAMICS_TABS)[number];

export const DYNAMICS_TAB_LABELS: Readonly<Record<DynamicsTab, string>> = Object.freeze({
  state_coupling: "State & coupling",
  blackwell_calibration: "Blackwell-reference calibration",
  predict_execute_learn: "Predict → Execute → Measure → Learn",
});

export const STATE_COMPONENTS = ["C", "M", "B", "L", "P"] as const;
export type StateComponent = (typeof STATE_COMPONENTS)[number];

export const BENCHMARK_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;

const TOLERANCE = 1e-9;

export interface StateCouplingSection {
  readonly scales: readonly { readonly label: string; readonly mode: "CPU_LIVE_GOVERNED" | "SIMULATION_ONLY" }[];
  readonly stateVector: readonly { readonly component: StateComponent; readonly value: number }[];
  readonly quadraticDominanceOnset: number;
  readonly cliffThreshold: number;
}

export interface CalibrationSection {
  readonly classes: readonly {
    readonly classId: string;
    readonly observedCostRatio: number;
    readonly predictedCostRatio: number;
    readonly residual: number;
    readonly residualBound: number;
    readonly withinResidualBound: boolean;
  }[];
}

export interface LearnSection {
  readonly epochs: readonly { readonly epochId: string; readonly incumbentValue: number; readonly decision: string }[];
  readonly verifiedRollbackCount: number;
  readonly startValue: number;
  readonly endValue: number;
}

export interface NonlinearDynamicsStudioModel {
  readonly stateCoupling: StateCouplingSection;
  readonly calibration: CalibrationSection;
  readonly learn: LearnSection;
}

export type DynamicsRejectionCode =
  | "REJECTED_NON_200"
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_SECTION_INVALID";

export type DynamicsValidation =
  | { readonly ok: true; readonly model: NonlinearDynamicsStudioModel }
  | { readonly ok: false; readonly code: DynamicsRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function reject(code: DynamicsRejectionCode, detail: string): DynamicsValidation {
  return { ok: false, code, detail };
}

const SCALE_LABELS = ["Workload", "Kernel", "Virtual Chip (SIMULATION_ONLY)", "Interconnect", "Autonomous Optimization"] as const;
const EPOCH_IDS = ["E_0", "E_1", "E_2", "E_3", "E_4", "E_5"] as const;
const DECISIONS = ["BASELINE", "PROMOTED_VERIFIED_GAIN", "ROLLED_BACK_FAIL_CLOSED"] as const;

export function validateNonlinearDynamicsStudioPayload(payload: unknown): DynamicsValidation {
  try {
    if (payload === undefined || payload === null) return reject("REJECTED_MISSING_DATA", "payload missing");
    if (!isRecord(payload)) return reject("REJECTED_MALFORMED_DATA", "payload is not an object");
    if (payload.contract !== NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    const b = payload.boundaries;
    if (
      !isRecord(b) ||
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.canOverrideCpuGate !== false ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    const sc = payload.stateCoupling;
    if (!isRecord(sc) || !Array.isArray(sc.scales) || sc.scales.length !== 5 || !Array.isArray(sc.stateVector) || sc.stateVector.length !== 5) {
      return reject("REJECTED_SECTION_INVALID", "state coupling section invalid");
    }
    const scales: { label: string; mode: "CPU_LIVE_GOVERNED" | "SIMULATION_ONLY" }[] = [];
    for (let i = 0; i < 5; i += 1) {
      const s: unknown = sc.scales[i];
      if (!isRecord(s) || s.label !== SCALE_LABELS[i]) return reject("REJECTED_SECTION_INVALID", "scale mismatch");
      const expectedMode = i === 2 ? "SIMULATION_ONLY" : "CPU_LIVE_GOVERNED";
      if (s.mode !== expectedMode) return reject("REJECTED_SECTION_INVALID", "scale mode mismatch");
      scales.push({ label: SCALE_LABELS[i], mode: expectedMode });
    }
    const stateVector: { component: StateComponent; value: number }[] = [];
    for (let i = 0; i < 5; i += 1) {
      const c: unknown = sc.stateVector[i];
      if (!isRecord(c) || c.component !== STATE_COMPONENTS[i] || !finite(c.value) || c.value < 0 || c.value > 1) {
        return reject("REJECTED_SECTION_INVALID", "state component invalid");
      }
      stateVector.push({ component: STATE_COMPONENTS[i], value: c.value });
    }
    if (!finite(sc.quadraticDominanceOnset) || !finite(sc.cliffThreshold) || sc.quadraticDominanceOnset <= 0 || sc.cliffThreshold <= sc.quadraticDominanceOnset) {
      return reject("REJECTED_SECTION_INVALID", "cliff thresholds invalid");
    }

    const cal = payload.calibration;
    if (!isRecord(cal) || !Array.isArray(cal.classes) || cal.classes.length !== 4) return reject("REJECTED_SECTION_INVALID", "calibration section invalid");
    const classes: CalibrationSection["classes"][number][] = [];
    for (let i = 0; i < 4; i += 1) {
      const c: unknown = cal.classes[i];
      if (!isRecord(c) || c.classId !== BENCHMARK_CLASSES[i]) return reject("REJECTED_SECTION_INVALID", "class mismatch");
      if (!finite(c.observedCostRatio) || !finite(c.predictedCostRatio) || !finite(c.residual) || !finite(c.residualBound)) {
        return reject("REJECTED_SECTION_INVALID", "class figures invalid");
      }
      if (c.observedCostRatio <= 0 || c.predictedCostRatio <= 0 || c.residualBound <= 0) return reject("REJECTED_SECTION_INVALID", "class figures non-positive");
      if (Math.abs(c.residual - (c.predictedCostRatio - c.observedCostRatio)) > TOLERANCE) return reject("REJECTED_SECTION_INVALID", "residual mismatch");
      const within = Math.abs(c.residual) <= c.residualBound + TOLERANCE;
      if (c.withinResidualBound !== within) return reject("REJECTED_SECTION_INVALID", "residual bound status mismatch");
      if (c.predictionMode !== "SIMULATION_ONLY") return reject("REJECTED_SECTION_INVALID", "prediction not SIMULATION_ONLY");
      classes.push({
        classId: BENCHMARK_CLASSES[i],
        observedCostRatio: c.observedCostRatio,
        predictedCostRatio: c.predictedCostRatio,
        residual: c.residual,
        residualBound: c.residualBound,
        withinResidualBound: within,
      });
    }

    const ln = payload.learn;
    if (!isRecord(ln) || !Array.isArray(ln.epochs) || ln.epochs.length !== 6) return reject("REJECTED_SECTION_INVALID", "learn section invalid");
    const epochs: { epochId: string; incumbentValue: number; decision: string }[] = [];
    let rollbacks = 0;
    for (let i = 0; i < 6; i += 1) {
      const e: unknown = ln.epochs[i];
      if (!isRecord(e) || e.epochId !== EPOCH_IDS[i] || !finite(e.incumbentValue) || e.incumbentValue <= 0) {
        return reject("REJECTED_SECTION_INVALID", "epoch invalid");
      }
      if (typeof e.decision !== "string" || !(DECISIONS as readonly string[]).includes(e.decision)) return reject("REJECTED_SECTION_INVALID", "decision invalid");
      if ((i === 0) !== (e.decision === "BASELINE")) return reject("REJECTED_SECTION_INVALID", "baseline position invalid");
      if (i > 0 && e.incumbentValue < epochs[i - 1].incumbentValue - TOLERANCE) return reject("REJECTED_SECTION_INVALID", "trajectory not monotone");
      if (e.decision === "ROLLED_BACK_FAIL_CLOSED") {
        if (i > 0 && Math.abs(e.incumbentValue - epochs[i - 1].incumbentValue) > TOLERANCE) return reject("REJECTED_SECTION_INVALID", "rollback did not restore incumbent");
        rollbacks += 1;
      }
      epochs.push({ epochId: EPOCH_IDS[i], incumbentValue: e.incumbentValue, decision: e.decision });
    }
    if (ln.verifiedRollbackCount !== rollbacks) return reject("REJECTED_SECTION_INVALID", "rollback count mismatch");

    return {
      ok: true,
      model: {
        stateCoupling: { scales, stateVector, quadraticDominanceOnset: sc.quadraticDominanceOnset, cliffThreshold: sc.cliffThreshold },
        calibration: { classes },
        learn: { epochs, verifiedRollbackCount: rollbacks, startValue: epochs[0].incumbentValue, endValue: epochs[5].incumbentValue },
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "payload could not be read");
  }
}



const ROOT = process.cwd();
const NEW_FILES = [...M382_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  const m = await buildNonlinearDynamicsStudioPayload();

  // ND382_1: contract and boundaries
  assert.equal(m.contract, M382_CONTRACT);
  assert.equal(m.milestone, "M382");
  assert.equal(m.route, M382_ROUTE);
  assert.equal(m.readOnly, true);
  assert.equal(M382_BOUNDARIES.canOverrideCpuGate, false);
  assert.equal(M382_BOUNDARIES.evidenceOnly, true);
  assert.equal(M382_BOUNDARIES.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M382_BOUNDARIES.writesDatabase, false);
  assert.equal(M382_BOUNDARIES.writesBilling, false);
  console.log("ND382_1 PASS: contract, read-only route and honesty boundaries intact");

  // ND382_2: state and coupling
  assert.deepEqual(m.stateCoupling.scales.map((s) => s.label), ["Workload", "Kernel", "Virtual Chip (SIMULATION_ONLY)", "Interconnect", "Autonomous Optimization"]);
  assert.deepEqual(m.stateCoupling.stateVector.map((c) => c.component), ["C", "M", "B", "L", "P"]);
  for (const c of m.stateCoupling.stateVector) assert.ok(c.value >= 0 && c.value <= 1);
  assert.equal(m.stateCoupling.quadraticDominanceOnset, 0.4);
  assert.equal(m.stateCoupling.cliffThreshold, 0.8);
  assert.equal(m.stateCoupling.cliffSummary.length, 3);
  console.log("ND382_2 PASS: X = [" + m.stateCoupling.stateVector.map((c) => c.value).join(", ") + "]; quadratic onset 0.4, cliff 0.8; M371 earliest cliffs " + m.stateCoupling.cliffSummary.map((c) => c.profileId + "@" + c.earliestCliffLoad).join(", "));

  // ND382_3: calibration
  assert.deepEqual(m.calibration.classes.map((c) => c.classId), ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"]);
  for (const c of m.calibration.classes) {
    assert.equal(c.exactnessVerified, true);
    assert.ok(Math.abs(c.residual - (c.predictedCostRatio - c.observedCostRatio)) < 1e-9);
    assert.equal(c.withinResidualBound, Math.abs(c.residual) <= c.residualBound + 1e-9);
    assert.equal(c.predictionMode, "SIMULATION_ONLY");
  }
  assert.equal(m.calibration.nonlinearReducesInteriorRmse, m.calibration.interiorNonlinearRmse < m.calibration.interiorLinearRmse);
  console.log("ND382_3 PASS: 4-class CPU_LIVE vs nonlinear residuals " + m.calibration.classes.map((c) => c.classId + " " + c.residual).join(", ") + "; interior RMSE linear " + m.calibration.interiorLinearRmse + " vs nonlinear " + m.calibration.interiorNonlinearRmse + " (nonlinearReducesInteriorRmse: " + m.calibration.nonlinearReducesInteriorRmse + ")");

  // ND382_4: learn trajectory
  assert.deepEqual(m.learn.epochs.map((e) => e.epochId), ["E_0", "E_1", "E_2", "E_3", "E_4", "E_5"]);
  assert.equal(m.learn.epochs[0].decision, "BASELINE");
  for (let i = 1; i < 6; i++) assert.ok(m.learn.epochs[i].incumbentValue >= m.learn.epochs[i - 1].incumbentValue);
  assert.equal(m.learn.verifiedRollbackCount, m.learn.epochs.filter((e) => e.decision === "ROLLED_BACK_FAIL_CLOSED").length);
  console.log("ND382_4 PASS: M378 incumbent trajectory " + m.learn.epochs.map((e) => e.incumbentValue).join(" -> ") + "; " + m.learn.promotionCount + " promotions, " + m.learn.loopRollbackCount + " proposal rollbacks in the loop (" + m.learn.verifiedRollbackCount + " epoch rows rolled back)");

  // ND382_5: agent workload bridge summary
  assert.equal(m.agentWorkloadBridge.referenceWorkloadCount, 4);
  assert.equal(m.agentWorkloadBridge.admittedWorkloadCount, 4);
  assert.equal(m.agentWorkloadBridge.constraintGraphCount, 4);
  assert.equal(m.agentWorkloadBridge.m367ConvergenceGateInvoked, false);
  console.log("ND382_5 PASS: agent-acquired workload bridge summary: " + m.agentWorkloadBridge.admittedWorkloadCount + "/4 M348 reference workloads admitted, " + m.agentWorkloadBridge.constraintGraphCount + " M350 constraint graphs; M367 gate not invoked");

  // ND382_6: route
  assert.equal(Route.dynamic, "force-dynamic");
  const ok = await Route.GET(new NextRequest("http://127.0.0.1" + M382_ROUTE));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const okBody: unknown = await ok.json();
  assert.equal(canonicalSha256(okBody), canonicalSha256(m));
  const bad = await Route.GET(new NextRequest("http://127.0.0.1" + M382_ROUTE + "?profile=x"));
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get("cache-control"), "no-store");
  assert.equal(parseNonlinearDynamicsStudioQuery(new URLSearchParams("a=1&a=2")).ok, false);
  const routeSrc = readFileSync(path.join(ROOT, NEW_FILES[1]), "utf8");
  assert.equal(/export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)/.test(routeSrc), false);
  console.log("ND382_6 PASS: GET " + M382_ROUTE + " returns 200 with Cache-Control no-store and the sealed payload; unknown query fails closed with 400; GET only");

  // ND382_7: M386 mount validator compatibility and tamper probes
  assert.equal(NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT, M382_CONTRACT);
  const mv = validateNonlinearDynamicsStudioPayload(JSON.parse(JSON.stringify(okBody)));
  assert.equal(mv.ok, true, "M386 validator: " + JSON.stringify(mv));
  assert.equal((await verifyNonlinearDynamicsStudioPayload(m)).accepted, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const mutations: ((c: Record<string, unknown>) => void)[] = [
    (c) => { c.contract = "other"; },
    (c) => { (c.boundaries as Record<string, unknown>).canOverrideCpuGate = true; },
    (c) => { (c.boundaries as Record<string, unknown>).acquisitionGateStatus = "UNLOCKED"; },
    (c) => { (c.stateCoupling as Record<string, unknown>).cliffThreshold = 0.3; },
    (c) => { (((c.calibration as Record<string, unknown>).classes as Record<string, unknown>[])[0]).residual = 0.5; },
    (c) => { (((c.learn as Record<string, unknown>).epochs as Record<string, unknown>[])[3]).incumbentValue = 0.01; },
    (c) => { (c.agentWorkloadBridge as Record<string, unknown>).admittedWorkloadCount = 0; },
    (c) => { c.payloadSha256 = "f".repeat(64); },
  ];
  let rejected = 0;
  let mountRejected = 0;
  for (const g of mutations) {
    const c = clone();
    g(c);
    assert.equal((await verifyNonlinearDynamicsStudioPayload(c)).accepted, false);
    rejected++;
    if (!validateNonlinearDynamicsStudioPayload(c).ok) mountRejected++;
  }
  for (const badInput of [null, 7, "x", []]) {
    assert.equal((await verifyNonlinearDynamicsStudioPayload(badInput)).accepted, false);
    rejected++;
  }
  const resealed = clone();
  (resealed.boundaries as Record<string, unknown>).customerSavingsStatus = "MEASURED";
  const { payloadSha256: dropped, ...rb } = resealed;
  assert.equal(typeof dropped, "string");
  resealed.payloadSha256 = canonicalSha256(rb);
  const rv = await verifyNonlinearDynamicsStudioPayload(resealed);
  assert.equal(rv.accepted, false);
  assert.ok(rv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  console.log("ND382_7 PASS: payload accepted by the M386 mount validator (contract " + NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT + "); " + rejected + "/" + rejected + " adversarial payload probes rejected fail-closed; M386 validator independently rejected " + mountRejected + "/" + mutations.length + " mutated payloads");

  // ND382_8: hygiene and scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND382_8: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND382_8: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND382_8: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "ND382_8: " + f + " blob unchanged");
  }
  console.log("ND382_8 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 3 new M382 files"));

  // ND382_9: determinism
  const m2 = await buildNonlinearDynamicsStudioPayloadUncached();
  assert.equal(m2.payloadSha256, m.payloadSha256);
  const { payloadSha256, ...body } = m;
  assert.equal(canonicalSha256(body), payloadSha256);
  console.log("ND382_9 PASS: double-run deterministic");
  console.log("payloadSha256: " + m.payloadSha256);
  console.log("RESULT: ND382_1-ND382_9 9/9 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
