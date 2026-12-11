/**
 * ACV-1 pre-registration core: the held-out plan, seeds, thresholds, check rules, engine configuration and the SHA-256 of
 * every result-bearing implementation file. scripts/acv1-seal.ts writes it (reports/acv-1/prereg.json plus
 * src/lib/aethel-v1/acv1-prereg.ts) in a dedicated seal commit before the held-out drive; the drive refuses to run if the
 * recorded implementation hashes no longer match, and npm run check:acv1 re-verifies both afterwards.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { buildSequence } from "../src/lib/aethel-v1/fixtures";
import { canonicalJson, sha256Hex } from "../src/lib/aethel-v1/sha256";
import { ACV1_CHECKS, ACV1_NAME, ACV1_PRODUCT, BOOTSTRAP_SEED, CONTROL_SEEDS, DEV_SEEDS, ENGINE_CONFIG_BASE, EVALUATOR_REPEATS, HELDOUT_PLAN, HELDOUT_SEEDS, SMOKE_SEEDS, THRESHOLDS } from "../src/lib/aethel-v1/acv1-protocol";
import { ACV1_BASE_COMMIT } from "./acv1-paths";

const root = join(import.meta.dirname, "..");
export const PREREG_JSON = "reports/acv-1/prereg.json";
export const PREREG_TS = "src/lib/aethel-v1/acv1-prereg.ts";

/** Files whose content decides the held-out result (library, drive, worker, verifier, audit, paths). */
export function resultBearingFiles(): string[] {
  const lib = readdirSync(join(root, "src/lib/aethel-v1")).filter((n) => n.endsWith(".ts") && n !== "acv1-prereg.ts").sort().map((n) => `src/lib/aethel-v1/${n}`);
  return [...lib, "scripts/acv1-drive.ts", "scripts/acv1-drive-worker.ts", "scripts/acv1-verify-bundle.ts", "scripts/acv1-audit.ts", "scripts/acv1-paths.ts", "scripts/acv1-prereg-core.ts"];
}
export function implementationHashes(): Record<string, string> {
  return Object.fromEntries(resultBearingFiles().map((f) => [f, sha256Hex(readFileSync(join(root, f), "utf8"))]));
}

export type PreregCore = ReturnType<typeof buildPreregCore>;
export function buildPreregCore(sealedAtUtc: string, sealedAtPt: string) {
  return {
    milestone: ACV1_NAME,
    product: ACV1_PRODUCT,
    baseCommit: ACV1_BASE_COMMIT,
    sealedAtUtc,
    sealedAtPt,
    rule: "Sealed before the held-out drive. The drive runs once on the held-out seeds; no code, threshold or plan change after it. Results are reported as measured, MET or NOT MET.",
    heldoutPlan: HELDOUT_PLAN,
    heldoutSequenceSha256: sha256Hex(canonicalJson(buildSequence(HELDOUT_PLAN))),
    seeds: { heldout: HELDOUT_SEEDS, smoke: SMOKE_SEEDS, development: DEV_SEEDS, control: CONTROL_SEEDS },
    thresholds: THRESHOLDS,
    engineConfig: ENGINE_CONFIG_BASE,
    evaluatorRepeats: EVALUATOR_REPEATS,
    bootstrapSeed: BOOTSTRAP_SEED,
    checks: ACV1_CHECKS.map((c) => ({ id: c.id, group: c.group, title: c.title, rule: c.rule })),
    verdictRule: "MET only if all 20 checks PASS; a single FAIL gives NOT MET.",
    implementationSha256: implementationHashes(),
  };
}

export function readSealed(): { core: PreregCore; sha256: string; recordedSha256: string } {
  const text = readFileSync(join(root, PREREG_JSON), "utf8");
  const ts = readFileSync(join(root, PREREG_TS), "utf8");
  const m = ts.match(/export const ACV1_PREREG_SHA256 = "([0-9a-f]{64})"/);
  return { core: JSON.parse(text) as PreregCore, sha256: sha256Hex(text), recordedSha256: m ? m[1] : "" };
}

/** Returns the list of result-bearing files whose content differs from the seal (empty when unchanged). */
export function implementationDrift(core: PreregCore): string[] {
  const now = implementationHashes();
  const keys = new Set([...Object.keys(now), ...Object.keys(core.implementationSha256)]);
  return [...keys].filter((k) => now[k] !== (core.implementationSha256 as Record<string, string>)[k]).sort();
}
