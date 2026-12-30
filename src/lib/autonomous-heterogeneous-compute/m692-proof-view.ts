/**
 * M692 B2B proof view. Pure, read-only interpretation of a sealed M683 customer proof
 * for the Workbench proof viewer. Browser-safe: no Node built-ins, no network.
 *
 * The viewer checks the seal first. When the seal does not match, or the file is malformed,
 * this module returns no verdict, no numbers, and no choices.
 *
 * Old sealed proofs carry no source labels. Their source is never inferred: they read as
 * "No free option was tested."
 */

type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type M692Verdict = "BETTER" | "NO_CLEAR_DIFFERENCE" | "WORSE" | "INCONCLUSIVE";

export const M692_VERDICT_LABEL: Record<M692Verdict, string> = {
  BETTER: "Better",
  NO_CLEAR_DIFFERENCE: "No clear difference",
  WORSE: "Worse",
  INCONCLUSIVE: "Inconclusive",
};

export const M692_NO_FREE_OPTION = "No free option was tested.";

export const M692_RERUN_COMMAND =
  "npx --yes tsx@4 scripts/run-m683-customer-proof.ts --config my-proof.json --out my-proof.sealed.json";

export interface M692ChannelView {
  readonly label: string;
  readonly current: number | null;
  readonly alternative: number | null;
  readonly changePct: number | null;
  readonly unit: string;
}

export interface M692ComparisonView {
  readonly verdict: M692Verdict;
  readonly verdictLabel: string;
  readonly sentence: string;
  readonly channels: ReadonlyArray<M692ChannelView>;
  readonly cleanPairs: number | null;
  readonly ciLowPct: number | null;
  readonly ciHighPct: number | null;
  readonly answerFailures: number;
}

export type M692FreeToolState =
  | "NOT_TESTED"
  | "NOT_CONFIRMED"
  | "FREE_TOOL_SUPPLIED_WINNER"
  | "COMPARED";

export interface M692FreeToolView {
  readonly state: M692FreeToolState;
  readonly heading: string;
  readonly sentence: string;
  readonly freeToolName: string | null;
  readonly freeToolLabel: string | null;
  readonly freeToolVsCurrent: M692ComparisonView | null;
  readonly alternativeVsFreeTool: M692ComparisonView | null;
  readonly provenAlternativeSourceLabel: string;
}

export interface M692Choice {
  readonly id: "keep" | "adopt" | "recheck";
  readonly label: string;
  readonly available: boolean;
  readonly recommended: boolean;
  readonly reason: string;
  readonly href: string | null;
}

export interface M692ProofView {
  readonly trusted: boolean;
  readonly warning: string | null;
  readonly verdict: M692Verdict | null;
  readonly verdictLabel: string | null;
  readonly answerStatus: string | null;
  readonly answerWeak: boolean;
  readonly vsCurrent: M692ComparisonView | null;
  readonly noConfirmationNote: string | null;
  readonly freeTool: M692FreeToolView | null;
  readonly fullCost: {
    readonly answerPrecheckCoreMs: number | null;
    readonly searchCoreMs: number | null;
    readonly confirmationCoreMs: number | null;
    readonly freeToolComparisonCoreMs: number | null;
    readonly totalFullCostCoreMs: number | null;
    readonly breakEvenFutureRuns: number | null;
    readonly breakEvenNote: string;
  } | null;
  readonly choices: ReadonlyArray<M692Choice>;
  readonly adoptAvailable: boolean;
  readonly candidateAnswerFailures: number;
  readonly currentAnswerFailures: number;
  readonly answerStrength: string;
  readonly breakEvenFutureRuns: number | null;
  readonly freeToolSuppliedWinner: boolean;
  readonly demonstration: boolean;
}

const SOURCE_LABEL: Record<string, string> = {
  free_tool: "a free tool",
  shiyan: "Shiyan",
  customer: "your team",
};

function verdictOf(v: unknown): M692Verdict {
  return v === "BETTER" || v === "WORSE" || v === "NO_CLEAR_DIFFERENCE" ? v : "INCONCLUSIVE";
}

function channels(rec: Obj, aLabel: string, bLabel: string): M692ChannelView[] {
  void aLabel;
  void bLabel;
  const mk = (label: string, key: string, unit: string): M692ChannelView => {
    const ch = obj(rec[key]);
    return {
      label,
      current: num(ch.currentMedian),
      alternative: num(ch.candidateMedian),
      changePct: num(ch.medianPairedDiffPct),
      unit,
    };
  };
  return [
    mk("Speed (wall time)", "speed", "ms"),
    mk("CPU time", "cpuTime", "ms"),
    mk("Peak memory", "peakMemoryKb", "KB"),
  ];
}

function pctText(v: number | null): string {
  if (v === null) return "an unrecorded amount";
  return Math.abs(v).toFixed(1) + "%";
}

function comparison(
  rec: Obj,
  verdict: M692Verdict,
  subject: string,
  reference: string,
  failA: number,
  failB: number
): M692ComparisonView {
  let sentence: string;
  if (failA + failB > 0) {
    sentence = "An answer check failed in these runs, so there is no trusted comparison.";
  } else if (verdict === "BETTER") {
    sentence = subject + " was faster than " + reference + " by about " + pctText(num(obj(rec.speed).medianPairedDiffPct)) + ", beyond measurement noise.";
  } else if (verdict === "WORSE") {
    sentence = subject + " was slower than " + reference + " by about " + pctText(num(obj(rec.speed).medianPairedDiffPct)) + ".";
  } else if (verdict === "NO_CLEAR_DIFFERENCE") {
    sentence = "No clear difference between " + subject.charAt(0).toLowerCase() + subject.slice(1) + " and " + reference + ": the gap was within measurement noise.";
  } else {
    sentence = "The runs could not support a clear comparison between " + subject.charAt(0).toLowerCase() + subject.slice(1) + " and " + reference + ".";
  }
  return {
    verdict,
    verdictLabel: M692_VERDICT_LABEL[verdict],
    sentence,
    channels: channels(rec, reference, subject),
    cleanPairs: num(rec.cleanPairs),
    ciLowPct: num(rec.ciLowPct),
    ciHighPct: num(rec.ciHighPct),
    answerFailures: failA + failB,
  };
}

function untrusted(warning: string): M692ProofView {
  return {
    trusted: false,
    warning,
    verdict: null,
    verdictLabel: null,
    answerStatus: null,
    answerWeak: false,
    vsCurrent: null,
    noConfirmationNote: null,
    freeTool: null,
    fullCost: null,
    choices: [],
    adoptAvailable: false,
    candidateAnswerFailures: 0,
    currentAnswerFailures: 0,
    answerStrength: "",
    breakEvenFutureRuns: null,
    freeToolSuppliedWinner: false,
    demonstration: false,
  };
}

export const M692_SEAL_WARNING =
  "Seal does not match. This file was changed after it was sealed, or it is damaged. Its verdict and numbers are hidden because they cannot be trusted. Do not rely on it.";

export const M692_MALFORMED_WARNING =
  "This file is not a readable Shiyan customer proof. No verdict or numbers are shown.";

const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const count = (v: unknown): boolean => typeof v === "number" && Number.isInteger(v) && v >= 0;
const metric = (v: unknown): boolean => v === null || (typeof v === "number" && Number.isFinite(v));
const VERDICTS = ["BETTER", "NO_CLEAR_DIFFERENCE", "WORSE", "INCONCLUSIVE"];

/** Structural validation of displayed and decision-bearing fields. A matching seal alone is not enough. */
function displayedContentMalformed(p: Obj): boolean {
  const comparisonBad = (v: unknown, free: boolean): boolean => {
    if (!isObj(v)) return true;
    for (const k of ["speed", "cpuTime", "peakMemoryKb"]) {
      const ch = v[k];
      if (!isObj(ch)) return true;
      for (const f of ["currentMedian", "candidateMedian", "medianPairedDiffPct"]) if (!metric(ch[f])) return true;
    }
    if (!count(v.cleanPairs) || !metric(v.ciLowPct) || !metric(v.ciHighPct)) return true;
    if (free) return !count(v.sideAAnswerFailures) || !count(v.sideBAnswerFailures) || !VERDICTS.includes(str(v.verdict));
    return !count(v.candidateAnswerFailures) || !count(v.currentAnswerFailures);
  };
  if (!VERDICTS.includes(str(p.verdict))) return true;
  if (p.recommendation !== "KEEP_CURRENT" && p.recommendation !== "CONSIDER_CANDIDATE") return true;
  if (p.recommendation === "CONSIDER_CANDIDATE" && (p.verdict !== "BETTER" || !isObj(p.confirmation))) return true;
  if (p.confirmation !== null && comparisonBad(p.confirmation, false)) return true;
  if (!isObj(p.answerCheck) || typeof p.answerCheck.strength !== "string") return true;
  if (!isObj(p.fullCost)) return true;
  for (const k of ["answerPrecheckCoreMs", "searchCoreMs", "confirmationCoreMs", "totalFullCostCoreMs"]) {
    const v = p.fullCost[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return true;
  }
  for (const k of ["freeToolComparisonCoreMs", "breakEvenFutureRuns", "currentMedianCostPerRunCoreMs", "candidateMedianCostPerRunCoreMs"]) {
    const v = p.fullCost[k];
    if (v !== undefined && v !== null && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) return true;
  }
  if (!isObj(p.search) || !Array.isArray(p.search.candidates) || !p.search.candidates.every(isObj)) return true;
  if (!Array.isArray(p.notProven) || !p.notProven.every((n) => typeof n === "string")) return true;
  for (const k of ["headline", "plainLanguage", "honestyFooter"]) if (typeof p[k] !== "string") return true;

  if (p.freeToolComparison !== undefined) {
    const f = p.freeToolComparison;
    if (!isObj(f) || f.version !== "m692-free-tool-comparison.v1") return true;
    if (!["NO_FREE_TOOL_LABELLED", "NOT_RUN", "FREE_TOOL_CONFIRMED", "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE"].includes(str(f.status))) return true;
    if (typeof f.bestFreeToolIsProvenAlternative !== "boolean") return true;
    for (const k of ["bestFreeToolName", "bestFreeToolLabel", "bestFreeToolCandidateId", "provenAlternativeCandidateId", "notRunReason"]) {
      if (f[k] !== undefined && f[k] !== null && typeof f[k] !== "string") return true;
    }
    if (f.provenAlternativeSource !== undefined && f.provenAlternativeSource !== null &&
        !["free_tool", "shiyan", "customer"].includes(str(f.provenAlternativeSource))) return true;
    if (f.freeToolVsCurrent !== null && comparisonBad(f.freeToolVsCurrent, true)) return true;
    if (f.provenAlternativeVsFreeTool !== null && comparisonBad(f.provenAlternativeVsFreeTool, true)) return true;
    if ((f.status === "FREE_TOOL_CONFIRMED" || f.status === "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE") && f.freeToolVsCurrent === null) return true;
    if ((f.status === "NO_FREE_TOOL_LABELLED" || f.status === "NOT_RUN") &&
        (f.freeToolVsCurrent !== null || f.provenAlternativeVsFreeTool !== null || f.bestFreeToolIsProvenAlternative)) return true;
    if ((f.status === "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE") !== f.bestFreeToolIsProvenAlternative) return true;
  }
  return false;
}

/**
 * Build the buyer view. shapeProblems comes from m683ProofShapeProblems; sealMatches from the seal check.
 */
export function buildM692ProofView(
  proof: unknown,
  sealMatches: boolean,
  shapeProblems: ReadonlyArray<string> = []
): M692ProofView {
  if (shapeProblems.length > 0 || proof === null || typeof proof !== "object" || Array.isArray(proof)) {
    return untrusted(M692_MALFORMED_WARNING);
  }
  if (!sealMatches) return untrusted(M692_SEAL_WARNING);

  const p = proof as Obj;
  if (displayedContentMalformed(p)) return untrusted(M692_MALFORMED_WARNING);
  const verdict = verdictOf(p.verdict);
  const answer = obj(p.answerCheck);
  const conf = p.confirmation === null || p.confirmation === undefined ? null : obj(p.confirmation);
  const candFails = conf ? num(conf.candidateAnswerFailures) ?? 0 : 0;
  const curFails = conf ? num(conf.currentAnswerFailures) ?? 0 : 0;
  const strength = str(answer.strength);

  let answerStatus: string;
  if (!conf) answerStatus = "No confirmation runs were made, so the answers were not checked on fresh runs.";
  else if (candFails + curFails > 0)
    answerStatus = "Answer check failed: " + candFails + " candidate run(s) and " + curFails + " current-setup run(s) gave a wrong answer or did not finish.";
  else answerStatus = "Correct answers: every answer check passed on the confirmation runs.";
  if (strength === "weak") answerStatus += " Weak answer checking: passing only means the program exited without an error.";

  const vsCurrent = conf
    ? comparison(conf, verdict, "The proven alternative", "your setup today", curFails, candFails)
    : null;

  // Free-tool comparison. Never inferred for files without the sealed M692 record.
  const ft = obj(p.freeToolComparison);
  const hasFt = p.freeToolComparison !== undefined && p.freeToolComparison !== null;
  const status = hasFt ? str(ft.status) : "";
  const freeName = hasFt && typeof ft.bestFreeToolName === "string" ? ft.bestFreeToolName : null;
  const freeLabel = hasFt && typeof ft.bestFreeToolLabel === "string" ? ft.bestFreeToolLabel : null;
  const named = freeName ? "the free tool " + freeName : "the best free option tested";
  const altSource = hasFt && typeof ft.provenAlternativeSource === "string" ? ft.provenAlternativeSource : null;
  const provenAlternativeSourceLabel = altSource ? SOURCE_LABEL[altSource] ?? "not recorded" : "not recorded";

  let freeTool: M692FreeToolView;
  let freeToolSuppliedWinner = false;
  if (!hasFt || status === "NO_FREE_TOOL_LABELLED") {
    freeTool = {
      state: "NOT_TESTED",
      heading: "Vs the best free option tested",
      sentence: M692_NO_FREE_OPTION +
        (hasFt ? "" : " This file does not record where its candidates came from; no source was assumed.") +
        " This proof says nothing about how the alternative compares with free tools.",
      freeToolName: null,
      freeToolLabel: null,
      freeToolVsCurrent: null,
      alternativeVsFreeTool: null,
      provenAlternativeSourceLabel: "not recorded",
    };
  } else if (status === "NOT_RUN" || !ft.freeToolVsCurrent) {
    freeTool = {
      state: "NOT_CONFIRMED",
      heading: "Vs the best free option tested",
      sentence:
        "A free option was listed, but it was not confirmed on fresh runs" +
        (str(ft.notRunReason) ? " (" + str(ft.notRunReason).replace(/\.$/, "") + ")" : "") +
        ". Its search result alone is not evidence, so this proof says nothing about how the alternative compares with free tools.",
      freeToolName: freeName,
      freeToolLabel: freeLabel,
      freeToolVsCurrent: null,
      alternativeVsFreeTool: null,
      provenAlternativeSourceLabel,
    };
  } else {
    const fvc = obj(ft.freeToolVsCurrent);
    const fvcFails = (num(fvc.sideAAnswerFailures) ?? 0) + (num(fvc.sideBAnswerFailures) ?? 0);
    const freeVsCurrent = comparison(fvc, verdictOf(fvc.verdict), "The best free option tested", "your setup today", num(fvc.sideAAnswerFailures) ?? 0, num(fvc.sideBAnswerFailures) ?? 0);
    void fvcFails;
    if (status === "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE" || ft.bestFreeToolIsProvenAlternative === true) {
      freeToolSuppliedWinner = true;
      freeTool = {
        state: "FREE_TOOL_SUPPLIED_WINNER",
        heading: "Vs the best free option tested",
        sentence:
          "The proven alternative was supplied by " + named + ". Beating your setup today is not beating free tools: here the alternative is the free option.",
        freeToolName: freeName,
        freeToolLabel: freeLabel,
        freeToolVsCurrent: freeVsCurrent,
        alternativeVsFreeTool: null,
        provenAlternativeSourceLabel: "a free tool",
      };
    } else if (!conf) {
      freeTool = {
        state: "COMPARED",
        heading: "Vs the best free option tested",
        sentence:
          "No alternative was confirmed against your setup today, so there is no proven alternative to compare with " + named + ". The free option's own confirmed result against your setup is shown below.",
        freeToolName: freeName,
        freeToolLabel: freeLabel,
        freeToolVsCurrent: freeVsCurrent,
        alternativeVsFreeTool: null,
        provenAlternativeSourceLabel,
      };
    } else if (!ft.provenAlternativeVsFreeTool) {
      freeTool = {
        state: "COMPARED",
        heading: "Vs the best free option tested",
        sentence:
          "The proven alternative and " + named + " were not compared head to head on fresh runs" +
          (str(ft.notRunReason) ? " (" + str(ft.notRunReason).replace(/\.$/, "") + ")" : "") +
          ", so this proof does not say which of the two is faster.",
        freeToolName: freeName,
        freeToolLabel: freeLabel,
        freeToolVsCurrent: freeVsCurrent,
        alternativeVsFreeTool: null,
        provenAlternativeSourceLabel,
      };
    } else {
      const h = obj(ft.provenAlternativeVsFreeTool);
      const hv = verdictOf(h.verdict);
      const altVsFree = comparison(h, hv, "The proven alternative", named, num(h.sideAAnswerFailures) ?? 0, num(h.sideBAnswerFailures) ?? 0);
      let sentence: string;
      if (altVsFree.answerFailures > 0) sentence = "An answer check failed in the head-to-head runs, so there is no clear difference to report against " + named + ".";
      else if (hv === "BETTER") sentence = "In fresh head-to-head runs, the proven alternative was faster than " + named + ".";
      else if (hv === "WORSE") sentence = "In fresh head-to-head runs, the proven alternative was slower than " + named + ".";
      else if (hv === "NO_CLEAR_DIFFERENCE") sentence = "No clear difference between the proven alternative and " + named + ": the results overlap within measurement noise.";
      else sentence = "The head-to-head runs were inconclusive, so there is no clear difference to report against " + named + ".";
      freeTool = {
        state: "COMPARED",
        heading: "Vs the best free option tested",
        sentence,
        freeToolName: freeName,
        freeToolLabel: freeLabel,
        freeToolVsCurrent: freeVsCurrent,
        alternativeVsFreeTool: altVsFree,
        provenAlternativeSourceLabel,
      };
    }
  }

  if (verdict !== "BETTER") {
    if (freeTool.state === "FREE_TOOL_SUPPLIED_WINNER") {
      freeTool = { ...freeTool, sentence: "The candidate supplied by " + named + " did not prove better than your setup today. This proof does not show that anything beat free tools." };
    }
    freeToolSuppliedWinner = false;
  } else if (altSource === "free_tool" && !freeToolSuppliedWinner) {
    freeToolSuppliedWinner = true;
    freeTool = { ...freeTool, sentence: freeTool.sentence + " The proven alternative was itself supplied by a free tool." };
  }

  const recommend = p.recommendation === "CONSIDER_CANDIDATE" && verdict === "BETTER";
  const adoptAvailable = recommend && conf !== null && candFails === 0 && curFails === 0;
  let adoptReason: string;
  if (adoptAvailable) adoptReason = "The alternative was better, the seal matches, and every answer check passed. Review it on the acceptance step before deciding.";
  else if (verdict !== "BETTER") adoptReason = "Not offered: the verdict is " + M692_VERDICT_LABEL[verdict].toLowerCase() + ", so keeping your setup is the recommendation.";
  else if (!recommend) adoptReason = "Not offered: this proof does not recommend the alternative.";
  else if (!conf) adoptReason = "Not offered: no confirmation runs were made.";
  else adoptReason = "Not offered: an answer check failed, and a setup that fails is never recommended.";

  const choices: M692Choice[] = [
    {
      id: "keep",
      label: "Keep my setup",
      available: true,
      recommended: !adoptAvailable,
      reason: adoptAvailable
        ? "Always a valid choice. You can keep your current setup even when an alternative is better."
        : "Recommended for this result. Keeping your current setup is a sound choice.",
      href: null,
    },
    {
      id: "adopt",
      label: "Adopt the change",
      available: adoptAvailable,
      recommended: adoptAvailable,
      reason: adoptReason,
      href: adoptAvailable ? "/workbench/acceptance" : null,
    },
    {
      id: "recheck",
      label: "Schedule rechecks",
      available: true,
      recommended: false,
      reason: "Set a reminder to rerun this proof later, for example after your workload or machine changes.",
      href: null,
    },
  ];

  const fc = obj(p.fullCost);
  return {
    trusted: true,
    warning: null,
    verdict,
    verdictLabel: M692_VERDICT_LABEL[verdict],
    answerStatus,
    answerWeak: strength === "weak",
    vsCurrent,
    noConfirmationNote: conf ? null : "No confirmation runs were made, so there is no before-and-after comparison.",
    freeTool,
    fullCost: {
      answerPrecheckCoreMs: num(fc.answerPrecheckCoreMs),
      searchCoreMs: num(fc.searchCoreMs),
      confirmationCoreMs: num(fc.confirmationCoreMs),
      freeToolComparisonCoreMs: num(fc.freeToolComparisonCoreMs),
      totalFullCostCoreMs: num(fc.totalFullCostCoreMs),
      breakEvenFutureRuns: num(fc.breakEvenFutureRuns),
      breakEvenNote: str(fc.breakEvenNote),
    },
    choices,
    adoptAvailable,
    candidateAnswerFailures: candFails,
    currentAnswerFailures: curFails,
    answerStrength: strength,
    breakEvenFutureRuns: num(fc.breakEvenFutureRuns),
    freeToolSuppliedWinner,
    demonstration: p.demonstration === true,
  };
}

/** Calendar reminder (.ics). A reminder only: nothing runs automatically. */
export function buildM692RecheckIcs(cadence: "monthly" | "quarterly", from: Date = new Date()): string {
  const next = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + (cadence === "monthly" ? 1 : 3), from.getUTCDate()));
  const d = (x: Date) =>
    String(x.getUTCFullYear()) + String(x.getUTCMonth() + 1).padStart(2, "0") + String(x.getUTCDate()).padStart(2, "0");
  const stamp = from.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Shiyan//Customer proof recheck reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:shiyan-proof-recheck-" + stamp + "@shiyan.invalid",
    "DTSTAMP:" + stamp,
    "DTSTART;VALUE=DATE:" + d(next),
    "RRULE:FREQ=MONTHLY;INTERVAL=" + (cadence === "monthly" ? "1" : "3"),
    "SUMMARY:Reminder: rerun your Shiyan customer proof",
    "DESCRIPTION:Reminder only. Nothing runs automatically. Rerun the proof kit yourself: " + M692_RERUN_COMMAND,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function m692DeclaredSources(proof: unknown): ReadonlyArray<{ candidateId: string; source: string | null; sourceTool: string | null }> {
  const ft = obj(obj(proof).freeToolComparison);
  return arr(ft.declaredSources).map((x) => {
    const s = obj(x);
    return {
      candidateId: str(s.candidateId),
      source: typeof s.source === "string" ? s.source : null,
      sourceTool: typeof s.sourceTool === "string" ? s.sourceTool : null,
    };
  });
}
