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
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import {
  VS_SCP_EVIDENCE_DEFAULT_INPUT,
  composeVsScpEvidence,
} from "@/lib/vs-scp-evidence";

const CARD_PATHS: readonly string[] = ["/workbench/proof", "/workbench/acceptance"];
const linkClass = "text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]";

export function VsScpEvidenceCard() {
  const pathname = usePathname();
  if (!CARD_PATHS.includes(pathname)) return null;
  const outcome = composeVsScpEvidence(VS_SCP_EVIDENCE_DEFAULT_INPUT);
  const step = pathname === "/workbench/proof" ? "Proof" : "Acceptance";

  return (
    <div
      className="bg-[#090b0e] text-[#f3f5f8]"
      data-vs-scp-evidence={outcome.ok ? "bundle" : "rejected"}
      data-vs-scp-evidence-step={step}
    >
      <section className="mx-auto max-w-5xl px-6 pb-4 text-sm text-[#b6c0ce]">
        <CalmDisclosure
          title="Virtual Silicon + 4D-SCP evidence bundle (read-only)"
          meta={`Optional added evidence · ${step} step`}
          badge="SIMULATION_ONLY · STUB_ONLY"
          tone="simulation"
        >
          <div className="space-y-4">
            <ul className="flex flex-wrap gap-2 font-mono text-xs" data-vs-scp-evidence-labels>
              {(outcome.ok ? outcome.bundle.labels : outcome.labels).map((label) => (
                <li
                  key={label}
                  className="rounded-full border border-white/[0.1] bg-[#0c0f14] px-2.5 py-0.5 text-[11px] text-[#9aa6b8]"
                >
                  {label}
                </li>
              ))}
            </ul>
            {outcome.ok ? (
              <>
                <p className="text-xs leading-relaxed text-[#9aa6b8]">{outcome.bundle.beside}</p>
                <div className="space-y-2" data-vs-scp-evidence-virtual-silicon>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#f3f5f8]">
                    Virtual Silicon (SIMULATION_ONLY), cited verbatim with sealed verdicts
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#b6c0ce]">
                    {outcome.bundle.virtual_silicon.lines.map((line) => (
                      <li
                        key={line.id}
                        data-vs-scp-evidence-line={line.id}
                        data-vs-scp-evidence-verdict={line.verdict}
                        className="rounded-lg border border-white/[0.06] bg-[#0c0f14] px-3 py-2"
                      >
                        <span className="font-mono text-[#f3f5f8]">[{line.verdict}]</span> {line.text}{" "}
                        <span className="text-[#8b96a6]">({line.source})</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div
                  className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#0c0f14] p-4 text-xs"
                  data-vs-scp-evidence-shadow
                >
                  <p className="font-semibold text-[#f3f5f8]">
                    4D-SCP software-model shadow advisory ({outcome.bundle.scp_shadow.contract_version}, STUB_ONLY)
                  </p>
                  <p className="font-mono text-[#b6c0ce]">
                    trace: {outcome.bundle.scp_shadow.trace.preset ?? "custom"} · frames:{" "}
                    {outcome.bundle.scp_shadow.frames} · route codes:{" "}
                    {(["0", "1", "2", "3"] as const)
                      .map((c) => c + "=" + outcome.bundle.scp_shadow.by_code[c])
                      .join(" ")}
                  </p>
                  <p className="font-mono text-[#b6c0ce]">
                    bit_exact: {String(outcome.bundle.scp_shadow.bit_exact)} · bit_mismatches:{" "}
                    {outcome.bundle.scp_shadow.bit_mismatches} · timing_ms: null · acquisition gate:{" "}
                    {outcome.bundle.scp_shadow.acquisition_gate}
                  </p>
                  <p className="break-all font-mono text-[#8b96a6]">
                    shadow_sha256: {outcome.bundle.scp_shadow.shadow_sha256}
                  </p>
                  <p className="text-[#9aa6b8]">{outcome.bundle.shadow_note}</p>
                </div>
                <p className="break-all font-mono text-xs text-[#8b96a6]" data-vs-scp-evidence-bundle-sha256>
                  {outcome.bundle.contract_version} · bundle_sha256: {outcome.bundle.bundle_sha256}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#9aa6b8]" data-vs-scp-evidence-rejection>
                Evidence bundle unavailable ({outcome.code}): {outcome.problems.join("; ")}
              </p>
            )}
            <p className="text-xs text-[#8b96a6]">
              The customer journey stays primary:{" "}
              <Link href="/workspace" className={linkClass}>
                Workspace A
              </Link>
              {" · "}
              <Link href="/workbench" className={linkClass}>
                Workbench B
              </Link>
            </p>
          </div>
        </CalmDisclosure>
      </section>
    </div>
  );
}
