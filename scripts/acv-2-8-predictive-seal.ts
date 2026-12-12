/** TEST ONLY. ACV-2.8 seal. Writes reports/acv-2-8/<kind>.json with SHA-256 hashes of the result-bearing files and a
 * PT timestamp. Kinds: prereg (dev passed; before held-out), result (held-out sealed -> seal.json), residual (dev missed a
 * gate; stop). It does not read reports/acv-2-7/** or reports/acv-2-7-scp/**.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/acv-2-8-predictive-seal.ts --kind=prereg|result|residual
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(join(import.meta.dirname, ".."));
const kind = process.argv.find((a) => a.startsWith("--kind="))?.slice("--kind=".length) ?? "";
if (kind !== "prereg" && kind !== "result" && kind !== "residual") { console.error("--kind=prereg|result|residual"); process.exit(2); }
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

const SURFACE = [
  "docs/acv/acv-2-8-predictive-prereg.md",
  "src/acv/acv28-predictive-contract.ts",
  "scripts/acv-2-8-predictive-drive.ts",
  "scripts/acv-2-8-predictive-seal.ts",
  "scripts/check-acv-2-8-predictive.ts",
  "hw/scp4d/tb/scp4d_acv28_predictive_tb.v",
  "hw/scp4d/rtl/scp4d_hybrid_ff.v",
  "hw/scp4d/rtl/scp4d_ede_coh.v",
  "hw/scp4d/rtl/scp4d_fsd_n_coh.v",
  "reports/acv-2-8/dev/result.json",
];
const extra = kind === "result" ? ["reports/acv-2-8/prereg.json", "reports/acv-2-8/heldout/result.json"] : [];
const files = [...SURFACE, ...extra];
for (const f of files) if (!existsSync(join(root, f))) { console.error("missing " + f); process.exit(1); }
const hashes: Record<string, string> = {};
for (const f of files) hashes[f] = sha(readFileSync(join(root, f)));

type Run = { verdict: string; met: boolean };
const dev = JSON.parse(readFileSync(join(root, "reports/acv-2-8/dev/result.json"), "utf8")) as Run;
let status: string;
if (kind === "prereg") {
  if (!dev.met) { console.error("prereg seal refused: dev did not pass all five gates"); process.exit(1); }
  status = "PREREG_SEALED_BEFORE_HELDOUT";
} else if (kind === "residual") {
  if (dev.met) { console.error("residual seal refused: dev passed; seal prereg instead"); process.exit(1); }
  status = "SEALED_RESIDUAL_NOT_MET";
} else {
  const held = JSON.parse(readFileSync(join(root, "reports/acv-2-8/heldout/result.json"), "utf8")) as Run;
  status = held.met ? "SEALED_MET" : "SEALED_NOT_MET";
}
const body = { format: "acv-2-8-seal", kind, status, sealedResidualsConsulted: false, files: hashes };
const sealSha256 = sha(JSON.stringify(body));
const sealedAt = new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour12: false }) + " PST";
const name = kind === "result" ? "seal.json" : kind + ".json";
writeFileSync(join(root, "reports/acv-2-8", name), JSON.stringify({ ...body, sealedAt, sealSha256 }, null, 2) + "\n");
console.log(name + " " + status + " sha256 " + sealSha256 + " at " + sealedAt);
