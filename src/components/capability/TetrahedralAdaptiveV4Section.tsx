import Link from "next/link";
import report from "../../../fixtures/capability/tetrahedral-adaptive-v4.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const ARMS = ["A", "B", "C", "D"] as const;

function badgeClass(verdict: string): string {
  if (verdict === "MET") return "bg-emerald-900 text-emerald-100";
  if (verdict === "INSUFFICIENT_EVIDENCE") return "bg-amber-900 text-amber-100";
  return "bg-red-950 text-red-100";
}

function Badge({ verdict }: { verdict: string }) {
  return (
    <p className={`rounded px-2 py-1 text-sm font-semibold ${badgeClass(verdict)}`} data-success-verdict={verdict}>
      {verdict}
    </p>
  );
}

function Boundaries() {
  return (
    <p className="text-sm text-zinc-400">
      Power: needs real board. Not yet physically validated. No physical FPGA or chip validation is claimed.
      The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims.
      Experimental software simulation only. Not a physical chip. Not a challenge to or replacement for Google&apos;s TPU.
      This section does not write into Level 4. 4D-SCP stays unwired from production routes.
      The superlinear-leverage result stays NOT MET.
    </p>
  );
}

export function TetrahedralAdaptiveV4Section({ variant = "full" }: { variant?: "full" | "note" }) {
  const arms = report.arms;
  if (variant === "note") {
    return (
      <section id="adaptive-v4-verified-memory-summary" className="min-w-0 scroll-mt-8 space-y-3 break-words rounded-lg border border-zinc-700 p-5" data-adaptive-v4-note>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold">Adaptive v4 — Four-Arm Verified Memory &amp; Compounding Leverage</h2>
          <Badge verdict={report.verdict} />
        </div>
        <p className="text-sm text-zinc-300">
          Leverage (Arm D / Arm C) {report.leverageRatio}. {report.leverage_formula}. Reused experience {report.memory.reused_experience_count} / {report.suite.tasks}.
          Memory store {report.memory.memory_store_operations}, retrieve {report.memory.memory_retrieve_operations}, verify {report.memory.memory_verify_operations}.
          Those memory operations are inside Arm D&apos;s sequential total.
        </p>
        <div className="overflow-x-auto">
          <table className="mt-1 w-full table-fixed text-left text-xs">
            <caption className="sr-only">Adaptive v4 four-arm summary</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Arm</th>
                <th className="py-2 pr-3 font-medium">Verified</th>
                <th className="py-2 pr-3 font-medium">Sequential</th>
                <th className="py-2 pr-3 font-medium">Ops / outcome</th>
                <th className="py-2 font-medium">Probes</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {ARMS.map((id) => (
                <tr key={id} className="border-t border-zinc-800">
                  <td className="py-2 pr-3 font-sans text-zinc-300">{id} {arms[id].name}</td>
                  <td className="py-2 pr-3">{arms[id].verified_useful_outcomes} / {arms[id].tasks}</td>
                  <td className="py-2 pr-3">{arms[id].sequential_total_operations}</td>
                  <td className="py-2 pr-3">{arms[id].sequential_operations_per_verified_useful_outcome}</td>
                  <td className="py-2">{arms[id].probes_rejected} / {arms[id].tasks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Boundaries />
        <p className="text-sm">
          <Link href="/workbench/universal-improvement#adaptive-v4-verified-memory" className={linkClass}>
            Full Adaptive v4 comparison
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section id="adaptive-v4-verified-memory" className="min-w-0 scroll-mt-8 space-y-4 break-words rounded-lg border border-zinc-700 p-5" data-adaptive-v4>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Adaptive v4 — Four-Arm Verified Memory &amp; Compounding Leverage</h2>
        <Badge verdict={report.verdict} />
      </div>
      <p className="text-sm font-medium text-amber-200">{report.status}</p>
      <p className="text-sm text-zinc-300">{report.success.reason}</p>
      <Boundaries />

      <div data-v4-suite>
        <h3 className="text-base font-semibold">Pre-registered sequential stream</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Fresh seeds {report.suite.seeds.join(", ")}. {report.suite.passes} passes, {report.suite.tasks} tasks:
          {" "}{report.suite.by_regime["level1-beneficial"]} single-sensor tasks,
          {" "}{report.suite.by_regime["level2-beneficial"]} coupled four-view tasks,
          and {report.suite.by_regime["level3-beneficial"]} hierarchical tasks.
          Pass 0 introduces each observable geometry. Pass 1 repeats that order.
          On task t, Arm D may read only verified experience from tasks 0 through t−1.
        </p>
        <p className="mt-2 text-sm text-zinc-300">{report.success_condition}</p>
        <p className="mt-2 font-mono text-sm text-zinc-200" data-leverage-formula>{report.leverage_formula}</p>
        <p className="text-sm text-zinc-300" data-leverage-ratio>Leverage ratio {report.leverageRatio}</p>
        <p className="mt-2 break-all font-mono text-xs text-zinc-400">preregistration SHA-256 {report.preregistrationHash}</p>
      </div>

      <div className="overflow-x-auto" data-v4-comparison>
        <h3 className="text-base font-semibold">Four arms on the same stream</h3>
        <p className="mt-2 text-sm text-zinc-400">
          A is Fixed Level 1. B is Fixed Level 2. C is Adaptive v3. D is Adaptive v3 plus the verified memory module.
          Every arm rejects an unverified probe on every task. Sequential totals include base, verification, and coordination.
          Arm D also includes memory store, retrieve, and verify. The modeled critical path is a separate count.
        </p>
        <table className="mt-3 w-full table-fixed text-left text-xs">
          <caption className="sr-only">Adaptive v4 four-arm software operation comparison</caption>
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Count</th>
              {ARMS.map((id) => (
                <th key={id} className="py-2 pr-3 font-medium">{id}</th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-zinc-200">
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Base ops</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].base_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verification ops</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].verification_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Coordination ops</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].coordination_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Memory store</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].memory_store_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Memory retrieve</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].memory_retrieve_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Memory verify</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].memory_verify_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].sequential_total_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Modeled parallel critical path</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].modeled_parallel_critical_path_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verified useful outcomes</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].verified_useful_outcomes} / {arms[id].tasks}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Unverified probes rejected</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].probes_rejected} / {arms[id].tasks}</td>)}
            </tr>
            <tr className="border-t border-emerald-900 bg-emerald-950/40">
              <td className="py-2 pr-3 font-sans text-emerald-100">Sequential ops per verified useful outcome</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].sequential_operations_per_verified_useful_outcome}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Critical-path ops per verified useful outcome</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].critical_path_operations_per_verified_useful_outcome}</td>)}
            </tr>
          </tbody>
        </table>
      </div>

      <div data-v4-memory>
        <h3 className="text-base font-semibold">Verified memory and compounding</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Stored experience records {report.memory.stored_experience_count}. Reused on {report.memory.reused_experience_count} of {report.suite.tasks} tasks.
          Fallback to full Adaptive v3 after a memory miss or a failed check: {report.memory.fallback_count}.
          Early-half reuse {report.memory.early_half_reused}. Late-half reuse {report.memory.late_half_reused}.
          Setup cost sits in the early half. The late half is the second pass.
        </p>
        <table className="mt-3 w-full table-fixed text-left text-xs">
          <caption className="sr-only">Early half and late half, Arm C and Arm D</caption>
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Half</th>
              <th className="py-2 pr-3 font-medium">C sequential</th>
              <th className="py-2 pr-3 font-medium">C per outcome</th>
              <th className="py-2 pr-3 font-medium">D sequential</th>
              <th className="py-2 pr-3 font-medium">D per outcome</th>
              <th className="py-2 font-medium">D reused</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-zinc-200">
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Early</td>
              <td className="py-2 pr-3">{report.compounding.early_half.C.sequential_operations}</td>
              <td className="py-2 pr-3">{report.compounding.early_half.C.sequential_operations_per_verified_useful_outcome}</td>
              <td className="py-2 pr-3">{report.compounding.early_half.D.sequential_operations}</td>
              <td className="py-2 pr-3">{report.compounding.early_half.D.sequential_operations_per_verified_useful_outcome}</td>
              <td className="py-2">{report.compounding.early_half.D.reused_experience} / {report.compounding.early_half.D.tasks}</td>
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Late</td>
              <td className="py-2 pr-3">{report.compounding.late_half.C.sequential_operations}</td>
              <td className="py-2 pr-3">{report.compounding.late_half.C.sequential_operations_per_verified_useful_outcome}</td>
              <td className="py-2 pr-3">{report.compounding.late_half.D.sequential_operations}</td>
              <td className="py-2 pr-3">{report.compounding.late_half.D.sequential_operations_per_verified_useful_outcome}</td>
              <td className="py-2">{report.compounding.late_half.D.reused_experience} / {report.compounding.late_half.D.tasks}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-sm text-zinc-400">{report.critical_path_label}</p>
      </div>

      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="break-all font-mono text-xs text-zinc-400">canonical body SHA-256 {report.fixture_sha256}</p>
      <p className="text-sm">
        <Link href="/workbench/compute-proof#adaptive-v3-hierarchy" className={linkClass}>Adaptive v3 history</Link>
        {" · "}
        <Link href="/workbench/universal-improvement#governing-ratios" className={linkClass}>Governing ratios</Link>
        {" · "}
        <Link href="/workbench/compute-proof#multiscale-aethel-compute" className={linkClass}>Multiscale Aethel Compute</Link>
      </p>
    </section>
  );
}
