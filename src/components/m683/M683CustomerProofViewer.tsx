"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  m683ProofShapeProblems,
  m683VerifySealInBrowser,
} from "@/lib/autonomous-heterogeneous-compute/m683-customer-proof-seal";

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

const VERDICT_LABEL: Record<string, string> = {
  BETTER: "Better",
  NO_CLEAR_DIFFERENCE: "No clear difference",
  WORSE: "Worse",
  INCONCLUSIVE: "Inconclusive",
};

/**
 * M683 customer proof viewer. The proof file is read and checked in this browser only.
 * Nothing is uploaded and no request is made.
 */
export function M683CustomerProofViewer() {
  const [proof, setProof] = useState<Obj | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [problems, setProblems] = useState<string[]>([]);
  const [seal, setSeal] = useState<{ matches: boolean; recomputed: string } | null>(null);

  async function onFile(file: File | undefined) {
    setProof(null);
    setSeal(null);
    setProblems([]);
    if (!file) return;
    setFileName(file.name);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setProblems(["This file is not readable JSON."]);
      return;
    }
    const shape = m683ProofShapeProblems(parsed);
    if (shape.length > 0) {
      setProblems(shape);
      return;
    }
    const p = parsed as Obj;
    try {
      setSeal(await m683VerifySealInBrowser(p));
    } catch {
      setProblems(["This browser could not check the seal."]);
      return;
    }
    setProof(p);
  }

  const verdict = proof ? str(proof.verdict) : "";
  const recommend = proof ? proof.recommendation === "CONSIDER_CANDIDATE" && verdict === "BETTER" : false;
  const sealOk = seal?.matches === true;
  const confirmation = proof ? obj(proof.confirmation) : {};
  const hasConfirmation = proof !== null && proof.confirmation !== null && proof.confirmation !== undefined;
  const fullCost = proof ? obj(proof.fullCost) : {};
  const answer = proof ? obj(proof.answerCheck) : {};
  const search = proof ? obj(proof.search) : {};
  const host = proof ? obj(proof.host) : {};

  return (
    <section id="customer-proof-file" className="bg-[#090b0e] text-[#f3f5f8]">
      <div className="mx-auto max-w-5xl px-6 pb-4 pt-10">
        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8">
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
          {fileName ? <span className="ml-3 text-xs text-[#7b8798]">{fileName}</span> : null}

          {problems.length > 0 ? (
            <div className="mt-5 rounded-xl border border-red-500/30 p-4 text-sm text-red-300">
              {problems.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          ) : null}

          {proof ? (
            <div className="mt-8 space-y-8">
              <div className={"rounded-xl border p-4 text-sm " + (sealOk ? "border-[#2dd4bf]/35 text-[#b6c0ce]" : "border-red-500/40 text-red-300")}>
                {sealOk
                  ? "Seal matches. This file has not changed since it was sealed."
                  : "Seal does not match. This file was changed after it was sealed, or it is damaged. Do not rely on it."}
                <p className="mt-1 text-xs text-[#7b8798]">
                  The seal detects later edits. It does not prove who ran it.
                </p>
              </div>

              {proof.demonstration === true ? (
                <p className="rounded-xl border border-white/[0.1] p-4 text-sm text-[#b6c0ce]">
                  Demonstration run by Shiyan on its own test machine. This is not a customer result.
                </p>
              ) : null}

              <div>
                <p className="text-xs uppercase tracking-wider text-[#7b8798]">
                  Verdict · {VERDICT_LABEL[verdict] ?? verdict}
                </p>
                <h3 className="mt-2 text-2xl font-semibold tracking-tight">{str(proof.headline)}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">{str(proof.plainLanguage)}</p>
                {!sealOk ? (
                  <p className="mt-2 text-sm text-red-300">Because the seal does not match, this verdict is not trusted.</p>
                ) : null}
              </div>

              {hasConfirmation ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-wider text-[#7b8798]">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Confirmation runs</th>
                        <th className="py-2 pr-4 font-medium">Current version</th>
                        <th className="py-2 pr-4 font-medium">Candidate</th>
                        <th className="py-2 font-medium">Median paired change</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#f3f5f8]">
                      {(
                        [
                          ["Speed (wall time, ms)", "speed", "ms"],
                          ["CPU time (ms)", "cpuTime", "ms"],
                          ["Peak memory (KB)", "peakMemoryKb", "KB"],
                        ] as const
                      ).map(([label, key, unit]) => {
                        const ch = obj(confirmation[key]);
                        return (
                          <tr key={key} className="border-t border-white/[0.08]">
                            <td className="py-2 pr-4 text-[#b6c0ce]">{label}</td>
                            <td className="py-2 pr-4">{fmt(ch.currentMedian, 1, " " + unit)}</td>
                            <td className="py-2 pr-4">{fmt(ch.candidateMedian, 1, " " + unit)}</td>
                            <td className="py-2">{pct(ch.medianPairedDiffPct)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <p className="mt-2 text-xs text-[#7b8798]">
                    Clean pairs: {fmt(confirmation.cleanPairs, 0)} · Disturbed attempts: {fmt(confirmation.excludedAttempts, 0)} · Reruns: {fmt(confirmation.rerunAttempts, 0)} · Interval of change: {pct(confirmation.ciLowPct)} to {pct(confirmation.ciHighPct)}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-[#b6c0ce]">No confirmation runs were made, so there is no before/after table. The search record is below.</p>
              )}

              <div>
                <h4 className="text-sm font-medium">Answer check</h4>
                <p className="mt-1 text-sm text-[#b6c0ce]">{str(answer.label)}</p>
                {answer.strength === "weak" ? (
                  <p className="mt-1 text-sm text-amber-200">Weak answer checking: passing only means the program exited without an error.</p>
                ) : null}
                {hasConfirmation ? (
                  <p className="mt-1 text-sm text-[#b6c0ce]">
                    Confirmation answer-check failures: current {fmt(confirmation.currentAnswerFailures, 0)}, candidate {fmt(confirmation.candidateAnswerFailures, 0)}.
                  </p>
                ) : null}
              </div>

              <div>
                <h4 className="text-sm font-medium">Full cost</h4>
                <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs text-[#7b8798]">Answer precheck</dt><dd>{fmt(fullCost.answerPrecheckCoreMs, 0, " core-ms")}</dd></div>
                  <div><dt className="text-xs text-[#7b8798]">Search, including failed and disturbed attempts</dt><dd>{fmt(fullCost.searchCoreMs, 0, " core-ms")}</dd></div>
                  <div><dt className="text-xs text-[#7b8798]">Confirmation</dt><dd>{fmt(fullCost.confirmationCoreMs, 0, " core-ms")}</dd></div>
                  <div><dt className="text-xs text-[#7b8798]">Total full cost</dt><dd>{fmt(fullCost.totalFullCostCoreMs, 0, " core-ms")}</dd></div>
                </dl>
                <p className="mt-2 text-sm text-[#b6c0ce]">{str(fullCost.breakEvenNote)}</p>
                <p className="mt-2 text-xs text-[#7b8798]">The time your answer checker takes is not included in this cost.</p>
              </div>

              <div>
                <h4 className="text-sm font-medium">Search record</h4>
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

              <div className="border-t border-white/[0.08] pt-6">
                <h4 className="text-sm font-medium">Next step</h4>
                {recommend && sealOk ? (
                  <p className="mt-2 text-sm text-[#b6c0ce]">
                    Review this proof in the acceptance step before deciding anything.{" "}
                    <Link href="/workbench/acceptance" className="underline underline-offset-4">Go to acceptance</Link>
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-[#b6c0ce]">
                    Keep your current version. There is nothing to accept or purchase from this proof.
                  </p>
                )}
              </div>

              <p className="text-xs leading-relaxed text-[#7b8798]">{str(proof.honestyFooter)}</p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
