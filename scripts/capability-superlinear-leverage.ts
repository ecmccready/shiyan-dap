/**
 * Replay the sealed superlinear-leverage experiment.
 * --write-prereg writes the preregistration and exits before any fresh seed is evaluated.
 *
 * Run: npm run capability:superlinear-leverage
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  FIXTURE_PATH,
  PREREG_PATH,
  buildSuperlinearFixture,
  sealedPreregistration,
} from "../src/lib/capability/engine/superlinear-leverage";

const root = resolve(join(import.meta.dirname, ".."));

if (process.argv.includes("--write-prereg")) {
  const sealed = sealedPreregistration();
  const out = join(root, PREREG_PATH);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, sealed.text);
  console.log(`preregistration ${sealed.hash}`);
  console.log(`file_sha256 ${createHash("sha256").update(sealed.text).digest("hex")}`);
  console.log(`wrote ${PREREG_PATH}`);
  console.log("experiment not run");
  process.exit(0);
}

const started = process.hrtime.bigint();
const built = buildSuperlinearFixture(root);
const elapsedNs = process.hrtime.bigint() - started;
const out = join(root, FIXTURE_PATH);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, built.text);
const report = JSON.parse(built.text) as {
  status: string;
  fixture_sha256: string;
  preregistrationHash: string;
  experiment: { verdict: string; reason: string; resource_ratio: number; verified_outcome_ratio: number | null; efficiency_gain: number | null };
};
console.log(report.status);
console.log(`verdict ${report.experiment.verdict}`);
console.log(report.experiment.reason);
console.log(`preregistration ${report.preregistrationHash}`);
console.log(`body_sha256 ${report.fixture_sha256}`);
console.log(`file_sha256 ${built.fileSha256}`);
console.error(`host_elapsed_ns ${elapsedNs.toString()} (not stored)`);
console.log(`wrote ${FIXTURE_PATH}`);
