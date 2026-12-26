/**
 * M381 verification suite (ND381_1-ND381_9): Commercial Nonlinear Dynamics Evidence Packager.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M381_HONESTY,
  M381_NEW_FILES,
  M381_PIPELINE_STAGES,
  buildM381CommercialDynamicsEvidencePackagerManifest,
  buildM381CommercialDynamicsEvidencePackagerManifestUncached,
  canonicalSha256,
  validateCommercialClaims,
  verifyM381Manifest,
} from "../src/lib/nonlinear-compute-dynamics/m381-commercial-dynamics-evidence-packager";

const ROOT = process.cwd();
const NEW_FILES = [...M381_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  const m = await buildM381CommercialDynamicsEvidencePackagerManifest();

  // ND381_1: contract and honesty
  assert.equal(m.milestone, "M381");
  assert.equal(m.contract, "aethel.nonlinear-compute-dynamics.m381-commercial-dynamics-evidence-packager/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M381_HONESTY.canOverrideCpuGate, false);
  assert.equal(M381_HONESTY.evidenceOnly, true);
  assert.equal(M381_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M381_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M381_HONESTY.physicalBoardStatus, "needs real board");
  console.log("ND381_1 PASS: contract and honesty boundary intact");

  // ND381_2: pipeline stages
  assert.equal(m.stageCount, 4);
  assert.deepEqual(m.stages.map((s) => s.stage), [...M381_PIPELINE_STAGES]);
  m.stages.forEach((s, i) => {
    assert.equal(s.stageIndex, i);
    assert.equal(s.governingSubstrate, "CPU_LIVE");
  });
  assert.equal(m.allStagesSealed, true);
  assert.equal(m.allEvidenceSealed, true);
  console.log("ND381_2 PASS: pipeline " + m.stages.map((s) => s.stage).join(" -> ") + " packaged, every stage CPU_LIVE governed and sealed");

  // ND381_3: evidence roles
  assert.equal(m.evidenceItemCount, 5);
  assert.equal(m.allAddedEvidenceSimulationOnly, true);
  assert.equal(m.noEvidenceOverridesCpuGate, true);
  const items = m.stages.flatMap((s) => s.evidence);
  for (const e of items) assert.match(e.manifestSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(items.map((e) => e.milestone), ["M373", "M374", "M376", "M377", "M378"]);
  assert.equal(m.stages[3].evidence.length, 0);
  console.log("ND381_3 PASS: 5 evidence items (" + items.map((e) => e.milestone + ":" + e.role).join(", ") + "); added dynamics evidence SIMULATION_ONLY, none overrides the CPU gate");

  // ND381_4: honest findings
  const f = m.honestFindings;
  assert.equal(f.m376ScheduleCount, 20);
  assert.equal(f.m376AllExactnessVerified, true);
  assert.equal(f.m376NonlinearReducesInteriorRmse, f.m376InteriorNonlinearRmse < f.m376InteriorLinearRmse);
  assert.equal(f.m377ReferenceVerdict, "ACCEPTED_WITHIN_BOUNDS");
  assert.equal(f.m377AdversarialProbesRejected, f.m377AdversarialProbeCount);
  assert.equal(f.m378EpochValues.length, 6);
  console.log("ND381_4 PASS: honest findings recorded: M376 interior RMSE linear " + f.m376InteriorLinearRmse + " vs nonlinear " + f.m376InteriorNonlinearRmse + " (nonlinearReducesInteriorRmse: " + f.m376NonlinearReducesInteriorRmse + "); M377 " + f.m377ReferenceVerdict + " " + f.m377AdversarialProbesRejected + "/" + f.m377AdversarialProbeCount + "; M378 epochs " + f.m378EpochValues.join(" -> "));

  // ND381_5: commercial posture
  const p = m.commercialPosture;
  assert.equal(p.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(p.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(p.claimedAchievedSavings, false);
  assert.equal(p.customerAcceptanceStatus, "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN");
  assert.equal(p.pilotAuthorizationStatus, "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL");
  assert.equal(p.paidConversionAuthorized, false);
  assert.equal(p.physicalBoardStatus, "needs real board");
  assert.equal(m.stages[2].customerFacingStatus, "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN");
  assert.equal(validateCommercialClaims(m).accepted, true);
  console.log("ND381_5 PASS: acquisition gate LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, acceptance blocked until customer run, pilot not authorized, physical board needs real board");

  // ND381_6: claim probes
  assert.equal(m.allClaimProbesRejectedFailClosed, true);
  console.log("ND381_6 PASS: " + m.claimProbesRejectedCount + "/" + m.claimProbes.length + " overclaim probes rejected fail-closed");

  // ND381_7: manifest tamper probes
  assert.equal((await verifyM381Manifest(m)).accepted, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const mutations: ((c: Record<string, unknown>) => void)[] = [
    (c) => { c.milestone = "M380"; },
    (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; },
    (c) => { (c.commercialPosture as Record<string, unknown>).acquisitionGateStatus = "UNLOCKED"; },
    (c) => { (((c.stages as Record<string, unknown>[])[1].evidence as Record<string, unknown>[])[0]).manifestSha256 = "0".repeat(64); },
    (c) => { ((c.stages as Record<string, unknown>[])[2]).customerFacingStatus = "ACCEPTED"; },
    (c) => { (c.honestFindings as Record<string, unknown>).m376NonlinearReducesInteriorRmse = true; },
    (c) => { c.evidenceItemCount = 9; },
    (c) => { c.m381CommercialDynamicsEvidencePackagerManifestSha256 = "f".repeat(64); },
  ];
  let rejected = 0;
  for (const g of mutations) {
    const c = clone();
    g(c);
    assert.equal((await verifyM381Manifest(c)).accepted, false);
    rejected++;
  }
  for (const bad of [null, 7, "x", []]) {
    assert.equal((await verifyM381Manifest(bad)).accepted, false);
    rejected++;
  }
  const resealed = clone();
  (resealed.commercialPosture as Record<string, unknown>).customerSavingsStatus = "MEASURED";
  const { m381CommercialDynamicsEvidencePackagerManifestSha256: dropped, ...rb } = resealed;
  assert.equal(typeof dropped, "string");
  resealed.m381CommercialDynamicsEvidencePackagerManifestSha256 = canonicalSha256(rb);
  const rv = await verifyM381Manifest(resealed);
  assert.equal(rv.accepted, false);
  assert.ok(rv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  assert.ok(rv.rejectionCodes.includes("REJECTED_SAVINGS_STATUS_CLAIM"));
  rejected++;
  console.log("ND381_7 PASS: " + rejected + "/" + rejected + " adversarial manifest probes rejected fail-closed (including a resealed savings claim)");

  // ND381_8: hygiene and scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND381_8: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND381_8: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND381_8: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "ND381_8: " + f + " blob unchanged");
  }
  console.log("ND381_8 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 2 new M381 files"));

  // ND381_9: determinism
  const m2 = await buildM381CommercialDynamicsEvidencePackagerManifestUncached();
  assert.equal(m2.m381CommercialDynamicsEvidencePackagerManifestSha256, m.m381CommercialDynamicsEvidencePackagerManifestSha256);
  const { m381CommercialDynamicsEvidencePackagerManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m381CommercialDynamicsEvidencePackagerManifestSha256);
  console.log("ND381_9 PASS: double-run deterministic");
  console.log("m381CommercialDynamicsEvidencePackagerManifestSha256: " + m.m381CommercialDynamicsEvidencePackagerManifestSha256);
  console.log("RESULT: ND381_1-ND381_9 9/9 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
