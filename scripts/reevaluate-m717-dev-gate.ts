/**
 * M717 dev gate re-evaluation (disclosure).
 * Attempt 1 receipt recorded beatsM716PairedEcon=false because a string replacement in
 * compare-m717-dev.ts bound the M716 comparator to overall["M717"], so M717 was compared
 * with itself (x > x is false). The comparator is now fixed. This script recomputes the
 * gate from the UNCHANGED attempt-1 rows (no rerun, no new measurement) and writes a
 * separate correction receipt. The attempt-1 receipt is left byte-identical.
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { M717_DEV_RECEIPT_REL_PATH, M717_FREEZE_GATE } from "../src/lib/optimization-intelligence-plane/m717-protocol";

type Row = { strategy: string; bestFreeArm: string; sharedFreeMs: number; free100Ms: number; v21Z100Ms: number; perJobDeltaPct: number; v21Win100: boolean; v21Inconclusive: boolean; answerPassed: boolean };
type W = { pairIndex: number; sharedBestFreeArm: string; sharedFreeMs: number; sharedFree100Ms: number; rows: Row[] };

const root = process.cwd();
const orig = JSON.parse(readFileSync(path.join(root, M717_DEV_RECEIPT_REL_PATH), "utf8")) as Record<string, unknown> & { receiptSha256: string; workloads: W[]; gateChecks: Record<string, unknown>; freezeGatePassed: boolean };
const { receiptSha256, ...origBody } = orig;
assert.equal(sha256Canonical(origBody), receiptSha256, "attempt-1 receipt sha mismatch");

const ws = orig.workloads;
const econ = (s: string) => Math.round(ws.flatMap((w) => w.rows).filter((r) => r.strategy === s).reduce((a, r) => a + r.v21Z100Ms, 0) * 10) / 10;
const wins = (pi: number) => ws.filter((w) => w.pairIndex === pi).flatMap((w) => w.rows).filter((r) => r.strategy === "M717" && r.v21Win100).length;
const m717rows = ws.flatMap((w) => w.rows).filter((r) => r.strategy === "M717");
let baselineMismatchCount = 0;
for (const w of ws) {
  if (w.rows.length !== 6) baselineMismatchCount++;
  for (const r of w.rows) if (r.bestFreeArm !== w.sharedBestFreeArm || r.sharedFreeMs !== w.sharedFreeMs || r.free100Ms !== w.sharedFree100Ms) baselineMismatchCount++;
}
const gateChecks = {
  pair1Min3Wins: wins(0) >= M717_FREEZE_GATE.minV21N100WinsPerPair,
  pair2Min3Wins: wins(1) >= M717_FREEZE_GATE.minV21N100WinsPerPair,
  worstRegressionLe5Pct: Math.max(...m717rows.map((r) => r.perJobDeltaPct)) <= M717_FREEZE_GATE.maxWorstPerJobRegressionPct,
  beatsM716PairedEcon: econ("M717") > econ("M716"),
  beatsM714PairedEcon: econ("M717") > econ("M714"),
  beatsM706PairedEcon: econ("M717") > econ("M706_AS_INTENDED"),
  zeroInconclusive: m717rows.every((r) => !r.v21Inconclusive),
  allAnswerPasses: m717rows.every((r) => r.answerPassed),
  identicalSharedBaseline: ws.length === M717_FREEZE_GATE.totalDevWorkloads && baselineMismatchCount === 0,
  baselineMismatchCount,
  calibrationPassed: orig.gateChecks.calibrationPassed === true,
};
const { baselineMismatchCount: _b, ...bools } = gateChecks;
const freezeGatePassed = Object.values(bools).every(Boolean);
const body = {
  milestone: "M717" as const,
  kind: "M717_DEV_GATE_REEVALUATION" as const,
  evaluatedAtUtc: new Date().toISOString(),
  sourceReceiptRelPath: M717_DEV_RECEIPT_REL_PATH,
  sourceReceiptSha256: receiptSha256,
  sourceRecordedGateChecks: orig.gateChecks,
  sourceRecordedFreezeGatePassed: orig.freezeGatePassed,
  defect: "compare-m717-dev.ts bound m16 = overall[\"M717\"], so beatsM716PairedEcon compared M717 with itself and was recorded false. Fixed in code after the run; gate recomputed from the unchanged attempt-1 rows. No rerun.",
  recomputedFromRows: {
    pair1M717Wins: wins(0),
    pair2M717Wins: wins(1),
    econ100: { M706_AS_INTENDED: econ("M706_AS_INTENDED"), M711: econ("M711"), M714: econ("M714"), M715: econ("M715"), M716: econ("M716"), M717: econ("M717") },
    worstPerJobDeltaPct: Math.max(...m717rows.map((r) => r.perJobDeltaPct)),
  },
  gateChecks,
  freezeGatePassed,
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const out = "src/lib/optimization-intelligence-plane/receipts/m717-dev-gate-reevaluation.json";
writeFileSync(path.join(root, out), JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify({ out, freezeGatePassed, gateChecks, recomputed: body.recomputedFromRows, sha: receipt.receiptSha256 }, null, 2));
