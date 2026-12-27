/**
 * M494 verification suite: Confidence-Gated Strategy Selector.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M494_CONTRACT,
  runM494ConfidenceGatedSelector,
  verifyM494SelectorManifest,
} from "../src/lib/production-launch/m494-confidence-gated-selector";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/production-launch/m494-confidence-gated-selector.ts",
  "scripts/check-m494-confidence-gated-selector.ts",
];

function run(): void {
  const m1 = runM494ConfidenceGatedSelector();
  const m2 = runM494ConfidenceGatedSelector();
  assert.equal(m1.contract, M494_CONTRACT);
  assert.equal(m1.m494SelectorManifestSha256, m2.m494SelectorManifestSha256, "deterministic across runs");
  for (const [k, v] of Object.entries(m1.invariants)) assert.equal(v, true, "invariant " + k);
  assert.equal(m1.honesty.canOverrideCpuGate, false);
  assert.equal(m1.honesty.modelMode, "SIMULATION_ONLY");
  assert.equal(verifyM494SelectorManifest(m1).accepted, true);
  assert.equal(verifyM494SelectorManifest({ ...m1, queryCount: 0 }).accepted, false, "tamper rejected");
  assert.equal(
    verifyM494SelectorManifest({ ...m1, honesty: { ...m1.honesty, canOverrideCpuGate: true } }).accepted,
    false,
    "cpu gate override overclaim rejected",
  );

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of TOUCHED) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m1.milestone,
        manifestSha256: m1.m494SelectorManifestSha256,
        queryCount: m1.queryCount,
        decisionCounts: m1.decisionCounts,
        invariants: m1.invariants,
      },
      null,
      2,
    ),
  );
}

run();
