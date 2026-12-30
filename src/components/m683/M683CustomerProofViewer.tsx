"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  m683ProofShapeProblems,
  m683VerifySealInBrowser,
} from "@/lib/autonomous-heterogeneous-compute/m683-customer-proof-seal";
import {
  buildM692ProofView,
  buildM692RecheckIcs,
  M692_RERUN_COMMAND,
  type M692ChannelView,
  type M692ComparisonView,
  type M692ProofView,
} from "@/lib/autonomous-heterogeneous-compute/m692-proof-view";
import { computeM692CustomerPricing } from "@/lib/autonomous-heterogeneous-compute/m692-customer-pricing";

type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function fmt(v: unknown, digits = 1, unit = ""): string {
  const n = num(v);
  if (n === null) return "not recorded";
  return n.toLocaleString("en-US", { maximumFractionDigits: digits }) + unit;
}

function pct(v: unknown): string {
  const n = num(v);
  if (n === null) return "not recorded";
  return (n > 0 ? "+" : "") + n.toFixed(1) + "%";
}

function ChannelTable({ c, left, right }: { c: M692ComparisonView; left: string; right: string }) {
  const value = (n: number | null, unit: string) => fmt(n, 1, "\u00a0" + unit);
  return (
    <div className="mt-4">
      <table className="w-full text-left text-sm max-sm:block">
        <thead className="text-xs text-[#9aa6b6] max-sm:hidden">
          <tr>
            <th scope="col" className="py-2 pr-2 font-medium">Measure</th>
            <th scope="col" className="py-2 pr-2 font-medium [overflow-wrap:anywhere]">{left}</th>
            <th scope="col" className="py-2 pr-2 font-medium">{right}</th>
            <th scope="col" className="py-2 font-medium">Change</th>
          </tr>
        </thead>
        <tbody className="text-[#f3f5f8] max-sm:block">
          {c.channels.map((ch: M692ChannelView) => (
            <tr key={ch.label} className="border-t border-white/[0.08] max-sm:grid max-sm:grid-cols-3 max-sm:gap-2 max-sm:py-3">
              <th scope="row" className="py-2.5 pr-2 font-normal text-[#b6c0ce] max-sm:col-span-3 max-sm:p-0 max-sm:pb-1">{ch.label}</th>
              <td className="whitespace-nowrap py-2.5 pr-2 tabular-nums max-sm:p-0">
                <span className="mb-0.5 block text-xs text-[#9aa6b6] sm:hidden">{left}</span>
                {value(ch.current, ch.unit)}
              </td>
              <td className="whitespace-nowrap py-2.5 pr-2 tabular-nums max-sm:p-0">
                <span className="mb-0.5 block text-xs text-[#9aa6b6] sm:hidden">{right}</span>
                {value(ch.alternative, ch.unit)}
              </td>
              <td className="whitespace-nowrap py-2.5 tabular-nums max-sm:p-0">
                <span className="mb-0.5 block text-xs text-[#9aa6b6] sm:hidden">Change</span>
                {pct(ch.changePct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs leading-relaxed text-[#9aa6b6]">
        Change is the median across paired runs. Clean pairs: {fmt(c.cleanPairs, 0)} · Range: {pct(c.ciLowPct)} to {pct(c.ciHighPct)}
      </p>
    </div>
  );
}

/**
 * M683 customer proof viewer, arranged by M692 for a business reader:
 * your setup today vs. the proven alternative, the free-tool result beside it,
 * full cost, then a clear choice. The proof file is read and checked in this browser only.
 * Nothing is uploaded and no request is made.
 */
export function M683CustomerProofViewer() {
  const [proof, setProof] = useState<Obj | null>(null);
  const [view, setView] = useState<M692ProofView | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [problems, setProblems] = useState<string[]>([]);
  const [choice, setChoice] = useState<"keep" | "adopt" | "recheck" | null>(null);
  const [cadence, setCadence] = useState<"monthly" | "quarterly">("quarterly");
  const [reminderMade, setReminderMade] = useState(false);

  // Only the most recently chosen file may change what the page shows.
  const loadSequence = useRef(0);

  async function onFile(file: File | undefined) {
    const sequence = ++loadSequence.current;
    setProof(null);
    setView(null);
    setProblems([]);
    setChoice(null);
    setReminderMade(false);
    if (!file) {
      setFileName("");
      return;
    }
    setFileName(file.name);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      if (sequence !== loadSequence.current) return;
      setProblems(["This file is not readable JSON."]);
      setView(buildM692ProofView(null, false, ["not json"]));
      return;
    }
    if (sequence !== loadSequence.current) return;
    const shape = m683ProofShapeProblems(parsed);
    if (shape.length > 0) {
      setProblems(shape);
      setView(buildM692ProofView(parsed, false, shape));
      return;
    }
    const p = parsed as Obj;
    try {
      const s = await m683VerifySealInBrowser(p);
      if (sequence !== loadSequence.current) return;
      setView(buildM692ProofView(p, s.matches));
    } catch {
      if (sequence !== loadSequence.current) return;
      setProblems(["This browser could not check the seal."]);
      setView(buildM692ProofView(p, false, ["seal check failed"]));
      return;
    }
    setProof(p);
  }

  function downloadReminder() {
    const ics = buildM692RecheckIcs(cadence);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shiyan-proof-recheck-reminder.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setReminderMade(true);
  }

  const trusted = view !== null && view.trusted && proof !== null;
  const search = proof ? obj(proof.search) : {};
  const host = proof ? obj(proof.host) : {};
  const fc = proof ? obj(proof.fullCost) : {};

  const pricing =
    trusted && view
      ? computeM692CustomerPricing({
          sealMatches: true,
          confirmed: view.vsCurrent !== null,
          verdict: view.verdict ?? "INCONCLUSIVE",
          answerFailures: view.candidateAnswerFailures + view.currentAnswerFailures,
          answerCheckStrength: view.answerStrength,
          successFeeOptIn: false,
          successFeeRate: null,
          engagementFeeAgreed: null,
          customerCostPerCoreMs: null,
          currentCostPerRunCoreMs: num(fc.currentMedianCostPerRunCoreMs),
          alternativeCostPerRunCoreMs: num(fc.candidateMedianCostPerRunCoreMs),
          fullCostCoreMs: num(fc.totalFullCostCoreMs),
          futureRunsCompleted: null,
          freeToolSuppliedWinner: view.freeToolSuppliedWinner,
        })
      : null;

  return (
    <section id="customer-proof-file" className="bg-[#090b0e] text-[#f3f5f8]">
      <div className="mx-auto max-w-6xl px-3 pb-4 pt-6 sm:px-6 sm:pt-10">
        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-4 sm:p-8">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#7b8798]">Your own program · Customer proof file</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">Open your proof file</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
            If you ran the Shiyan customer proof kit on your own machine, open the sealed proof file it wrote.
            The file is read and checked here in your browser. It is not uploaded.
          </p>

          <label className="mt-5 inline-flex cursor-pointer items-center rounded-full border border-white/[0.12] bg-[#090b0e] px-5 py-2.5 text-sm hover:border-white/[0.24]">
            Choose proof file
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
          </label>
          {fileName ? <span className="mt-2 block break-all text-xs text-[#9aa6b6] sm:ml-3 sm:mt-0 sm:inline">{fileName}</span> : null}

          {problems.length > 0 ? (
            <div className="mt-5 rounded-xl border border-red-500/30 p-4 text-sm text-red-300">
              {problems.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          ) : null}

          {view && !view.trusted ? (
            <div data-m692-untrusted className="mt-5 rounded-xl border border-red-500/40 p-4 text-sm text-red-300">
              <p>{view.warning}</p>
              <p className="mt-1 text-xs text-[#7b8798]">
                The seal detects later edits. It does not prove who ran it.
              </p>
            </div>
          ) : null}

          {trusted && view && proof ? (
            <div className="mt-8 space-y-8">
              <div className="rounded-xl border border-[#2dd4bf]/35 p-4 text-sm text-[#b6c0ce]">
                Seal matches. This file has not changed since it was sealed.
                <p className="mt-1 text-xs text-[#7b8798]">
                  The seal detects later edits. It does not prove who ran it.
                </p>
              </div>

              {proof.demonstration === true ? (
                <p className="rounded-xl border border-white/[0.1] p-4 text-sm text-[#b6c0ce]">
                  Demonstration run by Shiyan on its own test machine. This is not a customer result.
                </p>
              ) : null}

              <div data-m692-lead>
                <p className="text-xs uppercase tracking-wider text-[#7b8798]">Your setup today vs. the proven alternative</p>
                {(() => {
                  const headline = str(proof.headline);
                  const same = view.verdict === "BETTER"
                    ? headline.startsWith("The candidate looks better")
                    : view.verdict === "NO_CLEAR_DIFFERENCE" && headline.includes("No clear difference");
                  return (
                    <h3 className="mt-2 text-2xl font-semibold tracking-tight">
                      {same ? headline : (<>{view.verdictLabel}<span className="text-[#7b8798]"> · </span>{headline}</>)}
                    </h3>
                  );
                })()}
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">{str(proof.plainLanguage)}</p>
                <p className={"mt-3 text-sm " + (view.candidateAnswerFailures + view.currentAnswerFailures > 0 ? "text-amber-200" : "text-[#b6c0ce]")}>
                  {view.answerStatus}
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div data-m692-vs-current className="rounded-xl border border-white/[0.08] p-4">
                  <h4 className="text-base font-medium">Vs your setup today</h4>
                  {view.vsCurrent ? (
                    <>
                      <p className="mt-2 text-sm text-[#b6c0ce]">{view.vsCurrent.sentence}</p>
                      <ChannelTable c={view.vsCurrent} left="Today" right="Alternative" />
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-[#b6c0ce]">{view.noConfirmationNote}</p>
                  )}
                </div>

                {view.freeTool ? (
                  <div data-m692-free-tool={view.freeTool.state} className="rounded-xl border border-white/[0.08] p-4">
                    <h4 className="text-base font-medium">{view.freeTool.heading}</h4>
                    <p className="mt-2 text-sm text-[#b6c0ce]">{view.freeTool.sentence}</p>
                    {view.freeTool.alternativeVsFreeTool ? (
                      <ChannelTable
                        c={view.freeTool.alternativeVsFreeTool}
                        left={view.freeTool.freeToolName || "Free option"}
                        right="Alternative"
                      />
                    ) : null}
                    {view.freeTool.freeToolVsCurrent ? (
                      <details className="mt-3" open={view.freeTool.alternativeVsFreeTool === null}>
                        <summary className="cursor-pointer text-xs text-[#7b8798]">How the free option compared with your setup today</summary>
                        <p className="mt-2 text-sm text-[#b6c0ce]">{view.freeTool.freeToolVsCurrent.sentence}</p>
                        <ChannelTable c={view.freeTool.freeToolVsCurrent} left="Today" right="Free option" />
                      </details>
                    ) : null}
                    {view.freeTool.state !== "NOT_TESTED" ? (
                      <p className="mt-3 text-xs text-[#7b8798]">
                        Where the proven alternative came from: {view.freeTool.provenAlternativeSourceLabel}.{" "}
                        Sources are labels declared by whoever ran the proof; the seal does not verify them.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {view.fullCost ? (
                <div data-m692-cost>
                  <h4 className="text-sm font-medium">Full cost and payback</h4>
                  <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                    <div><dt className="text-xs text-[#7b8798]">Answer precheck</dt><dd>{fmt(view.fullCost.answerPrecheckCoreMs, 0, " core-ms")}</dd></div>
                    <div><dt className="text-xs text-[#7b8798]">Search, including failed and disturbed attempts</dt><dd>{fmt(view.fullCost.searchCoreMs, 0, " core-ms")}</dd></div>
                    <div><dt className="text-xs text-[#7b8798]">Confirmation</dt><dd>{fmt(view.fullCost.confirmationCoreMs, 0, " core-ms")}</dd></div>
                    {view.fullCost.freeToolComparisonCoreMs !== null ? (
                      <div><dt className="text-xs text-[#7b8798]">Free-option confirmation and head-to-head runs</dt><dd>{fmt(view.fullCost.freeToolComparisonCoreMs, 0, " core-ms")}{view.freeTool?.state === "FREE_TOOL_SUPPLIED_WINNER" ? " additional (its confirmation is included above)" : ""}</dd></div>
                    ) : null}
                    <div><dt className="text-xs text-[#7b8798]">Total full cost</dt><dd>{fmt(view.fullCost.totalFullCostCoreMs, 0, " core-ms")}</dd></div>
                    <div><dt className="text-xs text-[#7b8798]">Payback</dt><dd>{view.fullCost.breakEvenFutureRuns !== null ? "About " + fmt(view.fullCost.breakEvenFutureRuns, 0) + " future runs" : "No payback estimate for this result"}</dd></div>
                  </dl>
                  <p className="mt-2 text-sm text-[#b6c0ce]">{view.fullCost.breakEvenNote}</p>
                  <p className="mt-2 text-xs text-[#7b8798]">The time your answer checker takes is not included in this cost. Customer savings stay unmeasured until a customer run.</p>
                </div>
              ) : null}

              <details className="rounded-xl border border-white/[0.08] p-4">
                <summary className="cursor-pointer text-sm font-medium">Details: answer check, search record, and limits</summary>
                <div className="mt-4 space-y-5">
                  <div>
                    <h4 className="text-sm font-medium">Answer check</h4>
                    <p className="mt-1 text-sm text-[#b6c0ce]">{str(obj(proof.answerCheck).label)}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium">Search record</h4>
                    <p className="mt-1 text-xs text-[#7b8798]">Search only chooses which candidate to confirm. It is not evidence of a result.</p>
                    <ul className="mt-2 space-y-1 text-sm text-[#b6c0ce]">
                      {arr(search.candidates).map((c, i) => {
                        const s = obj(c);
                        return (
                          <li key={i}>
                            {str(s.label) || str(s.candidateId)}: search result {str(s.m675Verdict)}, median change {pct(s.medianPairedWallDiffPct)},
                            answer-check failures {fmt(s.candidateAnswerFailures, 0)}, {s.eligible === true ? "chosen for confirmation" : "not chosen"}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium">What this does not prove</h4>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#b6c0ce]">
                      {arr(proof.notProven).map((n, i) => (
                        <li key={i}>{str(n)}</li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-[#7b8798]">{str(host.note)}</p>
                  </div>
                </div>
              </details>

              <div data-m692-choices className="border-t border-white/[0.08] pt-6">
                <h4 className="text-sm font-medium">Your choice</h4>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {view.choices.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      data-m692-choice={ch.id}
                      disabled={!ch.available}
                      aria-pressed={choice === ch.id}
                      onClick={() => setChoice(ch.id)}
                      className={
                        "rounded-xl border p-4 text-left text-sm transition " +
                        (!ch.available
                          ? "cursor-not-allowed border-white/[0.06] text-[#7b8798]"
                          : choice === ch.id
                            ? "border-[#2dd4bf]/60 bg-[#0d1418]"
                            : "border-white/[0.12] hover:border-white/[0.28]")
                      }
                    >
                      <span className="block font-medium">{ch.label}</span>
                      {ch.recommended ? <span className="mt-1 block text-xs text-[#2dd4bf]">Recommended</span> : null}
                      {!ch.available ? <span className="mt-1 block text-xs">Not offered</span> : null}
                    </button>
                  ))}
                </div>

                {choice === "keep" || choice === null ? (
                  <p className="mt-4 text-sm text-[#b6c0ce]">
                    {view.choices[0]?.reason}
                    {!view.adoptAvailable ? " There is nothing to accept or purchase from this proof." : ""}
                  </p>
                ) : null}

                {choice === "adopt" && view.adoptAvailable ? (
                  <p className="mt-4 text-sm text-[#b6c0ce]">
                    Review this proof in the acceptance step before deciding anything.{" "}
                    <Link href="/workbench/acceptance" className="underline underline-offset-4">Go to acceptance</Link>
                  </p>
                ) : null}

                {!view.adoptAvailable ? (
                  <p className="mt-2 text-sm text-[#7b8798]">{view.choices[1]?.reason}</p>
                ) : null}

                {choice === "recheck" ? (
                  <div data-m692-recheck className="mt-4 rounded-xl border border-white/[0.08] p-4 text-sm text-[#b6c0ce]">
                    <p>Choose how often to be reminded:</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(["monthly", "quarterly"] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          data-m692-cadence={c}
                          aria-pressed={cadence === c}
                          onClick={() => setCadence(c)}
                          className={"rounded-full border px-4 py-1.5 text-sm " + (cadence === c ? "border-[#2dd4bf]/60" : "border-white/[0.12]")}
                        >
                          {c === "monthly" ? "Monthly" : "Quarterly"}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      data-m692-download-ics
                      onClick={downloadReminder}
                      className="mt-3 rounded-full border border-white/[0.12] px-4 py-2 text-sm hover:border-white/[0.28]"
                    >
                      Download calendar reminder
                    </button>
                    <p className="mt-3">To rerun the proof, use this command on your own machine:</p>
                    <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-[#090b0e] p-3 text-xs leading-relaxed">{M692_RERUN_COMMAND}</pre>
                    <p className="mt-3 text-xs text-[#7b8798]">
                      This is a reminder only. Nothing runs automatically, and nothing is saved or sent.
                      {reminderMade ? " The reminder file was downloaded to this browser." : ""}
                    </p>
                  </div>
                ) : null}
              </div>

              {pricing ? (
                <div data-m692-pricing className="rounded-xl border border-white/[0.08] p-4 text-sm text-[#b6c0ce]">
                  <h4 className="text-sm font-medium text-[#f3f5f8]">Proposed pricing rule</h4>
                  <p className="mt-2">
                    A fixed engagement fee covers the agreed work, whatever the verdict, at an amount agreed in writing.
                    An optional success fee applies only to verified savings versus your current setup, after the full cost of searching and verifying.
                  </p>
                  <p className="mt-2">For this proof: {pricing.successFeeNote}</p>
                  {pricing.disclosure ? <p className="mt-2">{pricing.disclosure}</p> : null}
                  <p className="mt-2 text-xs text-[#7b8798]">
                    This is a proposed rule, not a contract or existing revenue. Nothing is billed automatically.{" "}
                    <Link href="/workbench/convert" className="underline underline-offset-4">Read the rule on the Convert step</Link>
                  </p>
                </div>
              ) : null}

              <p className="text-xs leading-relaxed text-[#7b8798]">{str(proof.honestyFooter)}</p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
