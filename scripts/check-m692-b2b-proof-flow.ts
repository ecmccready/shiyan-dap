/**
 * M692 B2B proof flow check. Offline, no network, no measurement runs.
 * Covers the buyer view of sealed proofs: old receipts, tampered and malformed files,
 * free-tool winner, free-tool tie, no free option, the three choices, the recheck reminder,
 * and every zero success-fee case of the proposed customer pricing rule.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m692-b2b-proof-flow.ts
 * Mutation mode (used by this check on itself): M692_MODULE_DIR=<dir> loads edited copies.
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  verifyM683ProofSeal,
  sealM683Proof,
  parseM683Config,
} from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof";
import { m683ProofShapeProblems } from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof-seal";

const ROOT = process.cwd();
const MODULE_DIR = process.env.M692_MODULE_DIR ?? path.join(ROOT, "src/lib/autonomous-heterogeneous-compute");
const RUNS = process.env.M692_RUNS_DIR ?? "/workspace/m692-artifacts/runs";

type Obj = Record<string, unknown>;
let failures = 0;
function check(name: string, cond: boolean, detail = ""): void {
  if (cond) console.log("PASS [" + name + "]");
  else {
    failures += 1;
    console.error("FAIL [" + name + "]" + (detail ? ": " + detail : ""));
  }
}

function load(name: string): Obj {
  return JSON.parse(readFileSync(path.join(ROOT, "src/lib/autonomous-heterogeneous-compute/receipts", name), "utf8")) as Obj;
}

function loadRun(name: string): Obj | null {
  const p = path.join(RUNS, name);
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as Obj) : null;
}

function reseal(p: Obj): Obj {
  const body: Obj = { ...p };
  delete body.proofSha256;
  return sealM683Proof(body as never) as unknown as Obj;
}

async function main(): Promise<void> {
  const view = (await import(pathToFileURL(path.join(MODULE_DIR, "m692-proof-view.ts")).href)) as typeof import("../src/lib/autonomous-heterogeneous-compute/m692-proof-view");
  const pricing = (await import(pathToFileURL(path.join(MODULE_DIR, "m692-customer-pricing.ts")).href)) as typeof import("../src/lib/autonomous-heterogeneous-compute/m692-customer-pricing");
  const { buildM692ProofView, buildM692RecheckIcs } = view;
  const { computeM692CustomerPricing } = pricing;

  const viewOf = (p: unknown) => {
    const shape = m683ProofShapeProblems(p);
    const sealed = shape.length === 0 && verifyM683ProofSeal(p as Obj);
    return buildM692ProofView(p, sealed, shape);
  };

  // ---- Old sealed receipts: still verify, and read as "no free option was tested" ----
  const oldNames = [
    "m683-demo-1-word-stats-proof.prefix-kit.json",
    "m683-demo-2-records-proof.prefix-kit.json",
    "m683-demo-1-word-stats-proof.json",
    "m683-demo-2-records-proof.json",
  ];
  for (const name of oldNames) {
    const p = load(name);
    check("old receipt seal verifies: " + name, verifyM683ProofSeal(p));
    const v = viewOf(p);
    check("old receipt trusted: " + name, v.trusted);
    check("old receipt keeps its verdict: " + name, v.verdict === p.verdict, String(v.verdict) + " vs " + String(p.verdict));
    check("old receipt: no free option was tested, source not inferred: " + name,
      v.freeTool?.state === "NOT_TESTED" && (v.freeTool?.sentence ?? "").startsWith("No free option was tested."));
    check("old receipt: lead comparison present when confirmed: " + name, (p.confirmation === null) === (v.vsCurrent === null));
    const adopt = v.choices.find((c) => c.id === "adopt");
    const expectAdopt = p.verdict === "BETTER" && p.recommendation === "CONSIDER_CANDIDATE" && p.confirmation !== null;
    check("old receipt adopt availability follows verdict: " + name, adopt?.available === expectAdopt);
  }
  const oldBetter = viewOf(load("m683-demo-1-word-stats-proof.json"));
  check("old BETTER receipt headline meaning unchanged", oldBetter.vsCurrent?.verdict === "BETTER" && /faster than your setup today/.test(oldBetter.vsCurrent.sentence));
  const oldNoDiff = viewOf(load("m683-demo-2-records-proof.json"));
  check("old no-difference receipt recommends keep", oldNoDiff.choices.find((c) => c.id === "keep")?.recommended === true && oldNoDiff.adoptAvailable === false);
  check("keep is always available", [oldBetter, oldNoDiff].every((v) => v.choices.find((c) => c.id === "keep")?.available === true));
  check("adopt links to acceptance only when available", oldBetter.choices.find((c) => c.id === "adopt")?.href === "/workbench/acceptance" && oldNoDiff.choices.find((c) => c.id === "adopt")?.href === null);
  check("adopt not offered gives a plain reason", /^Not offered:/.test(oldNoDiff.choices.find((c) => c.id === "adopt")?.reason ?? ""));

  // ---- Tampered and malformed ----
  const tampered = { ...load("m683-demo-2-records-proof.json"), verdict: "BETTER", recommendation: "CONSIDER_CANDIDATE" };
  const tv = viewOf(tampered);
  check("tampered file is not trusted", tv.trusted === false);
  check("tampered file hides verdict", tv.verdict === null && tv.verdictLabel === null);
  check("tampered file hides numbers", tv.vsCurrent === null && tv.fullCost === null && tv.freeTool === null);
  check("tampered file offers no choices, no adopt, no fee", tv.choices.length === 0 && tv.adoptAvailable === false);
  check("tampered file shows the warning", /Seal does not match/.test(tv.warning ?? ""));
  const tamperedCost = load("m683-demo-1-word-stats-proof.json");
  (tamperedCost.fullCost as Obj).totalFullCostCoreMs = 1;
  check("tampered cost hides numbers", viewOf(tamperedCost).fullCost === null && viewOf(tamperedCost).trusted === false);
  const malformed = viewOf({ schema: "nope" });
  check("malformed file hides verdict and choices", malformed.trusted === false && malformed.verdict === null && malformed.choices.length === 0);
  const notJson = buildM692ProofView(null, false, ["not json"]);
  check("unreadable file hides verdict and choices", notJson.trusted === false && notJson.verdict === null && notJson.choices.length === 0);

  // ---- Labelled free-tool runs (demonstration runs on this Linux box, if present) ----
  const fw = loadRun("free-winner.proof.json");
  const svf = loadRun("shiyan-vs-free.proof.json");
  const nf = loadRun("no-free.proof.json");
  if (fw && svf && nf) {
    for (const [n, p] of [["free-winner", fw], ["shiyan-vs-free", svf], ["no-free", nf]] as const) {
      check("labelled run seal verifies: " + n, verifyM683ProofSeal(p));
      check("labelled run is a demonstration: " + n, p.demonstration === true);
    }
    const fwv = viewOf(fw);
    check("free-tool winner says the free tool supplied the alternative",
      fwv.freeTool?.state === "FREE_TOOL_SUPPLIED_WINNER" && /supplied by the free tool/.test(fwv.freeTool.sentence) && /not beating free tools/.test(fwv.freeTool.sentence));
    check("free-tool winner is still adoptable on its own merits vs current setup", fwv.verdict !== "BETTER" || fwv.adoptAvailable);

    const sv = viewOf(svf);
    check("shiyan candidate vs free option compared head to head", sv.freeTool?.state === "COMPARED" && sv.freeTool.alternativeVsFreeTool !== null);
    const fc = svf.fullCost as Obj;
    const sum = Number(fc.answerPrecheckCoreMs) + Number(fc.searchCoreMs) + Number(fc.confirmationCoreMs) + Number(fc.freeToolComparisonCoreMs);
    check("free-tool confirmation cost is charged in full cost", Number(fc.freeToolComparisonCoreMs) > 0 && Math.abs(sum - Number(fc.totalFullCostCoreMs)) < 0.05, sum + " vs " + String(fc.totalFullCostCoreMs));
    const attempts = svf.attempts as Obj[];
    const attemptSum = attempts.reduce((s, a) => s + Number((a.current as Obj | null)?.costCoreMs ?? 0) + Number((a.candidate as Obj | null)?.costCoreMs ?? 0), 0);
    check("full cost equals every recorded attempt including free-tool runs", Math.abs(attemptSum - Number(fc.totalFullCostCoreMs)) < 0.05);
    check("free-tool runs are fresh confirmation runs, separate from search",
      attempts.some((a) => a.phase === "free_tool_confirmation") && attempts.some((a) => a.phase === "free_tool_head_to_head"));
    const ftRec = svf.freeToolComparison as Obj;
    check("free option confirmed with confirmation-grade pairs", Number((ftRec.freeToolVsCurrent as Obj).cleanPairs) >= 6);

    const nv = viewOf(nf);
    check("labelled sources without a free tool: no free option was tested", nv.freeTool?.state === "NOT_TESTED" && (nv.freeTool.sentence ?? "").startsWith("No free option was tested."));

    // Tampering a labelled proof hides the free-tool result too
    const t2 = { ...svf, freeToolComparison: { ...(svf.freeToolComparison as Obj), status: "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE" } };
    check("tampered labelled proof hides free-tool result", viewOf(t2).trusted === false && viewOf(t2).freeTool === null);
  } else {
    console.log("NOTE: labelled demonstration runs not found in " + RUNS + "; labelled-run cases skipped.");
  }

  // SYNTHETIC cases: derived from a committed demo receipt with invented comparison values.
  // These are not measurements. They always run, including in CI, without local demo runs.
  {
    const baseBetter = load("m683-demo-1-word-stats-proof.json");
    const bc = baseBetter.confirmation as Obj;
    const equalChannel = { currentMedian: 400, candidateMedian: 400, medianPairedDiffPct: 0 };
    const synthComparison = (verdict: string, aFails = 0) => ({
      m675Verdict: verdict,
      m675VerdictReasons: ["SYNTHETIC"],
      cleanPairs: 8,
      excludedAttempts: 0,
      rerunAttempts: 0,
      ciLowPct: verdict === "BETTER" ? -30 : verdict === "WORSE" ? 10 : -1,
      ciHighPct: verdict === "BETTER" ? -20 : verdict === "WORSE" ? 30 : 1,
      speed: verdict === "NO_CLEAR_DIFFERENCE" ? equalChannel : { currentMedian: 400, candidateMedian: verdict === "BETTER" ? 300 : 500, medianPairedDiffPct: verdict === "BETTER" ? -25 : 25 },
      cpuTime: equalChannel,
      peakMemoryKb: equalChannel,
      sideAAnswerFailures: aFails,
      sideBAnswerFailures: 0,
      verdict,
    });
    const synthetic = (head: Obj | null, supplied = false): Obj => reseal({
      ...baseBetter,
      title: "SYNTHETIC M692 test case, not a measurement",
      freeToolComparison: {
        version: "m692-free-tool-comparison.v1",
        declaredSources: [],
        freeToolCandidateIds: ["synthetic-free"],
        bestFreeToolCandidateId: "synthetic-free",
        bestFreeToolLabel: "Synthetic free option",
        bestFreeToolName: "Synthetic free tool",
        status: supplied ? "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE" : "FREE_TOOL_CONFIRMED",
        notRunReason: null,
        freeToolVsCurrent: { ...synthComparison("BETTER"), candidateId: "synthetic-free" },
        provenAlternativeVsFreeTool: head,
        bestFreeToolIsProvenAlternative: supplied,
        provenAlternativeSource: supplied ? "free_tool" : "shiyan",
      },
    });
    const tieV = viewOf(synthetic(synthComparison("NO_CLEAR_DIFFERENCE")));
    check("SYNTHETIC free-tool tie reads as no clear difference, never a win",
      tieV.trusted && tieV.freeTool?.state === "COMPARED" &&
      tieV.freeTool.alternativeVsFreeTool?.verdict === "NO_CLEAR_DIFFERENCE" &&
      tieV.freeTool.alternativeVsFreeTool.verdictLabel === "No clear difference" &&
      /^No clear difference/.test(tieV.freeTool.sentence) && !/faster|slower|beat|won|win/i.test(tieV.freeTool.sentence),
      tieV.freeTool?.sentence);
    check("SYNTHETIC tie against free tool leaves the separate customer verdict unchanged",
      tieV.verdict === "BETTER" && tieV.adoptAvailable);
    const winV = viewOf(synthetic(synthComparison("BETTER")));
    check("SYNTHETIC head-to-head win is reported only for a BETTER head-to-head",
      /fresh head-to-head runs, the proven alternative was faster than/.test(winV.freeTool?.sentence ?? ""));
    const lossV = viewOf(synthetic(synthComparison("WORSE")));
    check("SYNTHETIC head-to-head loss is reported as slower",
      /the proven alternative was slower than/.test(lossV.freeTool?.sentence ?? ""));
    const failedV = viewOf(synthetic(synthComparison("BETTER", 1)));
    check("SYNTHETIC failed answer in head-to-head never reads as a win",
      /answer check failed/.test(failedV.freeTool?.sentence ?? "") && !/was faster/.test(failedV.freeTool?.sentence ?? ""));
    const suppliedV = viewOf(synthetic(null, true));
    check("SYNTHETIC free-tool winner is disclosed and is not a win over free tools",
      suppliedV.trusted && suppliedV.freeToolSuppliedWinner &&
      /supplied by the free tool/.test(suppliedV.freeTool?.sentence ?? "") &&
      /not beating free tools/.test(suppliedV.freeTool?.sentence ?? ""));

    const missingCount: Obj = { ...bc };
    delete missingCount.candidateAnswerFailures;
    const badFields: Array<[string, Obj]> = [
      ["missing answer-failure count", { ...baseBetter, confirmation: missingCount }],
      ["negative answer-failure count", { ...baseBetter, confirmation: { ...bc, candidateAnswerFailures: -1 } }],
      ["text answer-failure count", { ...baseBetter, confirmation: { ...bc, currentAnswerFailures: "0" } }],
      ["missing full cost", { ...baseBetter, fullCost: null }],
      ["invalid measurement", { ...baseBetter, confirmation: { ...bc, speed: { currentMedian: "fast", candidateMedian: 1, medianPairedDiffPct: 0 } } }],
      ["unknown free-tool status", { ...baseBetter, freeToolComparison: { ...((synthetic(null).freeToolComparison) as Obj), status: "UNKNOWN" } }],
      ["malformed free-tool record", { ...baseBetter, freeToolComparison: "free" }],
      ["minimal sealed object", { schema: baseBetter.schema, verdict: "BETTER", recommendation: "CONSIDER_CANDIDATE" }],
    ];
    for (const [name, bad] of badFields) {
      const v = viewOf(reseal(bad));
      check("SYNTHETIC sealed malformed file hides verdict and numbers: " + name,
        !v.trusted && v.verdict === null && v.vsCurrent === null && v.fullCost === null &&
        v.freeTool === null && v.choices.length === 0 && !v.adoptAvailable);
    }
  }

  // Synthetic sealed labelled proofs for states that do not depend on a live run.
  const baseBetter = load("m683-demo-1-word-stats-proof.json");
  const notRun = reseal({
    ...baseBetter,
    freeToolComparison: {
      version: "m692-free-tool-comparison.v1",
      declaredSources: [],
      freeToolCandidateIds: ["x"],
      bestFreeToolCandidateId: "x",
      bestFreeToolLabel: "x",
      bestFreeToolName: null,
      status: "NOT_RUN",
      notRunReason: "The time budget ran out before the free option could be confirmed.",
      freeToolVsCurrent: null,
      provenAlternativeVsFreeTool: null,
      bestFreeToolIsProvenAlternative: false,
    },
  });
  const nrv = viewOf(notRun);
  check("free option listed but not confirmed is not treated as evidence", nrv.freeTool?.state === "NOT_CONFIRMED" && /not evidence/.test(nrv.freeTool.sentence));

  // Answer failures block adopt
  const failedAns = reseal({
    ...baseBetter,
    confirmation: { ...(baseBetter.confirmation as Obj), candidateAnswerFailures: 1 },
  });
  check("answer failure blocks adopt", viewOf(failedAns).adoptAvailable === false);

  // Config labels
  const cfgOk = parseM683Config({
    current: { argv: ["true"] },
    candidates: [{ argv: ["true"], source: "free_tool", sourceTool: "Optuna" }],
    answerCheck: { type: "exit_zero" },
  }, ROOT);
  check("config accepts optional source labels", cfgOk.config !== null && cfgOk.config.candidates[0]?.source === "free_tool" && cfgOk.config.candidates[0]?.sourceTool === "Optuna");
  const cfgBad = parseM683Config({
    current: { argv: ["true"] },
    candidates: [{ argv: ["true"], source: "guessed" }],
    answerCheck: { type: "exit_zero" },
  }, ROOT);
  check("config rejects unknown source labels", cfgBad.config === null);
  const cfgNone = parseM683Config({ current: { argv: ["true"] }, candidates: [{ argv: ["true"] }], answerCheck: { type: "exit_zero" } }, ROOT);
  check("config without labels stays unlabelled", cfgNone.config !== null && cfgNone.config.candidates[0]?.source === undefined);

  // Recheck reminder
  const ics = buildM692RecheckIcs("monthly", new Date(Date.UTC(2026, 11, 29)));
  check("ics reminder is a calendar with monthly repeat", /BEGIN:VCALENDAR/.test(ics) && /RRULE:FREQ=MONTHLY;INTERVAL=1/.test(ics) && /DTSTART;VALUE=DATE:20270129/.test(ics));
  const icsQ = buildM692RecheckIcs("quarterly", new Date(Date.UTC(2026, 11, 29)));
  check("ics quarterly repeat and reminder-only wording", /INTERVAL=3/.test(icsQ) && /Nothing runs automatically/.test(icsQ) && /run-m683-customer-proof/.test(icsQ));

  // ---- Pricing ----
  const good = {
    sealMatches: true,
    confirmed: true,
    verdict: "BETTER",
    answerFailures: 0,
    answerCheckStrength: "customer_defined",
    successFeeOptIn: true,
    successFeeRate: 0.2,
    engagementFeeAgreed: 1000,
    customerCostPerCoreMs: 0.001,
    currentCostPerRunCoreMs: 100,
    alternativeCostPerRunCoreMs: 50,
    fullCostCoreMs: 1000,
    futureRunsCompleted: 100,
    freeToolSuppliedWinner: false,
  };
  const ok = computeM692CustomerPricing(good);
  check("eligible success fee = rate x net verified saving vs current setup", ok.successFeeReason === "SUCCESS_FEE_ON_NET_VERIFIED_SAVING" && Math.abs(ok.successFee - 0.2 * (100 * 50 - 1000) * 0.001) < 1e-9, String(ok.successFee));
  check("engagement fee is the agreed amount", ok.engagementFeeAmount === 1000 && ok.engagementFeeOwed);
  check("pricing flags: no billing writes, no auto billing, human agreement", ok.billingWritesEnabled === false && ok.autoBillingAllowed === false && ok.humanAgreementRequired === true && ok.proposedRuleOnly === true);
  const freeWin = computeM692CustomerPricing({ ...good, freeToolSuppliedWinner: true });
  check("free tool supplying the winner does not zero the success fee, and is disclosed", freeWin.successFee === ok.successFee && freeWin.successFee > 0 && /free tool/.test(freeWin.disclosure ?? ""));
  const noFee = computeM692CustomerPricing({ ...good, engagementFeeAgreed: null });
  check("engagement fee never invented", noFee.engagementFeeAmount === null && /agreed in writing/.test(noFee.engagementFeeNote));
  const worseVerdictFee = computeM692CustomerPricing({ ...good, verdict: "WORSE" });
  check("engagement fee owed whatever the verdict", worseVerdictFee.engagementFeeAmount === 1000 && worseVerdictFee.successFee === 0);

  const zeroCases: Array<[string, Record<string, unknown>, string]> = [
    ["unverified", { confirmed: false }, "UNVERIFIED"],
    ["seal mismatch", { sealMatches: false }, "SEAL_MISMATCH"],
    ["failed answer check", { answerFailures: 1 }, "FAILED_ANSWER_CHECK"],
    ["no clear difference", { verdict: "NO_CLEAR_DIFFERENCE" }, "VERDICT_NOT_BETTER"],
    ["worse", { verdict: "WORSE" }, "VERDICT_NOT_BETTER"],
    ["inconclusive", { verdict: "INCONCLUSIVE" }, "VERDICT_NOT_BETTER"],
    ["weak exit_zero checking", { answerCheckStrength: "weak" }, "WEAK_ANSWER_CHECK"],
    ["no customer cost basis", { customerCostPerCoreMs: null }, "NO_CUSTOMER_COST_BASIS"],
    ["not opted in", { successFeeOptIn: false }, "NOT_OPTED_IN"],
    ["before payback", { futureRunsCompleted: 5 }, "BEFORE_PAYBACK"],
    ["payback unknown", { futureRunsCompleted: null }, "BEFORE_PAYBACK"],
    ["no rate agreed", { successFeeRate: null }, "NO_SUCCESS_FEE_RATE_AGREED"],
  ];
  for (const [name, patch, reason] of zeroCases) {
    const r = computeM692CustomerPricing({ ...good, ...patch } as typeof good);
    check("success fee 0 and explained: " + name, r.successFee === 0 && r.successFeeReason === reason && r.successFeeNote.length > 10, r.successFeeReason);
  }
  const invalids: Array<[string, Partial<Record<keyof typeof good, unknown>>]> = [
    ["NaN cost", { fullCostCoreMs: Number.NaN }],
    ["negative runs", { futureRunsCompleted: -3 }],
    ["negative rate", { successFeeRate: -0.1 }],
    ["rate above 1", { successFeeRate: 1.5 }],
    ["negative cost basis", { customerCostPerCoreMs: -1 }],
    ["infinite cost", { currentCostPerRunCoreMs: Number.POSITIVE_INFINITY }],
    ["negative engagement fee", { engagementFeeAgreed: -5 }],
  ];
  for (const [name, patch] of invalids) {
    const r = computeM692CustomerPricing({ ...good, ...(patch as Partial<typeof good>) });
    check("invalid input fails closed: " + name, r.successFee === 0 && r.successFeeReason === "INVALID_INPUT", r.successFeeReason);
  }
  const mismatch = computeM692CustomerPricing({ ...good, sealMatches: false });
  check("seal mismatch offers no engagement fee", mismatch.engagementFeeAmount === null && mismatch.engagementFeeOwed === false);

  // ---- Source wording ----
  const viewer = readFileSync(path.join(ROOT, "src/components/m683/M683CustomerProofViewer.tsx"), "utf8");
  check("viewer leads with the buyer comparison", viewer.includes("Your setup today vs. the proven alternative"));
  check("viewer keeps purchase hidden when no improvement", viewer.includes("There is nothing to accept or purchase from this proof."));
  check("viewer makes no network request", !viewer.includes("fetch("));
  check("viewer does not say submitted", !/submitted/i.test(viewer));
  const convert = readFileSync(path.join(ROOT, "src/components/m683/M683ConvertState.tsx"), "utf8");
  check("convert page states the proposed pricing rule", convert.includes("Proposed pricing rule") && convert.includes("not a contract"));
  const m690 = readFileSync(path.join(ROOT, "src/lib/optimization-intelligence-plane/m690-commercial.ts"), "utf8");
  check("M690 frontier scoring behaviour unchanged", m690.includes("TIE_FREE_TOOL_RESULT"));

  const newFiles = [
    "src/lib/autonomous-heterogeneous-compute/m692-proof-view.ts",
    "src/lib/autonomous-heterogeneous-compute/m692-customer-pricing.ts",
    "src/components/m683/M683CustomerProofViewer.tsx",
    "src/components/m683/M683ConvertState.tsx",
  ];
  const wb = String.fromCharCode(92) + "b";
  const banned = [new RegExp(wb + "layer" + wb, "i"), /diagnos/i, new RegExp(wb + "patients?" + wb, "i"), new RegExp(":\\s*any" + wb), new RegExp("\\bas\\s+any" + wb)];
  for (const rel of newFiles) {
    const src = readFileSync(path.join(ROOT, rel), "utf8");
    check("no banned wording: " + rel, !banned.some((re) => re.test(src)));
  }

  if (failures > 0) {
    console.error("M692 B2B proof flow check FAILED (" + failures + ")");
    process.exit(1);
  }
  console.log("M692 B2B proof flow check PASSED");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});

