/**
 * ACV-2.6 pre-registration core: frozen scope, held-out plan, seeds, thresholds, the 24 check rules, engine configuration and
 * the SHA-256 of every result-bearing implementation file. scripts/acv26-seal.ts writes it (reports/acv-2-6/prereg.json plus
 * src/lib/acv26/acv26-prereg.ts) in a dedicated seal commit before the held-out drive; the drive refuses to run if the
 * recorded implementation hashes no longer match, and npm run check:acv26 re-verifies both afterwards.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson, sha256Hex } from "../src/lib/aethel-v1/sha256";
import { buildSequence, decoyIndices } from "../src/lib/acv26/fixtures";
import { ACV26_CHECKS, ACV26_NAME, ACV26_PRODUCT, BOOTSTRAP_RESAMPLES, BOOTSTRAP_SEED, CONTROL_SEEDS, DEV_SEEDS, ENGINE_CONFIG_BASE, EVALUATOR_REPEATS, GOVERNING_SCOPE, HELDOUT_PLAN, HELDOUT_SEEDS, SMOKE_SEEDS, THRESHOLDS } from "../src/lib/acv26/protocol";
import { ACV26_BASE_COMMIT } from "./acv26-paths";

const root = join(import.meta.dirname, "..");
export const PREREG_JSON = "reports/acv-2-6/prereg.json";
export const PREREG_TS = "src/lib/acv26/acv26-prereg.ts";
const NOT_RESULT_BEARING = new Set(["acv26-prereg.ts"]);

/** Files whose content decides the held-out result (library, drive, worker, bundle, rerun, verifier, audit, paths). */
export function resultBearingFiles(): string[] {
  const lib = readdirSync(join(root, "src/lib/acv26")).filter((n) => n.endsWith(".ts") && !NOT_RESULT_BEARING.has(n)).sort().map((n) => `src/lib/acv26/${n}`);
  return [...lib, "scripts/acv26-drive.ts", "scripts/acv26-drive-worker.ts", "scripts/acv26-bundle.ts", "scripts/acv26-rerun.ts", "scripts/acv26-verify-bundle.ts", "scripts/acv26-audit.ts", "scripts/acv26-paths.ts", "scripts/acv26-prereg-core.ts"];
}
export function implementationHashes(): Record<string, string> {
  return Object.fromEntries(resultBearingFiles().map((f) => [f, sha256Hex(readFileSync(join(root, f), "utf8"))]));
}
export type PreregCore = ReturnType<typeof buildPreregCore>;
export function buildPreregCore(sealedAtUtc: string, sealedAtPt: string) {
  const seq = buildSequence(HELDOUT_PLAN);
  return {
    milestone: ACV26_NAME, product: ACV26_PRODUCT, scope: GOVERNING_SCOPE, baseCommit: ACV26_BASE_COMMIT, sealedAtUtc, sealedAtPt,
    rule: "Sealed before the held-out drive. The drive runs once on the held-out seeds; no code, threshold or plan change after it. Results are reported as measured, MET or NOT MET.",
    heldoutPlan: HELDOUT_PLAN, heldoutSequenceSha256: sha256Hex(canonicalJson(seq)), decoyObjectives: decoyIndices(HELDOUT_PLAN, seq),
    seeds: { heldout: HELDOUT_SEEDS, smoke: SMOKE_SEEDS, development: DEV_SEEDS, control: CONTROL_SEEDS },
    thresholds: THRESHOLDS, engineConfig: ENGINE_CONFIG_BASE, evaluatorRepeats: EVALUATOR_REPEATS, bootstrapSeed: BOOTSTRAP_SEED, bootstrapResamples: BOOTSTRAP_RESAMPLES,
    checks: ACV26_CHECKS.map((c) => ({ id: c.id, deliverable: c.deliverable, title: c.title, rule: c.rule })),
    verdictRule: "MET only if all 24 checks PASS; a single FAIL gives NOT MET.",
    implementationSha256: implementationHashes(),
  };
}
export function readSealed(): { core: PreregCore; sha256: string; recordedSha256: string } {
  const text = readFileSync(join(root, PREREG_JSON), "utf8");
  const ts = readFileSync(join(root, PREREG_TS), "utf8");
  const m = ts.match(/export const ACV26_PREREG_SHA256 = "([0-9a-f]{64})"/);
  return { core: JSON.parse(text) as PreregCore, sha256: sha256Hex(text), recordedSha256: m ? m[1] : "" };
}
export function implementationDrift(core: PreregCore): string[] {
  const now = implementationHashes();
  const keys = new Set([...Object.keys(now), ...Object.keys(core.implementationSha256)]);
  return [...keys].filter((k) => now[k] !== (core.implementationSha256 as Record<string, string>)[k]).sort();
}
