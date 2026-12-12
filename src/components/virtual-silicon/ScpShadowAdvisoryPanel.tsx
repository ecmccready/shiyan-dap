"use client";
/**
 * 4D-SCP software-model shadow advisory panel (aethel.scp-shadow/1; docs/scp4d-shadow-wiring-contract.md).
 * Read-only and additive: it runs the pure shadow runner in this browser on the CPU and shows the sealed ACV-2.8 frame routes,
 * the canonical aethel.exec/1 hashes and a bit-exact software-model round trip. Nothing executes on 4D-SCP, RTL, an FPGA or a board.
 * 4D-SCP stays STUB_ONLY; timing_ms is null; power needs real board; acquisition gate LOCKED (0 of 5).
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  SCP_SHADOW_PRESETS,
  SCP_SHADOW_PRESET_IDS,
  SELECTOR_ROUTES,
  parseEventsInput,
  runScpShadowAdvisory,
  type ScpShadowPresetId,
} from "@/lib/aethel-scp-shadow";
import { ScpEngineReferenceStrip } from "./ScpEngineReferenceStrip";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const CODE_CLASS: Record<0 | 1 | 2 | 3, string> = {
  0: "border-sky-700 bg-sky-950 text-sky-100",
  1: "border-emerald-700 bg-emerald-950 text-emerald-100",
  2: "border-violet-700 bg-violet-950 text-violet-100",
  3: "border-amber-700 bg-amber-950 text-amber-100",
};
const CODES = [0, 1, 2, 3] as const;
type Source = { kind: "preset"; id: ScpShadowPresetId } | { kind: "custom" };

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

export function ScpShadowAdvisoryPanel() {
  const [source, setSource] = useState<Source>({ kind: "preset", id: "alternating" });
  const [customText, setCustomText] = useState("3, 40, 3, 40, 2, 2, 2, 96, 2, 2");

  const parsed = useMemo(() => parseEventsInput(customText), [customText]);
  const events = source.kind === "preset" ? SCP_SHADOW_PRESETS[source.id].events_per_frame : parsed.events;
  const requestId = source.kind === "preset" ? "shadow-" + source.id : "shadow-custom";
  const inputProblems = source.kind === "custom" ? parsed.problems : [];
  const outcome = useMemo(
    () => (inputProblems.length > 0 ? null : runScpShadowAdvisory({ request_id: requestId, events_per_frame: events })),
    [events, requestId, inputProblems.length],
  );
  const body = outcome && outcome.ok ? outcome.body : null;
  const problems = inputProblems.length > 0 ? inputProblems : outcome && !outcome.ok ? outcome.problems : [];
  const held = body ? body.evidence.heldout : null;

  return (
    <section id="scp4d-shadow-advisory" className="scroll-mt-8 space-y-5 rounded-xl border border-sky-900 p-5" data-scp4d-shadow-panel>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">4D-SCP software-model shadow advisory</h2>
        <p className="rounded bg-sky-900 px-2 py-1 text-xs font-semibold text-sky-100" data-scp4d-shadow-badge>ADVISORY — SOFTWARE MODEL ONLY</p>
        <p className="rounded bg-zinc-800 px-2 py-1 font-mono text-xs text-zinc-100">aethel.scp-shadow/1</p>
      </div>
      <p className="text-sm text-zinc-300">
        Added proof evidence for the customer journey. This panel replays the sealed ACV-2.8 predictive selector (through the frozen
        aethel.exec/1 advisory logic) on a trace you pick, then checks a software model of each routed frame against a direct CPU
        reference, bit for bit. It runs in this browser on the CPU. It does not run 4D-SCP, RTL, an FPGA or any board, and it reports no
        timing and no power.
      </p>

      <div className="space-y-1 rounded-lg border border-amber-900/80 bg-amber-950/30 p-3 font-mono text-xs text-amber-100" data-scp4d-shadow-boundary>
        <p>advisory: true · executed: false · executed_on: &quot;software-model&quot;</p>
        <p>4D-SCP: STUB_ONLY · timing_ms: null · power: &quot;needs real board&quot;</p>
        <p>acquisition gate: LOCKED (0 of 5) · CPU is the only substrate that executes customer workloads</p>
      </div>

      <div className="space-y-3">
        <p className="text-sm font-medium text-zinc-200">Trace</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Shadow trace">
          {SCP_SHADOW_PRESET_IDS.map((id) => {
            const active = source.kind === "preset" && source.id === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSource({ kind: "preset", id })}
                className={"rounded border px-3 py-1 text-sm " + (active ? "border-emerald-500 bg-emerald-950 text-emerald-100" : "border-zinc-700 text-zinc-300 hover:border-zinc-500")}
              >
                {SCP_SHADOW_PRESETS[id].label}
              </button>
            );
          })}
          <button
            type="button"
            role="radio"
            aria-checked={source.kind === "custom"}
            onClick={() => setSource({ kind: "custom" })}
            className={"rounded border px-3 py-1 text-sm " + (source.kind === "custom" ? "border-emerald-500 bg-emerald-950 text-emerald-100" : "border-zinc-700 text-zinc-300 hover:border-zinc-500")}
          >
            Custom
          </button>
        </div>
        {source.kind === "preset" ? (
          <p className="text-xs text-zinc-400">
            {SCP_SHADOW_PRESETS[source.id].description} Illustrative preset, not a sealed seed: it carries no measurement.
          </p>
        ) : (
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Events per frame, comma-separated integers (1..1024 frames, 0..256 events per frame)</span>
            <textarea
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              rows={2}
              spellCheck={false}
              className="w-full rounded border border-zinc-700 bg-zinc-950 p-2 font-mono text-xs text-zinc-100"
              data-scp4d-shadow-custom
            />
          </label>
        )}
        {problems.length > 0 ? (
          <ul className="space-y-1 rounded border border-red-900 bg-red-950/40 p-2 text-xs text-red-200" role="alert" data-scp4d-shadow-errors>
            {problems.slice(0, 5).map((p) => <li key={p}>{p}</li>)}
          </ul>
        ) : null}
      </div>

      {body ? (
        <>
          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-200">Per-frame routes ({fmt(body.summary.frames)} frames)</p>
            <div className="flex flex-wrap gap-1" data-scp4d-shadow-frames>
              {body.frames.map((f) => (
                <span
                  key={f.index}
                  title={"frame " + f.index + ": " + f.events + " events → " + f.code + " " + f.route}
                  className={"inline-flex min-w-[3.25rem] flex-col items-center rounded border px-1 py-0.5 font-mono text-[10px] " + CODE_CLASS[f.code]}
                >
                  <span>#{f.index}·{f.events}</span>
                  <span className="font-semibold">{f.code}</span>
                </span>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-zinc-500">
                  <tr><th className="py-1 pr-3">Code</th><th className="py-1 pr-3">Route</th><th className="py-1 pr-3">Meaning</th><th className="py-1">Frames</th></tr>
                </thead>
                <tbody className="text-zinc-200">
                  {CODES.map((c) => (
                    <tr key={c} className="border-t border-zinc-800">
                      <td className="py-1 pr-3"><span className={"rounded border px-1.5 font-mono " + CODE_CLASS[c]}>{c}</span></td>
                      <td className="py-1 pr-3 font-mono">{SELECTOR_ROUTES[c].route}</td>
                      <td className="py-1 pr-3 text-zinc-400">{SELECTOR_ROUTES[c].label}</td>
                      <td className="py-1 font-mono">{body.summary.by_code[String(c) as "0" | "1" | "2" | "3"]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <dl className="grid gap-3 text-xs sm:grid-cols-2" data-scp4d-shadow-hashes>
            <div className="min-w-0 rounded-lg border border-zinc-800 p-3">
              <dt className="text-zinc-500">Software-model round trip</dt>
              <dd className="mt-1 text-emerald-200" data-scp4d-shadow-bit-exact={String(body.bit_exact)}>
                bit_exact: {String(body.bit_exact)} · bit_mismatches: {body.bit_mismatches} · {fmt(body.roundtrip.tokens_compared)} tokens compared
              </dd>
              <dd className="mt-1 break-all font-mono text-zinc-300">roundtrip_sha256 {body.roundtrip_sha256}</dd>
            </div>
            <div className="min-w-0 rounded-lg border border-zinc-800 p-3">
              <dt className="text-zinc-500">Canonical aethel.exec/1 hashes</dt>
              <dd className="mt-1 break-all font-mono text-zinc-300">request_sha256 {body.request_sha256}</dd>
              <dd className="mt-1 break-all font-mono text-zinc-300">response_sha256 {body.response_sha256}</dd>
              <dd className="mt-1 text-zinc-500">
                request_sha256 equals POST /api/v1/exec/advise for the same request_id and events. response_sha256 is the aethel.exec/1
                response hash for advisory tenant &quot;{body.exec_tenant}&quot; (the route hashes the authenticated tenant).
              </dd>
            </div>
          </dl>

          {held ? (
            <div className="space-y-1 rounded-lg border border-emerald-900 bg-emerald-950/20 p-3 text-xs text-zinc-200" data-scp4d-shadow-evidence>
              <p className="font-semibold text-emerald-200">Sealed provenance: {body.evidence.milestone} {body.evidence.status}</p>
              <p className="break-all font-mono">{body.evidence.seal_path} · SHA-256 {body.evidence.seal_sha256}</p>
              <p>
                Held-out seeds {held.seeds_first}–{held.seeds_last}: {fmt(held.clocks_predictive)} predictive vs {fmt(held.clocks_pure_n4)} pure N=4
                RTL simulation clocks · worst-family regret {(held.worst_family_regret * 100).toFixed(2)}% ({held.worst_regret_family}) ·{" "}
                {held.families_positive}/{held.families_measured} families positive · {fmt(held.tokens_compared)} tokens / {held.bit_mismatches} mismatches.
              </p>
              <p className="text-zinc-400">{body.evidence.execution}. Cost unit: {body.evidence.cost_unit}.</p>
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs" data-scp4d-shadow-substrates>
              <thead className="text-zinc-500">
                <tr><th className="py-1 pr-3">Substrate</th><th className="py-1 pr-3">Availability</th><th className="py-1 pr-3">Executes customer workloads</th><th className="py-1">timing_ms</th></tr>
              </thead>
              <tbody className="text-zinc-200">
                {body.substrates.map((s) => (
                  <tr key={s.id} className="border-t border-zinc-800">
                    <td className="py-1 pr-3">{s.name}</td>
                    <td className="py-1 pr-3 font-mono">{s.availability}</td>
                    <td className="py-1 pr-3">{s.executes_customer_workloads ? "yes" : "no"}</td>
                    <td className="py-1 font-mono">null</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <ScpEngineReferenceStrip />
      <p className="text-xs text-zinc-500">
        Physical FPGA and silicon performance and board power remain unmeasured: needs real board. Promotion out of STUB_ONLY needs the
        four criteria in docs/scp4d-shadow-wiring-contract.md.
      </p>
      <p className="text-sm" data-scp4d-shadow-pipeline>
        Continue the customer journey: <Link href="/workspace" className={linkClass}>Workspace A</Link>
        {" · "}
        <Link href="/workbench" className={linkClass}>Workbench B</Link>
        {" · "}
        <Link href="/workbench/compute-proof" className={linkClass}>Computational Improvement Proof</Link>
      </p>
    </section>
  );
}

export default ScpShadowAdvisoryPanel;
