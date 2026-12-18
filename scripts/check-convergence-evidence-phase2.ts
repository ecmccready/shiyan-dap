/**
 * Offline acceptance check for aethel.convergence-evidence/1 (Software-Native Autonomous Convergence Phase 2).
 *
 * Verifies frozen bundle schema & bundleSha256, 100% BarrierNode verification across all 5 live CPU
 * integer families, 100% tampered-probe rejection (15/15), deterministic hash invariants, bad-input
 * frozen rejection (never throws), path-gating in ConvergenceEvidenceCard.tsx, zero banned terms,
 * zero TypeScript any, zero edits to sealed paths, zero DB migrations, and zero new API routes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-convergence-evidence-phase2.ts
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { FAMILIES, FAMILY_IDS } from "../src/lib/aethel-v1/workloads";
import {
  CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT,
  CONVERGENCE_EVIDENCE_CONTRACT_VERSION,
  CONVERGENCE_EVIDENCE_LABELS,
  CONVERGENCE_EVIDENCE_SUBSTRATE,
  composeConvergenceEvidence,
  recomputeConvergenceEvidenceSha256,
} from "../src/lib/autonomous-convergence";

const root = resolve(__dirname, "..");
const BASE = process.env.CONVERGENCE_PHASE2_BASE ?? "2b180d26";
const git = (...a: string[]) =>
  execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const readText = (rel: string) => readFileSync(join(root, rel), "utf8");

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") {
  results.push({ id, name, pass, detail });
}

function findUnfrozen(v: unknown, path = "$"): string[] {
  if (v === null || typeof v !== "object") return [];
  const out: string[] = [];
  if (!Object.isFrozen(v)) out.push(path);
  for (const [k, item] of Object.entries(v as Record<string, unknown>)) {
    out.push(...findUnfrozen(item, path + "." + k));
  }
  return out;
}

const EVIDENCE_MOD = "src/lib/autonomous-convergence/evidence.ts";
const BARREL_MOD = "src/lib/autonomous-convergence/index.ts";
const CARD_FILE = "src/components/proof/ConvergenceEvidenceCard.tsx";
const SELF_FILE = "scripts/check-convergence-evidence-phase2.ts";
const LAYOUT_FILE = "src/app/layout.tsx";
const NEW_FILES = [EVIDENCE_MOD, CARD_FILE, SELF_FILE];
const EDITED_FILES = [
  BARREL_MOD,
  LAYOUT_FILE,
  "scripts/uiux-pr2-scope-allowlist.json",
  "scripts/scp4d-stub-paths.ts",
];

// 1. Live CPU evidence bundle schema, verification, tampered probes, and freezing
const live1 = composeConvergenceEvidence();
const live2 = composeConvergenceEvidence();

check(
  "E1",
  "default live call returns ok=true with contract aethel.convergence-evidence/1",
  live1.ok &&
    live1.bundle.contract === CONVERGENCE_EVIDENCE_CONTRACT_VERSION &&
    live1.bundle.substrate === CONVERGENCE_EVIDENCE_SUBSTRATE,
  live1.ok ? live1.bundle.contract + " / " + live1.bundle.substrate : live1.code,
);

if (live1.ok && live2.ok) {
  const b = live1.bundle;
  const recomputed = recomputeConvergenceEvidenceSha256(b);
  check(
    "E2",
    "bundleSha256 matches recomputeConvergenceEvidenceSha256",
    /^[0-9a-f]{64}$/.test(b.bundleSha256) && b.bundleSha256 === recomputed,
    b.bundleSha256.slice(0, 16) + "...",
  );

  const unfrozen = findUnfrozen(live1);
  check("E3", "live outcome and bundle are deeply frozen", unfrozen.length === 0, unfrozen.join(", ") || "frozen");

  let threwOnMutate = false;
  try {
    (b as { verifiedCount: number }).verifiedCount = 0;
  } catch (err) {
    threwOnMutate = err instanceof TypeError;
  }
  check("E4", "strict-mode mutation of bundle throws TypeError", threwOnMutate);

  check(
    "E5",
    "all 5 live CPU integer families present and 100% verified",
    b.familySummaries.length === FAMILY_IDS.length &&
      FAMILY_IDS.every((f) =>
        b.familySummaries.some((r) => r.family === f && r.verifiedCount === r.totalRuns && r.totalRuns > 0),
      ) &&
      b.verifiedCount === b.totalRuns &&
      b.verifiedRatePct === 100,
    b.verifiedCount + "/" + b.totalRuns + " (" + b.verifiedRatePct + "%)",
  );

  check(
    "E6",
    "tampered-probe suite rejects 100% of probes (15/15)",
    b.tamperedProbesTotal === 15 && b.tamperedProbesRejected === 15,
    b.tamperedProbesRejected + "/" + b.tamperedProbesTotal,
  );

  check(
    "E7",
    "same-tenant cross-family transfer priors fire (>= 2 decisions)",
    b.transferPriorDecisions >= 2,
    String(b.transferPriorDecisions),
  );

  check(
    "E8",
    "live measured timings are positive finite numbers",
    Number.isFinite(b.baselineTotalCpuMs) &&
      b.baselineTotalCpuMs > 0 &&
      Number.isFinite(b.convergenceTotalCpuMs) &&
      b.convergenceTotalCpuMs > 0 &&
      Number.isFinite(b.baselineVerifiedPerCpuMs) &&
      b.baselineVerifiedPerCpuMs > 0 &&
      Number.isFinite(b.convergenceVerifiedPerCpuMs) &&
      b.convergenceVerifiedPerCpuMs > 0,
    "conv=" + b.convergenceTotalCpuMs + "ms base=" + b.baselineTotalCpuMs + "ms",
  );

  check(
    "E9",
    "canonical trace and memory hashes are valid 64-hex SHA-256 digests",
    /^[0-9a-f]{64}$/.test(b.baselineTraceHash) &&
      /^[0-9a-f]{64}$/.test(b.convergenceTraceHash) &&
      /^[0-9a-f]{64}$/.test(b.memorySnapshotHash) &&
      /^[0-9a-f]{64}$/.test(live2.bundle.convergenceTraceHash),
    b.convergenceTraceHash.slice(0, 16) + "...",
  );

  check(
    "E10",
    "bundle carries all mandatory honesty labels and boundary statement",
    CONVERGENCE_EVIDENCE_LABELS.every((l) => b.labels.includes(l)) &&
      b.boundaryStatement === CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT,
    b.labels.length + " labels",
  );
}

// 2. Deterministic replay with deterministicCpuMsByArm
{
  const detMs: Record<string, number> = {};
  for (const fam of FAMILY_IDS) {
    for (const arm of FAMILIES[fam].arms) {
      detMs[arm.id] = arm.role === "baseline" ? 3.5 : 1.4;
    }
  }
  const d1 = composeConvergenceEvidence({ deterministicCpuMsByArm: detMs });
  const d2 = composeConvergenceEvidence({ deterministicCpuMsByArm: detMs });
  check(
    "D1",
    "deterministic replay produces byte-identical bundleSha256, trace hashes, and memorySnapshotHash",
    d1.ok &&
      d2.ok &&
      d1.bundle.bundleSha256 === d2.bundle.bundleSha256 &&
      d1.bundle.baselineTraceHash === d2.bundle.baselineTraceHash &&
      d1.bundle.convergenceTraceHash === d2.bundle.convergenceTraceHash &&
      d1.bundle.memorySnapshotHash === d2.bundle.memorySnapshotHash &&
      JSON.stringify(d1) === JSON.stringify(d2),
    d1.ok ? d1.bundle.bundleSha256.slice(0, 16) + "..." : "failed",
  );
}

// 3. Bad-input rejection (never throws, deeply frozen, preserves labels)
{
  const badInputs: unknown[] = [
    null,
    42,
    "bad",
    true,
    [],
    { unknownField: 1 },
    { tenantId: "" },
    { tenantId: "   " },
    { substrate: "gpu" },
    { runsPerFamily: 0 },
    { runsPerFamily: 17 },
    { runsPerFamily: 2.5 },
    { baseSeed: Number.NaN },
    { probeSeed: 1.2 },
    { policy: "nope" },
    { policy: { unknownPolicyKey: true } },
    { policy: { minObservationsPerArm: 0 } },
    { deterministicCpuMsByArm: { "mm-ijk": -1 } },
    { deterministicCpuMsByArm: { "mm-ijk": Number.POSITIVE_INFINITY } },
  ];
  let rejected = 0;
  let thrown = 0;
  let allFrozen = true;
  let allLabeled = true;
  for (const input of badInputs) {
    try {
      const out = composeConvergenceEvidence(input);
      if (!out.ok && out.code === "INVALID_INPUT") {
        rejected += 1;
        if (findUnfrozen(out).length > 0) allFrozen = false;
        if (!CONVERGENCE_EVIDENCE_LABELS.every((l) => out.labels.includes(l))) allLabeled = false;
      }
    } catch {
      thrown += 1;
    }
  }
  check(
    "F1",
    "malformed inputs return deeply frozen rejection with all labels and never throw",
    rejected === badInputs.length && thrown === 0 && allFrozen && allLabeled,
    rejected + "/" + badInputs.length + " rejected, " + thrown + " thrown",
  );
}

// 4. Card path-gating, layout mount, and browser-safety
{
  const cardSrc = readText(CARD_FILE);
  const layoutSrc = readText(LAYOUT_FILE);
  const evidenceSrc = readText(EVIDENCE_MOD);
  check(
    "C1",
    "ConvergenceEvidenceCard is a client component path-gated strictly to /workbench/proof and /workbench/acceptance",
    cardSrc.startsWith('"use client";') &&
      cardSrc.includes("usePathname") &&
      cardSrc.includes('"/workbench/proof"') &&
      cardSrc.includes('"/workbench/acceptance"') &&
      cardSrc.includes("if (!isTargetPath) return null;") &&
      cardSrc.includes("Re-run Live CPU Check"),
    "path-gated + rerun button",
  );

  check(
    "C2",
    "RootLayout mounts ConvergenceEvidenceCard in src/app/layout.tsx",
    layoutSrc.includes('import { ConvergenceEvidenceCard } from "@/components/proof/ConvergenceEvidenceCard";') &&
      layoutSrc.includes("<ConvergenceEvidenceCard />"),
    "mounted in src/app/layout.tsx",
  );

  check(
    "C3",
    "evidence.ts and ConvergenceEvidenceCard.tsx have zero node:* or DB/network imports",
    !/from\s+["'](?:node:|fs|path|crypto|pg|http|https)|require\(["'](?:node:|fs|path|crypto|pg)|\bfetch\(/.test(evidenceSrc + "\n" + cardSrc),
    "browser-safe",
  );
}

// 5. Scope, sealed paths, zero migrations, zero new API routes, banned terms, no TS any
{
  const changed = git("diff", "--name-only", BASE)
    .split("\n")
    .filter(Boolean)
    .concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean));

  const outside = changed.filter((p) => !NEW_FILES.includes(p) && !EDITED_FILES.includes(p));
  check("P1", "only declared Phase 2 files differ from base " + BASE, outside.length === 0, outside.join(", ") || changed.length + " files");

  const sealed = [
    "db/migrations/",
    "src/app/api/",
    "src/lib/level4/",
    "hw/scp4d/",
    "src/scp/",
    "src/lib/aethel-v1/",
    "src/lib/aethel-exec/",
    "src/core/",
    "reports/",
    "src/acv/",
    "fixtures/",
    "README.md",
    "package.json",
    "package-lock.json",
    "next.config.ts",
    "tsconfig.tsbuildinfo",
    "src/lib/customer-execution/",
    "src/lib/customer-execution-byob/",
    "src/app/workbench/",
  ];
  const sealedHit = changed.filter((p) => sealed.some((s) => p === s || p.startsWith(s)));
  check("P2", "zero edits to sealed paths, Proof/Acceptance pages, migrations, or API routes", sealedHit.length === 0, sealedHit.join(", ") || "0");

  const removed = git("diff", "-U0", BASE)
    .split("\n")
    .filter((l) => l.startsWith("-") && !l.startsWith("---"));
  check("P3", "0 removed lines in diff from base " + BASE + " (strictly additive)", removed.length === 0, String(removed.length));

  const scanFiles = [...NEW_FILES, BARREL_MOD, LAYOUT_FILE];
  const wordHits: string[] = [];
  for (const f of scanFiles) {
    const src = readText(f);
    if (new RegExp("lay" + "er", "i").test(src)) wordHits.push(f + ": banned term 1");
    if (new RegExp("diag" + "nos", "i").test(src)) wordHits.push(f + ": banned term 2");
    if (new RegExp(":\\s*" + "an" + "y\\b|<" + "an" + "y>\\b").test(src)) wordHits.push(f + ": TS untyped");
  }
  check("W1", "zero banned terms and zero TypeScript untyped annotations", wordHits.length === 0, wordHits.join(", ") || scanFiles.length + " files");
}

const failed = results.filter((r) => !r.pass);
for (const r of results) {
  console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
}
console.log(
  "\ncheck-convergence-evidence-phase2: " +
    (results.length - failed.length) +
    "/" +
    results.length +
    " PASS" +
    (failed.length ? " — FAILED" : ""),
);
process.exit(failed.length ? 1 : 0);
