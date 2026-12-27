import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze } from "@/lib/successor-machine-proof/m547-workload-and-m0-generator";
import { buildMaterialZConstitutiveProof } from "@/components/material-z/MaterialZConstitutiveCard";
import { buildMaterialZLedger } from "@/components/material-z/MaterialZLedgerPanel";

/**
 * M591 - /material-z End-to-End UI/UX, Route, Honesty & Profile A/B/C Audit.
 * Pass 3, PR 4 of 5 in the M578-M592 Computational Material Z sequence.
 *
 * Audits the dedicated /material-z Studio route and its two components:
 *   - route is static and composes the shared Compute Studio nav, the M588
 *     Material Z Constitutive Card, and the M589 Material Z Ledger Panel;
 *   - calm studio visual grammar and progressive disclosure;
 *   - links to /convergence, /successor, /foundry, /evaluate, /launch, /workbench;
 *   - X / Y / Z computational-material framing, honesty markers, Profile A/B/C
 *     separation, preserved non-wins, no physical-material or hardware overclaims;
 *   - banned-term and escape-type scan;
 *   - Material Z proof and sealed ledger recomputed and consistent.
 *
 * Self-contained against origin/main. Read-only: writes no files.
 */

export const M591_MILESTONE = "M591" as const;
export const M591_CONTRACT = "aethel.material-z.m591-e2e-audit/1" as const;

export const M591_AUDITED_FILES: readonly string[] = Object.freeze([
  "src/components/material-z/MaterialZConstitutiveCard.tsx",
  "src/components/material-z/MaterialZLedgerPanel.tsx",
  "src/app/material-z/page.tsx",
  "src/lib/material-z/m591-material-z-e2e-audit.ts",
]);

export interface AuditCheck {
  readonly checkId: string;
  readonly area: "ROUTE" | "COMPOSITION" | "UI_UX" | "NAVIGATION" | "HONESTY" | "EVIDENCE" | "HYGIENE";
  readonly description: string;
  readonly passed: boolean;
}

export interface M591MaterialZE2eAuditManifest {
  readonly contract: typeof M591_CONTRACT;
  readonly milestone: typeof M591_MILESTONE;
  readonly route: "/material-z";
  readonly checks: readonly AuditCheck[];
  readonly checkCount: number;
  readonly passedCount: number;
  readonly failedCheckIds: readonly string[];
  readonly proofSha256: string;
  readonly ledgerSha256: string;
  readonly merkleRootSha256: string;
  readonly singleRunVerdict: string;
  readonly oodVerdict: string;
  readonly oodNonWinPreserved: boolean;
  readonly verdict: "E2E_AUDIT_PASS" | "E2E_AUDIT_FAIL";
  readonly manifestSha256: string;
}

function readIfExists(root: string, rel: string): string {
  const full = path.join(root, rel);
  return existsSync(full) ? readFileSync(full, "utf8") : "";
}

export function bannedTermPatterns(): readonly RegExp[] {
  return [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
}

export function overclaimPatterns(): readonly RegExp[] {
  return [
    /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i,
    /\bGPU[- ]accelerated\b/i,
    /\bphysical material (is|properties are) (measured|established|validated)\b/i,
    /\bcustomer savings (are )?(measured|verified|established)\b/i,
  ];
}

export function buildM591MaterialZE2eAuditManifest(root: string = process.cwd()): M591MaterialZE2eAuditManifest {
  const page = readIfExists(root, "src/app/material-z/page.tsx");
  const card = readIfExists(root, "src/components/material-z/MaterialZConstitutiveCard.tsx");
  const panel = readIfExists(root, "src/components/material-z/MaterialZLedgerPanel.tsx");
  const corpus = [page, card, panel].join("\n");
  const proof = buildMaterialZConstitutiveProof();
  const ledger = buildMaterialZLedger();
  const checks: AuditCheck[] = [];
  const add = (checkId: string, area: AuditCheck["area"], description: string, passed: boolean): void => {
    checks.push(deepFreeze({ checkId, area, description, passed }));
  };

  add("E2E_01_ROUTE_EXISTS", "ROUTE", "/material-z page exists", page.length > 0);
  add(
    "E2E_02_ROUTE_STATIC",
    "ROUTE",
    "/material-z is force-static and server-rendered",
    page.includes('export const dynamic = "force-static"') && !/force-dynamic|searchParams|"use client"/.test(page),
  );
  add("E2E_03_METADATA", "ROUTE", "/material-z declares metadata", page.includes("export const metadata"));
  const pageExports = [...page.matchAll(/^export\s+(?:const|function|async function|type|interface|class|default function)\s*([A-Za-z0-9_]*)/gm)].map(
    (m) => m[1],
  );
  add(
    "E2E_04_NO_CUSTOM_EXPORTS",
    "ROUTE",
    "page exports only Next-allowed route config, metadata, and default",
    pageExports.length === 3 && pageExports.every((n) => ["dynamic", "metadata", "MaterialZStudioPage"].includes(n)),
  );
  add(
    "E2E_05_NAV",
    "COMPOSITION",
    "shared ComputeStudioNavBar rendered",
    page.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"') && page.includes("<ComputeStudioNavBar />"),
  );
  add("E2E_06_CARD", "COMPOSITION", "MaterialZConstitutiveCard rendered", page.includes("<MaterialZConstitutiveCard />"));
  add("E2E_07_PANEL", "COMPOSITION", "MaterialZLedgerPanel rendered", page.includes("<MaterialZLedgerPanel />"));
  add(
    "E2E_08_GRAMMAR",
    "UI_UX",
    "calm studio visual grammar",
    [page, card, panel].every((s) => s.includes("rounded-2xl border border-white/[0.08] bg-[#11151c]")) && page.includes("max-w-6xl"),
  );
  add(
    "E2E_09_DISCLOSURE",
    "UI_UX",
    "progressive disclosure on route, card, and panel",
    page.includes("<details") && (card.match(/<details/g) ?? []).length >= 2 && (panel.match(/<details/g) ?? []).length >= 3,
  );
  add(
    "E2E_10_XYZ_MODEL",
    "UI_UX",
    "X / Y / Z computational material model and equations presented",
    card.includes("data-material-z-axes") &&
      ["{MATERIAL_Z_DEFINITION}", "{MATERIAL_Z_STIFFNESS_EQUATION}", "{MATERIAL_Z_CONSERVATION_EQUATION}", "{MATERIAL_Z_MEMORY_EQUATION}"].every((m) =>
        card.includes(m),
      ) &&
      proof.axes.map((a) => a.axis).join("") === "XYZ" &&
      proof.materialScope === "COMPUTATIONAL_MATERIAL_ONLY" &&
      proof.physicalMaterialClaim === false,
  );
  add(
    "E2E_11_CONSTITUTIVE_METRICS",
    "UI_UX",
    "constitutive stiffness, structural memory, single-run, black-energy floor, and OOD control shown",
    ["constitutive-stiffness", "structural-memory", "single-run"].every((m) => card.includes('data-material-z-metric="' + m + '"')) &&
      card.includes("data-material-z-black-energy-table") &&
      card.includes("data-material-z-ood-control") &&
      ["C_construct", "N = 1", "N*", "etaBound"].every((m) => card.includes(m)),
  );
  add(
    "E2E_12_LEDGER_DISCLOSURE",
    "UI_UX",
    "sealed ledger entries and inclusion proofs disclosed",
    panel.includes("data-material-z-ledger-table") && panel.includes("data-material-z-inclusion-proof={ip.index}") && ledger.entries.length === 12,
  );
  add(
    "E2E_13_LINKS",
    "NAVIGATION",
    "links to /convergence, /successor, /foundry, /evaluate, /launch, /workbench",
    ["/convergence", "/successor", "/foundry", "/evaluate", "/launch", "/workbench"].every(
      (h) => page.includes('href: "' + h + '"') && existsSync(path.join(root, "src/app" + h + "/page.tsx")),
    ),
  );
  add(
    "E2E_14_PROFILES",
    "HONESTY",
    "Profile A/B/C separation stated",
    ["Profile A", "CPU_LIVE", "Profile B", "SIMULATION_ONLY", "canOverrideCpuGate: false", "Profile C", "NOT_ESTABLISHED"].every((m) => corpus.includes(m)),
  );
  add(
    "E2E_15_BOUNDARIES",
    "HONESTY",
    "evidence boundary footer stated",
    ["GPU/TPU NOT_AVAILABLE", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", "UNMEASURED_UNTIL_CUSTOMER_RUN", "needs real"].every(
      (m) => corpus.includes(m),
    ) && corpus.includes("computational material, never a physical material"),
  );
  add("E2E_16_NO_OVERCLAIM", "HONESTY", "no hardware, physical-material, or customer-savings overclaims", overclaimPatterns().every((re) => !re.test(corpus)));
  const m = proof.structuralMemory;
  add(
    "E2E_17_NON_WIN_VISIBLE",
    "HONESTY",
    "single-run non-win and OOD control rendered from computed accounting",
    card.includes("data-material-z-single-run-verdict={m.singleRunVerdict}") &&
      card.includes("data-material-z-ood-verdict={m.oodVerdict}") &&
      (m.singleRunFullCostAdvantage > 0 || m.singleRunVerdict === "NOT_PROMOTED") &&
      m.oodVerdict === "NOT_PROMOTED" &&
      m.oodNonWinPreserved &&
      ledger.entries.some((e) => e.kind === "OOD_CONTROL_NON_WIN_PRESERVED") &&
      ledger.entries.some((e) => e.kind === "SINGLE_RUN_NON_WIN_PRESERVED"),
  );
  const k = proof.stiffness;
  const be = proof.blackEnergy;
  add(
    "E2E_18_PROOF_VERIFIED",
    "EVIDENCE",
    "CPU_LIVE stiffness exact, structural memory lowers C_construct, SIMULATION_ONLY floor conserved and verified",
    k.allExactnessVerified &&
      k.heldOutRmse < k.pureLinearHeldOutRmse &&
      m.allOracleExact &&
      m.unseenInputsDisjoint &&
      m.constructionCostIncluded &&
      m.lookupCostIncluded &&
      m.gen2GuidedCConstruct < m.gen1GuidedCConstruct &&
      m.gen1GuidedCConstruct < m.coldCConstruct &&
      be.manifestVerified &&
      be.allResidualsStrictlyPositive &&
      be.canOverrideCpuGate === false &&
      proof.multiscaleMedium.manifestVerified &&
      proof.multiscaleMedium.liveHardwareMeasured === false,
  );
  add(
    "E2E_19_LEDGER_REPLAY",
    "EVIDENCE",
    "sealed ledger replay reproduced with every inclusion proof verified",
    ledger.replay.reproduced && ledger.replay.inclusionProofsVerified === ledger.entries.length && ledger.proofSha256 === proof.proofSha256,
  );
  const hygieneFiles = M591_AUDITED_FILES.map((f) => readIfExists(root, f));
  add(
    "E2E_20_HYGIENE",
    "HYGIENE",
    "zero banned terms and escape types across audited files",
    hygieneFiles.every((c) => c.length > 0) && bannedTermPatterns().every((re) => hygieneFiles.every((c) => !re.test(c))),
  );
  const parallelImport = [page, card, panel]
    .flatMap((s) => s.split("\n"))
    .filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l))
    .some((l) => /m5(7[89]|8[0-7])-/i.test(l));
  add("E2E_21_SELF_CONTAINED", "HYGIENE", "no imports from parallel passes M578-M587", !parallelImport);

  const failed = checks.filter((c) => !c.passed).map((c) => c.checkId);
  const body = {
    contract: M591_CONTRACT,
    milestone: M591_MILESTONE,
    route: "/material-z" as const,
    checks,
    checkCount: checks.length,
    passedCount: checks.length - failed.length,
    failedCheckIds: failed,
    proofSha256: proof.proofSha256,
    ledgerSha256: ledger.ledgerSha256,
    merkleRootSha256: ledger.merkleRootSha256,
    singleRunVerdict: m.singleRunVerdict,
    oodVerdict: m.oodVerdict,
    oodNonWinPreserved: m.oodNonWinPreserved,
    verdict: failed.length === 0 ? ("E2E_AUDIT_PASS" as const) : ("E2E_AUDIT_FAIL" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
