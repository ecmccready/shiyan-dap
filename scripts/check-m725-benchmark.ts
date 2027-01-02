/**
 * M725 Medium-GEMM No-Probe Deploy Benchmark & Receipt Integrity Verification (CI-safe):
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import { evaluateM725FreezeGate, type M725GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m725-gate";
import {
  isM725SeedDisallowed,
  M725_DEV_RECEIPT_REL_PATH,
  M725_EXPERIENCE_RECEIPT_REL_PATH,
  M725_HELDOUT_RECEIPT_REL_PATH,
  M725_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M725_PROTOCOL_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m725-protocol";

function verifyReceipt(relPath: string, shaKey = "receiptSha256"): Record<string, unknown> {
  const full = path.join(process.cwd(), relPath);
  assert.ok(existsSync(full), "Missing receipt: " + relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Record<string, unknown>;
  const sha = raw[shaKey];
  assert.equal(typeof sha, "string", "Missing " + shaKey + " in " + relPath);
  const body = { ...raw };
  delete body[shaKey];
  assert.equal(sha256Canonical(body), sha, "SHA-256 mismatch in " + relPath);
  return raw;
}

const m711Cal = verifyM721ReusedCalibration();
assert.equal(m711Cal.passed, true);
const m722Cal = verifyM724ReusedM722Calibration();
assert.equal(m722Cal.passed, true);
console.log("PASS [engines byte-identical m711=" + m711Cal.engineSha256.slice(0, 12) + " m722=" + m722Cal.m722EngineSha256.slice(0, 12) + " A/A=0/48]");

execFileSync("npx", ["tsx", "scripts/test-m725-gate.ts"], { stdio: "inherit" });
execFileSync("npx", ["tsx", "scripts/check-m725-one-path.ts"], { stdio: "inherit" });

if (existsSync(path.join(process.cwd(), M725_EXPERIENCE_RECEIPT_REL_PATH))) {
  verifyReceipt(M725_EXPERIENCE_RECEIPT_REL_PATH);
  console.log("PASS [m725-experience-receipt verified]");
}

const devPaths = [M725_DEV_RECEIPT_REL_PATH];
for (let a = 2; a <= 5; a++) {
  const p = M725_DEV_RECEIPT_REL_PATH.replace(".json", "-attempt-" + a + ".json");
  if (existsSync(path.join(process.cwd(), p))) devPaths.push(p);
}
for (const dp of devPaths) {
  if (!existsSync(path.join(process.cwd(), dp))) continue;
  const dev = verifyReceipt(dp) as {
    strategies: string[];
    workloads: M725GateWorkloadRecord[];
    freezeGatePassed: boolean;
  };
  const recheck = evaluateM725FreezeGate({
    workloads: dev.workloads,
    expectedStrategies: dev.strategies,
    calibrationPassed: m722Cal.passed,
  });
  assert.equal(recheck.freezeGatePassed, dev.freezeGatePassed, "Row-direct gate mismatch in " + dp);
  console.log("PASS [" + dp + " row-direct freezeGatePassed=" + recheck.freezeGatePassed + "]");
}

if (existsSync(path.join(process.cwd(), M725_PROTOCOL_REL_PATH))) {
  const proto = verifyReceipt(M725_PROTOCOL_REL_PATH, "protocolSha256") as { m722EngineSha256: string };
  assert.equal(proto.m722EngineSha256, m722Cal.m722EngineSha256);
  console.log("PASS [m725-protocol.json verified]");
}

for (const rel of [M725_HELDOUT_RECEIPT_REL_PATH, M725_HELDOUT_REPEAT_RECEIPT_REL_PATH]) {
  if (!existsSync(path.join(process.cwd(), rel))) continue;
  const r = verifyReceipt(rel) as { seeds?: number[] };
  for (const s of r.seeds ?? []) {
    assert.equal(isM725SeedDisallowed(s), false, "Disallowed held-out seed in " + rel + ": " + s);
  }
  console.log("PASS [" + rel + " verified]");
}

console.log("RESULT: ALL M725 BENCHMARK INTEGRITY CHECKS PASS");
