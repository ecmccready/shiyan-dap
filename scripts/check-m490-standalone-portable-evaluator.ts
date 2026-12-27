/**
 * M490 verification gate: genuinely portable outside-the-repository evaluator.
 *
 * Packs the standalone package, unpacks it into an isolated /tmp directory,
 * runs a caller-supplied raw-data workload with only Node.js, and verifies
 * the receipt via the CLI and an independent node:crypto seal recomputation.
 *
 * Reproduce:
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m490-standalone-portable-evaluator.ts
 */
import assert from "node:assert/strict";
import { execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const PACKAGE_DIR = path.join(ROOT, "packages", "aethel-experience-evaluator");

const AETHEL_ASSET_NEW_FILES_M490: readonly string[] = Object.freeze([
  "packages/aethel-experience-evaluator/package.json",
  "packages/aethel-experience-evaluator/README.md",
  "packages/aethel-experience-evaluator/receipt.schema.json",
  "packages/aethel-experience-evaluator/workload.schema.json",
  "packages/aethel-experience-evaluator/src/kernels.mjs",
  "packages/aethel-experience-evaluator/src/evaluator.mjs",
  "packages/aethel-experience-evaluator/src/index.mjs",
  "packages/aethel-experience-evaluator/src/cli.mjs",
  "packages/aethel-experience-evaluator/src/fresh-instance.mjs",
  "packages/aethel-experience-evaluator/types/index.d.ts",
  "packages/aethel-experience-evaluator/examples/sample-workload.json",
  "packages/aethel-experience-evaluator/examples/verify-receipt.mjs",
  "docs/portable-evaluator-integration.md",
  "scripts/check-m490-standalone-portable-evaluator.ts",
  ".github/workflows/ci.yml",
]);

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
  "package-lock.json",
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

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(record[k])).join(",") + "}";
}

function independentSeal(receipt: Record<string, unknown>): string {
  const { receiptSha256: _ignored, ...body } = receipt;
  void _ignored;
  return createHash("sha256").update(canonicalJson(body), "utf8").digest("hex");
}

function makeRng(seed: number): { nextU32: () => number; int: (lo: number, hi: number) => number } {
  let s = seed >>> 0;
  const nextU32 = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  const next = (): number => nextU32() / 4294967296;
  const int = (lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
  return { nextU32, int };
}

function isolatedEnv(home: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: path.dirname(process.execPath) + ":/usr/bin:/bin",
    HOME: home,
    TMPDIR: home,
    NODE_PATH: "",
    NODE_OPTIONS: "",
  };
}

function runNode(cwd: string, args: readonly string[], home: string): { status: number; stdout: string; stderr: string } {
  const child = spawnSync(process.execPath, [...args], {
    cwd,
    encoding: "utf8",
    env: isolatedEnv(home),
  });
  return {
    status: child.status ?? 1,
    stdout: child.stdout ?? "",
    stderr: child.stderr ?? "",
  };
}

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walkFiles(full, acc);
    else acc.push(full);
  }
  return acc;
}

function buildRawWorkloadPack(): Record<string, unknown> {
  const sortRng = makeRng(49011);
  const sortData: number[] = [];
  for (let i = 0; i < 8192; i += 1) sortData.push(sortRng.nextU32() | 0);

  const convRng = makeRng(49014);
  const convA: number[] = [];
  const convB: number[] = [];
  for (let i = 0; i < 768; i += 1) {
    convA.push(convRng.int(0, 16777212));
    convB.push(convRng.int(0, 16777212));
  }

  const oodRng = makeRng(49099);
  const oodA: number[] = [];
  const oodB: number[] = [];
  for (let i = 0; i < 40 * 40; i += 1) {
    oodA.push(oodRng.int(-50000, 50000));
    oodB.push(oodRng.int(-50000, 50000));
  }

  return {
    schemaVersion: "m490-portable-workload-v1",
    measuredRepeats: 3,
    workloads: [
      {
        workloadId: "raw-int-sort-win",
        familyId: "int-sort",
        role: "EXPERIENCE_WIN_CANDIDATE",
        label: "Caller-supplied integer sort n=8192",
        payload: { kind: "vector", data: sortData },
      },
      {
        workloadId: "raw-modp-convolution-win",
        familyId: "modp-convolution",
        role: "EXPERIENCE_WIN_CANDIDATE",
        label: "Caller-supplied modular convolution n=768",
        payload: { kind: "poly-pair", a: convA, b: convB },
      },
      {
        workloadId: "raw-ood-matmul-nonwin",
        familyId: "int-matmul",
        role: "HONEST_NON_WIN_CANDIDATE",
        label: "Caller-supplied OOD matmul n=40",
        payload: { kind: "matrix-pair", n: 40, a: oodA, b: oodB },
      },
    ],
  };
}

function cloneReceipt(receipt: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(receipt)) as Record<string, unknown>;
}

function packAndUnpack(isolatedRoot: string): string {
  const pack = spawnSync("npm", ["pack", "--pack-destination", isolatedRoot], {
    cwd: PACKAGE_DIR,
    encoding: "utf8",
    env: { ...process.env, npm_config_fund: "false", npm_config_audit: "false" },
  });
  assert.equal(pack.status, 0, "npm pack failed: " + (pack.stderr || pack.stdout));
  const tarball = readdirSync(isolatedRoot).find((name) => name.endsWith(".tgz"));
  assert.ok(tarball, "npm pack produced no tarball");
  const extract = spawnSync("tar", ["-xzf", path.join(isolatedRoot, tarball), "-C", isolatedRoot], {
    encoding: "utf8",
  });
  assert.equal(extract.status, 0, "tar extract failed: " + (extract.stderr || extract.stdout));
  const unpacked = path.join(isolatedRoot, "package");
  assert.equal(existsSync(path.join(unpacked, "src", "cli.mjs")), true);
  return unpacked;
}

function assertZeroRepoImports(unpacked: string): void {
  const files = walkFiles(unpacked).filter((f) => f.endsWith(".mjs") || f.endsWith(".js") || f.endsWith(".json"));
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.equal(text.includes("shiyan-dap"), false, "packed file mentions shiyan-dap: " + file);
    assert.equal(/from\s+["']\.\.\/\.\.\/src\//.test(text), false, "packed file imports repo src: " + file);
    assert.equal(text.includes("node_modules"), false, "packed file references node_modules: " + file);
  }
  const pkg = JSON.parse(readFileSync(path.join(unpacked, "package.json"), "utf8")) as {
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
  };
  assert.equal(pkg.dependencies === undefined || Object.keys(pkg.dependencies).length === 0, true);
  assert.equal(pkg.optionalDependencies === undefined || Object.keys(pkg.optionalDependencies).length === 0, true);
}

function evaluateOnce(unpacked: string, isolatedRoot: string, runId: number): Record<string, unknown> {
  const workloadPath = path.join(isolatedRoot, "raw-workload-" + String(runId) + ".json");
  const receiptPath = path.join(isolatedRoot, "receipt-" + String(runId) + ".json");
  writeFileSync(workloadPath, JSON.stringify(buildRawWorkloadPack()), "utf8");
  const ran = runNode(
    unpacked,
    [path.join(unpacked, "src", "cli.mjs"), "run", "--input", workloadPath, "--receipt", receiptPath],
    isolatedRoot,
  );
  assert.equal(ran.status, 0, "out-of-repo run failed: " + ran.stderr + ran.stdout);
  const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as Record<string, unknown>;
  const cliVerify = runNode(unpacked, [path.join(unpacked, "src", "cli.mjs"), "verify", receiptPath], isolatedRoot);
  assert.equal(cliVerify.status, 0, "CLI verify failed: " + cliVerify.stderr + cliVerify.stdout);
  assert.equal(cliVerify.stdout.includes("accepted=true"), true);
  const independent = runNode(
    unpacked,
    [path.join(unpacked, "examples", "verify-receipt.mjs"), receiptPath],
    isolatedRoot,
  );
  assert.equal(independent.status, 0, "independent node:crypto verify failed: " + independent.stderr);
  assert.equal(independentSeal(receipt), receipt.receiptSha256, "independent canonical SHA-256 mismatch");
  return receipt;
}

function assertReceiptShape(receipt: Record<string, unknown>): {
  winCount: number;
  nonWinCount: number;
  results: Array<Record<string, unknown>>;
} {
  assert.equal(receipt.milestone, "M490");
  assert.equal(receipt.boundaryMode, "FRESH_PROCESS_COLD_RESTART");
  assert.equal(receipt.boundaryVerified, true);
  assert.equal(receipt.parentPid !== receipt.evaluatorPid, true);
  assert.equal(receipt.allParity, true);
  assert.equal(receipt.allNonWinsBaselineRetained, true);
  const honesty = receipt.honesty as Record<string, unknown>;
  assert.equal(honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(honesty.billingWritesEnabled, false);
  assert.equal(honesty.autoBillingAllowed, false);
  assert.equal(honesty.claimedAchievedSavings, false);
  const results = receipt.results as Array<Record<string, unknown>>;
  assert.equal(results.length, 3);
  const wins = results.filter((r) => r.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED");
  const nonWins = results.filter((r) => r.role === "HONEST_NON_WIN_CANDIDATE");
  assert.equal(wins.length >= 1, true, "raw-data pack must produce at least one verified win");
  assert.equal(nonWins.length, 1);
  assert.equal(nonWins[0]!.baselineRetained, true);
  const armA = nonWins[0]!.armA as Record<string, unknown>;
  const armB = nonWins[0]!.armB as Record<string, unknown>;
  assert.equal(armB.selectedStrategyId, armA.selectedStrategyId);
  return { winCount: wins.length, nonWinCount: Number(receipt.nonWinCount), results };
}

function main(): void {
  const started = Date.now();
  assert.equal(existsSync(PACKAGE_DIR), true, "standalone package directory missing");

  const isolatedRoot = mkdtempSync(path.join(tmpdir(), "aethel-m490-isolated-"));
  assert.equal(isolatedRoot.startsWith(ROOT), false, "isolated directory must sit outside the repository");
  try {
    const unpacked = packAndUnpack(isolatedRoot);
    assert.equal(unpacked.startsWith(ROOT), false);
    assertZeroRepoImports(unpacked);

    const packInfo = runNode(unpacked, [path.join(unpacked, "src", "cli.mjs"), "pack-info"], isolatedRoot);
    assert.equal(packInfo.status, 0, "pack-info failed: " + packInfo.stderr);
    assert.equal(packInfo.stdout.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), true);
    assert.equal(packInfo.stdout.includes("evaluateWorkloads"), true);

    const first = evaluateOnce(unpacked, isolatedRoot, 1);
    const firstShape = assertReceiptShape(first);
    const second = evaluateOnce(unpacked, isolatedRoot, 2);
    const secondShape = assertReceiptShape(second);
    assert.equal(firstShape.winCount >= 1, true);
    assert.equal(secondShape.winCount >= 1, true);
    assert.equal(firstShape.results.map((r) => r.role).join(","), secondShape.results.map((r) => r.role).join(","));

    const tampered = cloneReceipt(first);
    tampered.receiptSha256 = "0".repeat(64);
    const tamperedPath = path.join(isolatedRoot, "tampered.json");
    writeFileSync(tamperedPath, JSON.stringify(tampered), "utf8");
    const tamperedCli = runNode(unpacked, [path.join(unpacked, "src", "cli.mjs"), "verify", tamperedPath], isolatedRoot);
    assert.equal(tamperedCli.status !== 0, true, "tampered seal must be rejected");
    assert.equal(independentSeal(tampered) === tampered.receiptSha256, false);

    const fabricated = cloneReceipt(first);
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
    fabricated.winCount = Number(first.winCount) + 1;
    const fabricatedPath = path.join(isolatedRoot, "fabricated.json");
    writeFileSync(fabricatedPath, JSON.stringify(fabricated), "utf8");
    const fabricatedCli = runNode(
      unpacked,
      [path.join(unpacked, "src", "cli.mjs"), "verify", fabricatedPath],
      isolatedRoot,
    );
    assert.equal(fabricatedCli.status !== 0, true, "fabricated savings must be rejected");

    const parityBroken = cloneReceipt(first);
    const parityResults = parityBroken.results as Array<Record<string, unknown>>;
    parityResults[0] = {
      ...parityResults[0],
      armB: { ...(parityResults[0]!.armB as Record<string, unknown>), bitExactParity: false },
    };
    parityBroken.allParity = false;
    const parityPath = path.join(isolatedRoot, "parity.json");
    writeFileSync(parityPath, JSON.stringify(parityBroken), "utf8");
    const parityCli = runNode(unpacked, [path.join(unpacked, "src", "cli.mjs"), "verify", parityPath], isolatedRoot);
    assert.equal(parityCli.status !== 0, true, "parity mismatch must be rejected");

    const uncounted = cloneReceipt(first);
    const uncountedResults = uncounted.results as Array<Record<string, unknown>>;
    const armB = uncountedResults[0]!.armB as Record<string, unknown>;
    uncountedResults[0] = {
      ...uncountedResults[0],
      armB: {
        ...armB,
        overhead: { ...(armB.overhead as Record<string, unknown>), totalFullCostCpuMs: 0 },
      },
    };
    const uncountedPath = path.join(isolatedRoot, "uncounted.json");
    writeFileSync(uncountedPath, JSON.stringify(uncounted), "utf8");
    const uncountedCli = runNode(unpacked, [path.join(unpacked, "src", "cli.mjs"), "verify", uncountedPath], isolatedRoot);
    assert.equal(uncountedCli.status !== 0, true, "uncounted overhead must be rejected");

    const unknownStrategy = cloneReceipt(first);
    const unknownResults = unknownStrategy.results as Array<Record<string, unknown>>;
    unknownResults[0] = {
      ...unknownResults[0],
      armB: { ...(unknownResults[0]!.armB as Record<string, unknown>), selectedStrategyId: "forged_strategy" },
    };
    const unknownPath = path.join(isolatedRoot, "unknown-strategy.json");
    writeFileSync(unknownPath, JSON.stringify(unknownStrategy), "utf8");
    const unknownCli = runNode(unpacked, [path.join(unpacked, "src", "cli.mjs"), "verify", unknownPath], isolatedRoot);
    assert.equal(unknownCli.status !== 0, true, "unknown strategy must be rejected");

    const malformedPath = path.join(isolatedRoot, "malformed.json");
    writeFileSync(
      malformedPath,
      JSON.stringify({
        workloads: [
          {
            workloadId: "bad",
            familyId: "int-matmul",
            size: 9999,
            seed: 1,
            role: "EXPERIENCE_WIN_CANDIDATE",
          },
        ],
      }),
      "utf8",
    );
    const malformed = runNode(
      unpacked,
      [path.join(unpacked, "src", "cli.mjs"), "run", "--input", malformedPath, "--receipt", path.join(isolatedRoot, "nope.json")],
      isolatedRoot,
    );
    assert.equal(malformed.status !== 0, true, "malformed external input must fail closed");

    const sdkProbe = path.join(isolatedRoot, "sdk-probe.mjs");
    writeFileSync(
      sdkProbe,
      [
        'import { evaluateWorkloads, verifyReceipt, computeCanonicalReceiptSha256 } from "./package/src/index.mjs";',
        'import { readFileSync } from "node:fs";',
        'const intake = JSON.parse(readFileSync("./raw-workload-1.json", "utf8"));',
        "const receipt = evaluateWorkloads(intake);",
        "const verdict = verifyReceipt(receipt);",
        "if (!verdict.accepted) { console.error(verdict.rejectionCodes.join(',')); process.exit(1); }",
        "if (computeCanonicalReceiptSha256(receipt) !== receipt.receiptSha256) process.exit(1);",
        'console.log("sdk-ok winCount=" + String(receipt.winCount));',
      ].join("\n"),
      "utf8",
    );
    const sdk = runNode(isolatedRoot, [sdkProbe], isolatedRoot);
    assert.equal(sdk.status, 0, "SDK probe failed: " + sdk.stderr + sdk.stdout);
    assert.equal(sdk.stdout.includes("sdk-ok"), true);

    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y>"),
    ];
    for (const rel of AETHEL_ASSET_NEW_FILES_M490) {
      if (rel === ".github/workflows/ci.yml") continue;
      const text = readFileSync(path.join(ROOT, rel), "utf8");
      for (const re of banned) {
        assert.equal(re.test(text), false, "banned pattern " + String(re) + " in " + rel);
      }
    }

    const readme = readFileSync(path.join(PACKAGE_DIR, "README.md"), "utf8");
    assert.equal(readme.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), true);
    assert.equal(readme.includes("billingWritesEnabled: false"), true);
    assert.equal(readme.includes("autoBillingAllowed: false"), true);
    assert.equal(readme.includes("node:crypto"), true);
    assert.equal(readme.includes("/api/v1/orchestrator/experience-evaluation"), true);
    assert.equal(existsSync(path.join(PACKAGE_DIR, "receipt.schema.json")), true);
    assert.equal(existsSync(path.join(PACKAGE_DIR, "workload.schema.json")), true);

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
      const unexpected = changed.filter((f) => !(AETHEL_ASSET_NEW_FILES_M490 as readonly string[]).includes(f));
      assert.deepEqual(unexpected, [], "unexpected changed files: " + unexpected.join(", "));
    }

    console.log("M490 PASS: standalone out-of-repo portable evaluator");
    console.log("  reproduce: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m490-standalone-portable-evaluator.ts");
    console.log("  isolatedRoot=" + isolatedRoot);
    console.log("  receiptSha256=" + String(first.receiptSha256));
    console.log("  independentSeal=" + independentSeal(first));
    console.log("  winCount=" + String(first.winCount) + " nonWinCount=" + String(first.nonWinCount));
    console.log("  elapsedMs=" + String(Date.now() - started));
    for (const row of firstShape.results) {
      const cost = row.costAccounting as Record<string, number>;
      console.log(
        [
          String(row.workloadId),
          String(row.verdict),
          "A=" + cost.armAFullCostCpuMs.toFixed(4),
          "B=" + cost.armBFullCostCpuMs.toFixed(4),
          String(row.nonWinReason ?? ""),
        ].join("\t"),
      );
    }
  } finally {
    rmSync(isolatedRoot, { recursive: true, force: true });
  }
}

main();
