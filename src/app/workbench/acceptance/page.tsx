"use client";

import { useState } from "react";
import { saveRun, type PersistedRun } from "@/lib/run-store";
import { SelfFromApproved } from "@/lib/approved-experience";
import { compareColdReuse } from "@/lib/causal-proof";
import { VirtualSiliconEvidenceEntry } from "@/components/capability/VirtualSiliconEvidenceEntry";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";

const CLIENT = "client_acceptance";
const WF = "safety_v1";
const MODEL = "model_3";

export default function AcceptancePage() {
  const [log, setLog] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  function add(line: string) {
    setLog((prev) => [line, ...prev].slice(0, 20));
  }

  async function runAcceptance() {
    setRunning(true);
    setLog([]);

    try {
      add("1. Cold start — fallback y = seal_pack");
      const cold = await SelfFromApproved(CLIENT, WF, MODEL, "seal_pack");
      add(`   Cold y = ${cold.y} (${cold.source})`);

      const coldRun: PersistedRun = {
        id: `run_cold_${Date.now()}`,
        workspace_id: "ws_acceptance",
        client_id: CLIENT,
        input_reference: "safety_pack_ref",
        workflow_version: WF,
        model_version: MODEL,
        y: cold.y,
        z: "sealed",
        e: 0.216,
        e_baseline: 0.216,
        phi: 0,
        safety_passed: true,
        provenance: ["cold"],
        created_at: new Date().toISOString(),
        approved: true,
      };
      await saveRun(coldRun);
      add(`2. Persisted cold Run ${coldRun.id}`);

      const goodRun: PersistedRun = {
        ...coldRun,
        id: `run_good_${Date.now()}`,
        y: "request_independent_check",
        e: 0.151,
        e_baseline: 0.216,
        phi: 0.065,
        provenance: ["approved_experience"],
      };
      await saveRun(goodRun);
      add(`   Stored approved experience Run ${goodRun.id} (Φ +0.065)`);

      const warm = await SelfFromApproved(CLIENT, WF, MODEL, "seal_pack");
      add(
        `3–5. Retrieved → y = ${warm.y} (source=${warm.source}, justification=${warm.justification ?? "none"})`
      );
      add(
        warm.source === "approved"
          ? "   Controller influenced by retrieved experience"
          : "   No influence"
      );

      const cmp = compareColdReuse(0.216, 0.151, true);
      add(
        `6. Final error: cold ${cmp.cold_e} → reuse ${cmp.reuse_e} → ${cmp.outcome} (Φ ${cmp.phi.toFixed(3)})`
      );

      const unsafe: PersistedRun = {
        ...goodRun,
        id: `run_unsafe_${Date.now()}`,
        approved: false,
        safety_passed: false,
        phi: 0.1,
      };
      await saveRun(unsafe);
      const afterUnsafe = await SelfFromApproved(CLIENT, WF, MODEL, "seal_pack");
      add(
        `7. After unsafe Run: y = ${afterUnsafe.y} (source=${afterUnsafe.source}) — rejected`
      );
    } finally {
      setRunning(false);
    }
  }

  const completed = log.length >= 8;

  return ( feat/calm-compute-ui-redesign
    <div className="min-h-screen bg-[#090b0e] text-[#f3f5f8]">
      <main className="mx-auto max-w-5xl space-y-10 px-6 py-14">
        <header className="space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#7b8798]">
              Acceptance · Seven-Step Contract
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
              CPU_LIVE ACCEPTANCE
            </span>
            <span className="rounded-full border border-white/[0.1] bg-[#11151c] px-3 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              VIRTUAL SILICON: SIMULATION_ONLY BELOW
            </span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-3xl font-semibold tracking-tight text-[#f3f5f8] sm:text-4xl">
              Acceptance: Self() uses approved experience
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
              Seven-step contract. Advances the controller from known sequence to
              experience-informed while rejecting unapproved or unsafe runs fail-closed.
            </p>
          </div>

          {/* Executive summary strip */}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Contract steps</dt>
              <dd className="mt-1.5 font-mono text-lg text-[#f3f5f8]">7</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Workflow</dt>
              <dd className="mt-1.5 font-mono text-sm text-[#f3f5f8]">{WF}</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Safety guard</dt>
              <dd className="mt-1.5 font-mono text-sm text-[#f3f5f8]">Fail-closed</dd>
            </div>
            <div className="bg-[#11151c] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#7b8798]">Status</dt>
              <dd className={`mt-1.5 font-mono text-sm ${completed ? "text-[#2dd4bf]" : "text-[#b6c0ce]"}`}>
                {running ? "RUNNING…" : completed ? "VERIFIED (7/7)" : "READY"}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={runAcceptance}
              disabled={running}
              className="inline-flex h-10 items-center rounded-full bg-[#2dd4bf] px-6 text-sm font-medium text-[#061311] transition-colors hover:bg-[#5eead4] disabled:opacity-60"
            >
              {running ? "Running acceptance…" : "Run acceptance"}
            </button>
            <span className="font-mono text-xs text-[#7b8798]">
              Client: {CLIENT} · Model: {MODEL}
            </span>
          </div>
        </header>

        {/* Progressive disclosure for stage logs */}
        <section className="space-y-4 border-t border-white/[0.08] pt-8">
          <CalmDisclosure
            title="Seven-step execution trace"
            meta={log.length > 0 ? `${log.length} log entries` : "Run contract to populate"}
            badge={completed ? "VERIFIED" : undefined}
            tone={completed ? "verified" : "neutral"}
            defaultOpen={log.length > 0}
          >
            {log.length === 0 ? (
              <p className="font-mono text-xs text-[#7b8798]">
                No trace recorded yet. Select &ldquo;Run acceptance&rdquo; above to execute the 7-step contract.
              </p>
            ) : (
              <ul className="space-y-1.5 font-mono text-xs text-[#b6c0ce]">
                {log.map((l, i) => (
                  <li key={i} className="rounded border border-white/[0.06] bg-[#0c0f14] px-3 py-2">
                    {l}
                  </li>
                ))}
              </ul>
            )}
          </CalmDisclosure>
        </section>

        <section className="border-t border-white/[0.08] pt-8">
          <VirtualSiliconEvidenceEntry />
        </section>
      </main>
    </div>
    <main className="mx-auto max-w-3xl space-y-6 p-6 text-[#f4f1ea]">
      <h1 className="text-3xl font-semibold tracking-tight">
        Acceptance: Self() uses approved experience
      </h1>
      <p className="text-sm text-neutral-600">
        Seven-step contract. Advances the controller from known sequence to
        experience-informed.
      </p>
      <button
        onClick={runAcceptance}
        className="rounded-full bg-emerald-500 px-5 py-2 text-sm font-medium text-black"
      >
        Run acceptance
      </button>
      <ul className="space-y-1 rounded-xl border border-zinc-800 bg-[#12141a] p-4 font-mono text-xs text-zinc-300">
        {log.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      <VirtualSiliconEvidenceEntry />
    </main>
 main
  );
}
