/**
 * ACV-1 independent verification pass (separate process). From the evidence bundle alone: recompute every manifest hash;
 * re-derive each objective's leaves from its recorded inputs; re-execute every delivered arm and the current approach
 * (bit-exact against the recorded output hash); re-check every output certificate; re-simulate every Virtual Silicon
 * experiment (same hash and cycle count); recompute every objective's cost from its ledger, the sequence economics
 * (same bootstrap seed), the break-even index and the regret inputs. Writes verification.json. Usage: --dir <dir>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { simulateSystolic } from "../src/lib/aethel-v1/compute-abstraction";
import { assessEconomics } from "../src/lib/aethel-v1/decision-engine";
import { validateObjective } from "../src/lib/aethel-v1/objective";
import type { PathwayRecord } from "../src/lib/aethel-v1/pathway";
import { canonicalJson, sha256Hex, sha256Typed } from "../src/lib/aethel-v1/sha256";
import type { WorkloadRequest } from "../src/lib/aethel-v1/types";
import { armOf, FAMILIES, isFamilyId, type LeafSpec } from "../src/lib/aethel-v1/workloads";
import { BOOTSTRAP_SEED, ENGINE_CONFIG_BASE } from "../src/lib/aethel-v1/acv1-protocol";
import type { VerificationResult } from "../src/lib/aethel-v1/acv1-gate";

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const dir = arg("dir");
const b = join(dir, "bundle");
let checked = 0, mismatches = 0;
const details: string[] = [];
const expect = (ok: boolean, what: string) => { checked += 1; if (!ok) { mismatches += 1; if (details.length < 50) details.push(what); } };

const manifest = JSON.parse(readFileSync(join(b, "manifest.json"), "utf8")) as { files: Record<string, string>; bundleSha256: string };
let filesChecked = 0;
for (const [rel, h] of Object.entries(manifest.files)) { expect(sha256Hex(readFileSync(join(b, rel), "utf8")) === h, `hash ${rel}`); filesChecked += 1; }
expect(sha256Hex(canonicalJson(manifest.files)) === manifest.bundleSha256, "bundle hash");

const seq = JSON.parse(readFileSync(join(b, "sequence.json"), "utf8")) as { economics: unknown; perObjective: { objectiveId: string; currentApproachMs: number; engineCostMs: number }[] };
// The verifier deliberately uses the pure TypeScript SHA-256 (the drive used node:crypto), so two implementations agree.
const walk = (req: WorkloadRequest, path: number[], out: { id: string; spec: LeafSpec }[], oid: string) => {
  if (req.kind === "composite") { req.children.forEach((c, i) => walk(c, [...path, i], out, oid)); return; }
  if (!isFamilyId(req.family)) return;
  out.push({ id: `${oid}/${path.length ? path.join(".") : "0"}`, spec: { family: req.family, size: req.size, seed: req.seed, ...(req.distribution ? { distribution: req.distribution } : {}) } });
};
let outputsReexecuted = 0, vsResimulated = 0, vsDeterministic = true, currentApproachEqual = true;
const base: number[] = [], eng: number[] = [];
for (const row of seq.perObjective) {
  const rec = JSON.parse(readFileSync(join(b, "objectives", `${row.objectiveId}.json`), "utf8")) as PathwayRecord;
  const intake = validateObjective(rec.stage1Objective.objective);
  expect(intake.ok === rec.stage1Objective.accepted, `${row.objectiveId} intake outcome`);
  const leaves: { id: string; spec: LeafSpec }[] = [];
  if (intake.ok) walk(intake.objective.workload, [], leaves, row.objectiveId);
  const ex = rec.stage3Execution.executions;
  expect(leaves.length === ex.length && leaves.every((l, i) => l.id === ex[i].leafId), `${row.objectiveId} leaves re-derived`);
  const inputs = new Map(leaves.map((l) => [l.id, FAMILIES[l.spec.family].generate(l.spec)] as const));
  for (const x of ex) {
    const l = leaves.find((q) => q.id === x.leafId);
    if (!l) { expect(false, `${x.leafId} missing`); continue; }
    const input = inputs.get(l.id);
    const fam = FAMILIES[l.spec.family];
    const arm = armOf(l.spec.family, x.deliveredArm);
    if (!input || !arm) { expect(false, `${x.leafId} arm ${x.deliveredArm}`); continue; }
    const out = arm.run(input);
    const h = sha256Typed(out);
    expect(h === x.deliveredHash, `${x.leafId} delivered output re-executes bit-exact`);
    const baselineArm = armOf(l.spec.family, fam.baselineArm);
    const cur = baselineArm ? sha256Typed(baselineArm.run(input)) : "";
    if (cur !== h) currentApproachEqual = false;
    expect(cur === h, `${x.leafId} delivered output equals the current approach's output`);
    expect(fam.certificate(input, out, ENGINE_CONFIG_BASE.certificateSeed), `${x.leafId} certificate`);
    outputsReexecuted += 1;
  }
  for (const e of rec.stage2Characterization.experiments.filter((q) => q.substrate === "virtual-silicon" && q.executed)) {
    const leaf = leaves.find((q) => q.id === e.leafId);
    const input = leaf ? inputs.get(leaf.id) : undefined;
    if (!input || (input.kind !== "matrix-pair" && input.kind !== "matrix")) { expect(false, `${row.objectiveId} VS input`); vsDeterministic = false; continue; }
    const n = input.n, t = Math.min(16, n);
    const tile = (m: Int32Array) => { const o = new Int32Array(t * t); for (let i = 0; i < t; i += 1) for (let j = 0; j < t; j += 1) o[i * t + j] = m[i * n + j]; return o; };
    let x: Int32Array, y: Int32Array;
    if (input.kind === "matrix-pair") { x = tile(input.a); y = tile(input.b); }
    else { const a = tile(input.a); x = new Int32Array(t * t); for (let i = 0; i < t; i += 1) for (let j = 0; j < t; j += 1) x[j * t + i] = a[i * t + j]; y = a; }
    const sim = simulateSystolic(t, x, y);
    const same = sha256Typed(sim.output) === e.simulationHash && sim.report.cycles === e.simulation?.cycles && sim.report.macs === e.simulation?.macs;
    if (!same) vsDeterministic = false;
    expect(same, `${row.objectiveId} VS re-simulation`);
    vsResimulated += 1;
  }
  const ledgerSum = Object.values(rec.stage5EconomicEvidence.ledger).reduce((s, v) => s + v, 0);
  expect(Math.abs(ledgerSum - rec.stage5EconomicEvidence.engineCostMs) <= 1e-6 && rec.stage5EconomicEvidence.engineCostMs === row.engineCostMs, `${row.objectiveId} engine cost = ledger`);
  const cur = rec.stage4VerifiedOptimization.leaves.reduce((s, l) => s + l.currentApproachMs, 0);
  expect(cur === row.currentApproachMs && rec.stage5EconomicEvidence.currentApproachMs === cur, `${row.objectiveId} current approach cost`);
  expect(rec.stage4VerifiedOptimization.leaves.every((l) => l.armMedianMs[l.oracleArm] === Math.min(...Object.values(l.armMedianMs))), `${row.objectiveId} oracle arm`);
  expect(rec.stage6Conversion.humanApprovalRequired && rec.stage6Conversion.noInventedSavings && rec.stage6Conversion.noSelfCertifiedSuccess && rec.stage6Conversion.noAutomaticCommitments && rec.stage6Conversion.proposals.every((p) => p.status === "PENDING_HUMAN_APPROVAL"), `${row.objectiveId} conversion flags`);
  expect(rec.stage5EconomicEvidence.limitations.length > 0 && /Non-certification notice/.test(rec.stage6Conversion.notice), `${row.objectiveId} limitations and notice`);
  base.push(cur); eng.push(rec.stage5EconomicEvidence.engineCostMs);
}
expect(canonicalJson(assessEconomics(base, eng, BOOTSTRAP_SEED)) === canonicalJson(seq.economics), "sequence economics recompute (gain, bootstrap CIs, break-even)");
const result: VerificationResult = { checked, mismatches, details, filesChecked, outputsReexecuted, vsResimulated, vsDeterministic, currentApproachEqual, pid: process.pid };
writeFileSync(join(dir, "verification.json"), canonicalJson(result));
console.log(`independent verification (pid ${process.pid}): ${checked} checks, ${mismatches} mismatches, ${outputsReexecuted} outputs re-executed, ${vsResimulated} VS re-simulations`);
if (mismatches) for (const d of details) console.log(`  mismatch: ${d}`);
