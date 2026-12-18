"use client";
/**
 * Read-only Virtual Silicon + 4D-SCP evidence card (aethel.vs-scp-evidence/1; docs/virtual-silicon-4d-scp-evidence-suture-design.md,
 * Gate 2). Optional added evidence beside the verified CPU run on the Proof step (/workbench/proof) and the Acceptance step
 * (/workbench/acceptance). It is mounted once from the root layout, after the page and the next-step call to action, because the
 * Proof and Acceptance pages and the Acceptance layout are byte-pinned by earlier checks. It renders only on those two exact paths.
 *
 * Nothing here executes a customer workload, writes storage, calls an API, or feeds metering, BYOB or arm selection.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  VS_SCP_EVIDENCE_DEFAULT_INPUT,
  composeVsScpEvidence,
} from "@/lib/vs-scp-evidence";

const CARD_PATHS: readonly string[] = ["/workbench/proof", "/workbench/acceptance"];
const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

export function VsScpEvidenceCard() {
  const pathname = usePathname();
  if (!CARD_PATHS.includes(pathname)) return null;
  const outcome = composeVsScpEvidence(VS_SCP_EVIDENCE_DEFAULT_INPUT);
  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";

  return (
    <div className="bg-black text-white" data-vs-scp-evidence={outcome.ok ? "bundle" : "rejected"} data-vs-scp-evidence-step={step}>
      <section className="mx-auto max-w-3xl space-y-3 px-6 pb-8 text-sm text-zinc-300">
        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <p className="text-xs uppercase tracking-widest text-emerald-400">Optional added evidence · {step} step</p>
          <h2 className="text-lg font-semibold text-zinc-100">Virtual Silicon + 4D-SCP evidence bundle (read-only)</h2>
          <ul className="flex flex-wrap gap-2 font-mono text-xs" data-vs-scp-evidence-labels>
            {outcome.ok
              ? outcome.bundle.labels.map((label) => (
                  <li key={label} className="rounded bg-zinc-800 px-2 py-1 text-zinc-100">{label}</li>
                ))
              : outcome.labels.map((label) => (
                  <li key={label} className="rounded bg-zinc-800 px-2 py-1 text-zinc-100">{label}</li>
                ))}
          </ul>
          {outcome.ok ? (
            <>
              <p className="text-xs text-zinc-400">{outcome.bundle.beside}</p>
              <div className="space-y-1" data-vs-scp-evidence-virtual-silicon>
                <p className="font-semibold text-zinc-100">Virtual Silicon (SIMULATION_ONLY), cited verbatim with sealed verdicts</p>
                <ul className="space-y-1 text-xs">
                  {outcome.bundle.virtual_silicon.lines.map((line) => (
                    <li key={line.id} data-vs-scp-evidence-line={line.id} data-vs-scp-evidence-verdict={line.verdict}>
                      <span className="font-mono">[{line.verdict}]</span> {line.text}{" "}
                      <span className="text-zinc-500">({line.source})</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1 text-xs" data-vs-scp-evidence-shadow>
                <p className="font-semibold text-zinc-100">4D-SCP software-model shadow advisory ({outcome.bundle.scp_shadow.contract_version}, STUB_ONLY)</p>
                <p className="font-mono">
                  trace: {outcome.bundle.scp_shadow.trace.preset ?? "custom"} · frames: {outcome.bundle.scp_shadow.frames} · route codes:{" "}
                  {(["0", "1", "2", "3"] as const).map((c) => c + "=" + outcome.bundle.scp_shadow.by_code[c]).join(" ")}
                </p>
                <p className="font-mono">
                  bit_exact: {String(outcome.bundle.scp_shadow.bit_exact)} · bit_mismatches: {outcome.bundle.scp_shadow.bit_mismatches} · timing_ms: null ·
                  acquisition gate: {outcome.bundle.scp_shadow.acquisition_gate}
                </p>
                <p className="break-all font-mono">shadow_sha256: {outcome.bundle.scp_shadow.shadow_sha256}</p>
                <p className="text-zinc-400">{outcome.bundle.shadow_note}</p>
              </div>
              <p className="break-all font-mono text-xs" data-vs-scp-evidence-bundle-sha256>
                {outcome.bundle.contract_version} · bundle_sha256: {outcome.bundle.bundle_sha256}
              </p>
            </>
          ) : (
            <p className="text-xs text-amber-200" data-vs-scp-evidence-rejection>
              Evidence bundle unavailable ({outcome.code}): {outcome.problems.join("; ")}
            </p>
          )}
          <p className="text-xs text-zinc-400">
            The customer journey stays primary:{" "}
            <Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}
            <Link href="/workbench" className={linkClass}>Workbench B</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
