/**
 * M192 Verification Suite (V1-V8): First-Vertical End-to-End Production
 * Integration Proof & Read-Only Evidence Surface
 * (aethel.first-vertical-production-proof/1).
 *
 *   V1: Real M188 4-Workbench 8-stage CPU_LIVE loop + SIMULATION_ONLY advisory isolation
 *   V2: Real M189 registration -> Agent B isolated CPU_LIVE sandbox -> human-approval admission + faulty containment
 *   V3: Real M190 Agent A discovery -> Agent B CPU_LIVE validation -> Workspace A decision -> recursive priors + outreach gate
 *   V4: Commercial progression & human-approval commitment enforcement + Acquisition gate LOCKED (0 of 5)
 *   V5: Cross-module reconciled portfolio, 0 unverified admissions, 0 bad charges, SHA-256 bundle & tamper rejection
 *   V6: Snapshot integrity & read-only UI contract (route gating, closed drawers)
 *   V7: Zero sealed-path edits, 0 banned terms, 0 TypeScript any
 *   V8: Honest substrate & scope statement
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES,
  BOUNDARY_STRIP,
  FIRST_VERTICAL_PRODUCTION_PROOF_CONTRACT,
  canonicalJson,
  isFirstVerticalEvidenceRoute,
  sha256Hex,
  verifyFirstVerticalBundle,
} from "../src/lib/first-vertical-production-proof/contract";
import { createHash } from "node:crypto";
import {
  FIRST_VERTICAL_EVIDENCE_SNAPSHOT,
  firstVerticalSnapshotIntegrityOk,
} from "../src/lib/first-vertical-production-proof/snapshot";
import {
  commercialProgressionModulePresent,
  runFirstVerticalProductionProof,
} from "../src/lib/first-vertical-production-proof/runner";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

const gates: GateResult[] = [];

function recordGate(id: string, name: string, passed: boolean, detail: string): void {
  gates.push({ id, name, passed, detail });
  console.log((passed ? "[PASS] " : "[FAIL] ") + id + " - " + name + ": " + detail);
}

const ROOT = process.cwd();

const M192_FILES = [
  "src/lib/first-vertical-production-proof/contract.ts",
  "src/lib/first-vertical-production-proof/runner.ts",
  "src/lib/first-vertical-production-proof/snapshot.ts",
  "src/lib/first-vertical-production-proof/index.ts",
  "src/components/FirstVerticalEvidenceCard.tsx",
  "scripts/check-m192-first-vertical-production-proof.ts",
  "docs/m192-first-vertical-production-proof.md",
] as const;

const ALLOWED_CHANGED = new Set<string>([...M192_FILES, "src/app/layout.tsx"]);

const SEALED_PREFIXES = [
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
  "db/migrations/",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/lib/inter-workbench-coordination/",
  "src/lib/external-workbench-onboarding/",
  "src/lib/acquisition-intelligence/",
  "src/lib/commercial-progression/",
];

function gitLines(args: readonly string[]): string[] {
  return execFileSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

async function main(): Promise<void> {
  const run = await runFirstVerticalProductionProof({ repoRoot: ROOT });
  const b = run.bundle;
  const m188 = b.interWorkbenchEcosystem;
  const m189 = b.externalOnboarding;
  const m190 = b.acquisitionIntelligence;
  const m191 = b.commercialProgression;

  // V1
  {
    const ids = m188.workbenches.map((w) => w.workbenchId).sort().join(",");
    const silicon = m188.workbenches.find((w) => w.workbenchId === "wb-silicon-architecture");
    const cpuLive = m188.workbenches.filter((w) => w.substrate === "CPU_LIVE").length;
    const ok =
      m188.workbenches.length === 4 &&
      ids === "wb-compute-discovery,wb-execution-optimization,wb-independent-verification,wb-silicon-architecture" &&
      m188.workbenches.every((w) => w.manifestVerified) &&
      silicon !== undefined &&
      silicon.substrate === "SIMULATION_ONLY" &&
      silicon.evidenceOnly &&
      cpuLive === 3 &&
      m188.loopStages.join(">") === "DISCOVER>DELEGATE>EXCHANGE>EXECUTE>VERIFY>MEASURE>LEARN>RECURSE" &&
      m188.committedLoops === 10 &&
      m188.bitExactCommittedLoops === 10 &&
      m188.eightStageLoops === 10 &&
      m188.siliconAdvisoryLoops === 10 &&
      m188.replayIdempotent &&
      m188.untrustedCallerRejected &&
      m188.crossTenantRejected &&
      m188.auditChainValid &&
      m188.reconciled &&
      m188.unverifiedAdmissions === 0;
    recordGate(
      "V1",
      "Real M188 4-Workbench 8-stage CPU_LIVE loop + SIMULATION_ONLY advisory isolation",
      ok,
      "workbenches=" + String(m188.workbenches.length) + " (3 CPU_LIVE, silicon SIMULATION_ONLY evidenceOnly) committed=" +
        String(m188.committedLoops) + " bitExact=" + String(m188.bitExactCommittedLoops) + " eightStage=" +
        String(m188.eightStageLoops) + " siliconAdvisory=" + String(m188.siliconAdvisoryLoops) + " replay=" +
        String(m188.replayIdempotent) + " untrustedRejected=" + String(m188.untrustedCallerRejected) + " crossTenantRejected=" +
        String(m188.crossTenantRejected) + " auditValid=" + String(m188.auditChainValid) + " M188 " +
        String(m188.verifiedUsefulOutcomes) + " outcomes / " + String(m188.totalComputeCostCpuMs) + " ms = " +
        m188.outcomesPerComputeSecond.toFixed(6) + " outcomes/s"
    );
  }

  // V2
  {
    const ok =
      m189.honestCandidateSandboxState === "SANDBOX_PASSED" &&
      m189.honestCandidateBitExact &&
      m189.honestCandidateDeterministic &&
      m189.sandboxReportSigned &&
      m189.admissionWithoutApproval === "HUMAN_APPROVAL_REQUIRED" &&
      m189.wrongScopeApprovalBlocked &&
      m189.admittedState === "ADMITTED_ACTIVE" &&
      m189.faultyCandidates.length === 4 &&
      m189.faultyCandidates.every((f) => f.state === "SANDBOX_FAILED") &&
      m189.faultyCandidatesAdmitted === 0 &&
      m189.forgedManifestRejected === "INVALID_MANIFEST_SIGNATURE" &&
      m189.unsupportedSubstrateRejected === "UNSUPPORTED_SUBSTRATE" &&
      m189.revokedTerminal &&
      m189.revokedRejectsNewDelegation &&
      m189.externalCommunicationsExecuted === 0 &&
      m189.externalCommitmentsExecuted === 0 &&
      m189.unverifiedAdmissions === 0 &&
      m189.badCharges === 0;
    recordGate(
      "V2",
      "Real M189 registration -> Agent B isolated CPU_LIVE sandbox -> human-approval admission + faulty containment",
      ok,
      "sandbox=" + m189.honestCandidateSandboxState + " bitExact=" + String(m189.honestCandidateBitExact) + " signed=" +
        String(m189.sandboxReportSigned) + " noApproval=" + m189.admissionWithoutApproval + " wrongScopeBlocked=" +
        String(m189.wrongScopeApprovalBlocked) + " admitted=" + m189.admittedState + " faulty=[" +
        m189.faultyCandidates.map((f) => f.profile + "->" + f.failureReasons.join("+")).join("; ") + "] faultyAdmitted=" +
        String(m189.faultyCandidatesAdmitted) + " forged=" + m189.forgedManifestRejected + " gpu=" +
        m189.unsupportedSubstrateRejected + " revokedTerminal=" + String(m189.revokedTerminal)
    );
  }

  // V3
  {
    const ok =
      m190.round1Discovered === 5 &&
      m190.round1BitExactPromoted === 5 &&
      m190.provenanceSealed &&
      m190.rankingBasisAfterRound1 === "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC" &&
      m190.priorsAfterRound1.length === 5 &&
      m190.priorsAfterRound1[0].familyId === "int-sort" &&
      m190.round2FollowsLearnedPriors &&
      m190.rejectedValidations.length === 2 &&
      m190.rejectedValidations.every((r) => r.status === "VALIDATED_REJECTED") &&
      m190.zeroPriorInflation &&
      m190.outreachWithoutApproval === "HUMAN_APPROVAL_REQUIRED" &&
      m190.outreachWithForgedApproval === "INVALID_APPROVAL" &&
      m190.outreachWithValidApproval === "AUTHORIZED_RECORDED_NOT_EXECUTED" &&
      m190.outreachExecuted === false &&
      m190.outboundNetworkCalls === 0;
    recordGate(
      "V3",
      "Real M190 Agent A discovery -> Agent B CPU_LIVE validation -> Workspace A decision -> recursive priors + outreach gate",
      ok,
      "promoted=" + String(m190.round1BitExactPromoted) + "/5 provenanceSealed=" + String(m190.provenanceSealed) + " priors=" +
        m190.priorsAfterRound1.map((p) => "#" + String(p.rank) + " " + p.familyId + " " + p.outcomesPerSec.toFixed(3)).join(", ") +
        " round2Queue=" + m190.round2QueueOrder.join(">") + " rejected=[" +
        m190.rejectedValidations.map((r) => r.id + "=" + r.failureReason).join("; ") + "] zeroPriorInflation=" +
        String(m190.zeroPriorInflation) + " outreach=" + m190.outreachWithoutApproval + "/" + m190.outreachWithForgedApproval +
        "/" + m190.outreachWithValidApproval + " executed=false"
    );
  }

  // V4
  {
    const present = commercialProgressionModulePresent(ROOT);
    const expectedMode = present ? "LIVE_M191_SERVICE" : "CONTRACT_INVARIANT_VERIFICATION";
    const ok =
      m191.mode === expectedMode &&
      m191.pipeline.join(">") === "COMMERCIAL_ENTRY>WORKSPACE_A>WORKBENCH_B>PROOF>ACCEPTANCE>PAID_CONVERSION>RETURN_TO_WORKSPACE_A" &&
      m191.invariantsTotal >= 8 &&
      m191.invariantsHeld === m191.invariantsTotal &&
      m191.acquisitionGate === "LOCKED (0 of 5)" &&
      m190.acquisitionGate === "LOCKED (0 of 5)" &&
      m191.externalCommunicationsExecuted === 0 &&
      m191.billingWrites === 0;
    recordGate(
      "V4",
      "Commercial progression & human-approval commitment enforcement + Acquisition gate LOCKED (0 of 5)",
      ok,
      "mode=" + m191.mode + " (M191 module present=" + String(present) + ") pipeline=" + m191.pipeline.join(" -> ") +
        " invariants=" + String(m191.invariantsHeld) + "/" + String(m191.invariantsTotal) + " [" +
        m191.invariants.map((i) => i.id + ":" + (i.held ? "held" : "NOT_HELD")).join(" ") + "] gate=" + m191.acquisitionGate
    );
  }

  // V5
  {
    const p = b.portfolio;
    const sumOut = p.components.reduce((s, c) => s + c.verifiedUsefulOutcomes, 0);
    const sumCost = p.components.reduce((s, c) => s + c.totalComputeCostCpuMs, 0);
    const expectedRate = p.totalComputeCostCpuMs > 0 ? Math.round((p.verifiedUsefulOutcomes / (p.totalComputeCostCpuMs / 1000)) * 1e6) / 1e6 : 0;
    const { bundleSha256, ...payload } = b;
    const digestMatchesNode = createHash("sha256").update(canonicalJson(payload), "utf8").digest("hex") === bundleSha256 && sha256Hex(canonicalJson(payload)) === bundleSha256;
    const ok =
      sumOut === p.verifiedUsefulOutcomes &&
      Math.abs(sumCost - p.totalComputeCostCpuMs) < 1e-6 &&
      Math.abs(expectedRate - p.outcomesPerComputeSecond) < 1e-6 &&
      p.verifiedUsefulOutcomes > 0 &&
      p.unverifiedAdmissions === 0 &&
      p.nonCommittedCharges === 0 &&
      p.unauthorizedExternalActions === 0 &&
      verifyFirstVerticalBundle(b) &&
      digestMatchesNode &&
      run.checks.bundleTamperRejected &&
      run.checks.m188TamperRejected &&
      run.checks.m189TamperRejected &&
      run.checks.m190TamperRejected;
    recordGate(
      "V5",
      "Cross-module reconciled portfolio, 0 unverified admissions, 0 bad charges, SHA-256 bundle & tamper rejection",
      ok,
      "reconciled " + String(p.verifiedUsefulOutcomes) + " verified outcomes / " + String(p.totalComputeCostCpuMs) + " ms = " +
        p.outcomesPerComputeSecond.toFixed(6) + " outcomes/s over [" + p.components.map((c) => c.milestone).join("+") +
        "]; unverified=" + String(p.unverifiedAdmissions) + " nonCommitted=" + String(p.nonCommittedCharges) +
        " unauthorizedExternal=" + String(p.unauthorizedExternalActions) + " bundle=" + bundleSha256 + " digestMatchesNode=" +
        String(digestMatchesNode) + " tamperRejected m188=" + String(run.checks.m188TamperRejected) + " m189=" +
        String(run.checks.m189TamperRejected) + " m190=" + String(run.checks.m190TamperRejected) + " bundle=" +
        String(run.checks.bundleTamperRejected)
    );
  }

  // V6
  {
    const card = readFileSync(join(ROOT, "src/components/FirstVerticalEvidenceCard.tsx"), "utf8");
    const snapSrc = readFileSync(join(ROOT, "src/lib/first-vertical-production-proof/snapshot.ts"), "utf8");
    const layout = readFileSync(join(ROOT, "src/app/layout.tsx"), "utf8");
    const drawers = card.split("<CalmDisclosure").length - 1;
    const defaultOpen = /defaultOpen/.test(card);
    const routes = ["/workbench/proof", "/workbench/acceptance"];
    const blocked = ["/", "/workbench/compute-proof", "/workbench", "/workbench/proof/", "/workbench/proof/x", "/pricing"];
    const routeOk =
      ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES.join(",") === routes.join(",") &&
      routes.every((r) => isFirstVerticalEvidenceRoute(r)) &&
      blocked.every((r) => !isFirstVerticalEvidenceRoute(r));
    const cardOk =
      card.includes('"use client"') &&
      card.includes("usePathname") &&
      card.includes("if (!isFirstVerticalEvidenceRoute(pathname)) return null;") &&
      card.includes('from "@/components/ui/CalmDisclosure"') &&
      drawers === 3 &&
      !defaultOpen &&
      card.includes("Inter-Workbench Loop & Recursive Priors (M188 + M190)") &&
      card.includes("External Sandbox & Human-Approval Controls (M189 + Progression)") &&
      card.includes("Honest Substrate & Scope Boundaries") &&
      !/fetch\(|useEffect|localStorage/.test(card);
    const snapOk =
      firstVerticalSnapshotIntegrityOk() &&
      FIRST_VERTICAL_EVIDENCE_SNAPSHOT.contract === FIRST_VERTICAL_PRODUCTION_PROOF_CONTRACT &&
      !/^import[^;]*node:|^import[^;]*\.\/runner/m.test(snapSrc) &&
      snapSrc.includes("Controlled CPU_LIVE integration evidence");
    const mountOk =
      layout.split("<FirstVerticalEvidenceCard />").length === 2 &&
      layout.split('import { FirstVerticalEvidenceCard } from "@/components/FirstVerticalEvidenceCard";').length === 2;
    const s = FIRST_VERTICAL_EVIDENCE_SNAPSHOT;
    const livePortfolioOutcomes = b.portfolio.components.reduce((sum, c) => sum + c.verifiedUsefulOutcomes, 0);
    const structuralMatch =
      s.interWorkbenchEcosystem.bitExactCommittedLoops === m188.bitExactCommittedLoops &&
      s.interWorkbenchEcosystem.eightStageLoops === m188.eightStageLoops &&
      s.interWorkbenchEcosystem.verifiedUsefulOutcomes === m188.verifiedUsefulOutcomes &&
      s.externalOnboarding.admittedState === m189.admittedState &&
      s.externalOnboarding.faultyCandidatesAdmitted === m189.faultyCandidatesAdmitted &&
      s.acquisitionIntelligence.round1BitExactPromoted === m190.round1BitExactPromoted &&
      s.acquisitionIntelligence.round2FollowsLearnedPriors === m190.round2FollowsLearnedPriors &&
      s.acquisitionIntelligence.verifiedUsefulOutcomes === m190.verifiedUsefulOutcomes &&
      b.portfolio.verifiedUsefulOutcomes === livePortfolioOutcomes &&
      b.portfolio.unverifiedAdmissions === 0 &&
      s.portfolio.unverifiedAdmissions === 0 &&
      m191.invariantsHeld === m191.invariantsTotal &&
      s.commercialProgression.invariantsHeld === s.commercialProgression.invariantsTotal &&
      (m191.mode !== "LIVE_M191_SERVICE" || b.portfolio.components.some((c) => c.milestone === "M191"));
    const ok = routeOk && cardOk && snapOk && mountOk && structuralMatch;
    recordGate(
      "V6",
      "Snapshot integrity & read-only UI contract (route gating, closed drawers)",
      ok,
      "routes=" + ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES.join(",") + " routeOk=" + String(routeOk) + " drawers=" +
        String(drawers) + " defaultOpen=" + String(defaultOpen) + " cardOk=" + String(cardOk) + " snapshotSealOk=" +
        String(snapOk) + " mountedOnce=" + String(mountOk) + " snapshotStructuralMatch=" + String(structuralMatch) +
        " snapshotBundle=" + s.bundleSha256
    );
  }

  // V7
  {
    const missing = M192_FILES.filter((f) => !existsSync(join(ROOT, f)));
    const banned = new RegExp("\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""), "i");
    const anyPat = new RegExp(":\\s*" + ["an", "y"].join("") + "\\b|\\bas\\s+" + ["an", "y"].join("") + "\\b|<\\s*" + ["an", "y"].join("") + "\\s*>");
    const bannedHits: string[] = [];
    const anyHits: string[] = [];
    for (const rel of [...M192_FILES, "src/app/layout.tsx"]) {
      if (!existsSync(join(ROOT, rel))) continue;
      readFileSync(join(ROOT, rel), "utf8").split("\n").forEach((line, idx) => {
        if (banned.test(line)) bannedHits.push(rel + ":" + String(idx + 1));
        if (/\.tsx?$/.test(rel) && anyPat.test(line)) anyHits.push(rel + ":" + String(idx + 1));
      });
    }
    const regressionMode = isMilestoneRegressionMode();
    let changed: string[] = [];
    let gitError = "";
    let deletions = 0;
    if (!regressionMode) {
      try {
        const set = new Set<string>();
        for (const p of gitLines(["diff", "--name-only", "origin/main"])) set.add(p);
        for (const p of gitLines(["diff", "--name-only", "--cached", "origin/main"])) set.add(p);
        for (const p of gitLines(["ls-files", "--others", "--exclude-standard"])) set.add(p);
        set.delete("tsconfig.tsbuildinfo");
        changed = [...set].sort();
        for (const line of execFileSync("git", ["diff", "--numstat", "origin/main"], { cwd: ROOT, encoding: "utf8" }).split("\n")) {
          const parts = line.split("\t");
          if (parts.length === 3 && parts[0] !== "-" && parts[2] !== "tsconfig.tsbuildinfo") deletions += Number(parts[1]);
        }
      } catch (err) {
        gitError = err instanceof Error ? err.message : String(err);
      }
    }
    const sealed = changed.filter((p) => SEALED_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix)));
    const unexpected = changed.filter((p) => !ALLOWED_CHANGED.has(p));
    const layoutOnlyExisting = changed.filter((p) => !M192_FILES.includes(p as (typeof M192_FILES)[number])).every((p) => p === "src/app/layout.tsx");
    const contentOk = missing.length === 0 && bannedHits.length === 0 && anyHits.length === 0;
    const scopeOk =
      gitError === "" &&
      sealed.length === 0 &&
      unexpected.length === 0 &&
      layoutOnlyExisting &&
      deletions === 0;
    const ok = contentOk && (regressionMode || scopeOk);
    recordGate(
      "V7",
      "Zero sealed-path edits, 0 banned terms, 0 TypeScript any",
      ok,
      (regressionMode ? "regressionMode=1 prScope=skipped " : "") +
        "missing=" + String(missing.length) + " bannedHits=" + String(bannedHits.length) + (bannedHits.length ? " [" + bannedHits.join(",") + "]" : "") +
        " anyHits=" + String(anyHits.length) + (anyHits.length ? " [" + anyHits.join(",") + "]" : "") + " changed=" + String(changed.length) +
        " [" + changed.join(",") + "] sealedTouches=" + String(sealed.length) + " unexpected=" + String(unexpected.length) +
        " deletions=" + String(deletions) + (gitError ? " gitError=" + gitError : "")
    );
  }

  // V8
  {
    const st = b.substrateStatus;
    const card = readFileSync(join(ROOT, "src/components/FirstVerticalEvidenceCard.tsx"), "utf8");
    const doc = existsSync(join(ROOT, "docs/m192-first-vertical-production-proof.md"))
      ? readFileSync(join(ROOT, "docs/m192-first-vertical-production-proof.md"), "utf8")
      : "";
    const required = [
      "CPU is the sole live customer execution substrate",
      "GPU/TPU NOT_AVAILABLE",
      "Virtual Silicon SIMULATION_ONLY",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "Acquisition gate LOCKED (0 of 5)",
      'Physical board remains "needs real board"',
    ];
    const cardText = card.replace(/&quot;/g, '"');
    const stripOk =
      required.every((t) => BOUNDARY_STRIP.includes(t) && b.boundaryStrip.includes(t)) &&
      cardText.includes("{snap.boundaryStrip}") &&
      ["CPU_LIVE is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", 'Physical board remains "needs real board"'].every((t) => cardText.includes(t));
    const docOk = required.every((t) => doc.includes(t));
    const statusOk =
      st.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      st.gpuTpu === "NOT_AVAILABLE" &&
      st.virtualSilicon === "SIMULATION_ONLY" &&
      st.scp4d === "STUB_ONLY" &&
      st.physicalChip === "NOT_ESTABLISHED" &&
      st.acquisitionGate === "LOCKED (0 of 5)" &&
      st.physicalBoard === "needs real board";
    const claims = /\b(GPU|FPGA|ASIC|silicon) (speedup|acceleration|performance)\b|\bachieved savings\b|\bsavings of\b/i;
    const noClaims = [...M192_FILES, "src/app/layout.tsx"].every((f) => !existsSync(join(ROOT, f)) || !claims.test(readFileSync(join(ROOT, f), "utf8")));
    const metricOk = b.portfolio.metricName === "Verified useful outcomes / Total compute cost";
    const ok = stripOk && docOk && statusOk && noClaims && metricOk;
    recordGate(
      "V8",
      "Honest substrate & scope statement",
      ok,
      "stripOk=" + String(stripOk) + " docOk=" + String(docOk) + " statusOk=" + String(statusOk) + " noUnsupportedClaims=" +
        String(noClaims) + " metric=" + b.portfolio.metricName + " | " + b.boundaryStrip
    );
  }

  const passed = gates.filter((g) => g.passed).length;
  console.log("M192 " + FIRST_VERTICAL_PRODUCTION_PROOF_CONTRACT + ": " + String(passed) + "/" + String(gates.length) + " PASS");
  if (passed !== gates.length || gates.length !== 8) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
