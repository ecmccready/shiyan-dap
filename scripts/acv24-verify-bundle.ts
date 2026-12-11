/**
 * ACV-2.4 independent bundle verifier (separate process, pure TypeScript SHA-256, no native digest). Recomputes every bundle
 * file hash against the manifest, recomputes every objective's baseline (median of the raw reference repeats) and saving
 * (baseline − ledger engine cost), checks the ledger sums, the provenance flags of every economic output, and the
 * sequence totals. Writes verification.json into --dir.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { canonicalJson, sha256Hex, setDigestProvider } from "../src/lib/aethel-v1/sha256";
import { median } from "../src/lib/aethel-v1/stats";
import type { VerificationResult } from "../src/lib/acv24/gate";

setDigestProvider(null);
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const dir = arg("dir");
if (!dir) throw new Error("--dir required");
const b = join(dir, "bundle");
const details: string[] = [];
let checks = 0, mismatches = 0, savingsRecomputed = 0, savingsMismatches = 0, provenanceMissing = 0;
const ok = (cond: boolean, what: string) => { checks += 1; if (!cond) { mismatches += 1; details.push(what); } };
const manifest = JSON.parse(readFileSync(join(b, "manifest.json"), "utf8")) as { files: Record<string, string>; bundleSha256: string };
const files: Record<string, string> = {};
const walk = (d: string) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n !== "manifest.json") files[relative(b, p)] = sha256Hex(readFileSync(p, "utf8")); } };
walk(b);
for (const k of new Set([...Object.keys(files), ...Object.keys(manifest.files)])) ok(files[k] === manifest.files[k], `hash ${k}`);
ok(sha256Hex(canonicalJson(files)) === manifest.bundleSha256, "bundle hash");
type Obj = { stage1Objective: { accepted: boolean; objectiveId: string }; stage5Economics: { referenceRepeatsMs: number[][]; baselineMs: number; engineCostMs: number; ledger: Record<string, number>; savingMs: number; provenance: { measured: boolean; customerSavingsClaim: boolean; selfCertifiedCustomerSuccess: boolean } } };
const close = (a: number, c: number) => Math.abs(a - c) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(c));
let sumB = 0, sumE = 0, n = 0;
for (const name of readdirSync(join(b, "objectives")).sort()) {
  const o = JSON.parse(readFileSync(join(b, "objectives", name), "utf8")) as Obj;
  const e = o.stage5Economics;
  const prov = e.provenance;
  if (!prov || prov.measured !== true || prov.customerSavingsClaim !== false || prov.selfCertifiedCustomerSuccess !== false) provenanceMissing += 1;
  const base = e.referenceRepeatsMs.reduce((s, r) => s + median(r), 0);
  ok(close(base, e.baselineMs), `${name} baseline`);
  ok(close(Object.values(e.ledger).reduce((s, v) => s + v, 0), e.engineCostMs), `${name} ledger sum`);
  savingsRecomputed += 1;
  if (!close(base - e.engineCostMs, e.savingMs)) { savingsMismatches += 1; details.push(`${name} saving`); }
  checks += 1;
  if (o.stage1Objective.accepted) { sumB += e.baselineMs; sumE += e.engineCostMs; n += 1; }
}
const seq = JSON.parse(readFileSync(join(b, "sequence.json"), "utf8")) as { objectives: number; economics: { baselineTotalMs: number; engineTotalMs: number; deltaMs: number; relativeGain: number } };
ok(seq.objectives === n, "accepted objective count");
ok(close(seq.economics.baselineTotalMs, sumB) && close(seq.economics.engineTotalMs, sumE), "sequence totals");
ok(close(seq.economics.deltaMs, sumB - sumE) && close(seq.economics.relativeGain, (sumB - sumE) / sumB), "sequence saving");
const result: VerificationResult = { pid: process.pid, files: Object.keys(files).length, checks, mismatches, savingsRecomputed, savingsMismatches, provenanceMissing, details };
writeFileSync(join(dir, "verification.json"), canonicalJson(result));
console.log(`verifier pid ${process.pid}: ${result.files} files, ${checks} checks, ${mismatches} mismatches, savings ${savingsRecomputed} recomputed / ${savingsMismatches} mismatches, provenance missing ${provenanceMissing}`);
