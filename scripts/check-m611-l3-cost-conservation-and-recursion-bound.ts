import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M611_NEW_FILES,
  buildM611Manifest,
  l4StopHolds,
  verifyM611Manifest,
} from "../src/lib/material-z-frontiers/m611-l3-cost-conservation-and-recursion-bound";

function main(): void {
  const m = buildM611Manifest();
  assert.equal(m.m611ManifestSha256, buildM611Manifest().m611ManifestSha256);
  assert.equal(m.stages.length, 5);
  assert.equal(m.stages[4].stage, "L_4_stopped_honestly");
  assert.equal(l4StopHolds(m), true, "L_4 stop bound");
  assert.equal(m.conservationAllStages, true, "energy conserved");
  assert.equal(m.cheatProbesTotal, 8);
  assert.equal(m.cheatProbesRejected, 8, "8/8 cheats rejected");
  assert.equal(verifyM611Manifest(m).accepted, true);
  assert.equal(verifyM611Manifest(null).accepted, false);
  const tampered = JSON.parse(JSON.stringify(m)) as typeof m & { cL4Construct: number };
  tampered.cL4Construct = 0;
  assert.equal(verifyM611Manifest(tampered).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of M611_NEW_FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned " + re + " in " + rel);
  }

  console.log("M611 PASS");
  for (const s of m.stages) {
    console.log("  " + s.stage + " learner=" + s.learnerId + " episode=" + s.episodeCost + " meta=" + s.metaConstructionCost + " netN10=" + s.netAtHorizon + " exact=" + s.oracleExactPct + " conserved=" + s.energyConserved + " status=" + s.status);
  }
  console.log("  C_L3=" + m.cL3Construct + " C_L4=" + m.cL4Construct + " marginalGainN10=" + m.l4MarginalGainAtHorizon);
  console.log("  l3VsChainL2AtN10=" + m.l3VsChainL2AtHorizon + " nStarVsChainL2=" + m.nStarL3VsChainL2 + " l3Net=" + m.l3NetAtHorizon + " chainL2Net=" + m.chainL2NetAtHorizon);
  console.log("  stop=" + m.recursionStopVerdict + " cheats=" + m.cheatProbesRejected + "/" + m.cheatProbesTotal);
  console.log("  sha256=" + m.m611ManifestSha256);
}
main();
