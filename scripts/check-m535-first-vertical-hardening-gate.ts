/**
 * M535 verification suite: fail-closed Pass 1 first-vertical hardening gate.
 *
 * Reproduce:
 *   npx tsx scripts/check-m535-first-vertical-hardening-gate.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM535HardeningGateManifest,
  M535_CONTRACT,
  M535_EXPECTED_PROBE_COUNT,
  verifyM535HardeningGateManifest,
} from "../src/lib/bootstrap-preseed/m535-first-vertical-hardening-gate";

const FILES = [
  "src/lib/bootstrap-preseed/m531-first-vertical-integrity-audit.ts",
  "scripts/check-m531-first-vertical-integrity-audit.ts",
  "src/lib/bootstrap-preseed/m532-ood-extrapolation-abstention-policy.ts",
  "scripts/check-m532-ood-extrapolation-abstention-policy.ts",
  "src/lib/bootstrap-preseed/m533-vertical-separation-guard.ts",
  "scripts/check-m533-vertical-separation-guard.ts",
  "src/lib/bootstrap-preseed/m534-api-latency-and-cache-contract.ts",
  "scripts/check-m534-api-latency-and-cache-contract.ts",
  "src/lib/bootstrap-preseed/m535-first-vertical-hardening-gate.ts",
  "scripts/check-m535-first-vertical-hardening-gate.ts",
];

async function main(): Promise<void> {
  const t0 = Date.now();
  const m = await buildM535HardeningGateManifest();
  assert.equal(m.contract, M535_CONTRACT);
  assert.equal(m.allBoundManifestsAccepted, true);
  assert.equal(m.probeCount, M535_EXPECTED_PROBE_COUNT);
  assert.equal(m.rejectedProbeCount, 16);
  assert.equal(m.allProbesRejected, true);
  for (const p of m.probes) assert.equal(p.rejected, true, p.probeId + " must be rejected");
  assert.equal(m.verdict, "PASS_1_HARDENING_GATE_FAIL_CLOSED_HELD");
  assert.equal(m.honesty.canOverrideCpuGate, false);
  const again = await buildM535HardeningGateManifest();
  assert.equal(again.m535HardeningGateManifestSha256, m.m535HardeningGateManifestSha256, "deterministic");
  assert.equal((await verifyM535HardeningGateManifest(m)).accepted, true);
  assert.equal((await verifyM535HardeningGateManifest({ ...m, rejectedProbeCount: 15 })).accepted, false);
  assert.equal((await verifyM535HardeningGateManifest({ ...m, allProbesRejected: false })).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
    new RegExp("/" + "roe|mis" + "dia" + "gnos|global" + "-snapshot|" + "/" + "global" + "/", "i"),
  ];
  for (const rel of FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M535 PASS: first-vertical hardening gate");
  console.log("  bound=" + JSON.stringify(m.boundVerdicts));
  for (const p of m.probes) console.log("  " + p.probeId + " " + p.category + " rejected=" + String(p.rejected) + " codes=" + p.rejectionCodes.join(","));
  console.log("  probesRejected=" + String(m.rejectedProbeCount) + "/" + String(m.probeCount));
  console.log("  manifestSha256=" + m.m535HardeningGateManifestSha256);
  console.log("  elapsedMs=" + String(Date.now() - t0));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
