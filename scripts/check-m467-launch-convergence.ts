/**
 * M467 verification suite (CL467_1-CL467_9): Full-Stack Commercial Launch Convergence Gate.
 * PR 20 of 20 (FINAL) in the M448-M467 Commercial Launch Readiness sequence.
 */

import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM467LaunchConvergenceManifest,
  M467_CONTRACT,
  M467_HONESTY_BOUNDARY,
  M467_NEW_FILES,
  ROOT,
  validateLaunchHonestyBoundary,
} from "../src/lib/commercial-launch/m467-launch-convergence-gate";

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
] as const;

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function main(): void {
  const started = Date.now();
  const manifest = buildM467LaunchConvergenceManifest();

  // CL467_1: Contract & honesty boundary invariants
  assert.equal(manifest.contract, M467_CONTRACT);
  assert.equal(validateLaunchHonestyBoundary({ ...M467_HONESTY_BOUNDARY }).valid, true);
  assert.equal(manifest.honestyBoundary.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(manifest.honestyBoundary.canOverrideCpuGate, false);
  assert.equal(manifest.honestyBoundary.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifest.honestyBoundary.acquisitionGateStatus, "LOCKED_0_OF_5");
  console.log("CL467_1 PASS: contract and strict honesty boundary verified");

  // CL467_2: Upstream M254, M427, and M447 planes verified
  assert.equal(manifest.upstreamPlanes.m254ClassCount, 4);
  assert.equal(manifest.upstreamPlanes.m254AllPassed, true);
  assert.equal(manifest.upstreamPlanes.m427CanOverrideCpuGate, false);
  assert.equal(manifest.upstreamPlanes.m447CanOverrideCpuGate, false);
  console.log("CL467_2 PASS: M254 CPU_LIVE suite + M427 + M447 upstream planes verified");

  // CL467_3: Commercial surfaces & read-only Studio API routes exist
  assert.equal(manifest.commercialSurfaces.length, 3);
  assert.equal(manifest.commercialSurfaces.every((s) => s.exists && s.sha256.length === 64), true);
  assert.equal(manifest.studioApiRoutes.length, 2);
  assert.equal(manifest.studioApiRoutes.every((r) => r.exists && r.sha256.length === 64), true);
  console.log("CL467_3 PASS: commercial surfaces and Studio API routes verified");

  // CL467_4: Fail-closed honesty tamper probes (6/6 rejected)
  assert.equal(manifest.tamperProbes.length, 6);
  assert.equal(manifest.tamperProbesAllRejected, true);
  console.log("CL467_4 PASS: 6/6 honesty tamper probes rejected fail-closed");

  // CL467_5: Determinism check
  const manifest2 = buildM467LaunchConvergenceManifest();
  assert.equal(manifest.manifestDigest, manifest2.manifestDigest);
  assert.equal(manifest.manifestDigest.length, 64);
  console.log("CL467_5 PASS: deterministic convergence digest " + manifest.manifestDigest.slice(0, 16) + "...");

  // CL467_6: Zero banned terms, zero escape types, protected-path clean
  const banned: readonly RegExp[] = [
    new RegExp("\\blay" + "er\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M467_NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) {
      assert.equal(re.test(content), false, "CL467_6: banned term in " + rel + " " + String(re));
    }
    assert.equal(protectedPath.test(rel), false, "CL467_6: protected path " + rel);
  }
  console.log("CL467_6 PASS: zero banned terms, zero escape types, protected-path regex clean");

  // CL467_7: Purely additive & zero frozen paths touched
  const changed = [
    ...gitLines("diff --name-only origin/main"),
    ...gitLines("ls-files --others --exclude-standard"),
  ];
  const unexpected = changed.filter(
    (f) => !M467_NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo",
  );
  assert.deepEqual(unexpected, [], "CL467_7: unexpected changed files: " + unexpected.join(","));
  for (const f of changed) {
    for (const p of FROZEN_PREFIXES) {
      assert.equal(f.startsWith(p), false, "CL467_7: frozen path " + f);
    }
  }
  console.log("CL467_7 PASS: purely additive; zero frozen paths touched");

  // CL467_8: Sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main
  assert.equal(manifest.sealedAcv.acv27MatchesOriginMain, true);
  assert.equal(manifest.sealedAcv.acv28MatchesOriginMain, true);
  console.log("CL467_8 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  // CL467_9: Convergence verdict
  assert.equal(manifest.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  const elapsed = Date.now() - started;
  console.log(
    "CL467_9 PASS: CONVERGED_ZERO_DRIFT (" +
      String(elapsed) +
      "ms, digest=" +
      manifest.manifestDigest.slice(0, 16) +
      "...)",
  );
}

main();
