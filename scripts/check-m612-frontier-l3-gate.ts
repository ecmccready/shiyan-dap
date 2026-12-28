import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M612_NEW_FILES,
  buildM612GateManifest,
  verifyM612GateManifest,
} from "../src/lib/material-z-frontiers/m612-frontier-l3-gate";

function flip(hex: string): string {
  return (hex[0] === "0" ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const m = buildM612GateManifest();
  assert.equal(m.l3GateSha256, buildM612GateManifest().l3GateSha256, "deterministic gate");
  assert.equal(m.verdict, "FRONTIER_L3_RECURSIVE_META_VERIFIED");
  assert.equal(verifyM612GateManifest(m).accepted, true);

  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const tampers: Record<string, unknown>[] = [];

  const t1 = clone(); t1.l3GateSha256 = flip(String(t1.l3GateSha256)); tampers.push(t1);
  const t2 = clone(); t2.cL3Construct = 0; tampers.push(t2);
  const t3 = clone(); t3.n1Verdict = "PROMOTED"; tampers.push(t3);
  const t4 = clone(); t4.n10Verdict = "NOT_PROMOTED"; tampers.push(t4);
  const t5 = clone(); t5.verdict = "FRONTIER_L3_RECURSIVE_META_NOT_VERIFIED"; tampers.push(t5);
  const t6 = clone(); t6.rollbacksFailClosed = false; tampers.push(t6);
  const t7 = clone(); t7.m609ManifestSha256 = flip(String(t7.m609ManifestSha256)); tampers.push(t7);
  const t8 = clone(); t8.honesty = { ...(t8.honesty as Record<string, unknown>), physicalChipStatus: "ESTABLISHED" }; tampers.push(t8);
  const t9 = clone(); t9.recursionStopVerdict = "RECURSION_CONTINUES"; tampers.push(t9);
  const t10 = clone(); t10.heldOutCostReductionPct = 99.9999; tampers.push(t10);

  let rejected = 0;
  for (const t of tampers) {
    if (!verifyM612GateManifest(t).accepted) rejected += 1;
  }
  assert.equal(tampers.length, 10);
  assert.equal(rejected, 10, "10/10 tamper rejections");
  assert.equal(verifyM612GateManifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of M612_NEW_FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned " + re + " in " + rel);
  }

  console.log("M612 PASS: VERDICT: " + m.verdict);
  console.log("  l3GateSha256=" + m.l3GateSha256);
  console.log("  tamperRejected=" + rejected + "/10");
  console.log("  C_L3_construct=" + m.cL3Construct);
  console.log("  heldOutCostReductionPct=" + m.heldOutCostReductionPct);
  console.log("  N1=" + m.n1Verdict + " " + m.n1NetGainPct + " N10=" + m.n10Verdict + " " + m.n10NetGainPct + " N*=" + m.nStarL3);
  console.log("  vsChainL2 N10=" + m.l3VsChainL2AtHorizon + " nStarVsChainL2=" + m.nStarL3VsChainL2);
  console.log("  overclaim=" + m.overclaimRejected + " cheats=" + m.cheatRejected);
}
main();
