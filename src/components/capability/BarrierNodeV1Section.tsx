import Link from "next/link";
import report from "../../../fixtures/capability/barrier-node-v1.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const ARMS = ["C", "E"] as const;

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
      The superlinear-leverage result stays NOT MET. Adaptive v4 is unchanged.
    </p>
  );
}

export function BarrierNodeV1Section({ variant = "full" }: { variant?: "full" | "note" }) {
  const arms = report.arms;
  const orbit = report.barrier.orbit.join(" → ");
  if (variant === "note") {
    return (
      <section id="barrier-node-v1-summary" className="min-w-0 scroll-mt-8 space-y-3 break-words rounded-lg border border-zinc-700 p-5" data-barrier-node-note>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold">BarrierNode v1 — Arm C vs Arm E</h2>
          <Badge verdict={report.verdict} />
        </div>
        <p className="text-sm text-zinc-300">
          Leverage (Arm E / Arm C) {report.leverageRatio}. {report.leverage_formula}. Barrier loop ops {report.arms.E.barrier_loop_operations}. Candidate x {report.barrier.candidate_x} after {report.barrier.iterations} contractions from 1 to 0.
        </p>
        <div className="overflow-x-auto">
          <table className="mt-1 w-full table-fixed text-left text-xs">
            <caption className="sr-only">BarrierNode v1 Arm C versus Arm E</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Arm</th>
                <th className="py-2 pr-3 font-medium">Verified</th>
                <th className="py-2 pr-3 font-medium">Sequential</th>
                <th className="py-2 pr-3 font-medium">Ops / outcome</th>
                <th className="py-2 pr-3 font-medium">Barrier loop</th>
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
                  <td className="py-2 pr-3">{arms[id].barrier_loop_operations}</td>
                  <td className="py-2">{arms[id].probes_rejected} / {arms[id].tasks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Boundaries />
        <p className="text-sm">
          <Link href="/workbench/universal-improvement#barrier-node-v1" className={linkClass}>
            Full BarrierNode v1 comparison
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section id="barrier-node-v1" className="min-w-0 scroll-mt-8 space-y-4 break-words rounded-lg border border-zinc-700 p-5" data-barrier-node>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">BarrierNode v1 — Isolated Contracting-Barrier Experiment (Arm C vs Arm E)</h2>
        <Badge verdict={report.verdict} />
      </div>
      <p className="text-sm font-medium text-amber-200">{report.status}</p>
      <p className="text-sm text-zinc-300">{report.success.reason}</p>
      <Boundaries />

      <div data-barrier-equation>
        <h3 className="text-base font-semibold">Equation and contracting loop</h3>
        <p className="mt-2 font-mono text-sm text-zinc-200">y = 1 on y,x + y,x = z, leading to the barrier x,y + x,y = x.</p>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.coupling_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.relation_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.y_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.barrier_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.loop_rule}</p>
        <p className="mt-2 font-mono text-sm text-zinc-200">Integer orbit from 1 to 0: {orbit}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.loop_cost_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.modulation_rule}</p>
        <p className="mt-2 text-sm text-zinc-400">
          When the barrier reaches 0 and a prior verified record matches, Arm E runs the evidence gate on the stored prediction and does not re-run the local classifier. The skipped classifier is the pre-registered modulation. Its operations are absent because they were not executed. The barrier loop operations remain in the sequential total.
        </p>
      </div>

      <div data-barrier-suite>
        <h3 className="text-base font-semibold">Pre-registered fresh stream</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Fresh seeds {report.suite.seeds.join(", ")}. {report.suite.passes} passes, {report.suite.tasks} tasks:
          {" "}{report.suite.by_regime["level1-beneficial"]} single-sensor tasks,
          {" "}{report.suite.by_regime["level2-beneficial"]} coupled four-view tasks,
          and {report.suite.by_regime["level3-beneficial"]} hierarchical tasks.
          Arm C is Adaptive v4. Arm E is Adaptive v4 plus BarrierNode. On task t, a record may come only from tasks 0 through t−1.
        </p>
        <p className="mt-2 text-sm text-zinc-300">{report.success_condition}</p>
        <p className="mt-2 font-mono text-sm text-zinc-200" data-leverage-formula>{report.leverage_formula}</p>
        <p className="text-sm text-zinc-300" data-leverage-ratio>Leverage ratio {report.leverageRatio}</p>
        <p className="mt-2 break-all font-mono text-xs text-zinc-400">preregistration SHA-256 {report.preregistrationHash}</p>
      </div>

      <div className="overflow-x-auto" data-barrier-comparison>
        <h3 className="text-base font-semibold">Arm C vs Arm E on the same stream</h3>
        <p className="mt-2 text-sm text-zinc-400">
          Sequential totals include base, verification, coordination, memory store, memory retrieve, and memory verify.
          Arm E also includes every Barrier loop operation. The modeled critical path is a separate count and includes those serial operations.
        </p>
        <table className="mt-3 w-full table-fixed text-left text-xs">
          <caption className="sr-only">BarrierNode v1 cost comparison</caption>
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
              <td className="py-2 pr-3 font-sans text-zinc-300">Barrier loop</td>
              {ARMS.map((id) => <td key={id} className="py-2 pr-3">{arms[id].barrier_loop_operations}</td>)}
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
          </tbody>
        </table>
        <p className="mt-2 text-sm text-zinc-300">{report.equation.cost_rule}</p>
        <p className="mt-2 text-sm text-zinc-400">
          Modulated tasks {report.barrier.modulated_count}. Fallbacks {report.barrier.fallback_count}. Reused experience {report.barrier.reused_experience_count} of {report.suite.tasks}. Stored records {report.barrier.stored_experience_count}.
          Early-half Arm E sequential {report.compounding.early_half.E.sequential_operations}. Late-half Arm E sequential {report.compounding.late_half.E.sequential_operations}.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.critical_path_label}</p>
      </div>

      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        alias <span className="font-mono">{report.replay.alias}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="break-all font-mono text-xs text-zinc-400">canonical body SHA-256 {report.fixture_sha256}</p>
      <p className="text-sm">
        <Link href="/workbench/universal-improvement#adaptive-v4-verified-memory" className={linkClass}>Adaptive v4 history</Link>
        {" · "}
        <Link href="/workbench/universal-improvement#governing-ratios" className={linkClass}>Governing ratios</Link>
        {" · "}
        <Link href="/workbench/compute-proof#multiscale-aethel-compute" className={linkClass}>Multiscale Aethel Compute</Link>
      </p>
    </section>
  );
}
