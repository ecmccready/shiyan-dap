/**
 * ACV-2.7 independent rerun (separate process). Re-executes the pre-registered rerun subset from the fixture seeds with the
 * delivered strategy and compares every output hash with the drive record; reloads the final persisted memory and
 * recomputes the strategy recommendation of every context (a pure function of verified memory) against the
 * recommendations recorded at the end of process 2. Writes rerun.json into --dir.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CostPredictor } from "../src/lib/aethel-v1/prediction";
import { canonicalJson, sha256Typed } from "../src/lib/aethel-v1/sha256";
import { Acv27Engine } from "../src/lib/acv27/engine";
import { ACV2_FAMILIES, armOf } from "../src/lib/acv2/families";
import { CostLedger } from "../src/lib/acv2/ledger";
import { VerifiedMemory } from "../src/lib/acv2/memory";
import { ENGINE_CONFIG_BASE } from "../src/lib/acv27/protocol";
import type { DriveResult, RerunResult } from "../src/lib/acv27/gate";

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const dir = arg("dir");
if (!dir) throw new Error("--dir required");
const drive = JSON.parse(readFileSync(join(dir, "drive-result.json"), "utf8")) as DriveResult;
const clock = () => performance.now();
const details: string[] = [];
let leaves = 0, mismatches = 0;
for (const o of drive.objectives) {
  if (!o.rerun || !o.run.accepted) continue;
  for (const x of o.run.executions) {
    const leaf = o.run.leaves.find((l) => l.leafId === x.leafId);
    const arm = leaf ? armOf(leaf.spec.family, x.deliveredArm) : null;
    if (!leaf || !arm) { mismatches += 1; details.push(`${x.leafId}: missing leaf or strategy`); continue; }
    const out = arm.run(ACV2_FAMILIES[leaf.spec.family].generate(leaf.spec), { clock, earlyStop: true }).output;
    leaves += 1;
    if (sha256Typed(out) !== x.deliveredHash) { mismatches += 1; details.push(`${x.leafId}: ${x.deliveredArm} output differs`); }
  }
}
const mem = VerifiedMemory.load(readFileSync(join(dir, "memory-phase2-final.jsonl"), "utf8")).memory;
const engine = new Acv27Engine(mem, new CostLedger(clock), new CostPredictor(), { ...ENGINE_CONFIG_BASE, environment: "independent-rerun" });
const now = engine.recommendAll();
const recorded = drive.phases.find((p) => p.phase === 2)?.recommendationsAtEnd ?? {};
const keys = [...new Set([...Object.keys(now), ...Object.keys(recorded)])];
const recMismatch = keys.filter((k) => now[k] !== recorded[k]);
for (const k of recMismatch) details.push(`recommendation ${k}: recorded ${recorded[k]} recomputed ${now[k]}`);
const result: RerunResult = { pid: process.pid, leaves, mismatches, recommendationsChecked: keys.length, recommendationMismatches: recMismatch.length, details };
writeFileSync(join(dir, "rerun.json"), canonicalJson(result));
console.log(`rerun pid ${process.pid}: ${leaves} leaves, ${mismatches} mismatches; ${keys.length} recommendations, ${recMismatch.length} mismatches`);
