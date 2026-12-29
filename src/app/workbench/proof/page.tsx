"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { MeasuredExecutionEvidencePanel } from "@/components/customer-execution/MeasuredExecutionEvidence";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import ResidualProofEvidencePanel from "@/components/ResidualProofEvidencePanel";

type ProofPack = {
  id: string;
  hash: string;
  run_id: string;
  predicted: number;
  emergent: number;
  phi: number;
  converged: boolean;
  created_at: string;
};

export default function ProofPage() {
  const [pack, setPack] = useState<ProofPack | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/metamorphic")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load proof pack");
        return res.json();
      })
      .then((data) => setPack(data.pack))
      .catch((err) => setError(err.message));
  }, []);

  function exportPack() {
    if (!pack) return;
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${pack.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
        <main className="mx-auto max-w-5xl space-y-8 px-6 py-14">
          <div className="rounded-xl border border-red-500/30 bg-[#11151c] p-5 text-sm text-red-300">
            {error}
          </div>
          <MeasuredExecutionEvidencePanel />
        </main>
      </div>
    );
  }

  if (!pack) {
    return (
      <div className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
        <main className="mx-auto max-w-5xl space-y-8 px-6 py-14">
          <div className="rounded-xl border border-white/[0.08] bg-[#11151c] p-6">
            <p className="font-mono text-xs text-[#7b8798]">Loading proof pack…</p>
          </div>
          <MeasuredExecutionEvidencePanel />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
      <main className="mx-auto max-w-5xl space-y-10 px-6 py-14">
        <details id="shiyan-proof-demonstration" className="rounded-xl border border-white/[0.08] bg-[#0c0f14]">
          <summary className="cursor-pointer px-5 py-4 text-sm text-[#f3f5f8]">
            <span className="font-medium">Shiyan&apos;s own demonstration — not your result</span>
            <span className="mt-1 block text-xs leading-relaxed text-[#9aa6b8]">
              This high-entropy proof pack comes from Shiyan&apos;s own test. Its verified mark applies only to that demonstration.
            </span>
          </summary>
        {/* Executive summary band */}
        <header className="space-y-5 border-t border-white/[0.08] p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#7b8798]">
              Aethel Node · Proof Pack
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
              CPU_LIVE MEASURED EVIDENCE
            </span>
            <span className="rounded-full border border-white/[0.1] bg-[#11151c] px-3 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              VIRTUAL SILICON: SIMULATION_ONLY BELOW
            </span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              High-entropy proof pack
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
              Generated from the metamorphic perturbation. The pack is content-hashed and can be validated independently.
              It records predicted vs emergent observation and whether system identity (Φ) held under drift.
            </p>
          </div>

          {/* 4-column executive summary metric strip */}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Predicted</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">{pack.predicted}</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Emergent observed</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">{pack.emergent}</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Φ (.self())</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">{pack.phi}</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Converged</dt>
              <dd className={`mt-1.5 font-mono text-lg ${pack.converged ? "text-[#2dd4bf]" : "text-red-400"}`}>
                {pack.converged ? "Yes · VERIFIED" : "No"}
              </dd>
            </div>
          </dl>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={exportPack}
              className="inline-flex h-10 items-center rounded-full bg-[#2dd4bf] px-5 text-sm font-medium text-[#061311] transition-colors hover:bg-[#5eead4]"
            >
              Export proof pack
            </button>
            <Link
              href="/workbench/flywheel"
              className="inline-flex h-10 items-center rounded-full border border-white/[0.12] bg-[#11151c] px-5 text-sm text-[#f3f5f8] transition-colors hover:border-white/[0.24] hover:bg-[#161c25]"
            >
              Founder Reference Flywheel (Live)
            </Link>
            <Link
              href="/workbench/compute-proof"
              className="inline-flex h-10 items-center px-3 text-sm text-[#b6c0ce] underline underline-offset-4 transition-colors hover:text-[#f3f5f8]"
            >
              Compute proof ledger
            </Link>
          </div>
        </header>

        </details>

        {/* Progressive disclosure drawers for hashes, raw payloads & API contracts */}
        <section className="space-y-3 border-t border-white/[0.08] pt-8">
          <CalmDisclosure
            title="Cryptographic identifiers &amp; raw proof pack payload"
            meta={`${pack.id} · ${pack.hash.slice(0, 12)}…`}
            badge={pack.converged ? "VERIFIED" : "UNVERIFIED"}
            tone={pack.converged ? "verified" : "neutral"}
          >
            <div className="space-y-5">
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Pack ID</dt>
                  <dd className="mt-1 break-all font-mono text-xs text-[#f3f5f8]">{pack.id}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Run ID</dt>
                  <dd className="mt-1 break-all font-mono text-xs text-[#f3f5f8]">{pack.run_id}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Content hash (SHA-256)</dt>
                  <dd className="mt-1 break-all font-mono text-xs text-[#2dd4bf]">{pack.hash}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Created</dt>
                  <dd className="mt-1 font-mono text-xs text-[#b6c0ce]">
                    {new Date(pack.created_at).toLocaleString()}
                  </dd>
                </div>
              </dl>

              <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#090b0e] p-4 font-mono text-xs text-[#b6c0ce]">
                {JSON.stringify(pack, null, 2)}
              </pre>
            </div>
          </CalmDisclosure>

          <CalmDisclosure
            title="Platform contract, telemetry middleware &amp; stream harness"
            meta="Extension Architecture v1.1 · /api/v1/telemetry · /api/v1/proof"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-white/[0.08] bg-[#0c0f14] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#2dd4bf]">Platform contract</p>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
                  Aethel Node Extension Architecture v1.1. A third-party Workbench produces ExperienceRecord,
                  VerificationResult, MetamorphicResult, and NextActionProposal without modifying the core engine.
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#0c0f14] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#2dd4bf]">Live telemetry</p>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
                  POST /api/v1/telemetry with predicted and observed values. The metamorphic engine evaluates Φ under drift.
                  POST /api/v1/proof hashes and stores the result as an experience record.
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#0c0f14] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#7b8798]">Drift review &amp; Live middleware</p>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
                  Non-converged runs return <span className="font-mono text-[#f3f5f8]">review_flag: &quot;DRIFT_EXCEEDED&quot;</span>.
                  Include <span className="font-mono text-[#f3f5f8]">auto_proof: true</span> in the telemetry POST to hash and store
                  the result automatically and return <span className="font-mono text-[#f3f5f8]">experience_id</span> and hash.
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#0c0f14] p-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#7b8798]">Stream harness</p>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
                  <span className="font-mono text-[#f3f5f8]">scripts/stream-test-telemetry.ts</span> posts two frames to{" "}
                  <span className="font-mono text-[#f3f5f8]">/api/v1/telemetry</span>. Start the dev server, then run{" "}
                  <span className="font-mono text-[#f3f5f8]">npx tsx scripts/stream-test-telemetry.ts</span>.
                </p>
              </div>
            </div>
            <p className="mt-4 font-mono text-xs text-[#7b8798]">
              Front door: /workbench/journey · Prove the outcome. Then decide.
            </p>
          </CalmDisclosure>
        </section>

        <MeasuredExecutionEvidencePanel />
        <ResidualProofEvidencePanel />
      </main>
    </div>
  );
}
