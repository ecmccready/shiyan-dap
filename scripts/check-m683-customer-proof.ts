/**
 * M683 Customer Proof Kit check. Offline, no network.
 * Covers tampering, failed answers, no-win, redaction, search cost inclusion, unsupported host,
 * and the sealed demonstration proofs.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m683-customer-proof.ts
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  detectM683HostSupport,
  parseM683Config,
  runM683CustomerProof,
  sha256Hex,
  verifyM683ProofSeal,
  sealM683Proof,
  type M683Proof,
} from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof";
import { buildResultsProtocolSnapshot } from "../src/lib/autonomous-heterogeneous-compute/m679-results-protocol";
import { m683CanonicalJson, m683ProofBody } from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof-seal";

const ROOT = process.cwd();
let failures = 0;
function check(name: string, cond: boolean, detail = ""): void {
  if (cond) console.log("PASS [" + name + "]");
  else {
    failures += 1;
    console.error("FAIL [" + name + "]" + (detail ? ": " + detail : ""));
  }
}

const dir = mkdtempSync(path.join(tmpdir(), "m683-check-"));
const node = process.execPath;

function writeProgram(name: string, source: string): string {
  const p = path.join(dir, name);
  writeFileSync(p, source);
  return p;
}

// Programs: current sleeps a little; fast candidate is quicker; wrong candidate prints a bad answer.
const currentProg = writeProgram(
  "current.cjs",
  "const end = Date.now() + 180; while (Date.now() < end) {} console.log('ANSWER-OK');\n"
);
const fastProg = writeProgram(
  "fast.cjs",
  "const end = Date.now() + 40; while (Date.now() < end) {} console.log('ANSWER-OK');\n"
);
const sameProg = writeProgram(
  "same.cjs",
  "const end = Date.now() + 180; while (Date.now() < end) {} console.log('ANSWER-OK');\n"
);
const wrongProg = writeProgram(
  "wrong.cjs",
  "const end = Date.now() + 40; while (Date.now() < end) {} console.log('ANSWER-BAD');\n"
);
const checker = writeProgram(
  "checker.cjs",
  "let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>process.exit(s.includes('ANSWER-OK')?0:1));\n"
);

function config(candidates: string[], extra: Record<string, unknown> = {}) {
  return {
    title: "check",
    current: { id: "current", argv: [node, currentProg, "--secret-token-should-not-appear"], env: { M683_PRIVATE_ENV: "env-value-should-not-appear" } },
    candidates: candidates.map((p, i) => ({ id: "cand-" + (i + 1), argv: [node, p] })),
    answerCheck: { type: "command", argv: [node, checker] },
    repeats: { searchPairs: 3, confirmationPairs: 6 },
    timeBudgetMinutes: 10,
    seed: 42,
    ...extra,
  };
}

async function run(raw: unknown): Promise<M683Proof> {
  const { config: cfg, problems } = parseM683Config(raw, dir);
  if (!cfg) throw new Error("config problems: " + problems.join("; "));
  return runM683CustomerProof(cfg, sha256Hex(JSON.stringify(raw)));
}

function verifyCli(file: string): { code: number; out: string } {
  try {
    const out = execFileSync("npx", ["--yes", "tsx@4", "scripts/run-m683-customer-proof.ts", "--verify", file], {
      cwd: ROOT,
      encoding: "utf8",
    });
    return { code: 0, out };
  } catch (e) {
    const err = e as { status?: number; stdout?: string };
    return { code: err.status ?? 1, out: err.stdout ?? "" };
  }
}

async function main(): Promise<void> {
  const host = detectM683HostSupport();
  check("host detection reports this machine", typeof host.supported === "boolean");

  // Config rejects shell strings and bad shapes
  const bad = parseM683Config({ current: { argv: "python3 run.py" }, candidates: [], answerCheck: { type: "exit_zero" } }, dir);
  check("config requires argument arrays, not shell strings", bad.config === null && bad.problems.length > 0);

  // Unsupported host
  process.env.M683_TEST_UNSUPPORTED_HOST = "1";
  const unsupported = await run(config([fastProg]));
  delete process.env.M683_TEST_UNSUPPORTED_HOST;
  check("unsupported host is stated plainly", unsupported.host.supported === false && /Unsupported host/.test(unsupported.host.note));
  check("unsupported host measures nothing and keeps current", unsupported.verdict === "INCONCLUSIVE" && unsupported.recommendation === "KEEP_CURRENT" && unsupported.attempts.length === 0);
  check("unsupported proof seal verifies", verifyM683ProofSeal(unsupported as unknown as Record<string, unknown>));

  if (!host.supported) {
    console.log("Host unsupported; skipping live measurement tests.");
  } else {
    // Failed answer: fast but wrong candidate is never recommended
    const failed = await run(config([wrongProg]));
    check("failed answer check never recommends candidate", failed.recommendation === "KEEP_CURRENT" && failed.verdict !== "BETTER", failed.verdict);
    const failedSearch = failed.search.candidates[0];
    check("failed answer recorded on candidate", (failedSearch?.candidateAnswerFailures ?? 0) > 0);
    check("failed answer attempts charged in search cost", failed.fullCost.searchCoreMs > 0 && failed.fullCost.searchFailedAnswerCoreMs > 0);

    // No win: identical-speed candidate is not recommended
    const noWin = await run(config([sameProg]));
    check("no-win keeps current version", noWin.recommendation === "KEEP_CURRENT" && noWin.verdict !== "BETTER", noWin.verdict + " " + noWin.headline);
    check("no-win headline says keep current", /Keep your current version/.test(noWin.headline));

    // Search cost inclusion: total = precheck + search + confirmation
    const sum = noWin.fullCost.answerPrecheckCoreMs + noWin.fullCost.searchCoreMs + noWin.fullCost.confirmationCoreMs;
    check("full cost includes search cost", Math.abs(sum - noWin.fullCost.totalFullCostCoreMs) < 0.01 && noWin.fullCost.searchCoreMs > 0, sum + " vs " + noWin.fullCost.totalFullCostCoreMs);
    const attemptSum = noWin.attempts.reduce((s, a) => s + (a.current?.costCoreMs ?? 0) + (a.candidate?.costCoreMs ?? 0), 0);
    check("full cost equals every recorded attempt", Math.abs(attemptSum - noWin.fullCost.totalFullCostCoreMs) < 0.05, attemptSum + " vs " + noWin.fullCost.totalFullCostCoreMs);

    // Redaction
    const text = JSON.stringify(noWin);
    check("redaction: command arguments not stored by default", !text.includes("secret-token-should-not-appear") && !text.includes(currentProg));
    check("redaction: env values not stored", !text.includes("env-value-should-not-appear"));
    check("redaction: program output not stored", !text.includes("ANSWER-OK"));
    check("redaction: command recorded by hash", /^[0-9a-f]{64}$/.test(noWin.commands.current.argvSha256) && noWin.commands.argumentsIncluded === false);
    const opted = await run(config([sameProg], { privacy: { includeCommandArguments: true } }));
    check("opt-in includes arguments but still hides absolute paths", JSON.stringify(opted.commands.current.argv ?? []).includes("--secret-token-should-not-appear") && !JSON.stringify(opted.commands.current.argv ?? []).includes(dir));

    // Weak answer check label
    const weak = await run(config([sameProg], { answerCheck: { type: "exit_zero" } }));
    check("exit_zero labeled weak answer checking", weak.answerCheck.strength === "weak" && /Weak answer checking/.test(weak.answerCheck.label));

    // Tampering
    const proofPath = path.join(dir, "proof.json");
    writeFileSync(proofPath, JSON.stringify(noWin, null, 2));
    const ok = verifyCli(proofPath);
    check("verifier accepts sealed proof", ok.code === 0 && /SEAL OK/.test(ok.out), ok.out);
    const tampered = { ...noWin, verdict: "BETTER", recommendation: "CONSIDER_CANDIDATE" };
    const tamperedPath = path.join(dir, "tampered.json");
    writeFileSync(tamperedPath, JSON.stringify(tampered, null, 2));
    const badSeal = verifyCli(tamperedPath);
    check("verifier rejects tampered verdict", badSeal.code !== 0 && /SEAL MISMATCH|INVALID/.test(badSeal.out), badSeal.out);
    check("library rejects tampered proof", !verifyM683ProofSeal(tampered as unknown as Record<string, unknown>));

    // Seal is canonical: key order does not matter
    const reordered = JSON.parse(JSON.stringify(noWin)) as Record<string, unknown>;
    check("canonical seal independent of key order", sha256Hex(m683CanonicalJson(m683ProofBody(reordered))) === noWin.proofSha256);
    void sealM683Proof;
  }

  // Demonstration proofs committed
  for (const name of [
    "m683-demo-1-word-stats-proof.prefix-kit.json",
    "m683-demo-2-records-proof.prefix-kit.json",
    "m683-demo-1-word-stats-proof.json",
    "m683-demo-2-records-proof.json",
  ]) {
    const p = path.join(ROOT, "src/lib/autonomous-heterogeneous-compute/receipts", name);
    const proof = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>;
    check("demo proof sealed " + name, verifyM683ProofSeal(proof));
    check("demo proof labeled demonstration " + name, proof.demonstration === true);
    check("demo proof savings unmeasured " + name, proof.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");
  }

  // Source calls M675 rather than reimplementing measurement
  const lib = readFileSync(path.join(ROOT, "src/lib/autonomous-heterogeneous-compute/m683-customer-proof.ts"), "utf8");
  check("kit calls M675 paired comparison", lib.includes("runPairedCommandComparison(") && lib.includes("runArbitraryCommandTrial(") && lib.includes("planCoreReservation(") && lib.includes("waitForQuietHost("));
  check("kit does not spawn a shell", !/shell:\s*true/.test(lib) && !/execSync\(/.test(lib));
  check("kit makes no network calls", !/fetch\(|https?:\/\//.test(lib.replace(/https?:\/\/[^\s"]*schema/g, "")));

  const convert = readFileSync(path.join(ROOT, "src/app/workbench/convert/page.tsx"), "utf8");
  const convertLayout = readFileSync(path.join(ROOT, "src/app/workbench/convert/layout.tsx"), "utf8");
  const convertState = readFileSync(path.join(ROOT, "src/components/m683/M683ConvertState.tsx"), "utf8");
  check("original robotics convert page is preserved byte for byte", sha256Hex(convert) === "71417d0ea454f937483c77c66432b6b591985c50dc6cb434cfd55c0357c08c7f");
  check("convert layout mounts the empty state, then measured cost evidence",
    !convertLayout.includes('"use client"') &&
    /<M683ConvertState>\{children\}<\/M683ConvertState>[\s\S]*<MeasuredCostEvidencePanel \/>/.test(convertLayout));
  const emptyAt = convertState.indexOf("No accepted result yet");
  const detailsAt = convertState.indexOf("<details");
  check("convert page shows empty state before the robotics example", emptyAt >= 0 && detailsAt > emptyAt);
  check("robotics example is collapsed, labeled, and inert",
    /<details[^>]*>/.test(convertState) && !/<details[^>]*\bopen\b/.test(convertState) &&
    convertState.includes("Example only · Robotics vertical · not your result") &&
    /<div id="convert-robotics-example-content" inert[\s\S]*?>\s*\{children\}\s*<\/div>/.test(convertState));

  const registry = buildResultsProtocolSnapshot();
  const entries = registry.entries;
  check("kit demonstration is not a public registry entry", !entries.some((e) => e.milestone === "M683"));
  const wins = entries.filter((e) => e.evidenceClass === "measured_win");
  check("only public measured win is M660", wins.length === 1 && wins[0]?.id === "m660-llm-memory-vs-defaults", wins.map((e) => e.milestone).join(","));

  const proofLayout = readFileSync(path.join(ROOT, "src/app/workbench/proof/layout.tsx"), "utf8");
  check("proof viewer appears before existing proof content", /<M683CustomerProofViewer \/>\s*\{children\}/.test(proofLayout));

  const viewer = readFileSync(path.join(ROOT, "src/components/m683/M683CustomerProofViewer.tsx"), "utf8");
  check("viewer processes locally, no fetch", !viewer.includes("fetch("));
  check("viewer hides purchase when no improvement", viewer.includes("There is nothing to accept or purchase from this proof."));

  rmSync(dir, { recursive: true, force: true });
  if (failures > 0) {
    console.error("M683 customer proof check FAILED (" + failures + ")");
    process.exit(1);
  }
  console.log("M683 customer proof check PASSED");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
