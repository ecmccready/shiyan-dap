/**
 * PR #187 - read-only verification of the M180 autonomous optimization evidence card on
 * /workbench/proof and /workbench/acceptance.
 *
 * Static, offline gates U1-U6. Any gate that is not PASS forces exit 1.
 *
 * Usage: npx tsx scripts/check-m180-proof-acceptance-ui.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AUTONOMOUS_OPTIMIZATION_BOUNDARY_STRIP,
  AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES,
  AUTONOMOUS_OPTIMIZATION_EVIDENCE_VIEW,
  AUTONOMOUS_OPTIMIZATION_PROOF_VIEW_CONTRACT,
} from "../src/lib/autonomous-optimization-proof/view-model";
import { BOUNDARY_STRIP } from "../src/lib/autonomous-optimization-proof/contract";

const VIEW_MODEL = "src/lib/autonomous-optimization-proof/view-model.ts";
const CARD = "src/components/proof/AutonomousOptimizationEvidenceCard.tsx";
const LAYOUT = "src/app/layout.tsx";
const SELF = "scripts/check-m180-proof-acceptance-ui.ts";

const PR_FILES: readonly string[] = [
  VIEW_MODEL,
  CARD,
  SELF,
  LAYOUT,
  "scripts/check-m180-autonomous-optimization-proof.ts",
];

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
];

interface Gate {
  readonly gate: string;
  readonly status: "PASS" | "FAIL";
  readonly detail: string;
}

function gitLines(root: string, args: readonly string[]): string[] {
  try {
    return execFileSync("git", [...args], { cwd: root, encoding: "utf8" })
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function read(root: string, rel: string): string {
  const abs = resolve(root, rel);
  return existsSync(abs) ? readFileSync(abs, "utf8") : "";
}

function main(): void {
  const root = process.cwd();
  const gates: Gate[] = [];
  const view = read(root, VIEW_MODEL);
  const card = read(root, CARD);
  const layout = read(root, LAYOUT);
  const snap = AUTONOMOUS_OPTIMIZATION_EVIDENCE_VIEW;

  // U1 route gating strictly to /workbench/proof and /workbench/acceptance
  {
    const routesOk =
      AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES.length === 2 &&
      AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES[0] === "/workbench/proof" &&
      AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES[1] === "/workbench/acceptance";
    const gate = card.includes("if (!AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES.includes(pathname)) return null;");
    const mountedOnce = layout.split("<AutonomousOptimizationEvidenceCard />").length === 2;
    const pagesUntouched = !gitLines(root, ["diff", "--name-only", "origin/main"]).some((p) =>
      p.startsWith("src/app/workbench/"),
    );
    const ok = routesOk && gate && mountedOnce && pagesUntouched;
    gates.push({ gate: "U1", status: ok ? "PASS" : "FAIL", detail: "routes=" + AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES.join(",") + " gate=" + String(gate) + " mountedOnceInRootLayout=" + String(mountedOnce) + " workbenchPagesUntouched=" + String(pagesUntouched) });
  }

  // U2 browser-safe pure imports, read-only
  {
    const importLines = (view + "\n" + card).split("\n").filter((l) => /^\s*import\b|\brequire\(|\bimport\(/.test(l));
    const nodeImports = importLines.filter((l) => /node:|["'](fs|pg|child_process|crypto|path)["']|autonomous-optimization-proof["']|autonomous-optimization-proof\/(contract|index|proof|evidence)/.test(l));
    const impure = /process\.env|\bfetch\(|localStorage|sessionStorage|runAutonomousOptimizationProof|XMLHttpRequest/.test(view + card);
    const ok = nodeImports.length === 0 && !impure && view.length > 0 && card.length > 0;
    gates.push({ gate: "U2", status: ok ? "PASS" : "FAIL", detail: "nodeOrRunnerImports=" + nodeImports.length + " impureCalls=" + String(impure) });
  }

  // U3 progressive disclosure: drawers closed by default
  {
    const drawers = card.split("<CalmDisclosure").length - 1;
    const openByDefault = /defaultOpen/.test(card) || /<details[^>]*\sopen/.test(card);
    const ok = drawers >= 3 && !openByDefault;
    gates.push({ gate: "U3", status: ok ? "PASS" : "FAIL", detail: "calmDisclosureDrawers=" + drawers + " openByDefault=" + String(openByDefault) });
  }

  // U4 boundary honesty and snapshot integrity
  {
    const boundaryOk = AUTONOMOUS_OPTIMIZATION_BOUNDARY_STRIP === BOUNDARY_STRIP && snap.boundaryStrip === BOUNDARY_STRIP;
    const contractOk = snap.contract === "aethel.autonomous-optimization-proof/1" && AUTONOMOUS_OPTIMIZATION_PROOF_VIEW_CONTRACT === "aethel.autonomous-optimization-proof/1";
    const rowsOk =
      snap.families.length === 5 &&
      snap.families.every(
        (f) =>
          f.run2TotalComputeCostCpuMs < f.run1TotalComputeCostCpuMs &&
          f.ablationClearedCpuMs > f.run2TotalComputeCostCpuMs &&
          f.ablationDisabledCpuMs > f.run2TotalComputeCostCpuMs &&
          f.run2Selection === "PERSISTED_BOUNDED_EXPERIENCE" &&
          f.run1Selection === "COLD_CHARACTERIZATION",
      );
    const countsOk = snap.familiesImproved === 5 && snap.familiesAblationReturnedToCold === 5 && snap.candidateExecutionsVerifiedBitExact === 59 && snap.candidateExecutionsTotal === 59;
    const separation = card.includes("Virtual Silicon: SIMULATION_ONLY") && card.includes("Physical chip: NOT_ESTABLISHED") && card.includes("CPU_LIVE");
    const scope = /reusing Run 1's verified strategy and skipping cold strategy search/.test(snap.scopeLimits.join(" ")) && /generated inputs on one host/.test(snap.scopeLimits.join(" "));
    const text = view + card;
    const savingsClaim = /(achieved|projected|guaranteed)\s+(customer\s+)?savings|savings of/i.test(text.replace(/not a claim of achieved customer savings/g, ""));
    const ok = boundaryOk && contractOk && rowsOk && countsOk && separation && scope && !savingsClaim;
    gates.push({ gate: "U4", status: ok ? "PASS" : "FAIL", detail: "boundaryVerbatim=" + String(boundaryOk) + " contract=" + String(contractOk) + " rows=" + String(rowsOk) + " counts=" + String(countsOk) + " separation=" + String(separation) + " scopeLimit=" + String(scope) + " savingsClaim=" + String(savingsClaim) });
  }

  // U5 scope: sealed paths, declared files, additive only
  const changed = new Set<string>([
    ...gitLines(root, ["diff", "--name-only", "origin/main"]),
    ...gitLines(root, ["ls-files", "--others", "--exclude-standard"]),
  ]);
  {
    const sealed = [...changed].filter((p) => SEALED_PREFIXES.some((s) => p === s || p.startsWith(s)));
    const unexpected = [...changed].filter((p) => !PR_FILES.includes(p));
    const api = [...changed].filter((p) => p.startsWith("src/app/api/") || p.startsWith("db/"));
    let deletions = 0;
    for (const line of gitLines(root, ["diff", "--numstat", "origin/main"])) {
      const d = Number(line.split("\t")[1]);
      if (!Number.isNaN(d)) deletions += d;
    }
    const ok = sealed.length === 0 && unexpected.length === 0 && api.length === 0 && deletions === 0;
    gates.push({ gate: "U5", status: ok ? "PASS" : "FAIL", detail: "changed=" + changed.size + " sealedTouches=" + sealed.length + " unexpectedFiles=" + unexpected.length + (unexpected.length ? " [" + unexpected.join(",") + "]" : "") + " apiOrMigration=" + api.length + " deletions=" + deletions });
  }

  // U6 hygiene: banned terms and TypeScript any in PR files
  {
    const bannedPattern = new RegExp("\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""), "i");
    const anyPattern = new RegExp(":\\s*" + ["an", "y"].join("") + "\\b|\\bas\\s+" + ["an", "y"].join("") + "\\b");
    const banned: string[] = [];
    const anys: string[] = [];
    for (const rel of PR_FILES) {
      read(root, rel).split(/\r?\n/).forEach((line, i) => {
        if (bannedPattern.test(line)) banned.push(rel + ":" + String(i + 1));
        if (/\.tsx?$/.test(rel) && anyPattern.test(line)) anys.push(rel + ":" + String(i + 1));
      });
    }
    const ok = banned.length === 0 && anys.length === 0;
    gates.push({ gate: "U6", status: ok ? "PASS" : "FAIL", detail: "bannedHits=" + banned.length + (banned.length ? " [" + banned.join(",") + "]" : "") + " anyHits=" + anys.length });
  }

  const passed = gates.filter((g) => g.status === "PASS").length;
  console.log("=== PR #187 M180 Proof/Acceptance evidence UI ===");
  for (const g of gates) console.log("[" + g.status + "] " + g.gate + ": " + g.detail);
  console.log("Gates passed: " + passed + "/" + gates.length);
  process.exit(passed === gates.length ? 0 : 1);
}

main();
