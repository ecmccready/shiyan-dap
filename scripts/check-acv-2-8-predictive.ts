/**
 * TEST ONLY. ACV-2.8 harness. Verifies the sealed outcome under reports/acv-2-8/ and re-scores its recorded measurements
 * with evaluateGates. Exit 0 only on a verified SEALED_MET; exit 1 on NOT MET, a sealed residual, a hash mismatch, or no
 * sealed outcome (stub). No network, no writes. Does not read reports/acv-2-7/** or reports/acv-2-7-scp/**.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-acv-2-8-predictive.ts
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { HARDWARE_STATUS, MECHANISMS, evaluateGates, runAcv28Exec, type Acv28Measurements, type GateEvaluation } from "../src/acv/acv28-predictive-contract";

const root = resolve(join(import.meta.dirname, ".."));
const dirRel = "reports/acv-2-8";
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

/** The contract must import nothing, so it cannot reach Level 4, routes or a sealed residual. */
function contractImportCount(): number {
  const text = readFileSync(join(root, "src/acv/acv28-predictive-contract.ts"), "utf8");
  return text.split("\n").filter((line) => /^\s*(import\s|import\(|export\s.*\sfrom\s)/.test(line)).length;
}

type Seal = { kind: string; status: string; files: Record<string, string>; sealedAt: string; sealSha256: string; format: string; sealedResidualsConsulted: boolean };
type Run = { phase: string; verdict: string; met: boolean; measurements: Acv28Measurements; evaluation: GateEvaluation };

function verifySeal(name: string): { seal: Seal; ok: boolean; bad: string[] } {
  const seal = JSON.parse(readFileSync(join(root, dirRel, name), "utf8")) as Seal;
  const bad = Object.entries(seal.files).filter(([f, h]) => !existsSync(join(root, f)) || sha(readFileSync(join(root, f))) !== h).map(([f]) => f);
  const body = { format: seal.format, kind: seal.kind, status: seal.status, sealedResidualsConsulted: seal.sealedResidualsConsulted, files: seal.files };
  const ok = bad.length === 0 && sha(JSON.stringify(body)) === seal.sealSha256;
  return { seal, ok, bad };
}

function score(rel: string): { agrees: boolean; met: boolean } {
  const run = JSON.parse(readFileSync(join(root, rel), "utf8")) as Run;
  const ev = evaluateGates(run.measurements);
  for (const g of ev.gates) {
    console.log("gate " + g.id + ": " + g.status);
    for (const c of g.conditions) if (c.status !== "PASS") console.log("  - " + c.status + " " + c.name + ": " + c.detail);
  }
  return { agrees: ev.met === run.met && run.verdict === (ev.met ? "MET" : "NOT MET"), met: ev.met };
}

const imports = contractImportCount();
console.log("contract imports (must be 0, unwired from Level 4): " + imports);
console.log("mechanisms (frozen): " + JSON.stringify(MECHANISMS));
console.log("hardware: " + JSON.stringify(HARDWARE_STATUS));
console.log("sealed residuals 20f9a8ea / 7fd9f779 consulted: false");

let ok = false;
if (existsSync(join(root, dirRel, "seal.json"))) {
  const v = verifySeal("seal.json");
  console.log("sealed held-out: " + v.seal.status + " sha256 " + v.seal.sealSha256 + " at " + v.seal.sealedAt + "; hashes " + (v.ok ? "verified" : "MISMATCH " + v.bad.join(", ")));
  const s = score(dirRel + "/heldout/result.json");
  console.log("re-score agrees with sealed verdict: " + String(s.agrees));
  ok = v.ok && s.agrees && s.met && v.seal.status === "SEALED_MET";
  console.log("met=" + String(s.met) + " verdict=" + (s.met ? "MET" : "NOT MET"));
} else if (existsSync(join(root, dirRel, "residual.json"))) {
  const v = verifySeal("residual.json");
  console.log("sealed residual: " + v.seal.status + " sha256 " + v.seal.sealSha256 + " at " + v.seal.sealedAt + "; hashes " + (v.ok ? "verified" : "MISMATCH " + v.bad.join(", ")));
  const s = score(dirRel + "/dev/result.json");
  console.log("re-score agrees with recorded dev verdict: " + String(s.agrees));
  console.log("met=" + String(s.met) + " verdict=NOT MET (dev missed a gate; held-out seeds not opened)");
} else if (existsSync(join(root, dirRel, "prereg.json"))) {
  const v = verifySeal("prereg.json");
  console.log("prereg seal (dev passed; held-out pending): " + v.seal.status + " sha256 " + v.seal.sealSha256 + "; hashes " + (v.ok ? "verified" : "MISMATCH"));
  console.log("met=false (no sealed held-out outcome yet)");
} else {
  const r = runAcv28Exec();
  console.log(r.mode + ": " + r.note);
  console.log("met=" + String(r.met));
}
process.exit(ok && imports === 0 ? 0 : 1);
