/**
 * ACV-2.7 acceptance drive (orchestrator). Writes the pre-registered inputs, runs drive process 1, tampers the persisted
 * memory exactly as pre-registered, runs drive process 2 (a fresh process), merges the evidence, writes the evidence
 * bundle with its SHA-256 manifest, then runs the independent rerun, the independent bundle verifier and the
 * boundary/history audit as separate processes and evaluates the 24 checks (P4 stays PENDING until the static
 * verification of the final tree). Usage: acv27-drive.ts --mode heldout|dev|smoke --dir <dir>
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { assessEconomics } from "../src/lib/aethel-v1/decision-engine";
import { canonicalJson, sha256Hex } from "../src/lib/aethel-v1/sha256";
import { buildSequence } from "../src/lib/acv27/fixtures";
import { ACV27_NAME, ACV27_PRODUCT, BOOTSTRAP_SEED, DEV_PLAN, GOVERNING_SCOPE, HELDOUT_PLAN, SMOKE_PLAN, THRESHOLDS } from "../src/lib/acv27/protocol";
import { evaluateAcv27, type AuditResult, type DriveObjective, type DriveResult, type HistoryResult, type PhaseRecord, type RerunResult, type SealRecord, type TamperRecord, type VerificationResult } from "../src/lib/acv27/gate";
import { ACV2_SUBSTRATE_STATEMENTS, SUBSTRATES } from "../src/lib/acv2/substrates";
import { ECONOMIC_PROVENANCE } from "../src/lib/acv27/workspace";
import { implementationDrift, PREREG_JSON, readSealed } from "./acv27-prereg-core";
import { bundleObjective, LIMITATIONS } from "./acv27-bundle";

const root = join(import.meta.dirname, "..");
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const mode = arg("mode") === "heldout" ? "heldout" : arg("mode") === "dev" ? "dev" : "smoke";
const dir = arg("dir");
if (!dir) throw new Error("--dir required");
if (existsSync(join(dir, "drive-result.json"))) throw new Error(`${dir} already holds a drive result; the drive runs once`);
const plan = mode === "heldout" ? HELDOUT_PLAN : mode === "dev" ? DEV_PLAN : SMOKE_PLAN;
const pt = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }) + " PT";

let preregSha256 = "UNSEALED";
let seal: SealRecord = null;
if (existsSync(join(root, PREREG_JSON))) {
  const sealed = readSealed();
  const drift = implementationDrift(sealed.core);
  const sequenceMatches = sealed.core.heldoutSequenceSha256 === sha256Hex(canonicalJson(buildSequence(HELDOUT_PLAN)));
  seal = { recomputedSha256: sealed.sha256, recordedSha256: sealed.recordedSha256, drift, sequenceMatches };
  if (mode === "heldout") {
    if (sealed.sha256 !== sealed.recordedSha256) throw new Error("prereg.json does not match the recorded seal hash");
    if (drift.length) throw new Error(`result-bearing files changed since the seal: ${drift.join(", ")}`);
    if (!sequenceMatches) throw new Error("held-out sequence differs from the seal");
  }
  if (mode === "heldout" && sealed.core.residual) throw new Error("ACV-2.7 is sealed as a residual outcome; the held-out seeds stay unopened");
  preregSha256 = sealed.recordedSha256;
}
if (mode === "heldout" && preregSha256 === "UNSEALED") throw new Error("the held-out drive requires the sealed preregistration");

if (mode === "heldout" && existsSync(join(dir, "inputs"))) throw new Error("the held-out drive already started in this directory (it runs once)");
mkdirSync(join(dir, "inputs"), { recursive: true });
const seq = buildSequence(plan);
const seqText = canonicalJson(seq);
writeFileSync(join(dir, "inputs", "sequence.json"), seqText);
writeFileSync(join(dir, "inputs", "plan.json"), canonicalJson(plan));
console.log(`[${pt()}] ACV-2.7 ${mode} drive start, ${seq.length} objectives, prereg ${preregSha256}`);
const tsx = (script: string, extra: string[]) => {
  const r = spawnSync("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", script, ...extra], { cwd: root, stdio: "inherit", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${script} ${extra.join(" ")} exited ${r.status}`);
};

tsx("scripts/acv27-drive-worker.ts", ["--mode", mode, "--phase", "1", "--dir", dir]);
// Pre-registered tampering of the persisted memory between the two processes.
const lines = readFileSync(join(dir, "memory-phase1.jsonl"), "utf8").split("\n").filter(Boolean);
const alteredOriginalHashes: string[] = [];
for (const L of plan.tamperLines) {
  const e = JSON.parse(lines[L]) as { entryHash: string; record: Record<string, unknown> };
  alteredOriginalHashes.push(e.entryHash);
  if (typeof e.record.measuredMs === "number") e.record.measuredMs = (e.record.measuredMs as number) * 0.5; else e.record.reason = `${String(e.record.reason)} (edited)`;
  lines[L] = JSON.stringify(e);
}
const last = JSON.parse(lines[lines.length - 1]) as Record<string, unknown>;
lines.push(JSON.stringify({ ...last, schema: "acv2/memory@0" }));
lines.push('{"schema":"acv2/memory@1","seq":');
const p2Input = lines.join("\n") + "\n";
writeFileSync(join(dir, "memory-phase2-input.jsonl"), p2Input);
const tamper: TamperRecord = { alteredLines: plan.tamperLines, appendedSchemaMismatch: 1, appendedUnparseable: 1, inputFileSha256: sha256Hex(p2Input), alteredOriginalHashes };
tsx("scripts/acv27-drive-worker.ts", ["--mode", mode, "--phase", "2", "--dir", dir]);

type PhaseFile = { record: PhaseRecord; objectives: DriveObjective[]; env: Record<string, string> };
const ph = [1, 2].map((p) => JSON.parse(readFileSync(join(dir, `phase-${p}.json`), "utf8")) as PhaseFile);
const objectives = [...ph[0].objectives, ...ph[1].objectives];
const acc = objectives.filter((o) => o.run.accepted);
const economics = assessEconomics(acc.map((o) => o.baselineMs), acc.map((o) => o.ledgerTotalMs), BOOTSTRAP_SEED);
const drive: DriveResult = { kind: "acv27-drive", mode, preregSha256, seal, plan, sequenceSha256: sha256Hex(seqText), phases: ph.map((p) => p.record), tamper, objectives, economics, environment: { ...ph[1].env, phase1LoadavgAtEnd: ph[0].env.loadavgAtEnd } };
writeFileSync(join(dir, "drive-result.json"), canonicalJson(drive));

// Evidence bundle: one record per objective (objective → characterization → execution → verification → economics →
// governance), the sequence summary, the inputs, the memory files and a manifest.
const b = join(dir, "bundle");
mkdirSync(join(b, "objectives"), { recursive: true });
for (const o of objectives) writeFileSync(join(b, "objectives", `${o.objectiveId}.json`), canonicalJson(bundleObjective(o)));
writeFileSync(join(b, "sequence.json"), canonicalJson({
  milestone: ACV27_NAME, product: ACV27_PRODUCT, scope: GOVERNING_SCOPE, mode, preregSha256, sequenceSha256: drive.sequenceSha256, objectives: acc.length,
  economics, bootstrapSeed: BOOTSTRAP_SEED, thresholds: THRESHOLDS, provenance: ECONOMIC_PROVENANCE,
  costUnit: "measured CPU wall-clock ms on one shared VM", substrates: Object.values(SUBSTRATES), substrateStatements: ACV2_SUBSTRATE_STATEMENTS, limitations: LIMITATIONS,
  perObjective: acc.map((o) => ({ objectiveId: o.objectiveId, baselineMs: o.baselineMs, engineCostMs: o.ledgerTotalMs })),
}));
for (const f of ["memory-phase1.jsonl", "memory-phase2-input.jsonl", "memory-phase2-final.jsonl"]) writeFileSync(join(b, f), readFileSync(join(dir, f)));
writeFileSync(join(b, "inputs-sequence.json"), seqText);
const files: Record<string, string> = {};
const walk = (d: string) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n !== "manifest.json") files[relative(b, p)] = sha256Hex(readFileSync(p, "utf8")); } };
walk(b);
writeFileSync(join(b, "manifest.json"), canonicalJson({ algorithm: "SHA-256", files, bundleSha256: sha256Hex(canonicalJson(files)) }));
console.log(`[${pt()}] bundle written: ${Object.keys(files).length} files`);

tsx("scripts/acv27-rerun.ts", ["--dir", dir]);
tsx("scripts/acv27-verify-bundle.ts", ["--dir", dir]);
tsx("scripts/acv27-audit.ts", ["--dir", dir]);
const read = <T>(n: string) => JSON.parse(readFileSync(join(dir, n), "utf8")) as T;
const gate = evaluateAcv27(drive, read<VerificationResult>("verification.json"), read<RerunResult>("rerun.json"), read<AuditResult>("audit.json"), read<HistoryResult>("history.json"), null);
writeFileSync(join(dir, "gate-drive.json"), canonicalJson(gate));
for (const c of gate.checks) console.log(`${c.status.padEnd(7)} ${c.id} ${c.metric}`);
console.log(`[${pt()}] ACV-2.7 ${mode}: ${gate.passed} PASS, ${gate.failed} FAIL, ${gate.pending} PENDING → ${gate.verdict}`);
