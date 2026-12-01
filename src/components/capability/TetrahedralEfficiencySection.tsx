import Link from "next/link";
import report from "../../../fixtures/capability/tetrahedral-adaptive-v2.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const FRESH = [
  ["fixed_level_1", "Fixed Level 1"],
  ["fixed_level_2", "Fixed Level 2"],
  ["fixed_level_3", "Fixed Level 3"],
  ["fixed_level_3_1", "Fixed Level 3.1"],
  ["adaptive_v2", "Adaptive v2"],
] as const;

type FreshKey = (typeof FRESH)[number][0];

const fresh = {
  fixed_level_1: report.fresh.fixed_level_1,
  fixed_level_2: report.fresh.fixed_level_2,
  fixed_level_3: report.fresh.fixed_level_3,
  fixed_level_3_1: report.fresh.fixed_level_3_1,
  adaptive_v2: report.fresh.adaptive_v2,
};

function cell(key: FreshKey, value: number | null): string {
  if (value === null) return "—";
  return String(value);
}

export function TetrahedralEfficiencySection() {
  const met = report.success.verdict === "MET";
  const reduction = report.coordination_reduction;
  return (
    <section id="level-3-1-adaptive-efficiency" className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5" data-level-31>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Level 3.1 — Adaptive Efficiency</h2>
        <p
          className={`rounded px-2 py-1 text-sm font-semibold ${met ? "bg-emerald-900 text-emerald-100" : "bg-red-950 text-red-100"}`}
          data-success-verdict={report.success.verdict}
        >
          Success condition {report.success.verdict}
        </p>
      </div>
      <p className="text-sm font-medium text-amber-200">{report.status}</p>
      <p className="text-sm text-zinc-300">{report.success.reason}</p>
      <p className="text-sm text-zinc-400">
        Power: needs real board. Not yet physically validated. No physical FPGA or chip validation is claimed.
        The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims.
        Experimental software simulation only. Not a physical chip. Not a challenge to or replacement for Google&apos;s TPU.
        This section does not write into Level 4. 4D-SCP stays unwired from production routes.
      </p>

      <div data-v1-diagnosis>
        <h3 className="text-base font-semibold">Why Adaptive v1 missed four reference agreements</h3>
        <p className="mt-2 text-sm text-zinc-300">{report.v1_failure_diagnosis.summary}</p>
        <ul className="mt-2 space-y-1 text-sm text-zinc-400">
          {report.v1_failure_diagnosis.tasks.map((task) => (
            <li key={`${task.seed}-${task.addr_w}`}>
              {task.workload} seed {task.seed} ADDR_W {task.addr_w}: {task.tokens} tokens, D {task.D}, features [{task.classifier_features.join(", ")}], frozen selector {task.frozen_selector}, initial L{task.initialL} {task.action} to L{task.finalL}. Final scores event-driven {task.final_scores["event-driven"]}, n4-full-scan {task.final_scores["n4-full-scan"]}, hybrid {task.final_scores.hybrid}. The commit predicted {task.final_prediction}.
            </li>
          ))}
        </ul>
      </div>

      <div data-preregistration>
        <h3 className="text-base font-semibold">Pre-registered policy and fresh seeds</h3>
        <p className="mt-2 text-sm text-zinc-300">{report.input_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.adjust_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.coordination_rule}</p>
        <p className="mt-2 text-sm text-zinc-400">{report.fresh_seed_note}</p>
        <p className="mt-2 text-sm text-zinc-300">
          Fresh seeds {report.fresh.seeds.join(", ")}. {report.fresh.grid} {report.fresh.tasks} tasks.
          Continuity seeds {report.continuity.seeds.join(" and ")} stay separate.
        </p>
        <p className="mt-2 break-all font-mono text-xs text-zinc-400">preregistration SHA-256 {report.preregistrationHash}</p>
        <p className="text-sm text-zinc-400">{report.success_condition}</p>
      </div>

      <div data-coordination-reduction>
        <h3 className="text-base font-semibold">16-cell coordination, before and after</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Published Level 3 coordination is {reduction.before.coordination_operations} of {reduction.before.sequential_total_operations} sequential operations ({reduction.before.overhead_percent}% overhead).
          Level 3.1 coordination is {reduction.after.coordination_operations} of {reduction.after.sequential_total_operations} ({reduction.after.overhead_percent}% overhead).
          That removes {reduction.coordination_operations_removed} coordination operations, {reduction.coordination_reduction_percent}% of the Level 3 coordination count.
          Weight messages go from {reduction.before.weight_messages} to {reduction.after.weight_messages} sent, with {reduction.after.weight_messages_skipped} skipped.
          Evidence messages stay {reduction.after.evidence_messages}. Unverified probes rejected {reduction.probes_rejected} of {reduction.probes_rejected_of}.
          The agreement series is unchanged: {reduction.agreement_series.join(", ")}.
          Base operations unchanged: {String(reduction.base_operations_unchanged)}. Verification operations unchanged: {String(reduction.verification_operations_unchanged)}.
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          Critical path on the 20-task Level 3 run is {report.continuity.fixed_level_3.modeled_parallel_critical_path_operations} modeled parallel operations.
          Level 3.1 is {reduction.after.modeled_parallel_critical_path_operations}. {report.critical_path_label}.
        </p>
      </div>

      <div className="overflow-x-auto" data-fresh-comparison>
        <h3 className="text-base font-semibold">Fresh seeds {report.fresh.seeds.join(", ")}</h3>
        <p className="mt-2 text-sm text-zinc-400">
          Primary efficiency metric: sequential operations per verified useful outcome.
          Verified useful outcomes per 1,000 sequential operations is the same comparison inverted.
          Critical-path operations are a separate software model. They are not hardware-simulation microseconds.
          Fixed Level 1 remains the lowest sequential cost. The pre-registered bar is fixed Level 2.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">Fresh-seed software operation comparison</caption>
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Software operation count</th>
              {FRESH.map(([, label]) => (
                <th key={label} className="py-2 pr-3 font-medium">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-zinc-200">
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Base ops</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].base_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verification ops</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].verification_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Coordination ops</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].coordination_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Coordination overhead %</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].coordination_overhead_percent}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].sequential_total_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Modeled parallel critical path</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].modeled_parallel_critical_path_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verified useful outcomes</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].verified_useful_outcomes} / {fresh[key].tasks}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Unverified probes rejected</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].probes_rejected} / {fresh[key].tasks}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verified useful outcomes per 1,000 sequential ops</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{cell(key, fresh[key].verified_useful_outcomes_per_1000_sequential_operations)}</td>)}
            </tr>
            <tr className="border-t border-emerald-900 bg-emerald-950/40">
              <td className="py-2 pr-3 font-sans text-emerald-100">Sequential ops per verified useful outcome</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{cell(key, fresh[key].sequential_operations_per_verified_useful_outcome)}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Critical-path ops per verified useful outcome</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{cell(key, fresh[key].critical_path_operations_per_verified_useful_outcome)}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">E_prediction</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].final_E_prediction}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">E_verification</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].final_E_verification}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">C_computation</td>
              {FRESH.map(([key]) => <td key={key} className="py-2 pr-3">{fresh[key].final_C_computation}</td>)}
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-sm text-zinc-400">
          Fresh depth: initial Level 1 {report.fresh.distribution.initial_depth["1"]}, Level 2 {report.fresh.distribution.initial_depth["2"]}, Level 3 {report.fresh.distribution.initial_depth["3"]}.
          Actions: hold {report.fresh.distribution.actions.hold}, expand {report.fresh.distribution.actions.expand}, contract {report.fresh.distribution.actions.contract}.
          Final Level 1 {report.fresh.distribution.final_depth["1"]}, Level 2 {report.fresh.distribution.final_depth["2"]}, Level 3 {report.fresh.distribution.final_depth["3"]}.
        </p>
      </div>

      <div data-continuity-comparison>
        <h3 className="text-base font-semibold">Continuity on seeds 53 and 59</h3>
        <p className="mt-2 text-sm text-zinc-400">{report.continuity.note}</p>
        <p className="mt-2 text-sm text-zinc-300">
          Adaptive v1: {report.continuity.adaptive_v1.verified_useful_outcomes} / {report.continuity.adaptive_v1.tasks} verified useful outcomes, {report.continuity.adaptive_v1.sequential_total_operations} sequential operations, {report.continuity.adaptive_v1.sequential_operations_per_verified_useful_outcome} per outcome.
          Adaptive v2: {report.continuity.adaptive_v2.verified_useful_outcomes} / {report.continuity.adaptive_v2.tasks}, {report.continuity.adaptive_v2.sequential_total_operations} sequential operations, {report.continuity.adaptive_v2.sequential_operations_per_verified_useful_outcome} per outcome.
          Fixed Level 2 on the same 20 tasks: {report.continuity.fixed_level_2.sequential_operations_per_verified_useful_outcome} per outcome at {report.continuity.fixed_level_2.verified_useful_outcomes} / {report.continuity.fixed_level_2.tasks}.
          Fixed Level 1: {report.continuity.fixed_level_1.sequential_operations_per_verified_useful_outcome}. Fixed Level 3: {report.continuity.fixed_level_3.sequential_operations_per_verified_useful_outcome}. Fixed Level 3.1: {report.continuity.fixed_level_3_1.sequential_operations_per_verified_useful_outcome}.
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          Continuity depth: initial Level 1 {report.continuity.distribution.initial_depth["1"]}, Level 3 {report.continuity.distribution.initial_depth["3"]}.
          Contract {report.continuity.distribution.actions.contract}, hold {report.continuity.distribution.actions.hold}.
          Final Level 1 {report.continuity.distribution.final_depth["1"]}.
          E_prediction {report.continuity.adaptive_v2.final_E_prediction}. E_verification {report.continuity.adaptive_v2.final_E_verification}. C_computation {report.continuity.adaptive_v2.final_C_computation}.
        </p>
      </div>

      <p className="text-sm text-zinc-300">
        Virtual-chip continuity wall, separate units: {report.virtual_chip.continuity_suite_wall_us_6} µs. {report.virtual_chip.note}
      </p>
      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="break-all font-mono text-xs text-zinc-400">canonical body SHA-256 {report.fixture_sha256}</p>
      <p className="text-sm">
        <Link href="/workbench/compute-proof#tetrahedral-adaptive" className={linkClass}>Adaptive v1 history</Link>
        {" · "}
        <Link href="/workbench/compute-proof#multiscale-aethel-compute" className={linkClass}>Multiscale Aethel Compute</Link>
      </p>
    </section>
  );
}
