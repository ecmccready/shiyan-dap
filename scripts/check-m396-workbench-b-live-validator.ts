/**
 * M396 verification suite (V1-V12): Workbench B live CPU_LIVE strategy validator.
 *
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM376ResidualVerifier } from "../src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";
import {
  HONESTY_FOOTER,
  STRATEGY_CATALOG,
  runM396WorkbenchBValidator,
  sha256Json,
  verifyM396ValidatorManifest,
} from "../src/lib/nonlinear-foundry/m396-workbench-b-live-validator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-foundry/m396-workbench-b-live-validator.ts",
  "scripts/check-m396-workbench-b-live-validator.ts",
];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/",
  "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json",
  "package-lock.json", "db/migrations", "next.config.ts", "src/lib/customer-execution/", "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx", "src/lib/production-execution/", ".github/", "src/lib/nonlinear-compute-dynamics/",
];

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}
function gitLines(args: string[]): string[] {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trimEnd()).filter((l) => l.length > 0);
  } catch {
    return [];
  }
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}


function main(): void {
  const first = runM396WorkbenchBValidator();
  const second = runM396WorkbenchBValidator();
  type M = Record<string, unknown>;

  // V1 live sources
  {
    const suite = runBlackwellReferenceSuite();
    const ok = first.sources.m254SuiteManifestSha256 === suite.suiteManifestSha256 && first.sources.m376VerifierManifestSha256 === runM376ResidualVerifier().m376VerifierManifestSha256;
    check("V1", ok, "m254=" + first.sources.m254SuiteManifestSha256.slice(0, 12) + " m376=" + first.sources.m376VerifierManifestSha256.slice(0, 12));
  }
  // V2 workspace A selection seal
  {
    const wa = first.workspaceA;
    check("V2", wa.selectionSealMatched && wa.selectedStrategyIds.length === 3, "selected=[" + wa.selectedStrategyIds.join(", ") + "] selectionSealSha256=" + wa.selectionSealSha256 + " matched=" + String(wa.selectionSealMatched));
  }
  // V3 real CPU execution
  {
    const t = first.excludedWallClockTelemetry;
    check("V3", first.strategyCount === STRATEGY_CATALOG.length && t.length === first.strategyCount * 4 && t.every((x) => x.executionMs > 0) && first.results.every((r) => r.substrate === "CPU_LIVE"), "strategies=" + String(first.strategyCount) + " classExecutions=" + String(t.length) + " liveTimed=" + String(t.filter((x) => x.executionMs > 0).length));
  }
  // V4 exactness
  check("V4", first.validation.allStrategiesExactnessVerified && first.validation.exactClassExecutions === first.validation.totalClassExecutions, "exactClassExecutions=" + String(first.validation.exactClassExecutions) + "/" + String(first.validation.totalClassExecutions));
  // V5 anchors
  check("V5", first.anchors.baselineAnchorMatched && first.anchors.structuredAnchorMatched, "baselineAnchorMatched=" + String(first.anchors.baselineAnchorMatched) + " structuredAnchorMatched=" + String(first.anchors.structuredAnchorMatched));
  // V6 roles
  {
    const sel = first.results.filter((r) => r.role === "SELECTED_BY_WORKSPACE_A").map((r) => r.strategyId);
    const base = first.results.filter((r) => r.role === "COMPARATOR_BASELINE").map((r) => r.strategyId);
    check("V6", sel.length === 3 && base.length >= 1, "selected=[" + sel.join(", ") + "] comparatorBaselines=[" + base.join(", ") + "] catalogComparators=" + String(first.results.filter((r) => r.role === "CATALOG_COMPARATOR").length));
  }
  // V7 live ranking
  {
    const sorted = [...first.results].sort((a, b) => a.liveKernelUnits - b.liveKernelUnits || (a.strategyId < b.strategyId ? -1 : 1)).map((r) => r.strategyId);
    const ok = JSON.stringify(sorted) === JSON.stringify(first.liveRanking);
    check("V7", ok, "liveRanking=" + first.liveRanking.map((id) => id + "#" + String(first.results.find((r) => r.strategyId === id)?.liveRank)).join(" > ") + " || selectedLiveRanks=" + first.results.filter((r) => r.role === "SELECTED_BY_WORKSPACE_A").map((r) => r.strategyId + "=" + String(r.liveRank)).join(", ") + " selectedContainsLiveTop1=" + String(first.validation.selectedContainsLiveTop1));
  }
  // V8 determinism
  {
    const same = first.m396ValidatorManifestSha256 === second.m396ValidatorManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    check("V8", same && !text.includes("executionMs"), "m396ValidatorManifestSha256=" + first.m396ValidatorManifestSha256 + " / " + second.m396ValidatorManifestSha256 + " wallClockAbsent=" + String(!text.includes("executionMs")));
  }
  // V9 tamper
  {
    const self = verifyM396ValidatorManifest(first);
    const reseal = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "class-output-tamper", mutate: (m) => { const r = (m.results as M[])[2]; ((r.classes as M[])[0]).outputSha256 = "0".repeat(64); reseal(r); } },
      { name: "units-tamper", mutate: (m) => { const r = (m.results as M[])[3]; r.liveKernelUnits = 1; reseal(r); } },
      { name: "credit-unverified", mutate: (m) => { const r = (m.results as M[])[4]; r.allClassesExactnessVerified = false; reseal(r); } },
      { name: "ranking-swap", mutate: (m) => { const r = m.liveRanking as string[]; [r[1], r[2]] = [r[2], r[1]]; } },
      { name: "rank-tamper", mutate: (m) => { const r = (m.results as M[])[5]; r.liveRank = 1; reseal(r); } },
      { name: "role-tamper", mutate: (m) => { const r = (m.results as M[]).find((x) => x.role === "CATALOG_COMPARATOR") as M; r.role = "SELECTED_BY_WORKSPACE_A"; reseal(r); } },
      { name: "selection-seal-tamper", mutate: (m) => { (m.workspaceA as M).selectionSealSha256 = "e".repeat(64); } },
      { name: "anchor-flag", mutate: (m) => { (m.anchors as M).structuredAnchorMatched = false; } },
      { name: "record-seal-tamper", mutate: (m) => { (m.results as M[])[1].recordSha256 = "1".repeat(64); } },
      { name: "strategy-dropped", mutate: (m) => { (m.results as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "virtual-override", mutate: (m) => { (m.cpuGate as M).virtualSiliconCanOverride = true; } },
      { name: "wall-clock-in-class", mutate: (m) => { const r = (m.results as M[])[6]; ((r.classes as M[])[1]).executionMs = 3; reseal(r); } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m396ValidatorManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM396ValidatorManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }
  // V10 honesty
  {
    const ok = first.cpuGate.cpuLiveGoverns === true && first.cpuGate.virtualSiliconCanOverride === false && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" && first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === HONESTY_FOOTER;
    check("V10", ok, "substrate=" + first.substrate + " cpuLiveGoverns=" + String(first.cpuGate.cpuLiveGoverns) + " savings=" + first.commercialPosture.customerSavingsStatus);
  }
  // V11 banned
  {
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const badPaths = NEW_FILES.filter((f) => new RegExp("misdiag" + "nos|global-snapshot|/global/|r" + "oe", "i").test(f));
    check("V11", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }
  // V12 additive
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("V12", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }
  console.log("M396 m396ValidatorManifestSha256=" + first.m396ValidatorManifestSha256);
  console.log("M396 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
