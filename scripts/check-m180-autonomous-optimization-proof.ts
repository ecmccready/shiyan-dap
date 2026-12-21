/**
 * M180 - Autonomous Optimization Proof verification suite (aethel.autonomous-optimization-proof/1).
 *
 * Offline, self-contained gates V1-V7. Any gate that is not PASS forces exit 1.
 *
 * Usage:
 *   npx tsx scripts/check-m180-autonomous-optimization-proof.ts
 *   npx tsx scripts/check-m180-autonomous-optimization-proof.ts --json
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AUTONOMOUS_OPTIMIZATION_PROOF_CONTRACT,
  BOUNDARY_STRIP,
  BoundedExperienceLedger,
  TRUTH_BOUNDARIES,
  buildEvidenceBundle,
  renderCustomerReport,
  runAutonomousOptimizationProof,
  verifyEvidenceBundleSeal,
  hashOf,
} from "../src/lib/autonomous-optimization-proof";

const M180_FILES: readonly string[] = [
  "src/lib/autonomous-optimization-proof/contract.ts",
  "src/lib/autonomous-optimization-proof/experience-ledger.ts",
  "src/lib/autonomous-optimization-proof/cpu-live-runner.ts",
  "src/lib/autonomous-optimization-proof/proof.ts",
  "src/lib/autonomous-optimization-proof/evidence.ts",
  "src/lib/autonomous-optimization-proof/index.ts",
  "scripts/check-m180-autonomous-optimization-proof.ts",
  "docs/m180-autonomous-optimization-proof.md",
  // PR #187: read-only M180 customer evidence on /workbench/proof and /workbench/acceptance.
  "src/lib/autonomous-optimization-proof/view-model.ts",
  "src/components/proof/AutonomousOptimizationEvidenceCard.tsx",
  "scripts/check-m180-proof-acceptance-ui.ts",
  "src/app/layout.tsx",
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
    return execFileSync("git", [...args], { cwd: root, encoding: "utf8" }).split("\n").map((s) => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function main(): void {
  const root = process.cwd();
  const jsonMode = process.argv.includes("--json");
  const gates: Gate[] = [];

  const result = runAutonomousOptimizationProof();
  const bundle = buildEvidenceBundle(result);
  const report = renderCustomerReport(bundle);

  // V1 contract and truth boundaries
  {
    const ok =
      bundle.contract === "aethel.autonomous-optimization-proof/1" &&
      AUTONOMOUS_OPTIMIZATION_PROOF_CONTRACT === "aethel.autonomous-optimization-proof/1" &&
      bundle.boundaryStrip === BOUNDARY_STRIP &&
      TRUTH_BOUNDARIES.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      TRUTH_BOUNDARIES.virtualSilicon === "SIMULATION_ONLY" &&
      TRUTH_BOUNDARIES.physicalChip === "NOT_ESTABLISHED" &&
      TRUTH_BOUNDARIES.acquisitionGate === "LOCKED (0 of 5)" &&
      result.families.every((f) => [f.run1, f.run2, f.ablationCleared, f.ablationDisabled].every((r) => r.substrate === "CPU_LIVE"));
    gates.push({ gate: "V1", status: ok ? "PASS" : "FAIL", detail: "contract " + bundle.contract + "; CPU_LIVE / SIMULATION_ONLY / NOT_ESTABLISHED boundaries intact" });
  }

  // V2 real multi-family execution with independent bit-exact verification
  {
    const fams = new Set(result.families.map((f) => f.familyId));
    const runs = result.families.flatMap((f) => [f.run1, f.run2, f.ablationCleared, f.ablationDisabled]);
    const candidates = runs.flatMap((r) => r.candidateRuns);
    const allVerified = candidates.every((c) => c.verification.verified && c.verification.digestMatch && c.verification.bitExact);
    const flow = result.families.every(
      (f) => f.run1.selectionSource === "COLD_CHARACTERIZATION" && f.run1.committedExperienceRecordSha256 !== null && f.run2.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" && f.run2.experienceRecordSha256 === f.run1.committedExperienceRecordSha256 && f.run1.inputSha256 !== f.run2.inputSha256
    );
    const ok = fams.size >= 3 && allVerified && flow;
    gates.push({ gate: "V2", status: ok ? "PASS" : "FAIL", detail: fams.size + " CPU_LIVE families; " + candidates.length + " candidate executions independently verified bit-exact: " + String(allVerified) + "; Run 1 cold -> committed experience -> Run 2 warm (new input, cold-restarted ledger): " + String(flow) });
  }

  // V3 measured recursive improvement + ablation
  {
    const improved = result.families.filter((f) => f.run2ImprovedOverRun1).length;
    const abl = result.families.filter((f) => f.ablationClearedReturnsToColdCost && f.ablationDisabledReturnsToColdCost).length;
    const warmSingle = result.families.every((f) => f.run2.strategiesExecuted.length === 1 && f.run2.strategiesExecuted[0] === f.run1.deliveredStrategyId);
    const ok = improved === result.families.length && abl === result.families.length && warmSingle;
    const detail = result.families
      .map((f) => f.familyId + " R1=" + f.run1.totalComputeCostCpuMs.toFixed(3) + "ms R2=" + f.run2.totalComputeCostCpuMs.toFixed(3) + "ms ablationCleared=" + f.ablationCleared.totalComputeCostCpuMs.toFixed(3) + "ms ablationDisabled=" + f.ablationDisabled.totalComputeCostCpuMs.toFixed(3) + "ms")
      .join("; ");
    gates.push({ gate: "V3", status: ok ? "PASS" : "FAIL", detail: "improved " + improved + "/" + result.families.length + ", ablation returned to cold " + abl + "/" + result.families.length + ", warm runs execute only Run 1 verified strategy: " + String(warmSingle) + " | " + detail });
  }

  // V4 bounded persistence and hash-chain integrity
  {
    const serialized = result.serializedLedger;
    const good = BoundedExperienceLedger.deserialize(serialized);
    const parsed = JSON.parse(serialized) as { history: { verifiedBestStrategyId: string }[]; records: { verifiedBestStrategyId: string }[] };
    const tampered = JSON.parse(serialized) as typeof parsed;
    tampered.history[0].verifiedBestStrategyId = "tampered_strategy";
    tampered.records[0].verifiedBestStrategyId = "tampered_strategy";
    {
      const t = tampered as typeof parsed & { sealSha256: string };
      const { sealSha256: _oldSeal, ...tbody } = t;
      void _oldSeal;
      t.sealSha256 = hashOf(tbody);
    }
    const tamperResult = BoundedExperienceLedger.deserialize(JSON.stringify(tampered));
    const reordered = JSON.parse(serialized) as { events: unknown[] };
    reordered.events = [...reordered.events].reverse();
    const reorderResult = BoundedExperienceLedger.deserialize(JSON.stringify(reordered));

    const small = new BoundedExperienceLedger(2);
    const mk = (sig: string, verified: boolean) =>
      small.commit({
        signature: sig,
        familyId: "int-sort",
        size: 1,
        candidateStrategyIds: ["a"],
        measurements: [{ strategyId: "a", verified, outputSha256: "a".repeat(64), medianCpuMs: 1, totalCpuMs: 1 }],
        verifiedBestStrategyId: "a",
        characterizationInputSha256: "b".repeat(64),
        verifiedOutputSha256: "a".repeat(64),
        characterizationTotalCpuMs: 1,
        sourceRunId: "unit-" + sig,
      });
    mk("s1", true);
    mk("s2", true);
    const third = mk("s3", true);
    const unverified = mk("s4", false);
    const bounded = small.size === 2 && small.lookup("s1") === null && small.lookup("s3") !== null && third.accepted && third.evictedSignature === "s1";
    const smallReload = BoundedExperienceLedger.deserialize(small.serialize());
    const ok = good.ok && !tamperResult.ok && !reorderResult.ok && bounded && !unverified.accepted && smallReload.ok;
    gates.push({
      gate: "V4",
      status: ok ? "PASS" : "FAIL",
      detail:
        "cold restart verified=" + String(good.ok) + "; tampered record rejected=" + String(!tamperResult.ok) + (tamperResult.ok ? "" : " (" + tamperResult.reason + ")") +
        "; reordered chain rejected=" + String(!reorderResult.ok) + "; capacity 2 enforced with deterministic eviction=" + String(bounded) +
        "; unverified admission rejected=" + String(!unverified.accepted) + "; bounded ledger reload verified=" + String(smallReload.ok),
    });
  }

  // V5 customer-readable evidence integrity
  {
    const sections = ["## What was shown", "## Measured CPU_LIVE results", "## Why Run 2 improved", "## Experience ledger", "## Scope and boundaries"];
    const hasSections = sections.every((s) => report.includes(s));
    const numbers = result.families.every((f) => report.includes(f.run1.totalComputeCostCpuMs.toFixed(3)) && report.includes(f.run2.totalComputeCostCpuMs.toFixed(3)));
    const banned = new RegExp("\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""), "i");
    const savings = /achieved savings|projected savings|guaranteed savings|savings of/i;
    const clean = !banned.test(report) && !savings.test(report) && !banned.test(JSON.stringify(bundle));
    const ok = hasSections && numbers && clean && report.includes(BOUNDARY_STRIP) && verifyEvidenceBundleSeal(bundle);
    gates.push({ gate: "V5", status: ok ? "PASS" : "FAIL", detail: "sections=" + String(hasSections) + " exactMeasuredNumbers=" + String(numbers) + " boundaryStripVerbatim=" + String(report.includes(BOUNDARY_STRIP)) + " cleanText=" + String(clean) + " bundleSeal=" + String(verifyEvidenceBundleSeal(bundle)) + " bundleSha256=" + bundle.bundleSha256 });
  }

  // V6 scope, sealed paths, hygiene
  {
    const changed = new Set<string>([
      ...gitLines(root, ["diff", "--name-only", "origin/main...HEAD"]),
      ...gitLines(root, ["diff", "--name-only", "HEAD"]),
      ...gitLines(root, ["ls-files", "--others", "--exclude-standard"]),
    ]);
    const sealedTouches = [...changed].filter((p) => SEALED_PREFIXES.some((s) => p === s || p.startsWith(s)));
    const unexpected = [...changed].filter((p) => !M180_FILES.includes(p));
    const apiOrMigration = [...changed].filter((p) => p.startsWith("src/app/api/") || p.startsWith("db/"));
    const bannedPattern = new RegExp("\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""), "i");
    const anyPattern = new RegExp(':\\s*' + ['an', 'y'].join('') + '\\b|\\bas\\s+' + ['an', 'y'].join('') + '\\b');
    const bannedHits: string[] = [];
    const anyHits: string[] = [];
    for (const rel of M180_FILES) {
      const abs = resolve(root, rel);
      if (!existsSync(abs)) continue;
      readFileSync(abs, "utf8").split(/\r?\n/).forEach((line, i) => {
        if (bannedPattern.test(line)) bannedHits.push(rel + ":" + String(i + 1));
        if (rel.endsWith(".ts") && anyPattern.test(line)) anyHits.push(rel + ":" + String(i + 1));
      });
    }
    const ok = sealedTouches.length === 0 && unexpected.length === 0 && apiOrMigration.length === 0 && bannedHits.length === 0 && anyHits.length === 0;
    gates.push({ gate: "V6", status: ok ? "PASS" : "FAIL", detail: "sealedTouches=" + sealedTouches.length + " unexpectedFiles=" + unexpected.length + (unexpected.length ? " [" + unexpected.join(",") + "]" : "") + " apiOrMigration=" + apiOrMigration.length + " bannedHits=" + bannedHits.length + " anyHits=" + anyHits.length });
  }

  // V7 determinism of structure: a second independent proof pass reproduces selection sources and delivered strategies
  {
    const second = runAutonomousOptimizationProof();
    const same = second.families.every((f, i) => {
      const a = result.families[i];
      return f.familyId === a.familyId && f.run1.selectionSource === a.run1.selectionSource && f.run2.selectionSource === a.run2.selectionSource && f.run2.deliveredVerification.expectedSha256 === a.run2.deliveredVerification.expectedSha256;
    });
    const improved2 = second.families.every((f) => f.run2ImprovedOverRun1 && f.ablationClearedReturnsToColdCost);
    gates.push({ gate: "V7", status: same && improved2 ? "PASS" : "FAIL", detail: "second pass same selection sources and reference digests=" + String(same) + "; second pass improved with ablation=" + String(improved2) });
  }

  const passed = gates.filter((g) => g.status === "PASS").length;
  if (jsonMode) {
    process.stdout.write(JSON.stringify({ contract: bundle.contract, gates, passed, total: gates.length, bundleSha256: bundle.bundleSha256 }, null, 2) + "\n");
  } else {
    console.log("=== M180 Autonomous Optimization Proof (" + bundle.contract + ") ===");
    console.log(report);
    for (const g of gates) console.log("[" + g.status + "] " + g.gate + ": " + g.detail);
    console.log("Gates passed: " + passed + "/" + gates.length);
  }
  process.exit(passed === gates.length ? 0 : 1);
}

main();
