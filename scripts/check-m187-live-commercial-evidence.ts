/**
 * M187 (PR #194) - Read-only verification of Live Commercial Evidence on
 * /workbench/proof and /workbench/acceptance (aethel.live-commercial-evidence/1).
 *
 * Offline static gates E1-E6. Any non-PASS gate exits with code 1.
 *
 * Usage: npx tsx scripts/check-m187-live-commercial-evidence.ts
 *        AETHEL_MILESTONE_REGRESSION=1 npx tsx scripts/check-m187-live-commercial-evidence.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  ALLOWED_ENTERPRISE_EVIDENCE_ROUTES,
  ENTERPRISE_ORCHESTRATION_BOUNDARY_STRIP,
  ENTERPRISE_ORCHESTRATION_EVIDENCE_VIEW,
  LIVE_COMMERCIAL_EVIDENCE_CONTRACT,
  isEnterpriseEvidenceRoute,
} from "../src/lib/enterprise-orchestration-evidence/view-model";

const VIEW_MODEL = "src/lib/enterprise-orchestration-evidence/view-model.ts";
const CARD = "src/components/EnterpriseOrchestrationEvidenceCard.tsx";
const LAYOUT = "src/app/layout.tsx";
const SELF = "scripts/check-m187-live-commercial-evidence.ts";
const DOC = "docs/m187-live-commercial-evidence.md";

const EXPECTED_FILES: readonly string[] = [VIEW_MODEL, CARD, LAYOUT, SELF, DOC];

const SEALED_PREFIXES: readonly string[] = [
  "README.md",
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs/",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/lib/autonomous-optimization-proof/",
  "src/lib/multi-workbench-transaction/",
  "src/lib/autonomous-workbench-orchestrator/",
  "src/lib/universal-failure-protocol/",
  "src/lib/agent-orchestrator-api/",
  "src/lib/cloud-persistence-neon/",
  "src/lib/agent-lifecycle/",
];

interface GateResult {
  readonly gate: string;
  readonly status: "PASS" | "FAIL";
  readonly detail: string;
}

function gitLines(root: string, args: readonly string[]): string[] {
  try {
    return execFileSync("git", [...args], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch (err) {
    const stderr =
      err && typeof err === "object" && "stderr" in err
        ? String((err as { stderr?: unknown }).stderr ?? "").trim()
        : "";
    throw new Error("git " + args.join(" ") + " failed" + (stderr ? ": " + stderr : ""));
  }
}

function resolveDiffBase(root: string): string {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", "origin/feat/m186-agent-lifecycle", "HEAD"], {
      cwd: root,
      stdio: "ignore",
    });
    try {
      execFileSync("git", ["merge-base", "--is-ancestor", "origin/feat/m186-agent-lifecycle", "origin/main"], {
        cwd: root,
        stdio: "ignore",
      });
      return "origin/main";
    } catch {
      return "origin/feat/m186-agent-lifecycle";
    }
  } catch {
    return "origin/main";
  }
}

function readRel(root: string, rel: string): string {
  const abs = resolve(root, rel);
  return existsSync(abs) ? readFileSync(abs, "utf8") : "";
}

function main(): void {
  const root = process.cwd();
  const gates: GateResult[] = [];
  const viewSrc = readRel(root, VIEW_MODEL);
  const cardSrc = readRel(root, CARD);
  const layoutSrc = readRel(root, LAYOUT);
  const view = ENTERPRISE_ORCHESTRATION_EVIDENCE_VIEW;

  // E1: Route-gating check strictly to /workbench/proof and /workbench/acceptance
  {
    const allowedOk =
      ALLOWED_ENTERPRISE_EVIDENCE_ROUTES.length === 2 &&
      ALLOWED_ENTERPRISE_EVIDENCE_ROUTES[0] === "/workbench/proof" &&
      ALLOWED_ENTERPRISE_EVIDENCE_ROUTES[1] === "/workbench/acceptance" &&
      isEnterpriseEvidenceRoute("/workbench/proof") === true &&
      isEnterpriseEvidenceRoute("/workbench/acceptance") === true;

    const disallowedRoutes = [
      "/",
      "/workbench",
      "/workbench/compute-proof",
      "/workbench/pilot",
      "/workbench/robotics",
      "/workbench/proof/sub",
      "/workbench/acceptance/sub",
      "/api/v1/orchestrator/evidence",
      "",
    ];
    const disallowedOk = disallowedRoutes.every((r) => isEnterpriseEvidenceRoute(r) === false);
    const guardInCard = cardSrc.includes("if (!isEnterpriseEvidenceRoute(pathname)) return null;");
    const ok = allowedOk && disallowedOk && guardInCard;
    gates.push({
      gate: "E1",
      status: ok ? "PASS" : "FAIL",
      detail:
        "allowed=" +
        ALLOWED_ENTERPRISE_EVIDENCE_ROUTES.join(",") +
        " disallowedBlocked=" +
        String(disallowedOk) +
        " guardInCard=" +
        String(guardInCard),
    });
  }

  // E2: View-model purity & completeness
  {
    const importLines = (viewSrc + "\n" + cardSrc)
      .split("\n")
      .filter((l) => /^\s*import\b|\brequire\(|\bimport\(/.test(l));
    const nodeImports = importLines.filter((l) =>
      /node:|["'](fs|pg|child_process|crypto|path|os|http|https)["']/.test(l),
    );
    const expectedStages = ["M181", "M182", "M183", "M184", "M185", "M186"];
    const stagesOk =
      view.milestones.length === 6 &&
      expectedStages.every((id, idx) => view.milestones[idx]?.milestoneId === id) &&
      view.totalStages === 6 &&
      view.totalGatesPassed === 48 &&
      view.totalGates === 48 &&
      view.milestones.every((m) => m.gatesPassed === 8 && m.gatesTotal === 8);
    const routesOk =
      view.additiveRoutes.length === 9 &&
      view.totalAdditiveRoutes === 9 &&
      view.additiveRoutes.filter((r) => r.milestoneId === "M184").length === 5 &&
      view.additiveRoutes.filter((r) => r.milestoneId === "M186").length === 4;
    const contractOk =
      LIVE_COMMERCIAL_EVIDENCE_CONTRACT === "aethel.live-commercial-evidence/1" &&
      view.contractId === "aethel.live-commercial-evidence/1" &&
      view.coreMetric === "Verified useful outcomes / Total compute cost";
    const ok = nodeImports.length === 0 && stagesOk && routesOk && contractOk;
    gates.push({
      gate: "E2",
      status: ok ? "PASS" : "FAIL",
      detail:
        "nodeImports=" +
        nodeImports.length +
        " stages=" +
        view.milestones.length +
        " routes=" +
        view.additiveRoutes.length +
        " contract=" +
        view.contractId +
        " coreMetricOk=" +
        String(contractOk),
    });
  }

  // E3: Honesty & scope-limits check
  {
    const requiredTokens = [
      "CPU_LIVE",
      "GPU/TPU NOT_AVAILABLE",
      "Virtual Silicon SIMULATION_ONLY",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "Acquisition gate LOCKED (0 of 5)",
      "needs real board",
    ];
    const combined = viewSrc + "\n" + cardSrc;
    const missingTokens = requiredTokens.filter(
      (token) => !ENTERPRISE_ORCHESTRATION_BOUNDARY_STRIP.includes(token) && !combined.includes(token),
    );
    const boundaryMatches = view.boundaryStrip === ENTERPRISE_ORCHESTRATION_BOUNDARY_STRIP;
    const savingsClaim =
      /(achieved|projected|guaranteed)\s+(customer\s+)?savings|savings of\s+\d/i.test(combined);
    const zeroBadIntegrity = view.unverifiedAdmissions === 0 && view.nonCommittedChargeMs === 0;
    const ok = missingTokens.length === 0 && boundaryMatches && !savingsClaim && zeroBadIntegrity;
    gates.push({
      gate: "E3",
      status: ok ? "PASS" : "FAIL",
      detail:
        "missingTokens=" +
        missingTokens.length +
        " boundaryVerbatim=" +
        String(boundaryMatches) +
        " savingsClaim=" +
        String(savingsClaim) +
        " zeroUnverifiedAndCharge=" +
        String(zeroBadIntegrity),
    });
  }

  // E4: Progressive disclosure & layout mount check (read-only, no fetches/mutations)
  {
    const drawerCount = cardSrc.split("<CalmDisclosure").length - 1;
    const openByDefault = /defaultOpen/.test(cardSrc) || /<details[^>]*\sopen/.test(cardSrc);
    const mountedOnce = layoutSrc.split("<EnterpriseOrchestrationEvidenceCard />").length === 2;
    const importedInLayout = layoutSrc.includes(
      'import { EnterpriseOrchestrationEvidenceCard } from "@/components/EnterpriseOrchestrationEvidenceCard";',
    );
    const impureCalls =
      /\bfetch\(|XMLHttpRequest|localStorage|sessionStorage|process\.env|mutate/.test(cardSrc);
    const ok =
      drawerCount === 3 && !openByDefault && mountedOnce && importedInLayout && !impureCalls;
    gates.push({
      gate: "E4",
      status: ok ? "PASS" : "FAIL",
      detail:
        "calmDisclosureDrawers=" +
        drawerCount +
        " openByDefault=" +
        String(openByDefault) +
        " mountedOnce=" +
        String(mountedOnce) +
        " impureCalls=" +
        String(impureCalls),
    });
  }

  // E5: Banned-term & TypeScript any scan across all M187 files
  {
    const bannedPattern = new RegExp(
      "\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""),
      "i",
    );
    const anyPattern = new RegExp(
      ":\\s*" + ["an", "y"].join("") + "\\b|\\bas\\s+" + ["an", "y"].join("") + "\\b",
    );
    const bannedHits: string[] = [];
    const anyHits: string[] = [];
    for (const rel of EXPECTED_FILES) {
      const content = readRel(root, rel);
      content.split(/\r?\n/).forEach((line, idx) => {
        if (bannedPattern.test(line)) bannedHits.push(rel + ":" + String(idx + 1));
        if (/\.tsx?$/.test(rel) && anyPattern.test(line)) anyHits.push(rel + ":" + String(idx + 1));
      });
    }
    const ok = bannedHits.length === 0 && anyHits.length === 0;
    gates.push({
      gate: "E5",
      status: ok ? "PASS" : "FAIL",
      detail:
        "bannedHits=" +
        bannedHits.length +
        (bannedHits.length ? " [" + bannedHits.join(",") + "]" : "") +
        " anyHits=" +
        anyHits.length +
        (anyHits.length ? " [" + anyHits.join(",") + "]" : ""),
    });
  }

  // E6: Sealed-path & diff hygiene check
  {
    const regressionMode = isMilestoneRegressionMode();
    const missingFiles = EXPECTED_FILES.filter((rel) => !existsSync(resolve(root, rel)));
    let diffBase = "";
    const changed = new Set<string>();
    let deletions = 0;
    let gitError = "";
    if (!regressionMode) {
      try {
        diffBase = resolveDiffBase(root);
        for (const p of gitLines(root, ["diff", "--name-only", diffBase])) changed.add(p);
        for (const p of gitLines(root, ["ls-files", "--others", "--exclude-standard"])) changed.add(p);
        changed.delete("tsconfig.tsbuildinfo");
        for (const line of gitLines(root, ["diff", "--numstat", diffBase])) {
          const parts = line.split("\t");
          if (parts[2] === "tsconfig.tsbuildinfo") continue;
          const d = Number(parts[1]);
          if (!Number.isNaN(d)) deletions += d;
        }
      } catch (err) {
        gitError = err instanceof Error ? err.message : String(err);
      }
    }
    const sealed = [...changed].filter((p) =>
      SEALED_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix)),
    );
    const unexpected = [...changed].filter((p) => !EXPECTED_FILES.includes(p));
    const apiOrDb = [...changed].filter((p) => p.startsWith("src/app/api/") || p.startsWith("db/"));
    const contentOk = missingFiles.length === 0;
    const scopeOk =
      gitError === "" &&
      sealed.length === 0 &&
      unexpected.length === 0 &&
      apiOrDb.length === 0 &&
      deletions === 0;
    const ok = contentOk && (regressionMode || scopeOk);
    gates.push({
      gate: "E6",
      status: ok ? "PASS" : "FAIL",
      detail:
        (regressionMode ? "regressionMode=1 prScope=skipped " : "") +
        "base=" +
        (diffBase || (regressionMode ? "skipped" : "unresolved")) +
        " changed=" +
        changed.size +
        " sealedTouches=" +
        sealed.length +
        " unexpectedFiles=" +
        unexpected.length +
        (unexpected.length ? " [" + unexpected.join(",") + "]" : "") +
        " apiOrDb=" +
        apiOrDb.length +
        " deletions=" +
        deletions +
        " missingFiles=" +
        missingFiles.length +
        (missingFiles.length ? " [" + missingFiles.join(",") + "]" : "") +
        (gitError ? " gitError=" + gitError : ""),
    });
  }

  const passed = gates.filter((g) => g.status === "PASS").length;
  console.log("=== M187 Live Commercial Evidence Verification (aethel.live-commercial-evidence/1) ===");
  for (const g of gates) {
    console.log("[" + g.status + "] " + g.gate + ": " + g.detail);
  }
  console.log("Gates passed: " + passed + "/" + gates.length);
  process.exit(passed === gates.length ? 0 : 1);
}

main();
