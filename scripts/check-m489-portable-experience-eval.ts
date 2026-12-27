/**
 * M489 verification gate: portable accumulated-experience evaluation product.
 *
 * Reproduce:
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m489-portable-experience-eval.ts
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  AETHEL_ASSET_NEW_FILES_M489,
  M489_CONTRACT,
  M489_CUSTOM_WIN_PROBE,
  M489_PORTABLE_PACK,
  isIntakeRejection,
  runM489PortableEvaluation,
  validateWorkloadIntake,
  verifyM489EvaluationReceipt,
  type M489EvaluationReceipt,
} from "../src/lib/aethel-asset/m489-portable-experience-eval";
import {
  handleM489ExperienceEvaluationGet,
  handleM489ExperienceEvaluationPost,
} from "../src/lib/aethel-asset/m489-experience-evaluation-api";

const ROOT = path.resolve(__dirname, "..");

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
  "README.md",
  "LICENSE",
  "package.json",
] as const;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}

function gitLines(args: string): string[] {
  return git(args)
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function ensureMergeBase(): string {
  try {
    git("rev-parse --verify origin/main");
  } catch {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "inherit" });
  }
  try {
    return git("merge-base origin/main HEAD").trim();
  } catch {
    execSync("git fetch --no-tags --unshallow origin || git fetch --no-tags --deepen=200 origin", {
      cwd: ROOT,
      stdio: "inherit",
    });
    return git("merge-base origin/main HEAD").trim();
  }
}

function cloneReceipt(receipt: M489EvaluationReceipt): Record<string, unknown> {
  return JSON.parse(JSON.stringify(receipt)) as Record<string, unknown>;
}

async function main(): Promise<void> {
  const started = Date.now();

  const oversized = validateWorkloadIntake({
    workloads: [
      {
        workloadId: "too-big",
        familyId: "int-matmul",
        size: 4096,
        seed: 1,
        role: "EXPERIENCE_WIN_CANDIDATE",
      },
    ],
  });
  assert.equal(isIntakeRejection(oversized), true, "oversized custom workload must fail closed");

  const unknownFamily = validateWorkloadIntake({
    workloads: [
      {
        workloadId: "bad-family",
        familyId: "gpu-kernel",
        size: 32,
        seed: 1,
        role: "EXPERIENCE_WIN_CANDIDATE",
      },
    ],
  });
  assert.equal(isIntakeRejection(unknownFamily), true, "unknown family must fail closed");

  const scratch = mkdtempSync(path.join(tmpdir(), "aethel-m489-gate-"));
  try {
    const customPath = path.join(scratch, "custom-workload.json");
    writeFileSync(
      customPath,
      JSON.stringify({
        workloads: M489_CUSTOM_WIN_PROBE,
        measuredRepeats: 3,
      }),
      "utf8",
    );
    const customIntake: unknown = JSON.parse(readFileSync(customPath, "utf8"));
    const customReceipt = runM489PortableEvaluation({
      intake: customIntake,
      boundaryMode: "FRESH_PROCESS_COLD_RESTART",
      repoRoot: ROOT,
      defaultRepeats: 3,
    });
    const customVerified = verifyM489EvaluationReceipt(customReceipt);
    assert.equal(customVerified.accepted, true, "custom receipt rejected: " + customVerified.rejectionCodes.join(","));
    assert.equal(customReceipt.boundaryMode, "FRESH_PROCESS_COLD_RESTART");
    assert.equal(customReceipt.boundaryVerified, true);
    assert.equal(customReceipt.parentPid !== customReceipt.evaluatorPid, true);
    assert.equal(customReceipt.allParity, true);
    assert.equal(customReceipt.allNonWinsBaselineRetained, true);
    assert.equal(customReceipt.nonWinCount >= 1, true, "custom pack must surface at least one non-win");
    assert.equal(customReceipt.honesty.billingWritesEnabled, false);
    assert.equal(customReceipt.honesty.autoBillingAllowed, false);
    assert.equal(customReceipt.honesty.autoMergeAllowed, false);
    assert.equal(customReceipt.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(customReceipt.honesty.acquisitionGateLabel, "LOCKED (0 of 5)");

    const customWin = customReceipt.results.find((r) => r.role === "EXPERIENCE_WIN_CANDIDATE");
    const customNonWin = customReceipt.results.find((r) => r.role === "HONEST_NON_WIN_CANDIDATE");
    assert.ok(customWin, "custom win candidate missing");
    assert.ok(customNonWin, "custom non-win candidate missing");
    assert.equal(customWin.armA.bitExactParity, true);
    assert.equal(customWin.armB.bitExactParity, true);
    assert.equal(customNonWin.baselineRetained, true);
    assert.equal(customNonWin.armB.selectedStrategyId, customNonWin.armA.selectedStrategyId);
    assert.equal(typeof customWin.costAccounting.fingerprintCpuMs, "number");
    assert.equal(typeof customWin.costAccounting.reloadCpuMs, "number");
    assert.equal(typeof customWin.costAccounting.netCostDeltaCpuMs, "number");
    assert.equal(
      customWin.verdict,
      "EXPERIENCE_ADVANTAGE_VERIFIED",
      "custom external workload must show persisted-experience advantage",
    );
    assert.equal(customWin.costAccounting.armBFullCostCpuMs < customWin.costAccounting.armAFullCostCpuMs, true);

    const portableReceipt = runM489PortableEvaluation({
      intake: { presetId: "portable-pack", measuredRepeats: 3 },
      boundaryMode: "STATELESS_FRESH_EVALUATOR_BOUNDARY",
      defaultRepeats: 3,
    });
    const portableVerified = verifyM489EvaluationReceipt(portableReceipt);
    assert.equal(portableVerified.accepted, true, "portable receipt rejected: " + portableVerified.rejectionCodes.join(","));
    assert.equal(portableReceipt.results.length, M489_PORTABLE_PACK.length);
    assert.equal(portableReceipt.nonWinCount >= 1, true);
    assert.equal(portableReceipt.allNonWinsBaselineRetained, true);
    const portableWins = portableReceipt.results.filter((r) => r.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED");
    assert.equal(portableWins.length >= 1, true, "portable pack must produce at least one experience win");

    const tamperedSeal = cloneReceipt(portableReceipt);
    tamperedSeal.receiptSha256 = "0".repeat(64);
    assert.equal(verifyM489EvaluationReceipt(tamperedSeal).accepted, false, "tampered seal must be rejected");
    assert.equal(
      verifyM489EvaluationReceipt(tamperedSeal).rejectionCodes.includes("REJECTED_RECEIPT_SEAL_MISMATCH"),
      true,
    );

    const fabricated = cloneReceipt(portableReceipt);
    const fabricatedResults = fabricated.results as Array<Record<string, unknown>>;
    fabricatedResults[0] = {
      ...fabricatedResults[0],
      verdict: "EXPERIENCE_ADVANTAGE_VERIFIED",
      costAccounting: {
        ...(fabricatedResults[0]!.costAccounting as Record<string, unknown>),
        netCostReductionPct: 99,
        armBFullCostCpuMs: 0,
      },
    };
    fabricated.winCount = portableReceipt.winCount + 1;
    assert.equal(verifyM489EvaluationReceipt(fabricated).accepted, false, "fabricated savings must be rejected");

    const parityBroken = cloneReceipt(portableReceipt);
    const parityResults = parityBroken.results as Array<Record<string, unknown>>;
    parityResults[0] = {
      ...parityResults[0],
      armB: { ...(parityResults[0]!.armB as Record<string, unknown>), bitExactParity: false },
    };
    parityBroken.allParity = false;
    assert.equal(verifyM489EvaluationReceipt(parityBroken).accepted, false, "parity mismatch must be rejected");

    const uncounted = cloneReceipt(portableReceipt);
    const uncountedResults = uncounted.results as Array<Record<string, unknown>>;
    const armB = uncountedResults[0]!.armB as Record<string, unknown>;
    uncountedResults[0] = {
      ...uncountedResults[0],
      armB: {
        ...armB,
        overhead: { ...(armB.overhead as Record<string, unknown>), totalFullCostCpuMs: 0 },
      },
    };
    assert.equal(verifyM489EvaluationReceipt(uncounted).accepted, false, "uncounted overhead must be rejected");

    const unknownStrategy = cloneReceipt(portableReceipt);
    const unknownResults = unknownStrategy.results as Array<Record<string, unknown>>;
    unknownResults[0] = {
      ...unknownResults[0],
      armB: { ...(unknownResults[0]!.armB as Record<string, unknown>), selectedStrategyId: "forged_strategy" },
    };
    assert.equal(verifyM489EvaluationReceipt(unknownStrategy).accepted, false, "unknown strategy must be rejected");

    const getRes = handleM489ExperienceEvaluationGet();
    assert.equal(getRes.status, 200);
    const getBody = (await getRes.json()) as Record<string, unknown>;
    assert.equal(getBody.ok, true);
    assert.equal(getBody.contract, M489_CONTRACT);

    const badPost = await handleM489ExperienceEvaluationPost(
      new Request("http://localhost/api/v1/orchestrator/experience-evaluation", {
        method: "POST",
        body: JSON.stringify({
          action: "evaluate",
          workloads: [{ workloadId: "x", familyId: "int-matmul", size: 9999, seed: 1, role: "EXPERIENCE_WIN_CANDIDATE" }],
        }),
      }),
    );
    assert.equal(badPost.status, 400);

    const verifyPost = await handleM489ExperienceEvaluationPost(
      new Request("http://localhost/api/v1/orchestrator/experience-evaluation", {
        method: "POST",
        body: JSON.stringify({ action: "verify", receipt: portableReceipt }),
      }),
    );
    assert.equal(verifyPost.status, 200);

    const routeSrc = readFileSync(path.join(ROOT, "src/app/api/v1/orchestrator/experience-evaluation/route.ts"), "utf8");
    assert.equal(/export\s+(async\s+)?function\s+GET\b/.test(routeSrc), true);
    assert.equal(/export\s+(async\s+)?function\s+POST\b/.test(routeSrc), true);
    for (const bannedExport of ["PUT", "PATCH", "DELETE", "validateWorkloadIntake", "runM489PortableEvaluation"]) {
      assert.equal(routeSrc.includes("export function " + bannedExport) || routeSrc.includes("export async function " + bannedExport), false);
    }
    const uiSrc = readFileSync(path.join(ROOT, "src/app/eval/page.tsx"), "utf8");
    assert.equal(uiSrc.includes("data-m489-eval-route"), true);
    const studioSrc = readFileSync(path.join(ROOT, "src/components/aethel-asset/PortableExperienceEvalStudio.tsx"), "utf8");
    assert.equal(studioSrc.includes("<details"), true);
    assert.equal(studioSrc.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), true);
    assert.equal(studioSrc.includes("LOCKED (0 of 5)"), true);
    assert.equal(studioSrc.includes('href="/asset"'), true);
    assert.equal(studioSrc.includes('href="/launch"'), true);

    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y>"),
    ];
    for (const rel of AETHEL_ASSET_NEW_FILES_M489) {
      if (rel === ".github/workflows/ci.yml") continue;
      const text = readFileSync(path.join(ROOT, rel), "utf8");
      for (const re of banned) {
        assert.equal(re.test(text), false, "banned pattern " + String(re) + " in " + rel);
      }
    }

    const mergeBase = ensureMergeBase();
    const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
    const changed = [
      ...gitLines("diff --name-only " + mergeBase),
      ...gitLines("ls-files --others --exclude-standard"),
    ].filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts");
    for (const f of changed) {
      for (const frozen of FROZEN_PREFIXES) {
        assert.equal(f === frozen || f.startsWith(frozen), false, "frozen path touched: " + f);
      }
    }
    if (!regressionMode) {
      const unexpected = changed.filter((f) => !(AETHEL_ASSET_NEW_FILES_M489 as readonly string[]).includes(f));
      assert.deepEqual(unexpected, [], "unexpected changed files: " + unexpected.join(", "));
    }

    console.log("M489 PASS: portable accumulated-experience evaluation product");
    console.log("  reproduce: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m489-portable-experience-eval.ts");
    console.log("  customReceiptSha256=" + customReceipt.receiptSha256);
    console.log("  customWinVerdict=" + customWin.verdict);
    console.log("  customNonWinReason=" + String(customNonWin.nonWinReason));
    console.log("  portableWinCount=" + String(portableReceipt.winCount) + " portableNonWinCount=" + String(portableReceipt.nonWinCount));
    console.log("  portableReceiptSha256=" + portableReceipt.receiptSha256);
    console.log("  elapsedMs=" + String(Date.now() - started));
    for (const row of portableReceipt.results) {
      console.log(
        [
          row.workloadId,
          row.verdict,
          "A=" + row.costAccounting.armAFullCostCpuMs.toFixed(4),
          "B=" + row.costAccounting.armBFullCostCpuMs.toFixed(4),
          "delta=" + row.costAccounting.netCostDeltaCpuMs.toFixed(4),
          row.nonWinReason ?? "",
        ].join("\t"),
      );
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
