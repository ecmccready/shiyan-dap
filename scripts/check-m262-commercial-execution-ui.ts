import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ALLOWED_WORKLOAD_CLASS_IDS,
  CommercialClassValidationError,
  CUSTOMER_PIPELINE_STAGES,
  M253_TO_M262_STACK_PLANES,
  M262_CORE_METRIC,
  M262_HONESTY_FOOTER,
  M262_PLANE,
  M262_VERTICAL_OWNERSHIP,
  buildCommercialExecutionSnapshot,
} from "../src/lib/production-execution/commercial-execution-api";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
} from "../src/lib/production-execution/recursive-cost-harness";
import { GET } from "../src/app/api/v1/orchestrator/production-execution-commercial/route";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const EXPECTED_PIPELINE = [
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid conversion",
  "Workspace A",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const NEW_FILES = [
  "src/lib/production-execution/commercial-execution-api.ts",
  "src/app/api/v1/orchestrator/production-execution-commercial/route.ts",
  "src/components/ProductionExecutionStackPanel.tsx",
  "scripts/check-m262-commercial-execution-ui.ts",
];

async function run(): Promise<void> {
  // F1: Full 4-class snapshot integrity
  const fullSnap1 = buildCommercialExecutionSnapshot();
  assert.equal(fullSnap1.classCount, 4, "F1: classCount must be 4");
  assert.equal(fullSnap1.classes.length, 4, "F1: classes.length must be 4");
  assert.equal(fullSnap1.allExactnessVerified, true, "F1: allExactnessVerified must be true");
  assert.equal(fullSnap1.allMonotoneGatePassed, true, "F1: allMonotoneGatePassed must be true");
  for (const row of fullSnap1.classes) {
    assert.equal(row.exactnessVerified, true, `F1: ${row.classId} exactnessVerified`);
    assert.equal(row.monotoneGatePassed, true, `F1: ${row.classId} monotoneGatePassed`);
    assert.ok(row.finalJ < row.initialJ, `F1: ${row.classId} finalJ < initialJ`);
  }
  assert.match(
    fullSnap1.commercialManifestSha256,
    /^[0-9a-f]{64}$/,
    "F1: valid 64-hex commercialManifestSha256",
  );
  console.log("F1 PASS:", fullSnap1.commercialManifestSha256);

  // F2: Commercial pipeline order, vertical, core metric, 6-plane M253-M262 index
  assert.deepEqual([...fullSnap1.customerPipeline], EXPECTED_PIPELINE, "F2: pipeline order");
  assert.deepEqual([...CUSTOMER_PIPELINE_STAGES], EXPECTED_PIPELINE, "F2: exported pipeline order");
  assert.equal(fullSnap1.verticalOwnership, "Compute/Silicon", "F2: verticalOwnership");
  assert.equal(M262_VERTICAL_OWNERSHIP, "Compute/Silicon", "F2: exported verticalOwnership");
  assert.equal(
    fullSnap1.coreMetric,
    "Verified useful outcomes / Total compute cost",
    "F2: coreMetric",
  );
  assert.equal(M262_CORE_METRIC, "Verified useful outcomes / Total compute cost");
  assert.equal(fullSnap1.stackPlanes.length, 6, "F2: 6-plane stack index");
  assert.equal(M253_TO_M262_STACK_PLANES.length, 6, "F2: exported 6-plane stack index");
  const allMilestones = fullSnap1.stackPlanes.flatMap((p) => [...p.milestones]);
  for (const m of ["M253", "M254", "M255", "M256", "M257", "M258", "M259", "M260", "M261", "M262"]) {
    assert.ok(allMilestones.includes(m), `F2: stackPlanes includes ${m}`);
  }
  console.log("F2 PASS: 7-stage pipeline, Compute/Silicon, core metric, 6-plane M253-M262 index");

  // F3: Single-class filter for hyphenated and underscore forms + fail-closed invalid id
  const hyphenSnap = buildCommercialExecutionSnapshot({ classId: "matrix-mult" });
  const underSnap = buildCommercialExecutionSnapshot({ classId: "matrix_mult" });
  assert.equal(hyphenSnap.classCount, 1, "F3: hyphenated classCount=1");
  assert.equal(underSnap.classCount, 1, "F3: underscore classCount=1");
  assert.equal(hyphenSnap.classes[0].classId, "matrix-mult", "F3: hyphenated classId");
  assert.equal(underSnap.classes[0].classId, "matrix-mult", "F3: underscore normalized");
  assert.equal(
    hyphenSnap.commercialManifestSha256,
    underSnap.commercialManifestSha256,
    "F3: identical manifest for hyphenated and underscore alias",
  );
  assert.throws(
    () => buildCommercialExecutionSnapshot({ classId: "bogus" }),
    CommercialClassValidationError,
    "F3: unknown classId rejected fail-closed",
  );
  console.log("F3 PASS: hyphenated & underscore aliases + fail-closed rejection");

  // F4: Real live CPU execution, excluded from digest, deterministic across two runs
  const fullSnap2 = buildCommercialExecutionSnapshot();
  assert.ok(fullSnap1.liveCpuSummaryMs.totalMs > 0, "F4: run 1 totalMs > 0");
  assert.ok(fullSnap2.liveCpuSummaryMs.totalMs > 0, "F4: run 2 totalMs > 0");
  assert.equal(fullSnap1.liveCpuSummaryMs.includedInDigest, false, "F4: timing excluded from digest");
  assert.equal(
    fullSnap1.commercialManifestSha256,
    fullSnap2.commercialManifestSha256,
    "F4: deterministic commercialManifestSha256 across runs",
  );
  console.log(
    "F4 PASS: liveCpuSummaryMs.totalMs =",
    fullSnap1.liveCpuSummaryMs.totalMs,
    "deterministic digest =",
    fullSnap1.commercialManifestSha256.slice(0, 16),
  );

  // F5: Route handler direct test
  const resAll = await GET(
    new Request("http://localhost/api/v1/orchestrator/production-execution-commercial"),
  );
  assert.equal(resAll.status, 200, "F5: GET 200");
  assert.ok(
    (resAll.headers.get("cache-control") ?? "").includes("no-store"),
    "F5: Cache-Control includes no-store",
  );
  const bodyAll = (await resAll.json()) as {
    commercialManifestSha256: string;
    classCount: number;
  };
  assert.equal(bodyAll.classCount, 4, "F5: GET returns 4 classes");
  assert.equal(
    bodyAll.commercialManifestSha256,
    fullSnap1.commercialManifestSha256,
    "F5: GET manifest matches snapshot",
  );

  const resOne = await GET(
    new Request(
      "http://localhost/api/v1/orchestrator/production-execution-commercial?classId=matrix-mult",
    ),
  );
  assert.equal(resOne.status, 200, "F5: GET ?classId=matrix-mult 200");
  const bodyOne = (await resOne.json()) as { classCount: number; filterClassId: string };
  assert.equal(bodyOne.classCount, 1, "F5: filtered returns 1 class");
  assert.equal(bodyOne.filterClassId, "matrix-mult", "F5: filterClassId=matrix-mult");

  const resBad = await GET(
    new Request(
      "http://localhost/api/v1/orchestrator/production-execution-commercial?classId=bogus",
    ),
  );
  assert.equal(resBad.status, 400, "F5: GET ?classId=bogus 400");
  assert.ok(
    (resBad.headers.get("cache-control") ?? "").includes("no-store"),
    "F5: 400 Cache-Control includes no-store",
  );
  const bodyBad = (await resBad.json()) as { error: string; allowedClassIds: string[] };
  assert.equal(bodyBad.error, "INVALID_WORKLOAD_CLASS_ID", "F5: 400 error code");
  assert.deepEqual(bodyBad.allowedClassIds, [...ALLOWED_WORKLOAD_CLASS_IDS]);
  console.log("F5 PASS: route GET 200, filtered 200, invalid 400");

  // F6: Route file static export check (Next.js 16 rule: ONLY runtime, dynamic, GET)
  const routeSrc = readFileSync(
    path.join(ROOT, "src/app/api/v1/orchestrator/production-execution-commercial/route.ts"),
    "utf8",
  );
  const exportMatches = [
    ...routeSrc.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function|type|interface|class)\s+([A-Za-z0-9_]+)/g),
  ].map((m) => m[1]);
  assert.deepEqual(
    exportMatches.sort(),
    ["GET", "dynamic", "runtime"],
    `F6: route must export ONLY runtime, dynamic, GET; found: ${exportMatches.join(", ")}`,
  );
  console.log("F6 PASS: route exports strictly [GET, dynamic, runtime]");

  // F7: UI component & /workbench mount check
  const panelSrc = readFileSync(
    path.join(ROOT, "src/components/ProductionExecutionStackPanel.tsx"),
    "utf8",
  );
  assert.ok(panelSrc.includes("CPU_LIVE"), "F7: panel includes CPU_LIVE badge");
  assert.ok(panelSrc.includes("GPU/TPU NOT_AVAILABLE"), "F7: panel includes GPU/TPU NOT_AVAILABLE");
  assert.ok(panelSrc.includes("SIMULATION_ONLY"), "F7: panel includes SIMULATION_ONLY");
  assert.ok(panelSrc.includes("4D-SCP STUB_ONLY"), "F7: panel includes 4D-SCP STUB_ONLY");
  assert.ok(
    panelSrc.includes("Physical chip NOT_ESTABLISHED"),
    "F7: panel includes Physical chip NOT_ESTABLISHED",
  );
  assert.ok(
    panelSrc.includes("Acquisition gate LOCKED (0 of 5)"),
    "F7: panel includes Acquisition gate LOCKED (0 of 5)",
  );
  assert.ok(panelSrc.includes("snapshot.honestyFooter"), "F7: panel renders verbatim honestyFooter");
  assert.ok(
    panelSrc.includes("/api/v1/orchestrator/production-execution-commercial"),
    "F7: panel links to commercial API",
  );

  const wbSrc = readFileSync(path.join(ROOT, "src/app/workbench/page.tsx"), "utf8");
  assert.ok(
    wbSrc.includes('import ProductionExecutionStackPanel from "@/components/ProductionExecutionStackPanel"'),
    "F7: workbench imports ProductionExecutionStackPanel",
  );
  assert.ok(
    wbSrc.includes("<ProductionExecutionStackPanel />"),
    "F7: workbench mounts <ProductionExecutionStackPanel />",
  );
  console.log("F7 PASS: ProductionExecutionStackPanel & /workbench additive mount verified");

  // F8: Honesty boundaries
  assert.equal(fullSnap1.plane, M262_PLANE);
  assert.equal(fullSnap1.substrate, "CPU_LIVE");
  assert.equal(fullSnap1.virtualSiliconEvidence.mode, "SIMULATION_ONLY");
  assert.equal(fullSnap1.virtualSiliconEvidence.evidenceOnly, true);
  assert.equal(fullSnap1.virtualSiliconEvidence.canOverrideCpuGate, false);
  assert.equal(fullSnap1.commercialPosture.claimedAchievedSavings, false);
  assert.equal(fullSnap1.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(fullSnap1.commercialPosture.acquisitionGate, "LOCKED (0 of 5)");
  assert.equal(fullSnap1.commercialPosture.gpuAvailability, "NOT_AVAILABLE");
  assert.equal(fullSnap1.commercialPosture.fourDScpStatus, "STUB_ONLY");
  assert.equal(fullSnap1.commercialPosture.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(fullSnap1.commercialPosture.physicalBoardStatus, "needs real board");
  assert.equal(fullSnap1.canonicalAnchors.archiveRootDigest, CANONICAL_ARCHIVE_ROOT_DIGEST);
  assert.equal(
    fullSnap1.canonicalAnchors.portableModelRefDigest,
    CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  );
  assert.equal(fullSnap1.honestyFooter, EXPECTED_HONESTY_FOOTER);
  assert.equal(M262_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER);
  console.log("F8 PASS: all honesty boundaries & canonical anchors verified");

  // F9: Static banned-term & TypeScript `any` check across all 4 new files and workbench diff
  const bannedPatterns: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];

  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) {
      assert.equal(
        pat.re.test(content),
        false,
        `F9: pattern ${pat.label} matched in ${rel}`,
      );
    }
  }

  const wbDiff = execSync("git diff -- src/app/workbench/page.tsx", {
    cwd: ROOT,
    encoding: "utf8",
  });
  const addedWbLines = wbDiff
    .split("\n")
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .join("\n");
  for (const pat of bannedPatterns) {
    assert.equal(
      pat.re.test(addedWbLines),
      false,
      `F9: pattern ${pat.label} matched in src/app/workbench/page.tsx diff`,
    );
  }
  console.log("F9 PASS: 0 banned terms and 0 TypeScript any usages");

  // F10: Zero frozen-path modification check
  const statusOut = execSync("git status --porcelain", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => l.slice(3).trim());

  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(
        p === frozen || p.startsWith(frozen),
        false,
        `F10: frozen path modified: ${p}`,
      );
    }
  }
  console.log("F10 PASS: zero frozen paths modified");
  console.log("M262 CHECK SUITE: F1-F10 10/10 PASS");
}

run().catch((err) => {
  console.error("M262 CHECK SUITE FAILED:", err);
  process.exit(1);
});
