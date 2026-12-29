#!/usr/bin/env -S npx tsx
/**
 * M683 Customer Proof Kit runner. Runs locally on the customer's own CPU machine.
 * Nothing is uploaded; no network calls.
 *
 *   npx --yes tsx@4 scripts/run-m683-customer-proof.ts --config my-proof.json --out my-proof.sealed.json
 *   npx --yes tsx@4 scripts/run-m683-customer-proof.ts --verify my-proof.sealed.json
 *   npx --yes tsx@4 scripts/run-m683-customer-proof.ts --check-host
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  detectM683HostSupport,
  parseM683Config,
  runM683CustomerProof,
  sha256Hex,
  verifyM683ProofSeal,
  M683_HONESTY_FOOTER,
} from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof";
import { m683ProofShapeProblems } from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof-seal";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<number> {
  if (process.argv.includes("--check-host")) {
    const host = detectM683HostSupport();
    console.log(JSON.stringify(host, null, 2));
    console.log(M683_HONESTY_FOOTER);
    return host.supported ? 0 : 2;
  }

  const verifyPath = arg("--verify");
  if (verifyPath) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(verifyPath, "utf8"));
    } catch {
      console.log("INVALID: the file is not readable JSON.");
      return 1;
    }
    const problems = m683ProofShapeProblems(parsed);
    const sealed = problems.length === 0 && verifyM683ProofSeal(parsed as Record<string, unknown>);
    if (problems.length > 0) {
      console.log("INVALID: " + problems.join(" "));
      return 1;
    }
    if (!sealed) {
      console.log("SEAL MISMATCH: this proof file was changed after it was sealed, or is damaged.");
      return 1;
    }
    const p = parsed as Record<string, unknown>;
    console.log("SEAL OK: the proof file matches its SHA-256 seal (" + String(p.proofSha256) + ").");
    console.log("Verdict: " + String(p.verdict) + " · Recommendation: " + String(p.recommendation));
    console.log("The seal detects later edits. It does not prove who ran it.");
    return 0;
  }

  const configPath = arg("--config");
  if (!configPath) {
    console.log("Usage: --config <config.json> [--out <proof.json>] | --verify <proof.json> | --check-host");
    return 1;
  }
  const abs = path.resolve(configPath);
  const text = readFileSync(abs, "utf8");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    console.log("The config file is not valid JSON.");
    return 1;
  }
  const { config, problems } = parseM683Config(raw, path.dirname(abs));
  if (!config) {
    console.log("The config has problems:");
    for (const p of problems) console.log(" - " + p);
    return 1;
  }
  const proof = await runM683CustomerProof(config, sha256Hex(text), {
    log: (line) => console.error("[m683] " + line),
  });
  const out = path.resolve(arg("--out") ?? "m683-customer-proof.sealed.json");
  writeFileSync(out, JSON.stringify(proof, null, 2) + "\n");
  console.log("");
  console.log(proof.headline);
  console.log(proof.plainLanguage);
  console.log("Verdict: " + proof.verdict + " · Recommendation: " + proof.recommendation);
  console.log("Full cost (core-ms): " + proof.fullCost.totalFullCostCoreMs + " (search " + proof.fullCost.searchCoreMs + ", confirmation " + proof.fullCost.confirmationCoreMs + ")");
  console.log("Proof written to " + out);
  console.log("Seal: " + proof.proofSha256);
  console.log(M683_HONESTY_FOOTER);
  return proof.host.supported ? 0 : 2;
}

main().then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error("M683 run failed: " + (err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
);
