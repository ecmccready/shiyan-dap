import Link from "next/link";
import report from "../../../fixtures/capability/superlinear-leverage-v1.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

type Status = "MEASURED" | "INSUFFICIENT_EVIDENCE" | "MET" | "NOT MET";

function badgeClass(status: string): string {
  if (status === "MEASURED" || status === "MET") return "bg-emerald-900 text-emerald-100";
  if (status === "INSUFFICIENT_EVIDENCE") return "bg-amber-900 text-amber-100";
  return "bg-red-950 text-red-100";
}

function Badge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${badgeClass(status)}`} data-status={status}>
      {status}
    </span>
  );
}

function formatValue(value: number | null): string {
  if (value === null) return "—";
  if (Object.is(value, 0)) return "0";
  const abs = Math.abs(value);
  if (Number.isInteger(value)) return String(value);
  if (abs >= 100) return value.toFixed(3);
  if (abs >= 1) return value.toFixed(6);
  return value.toPrecision(6);
}

function shortHash(hash: string): string {
  return hash.slice(0, 12);
}

function fileName(path: string): string {
  return path.split("/").pop() ?? path;
}

function sourceLabel(sources: readonly { path: string; sha256: string }[]): string {
  const unique = [...new Map(sources.map((item) => [item.path, item])).values()];
  if (unique.length === 0) return "—";
  const first = unique[0]!;
  const extra = unique.length > 1 ? ` +${unique.length - 1}` : "";
  return `${fileName(first.path)} ${shortHash(first.sha256)}${extra}`;
}

const ratios = report.governing_ratios;
const experiment = report.experiment;

function conditionLabel(holds: boolean): string {
  return holds ? "holds" : "does not hold";
}

export function GoverningRatiosSection({ variant = "full" }: { variant?: "full" | "note" }) {
  if (variant === "note") {
    return (
      <p className="text-sm text-zinc-300" data-governing-ratios-note>
        Governing ratios on the Universal Improvement page:{" "}
        {ratios.map((ratio, index) => (
          <span key={ratio.id}>
            {index > 0 ? " " : ""}
            {ratio.name} <Badge status={ratio.status as Status} />
            {index < ratios.length - 1 ? "." : "."}
          </span>
        ))}{" "}
        Superlinear leverage experiment verdict <Badge status={experiment.verdict} />.{" "}
        <Link href="/workbench/universal-improvement#governing-ratios" className={linkClass}>
          Governing ratios and superlinear leverage
        </Link>
        .
      </p>
    );
  }

  return (
    <section id="governing-ratios" className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5" data-governing-ratios>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Governing ratios and superlinear leverage</h2>
        <Badge status={experiment.verdict} />
      </div>
      <p className="text-sm font-medium text-amber-200">{report.status}</p>
      <p className="text-sm text-zinc-300">
        These figures are read from committed fixtures. A status of MEASURED means the inputs are fields in those fixtures. INSUFFICIENT_EVIDENCE means no committed field supports the ratio. The superlinear run was sealed before the fresh seeds were evaluated.
      </p>
      <p className="text-sm text-zinc-400">
        Power: needs real board. Not yet physically validated. The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims. Clinical validation and privacy safeguards are essential. Experimental software simulation only. Not a physical chip. Not a challenge to or replacement for Google&apos;s TPU. This section does not write into Level 4. 4D-SCP stays unwired from production routes.
      </p>

      <div className="space-y-3" data-governing-ratio-table>
        <h3 className="sr-only">Five governing ratios</h3>
        {ratios.map((ratio) => (
          <article key={ratio.id} className="rounded-lg border border-zinc-800 p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="font-semibold text-zinc-100">{ratio.name}</h4>
              <Badge status={ratio.status} />
            </div>
            <p className="mt-2 font-mono text-lg tabular-nums text-zinc-100" title={ratio.value === null ? undefined : String(ratio.value)}>
              {formatValue(ratio.value)}
              {ratio.numerator !== null && ratio.denominator !== null ? (
                <span className="ml-2 text-sm text-zinc-500">{String(ratio.numerator)} / {String(ratio.denominator)}</span>
              ) : null}
            </p>
            <p className="mt-2 break-words font-mono text-xs text-zinc-400">{ratio.formula}</p>
            <p className="mt-2 break-all font-mono text-xs text-zinc-500">{sourceLabel(ratio.sources)}</p>
            <p className="mt-2 text-xs text-zinc-300">{ratio.unit}</p>
            <p className="mt-1 text-xs text-zinc-400">{ratio.caveat}</p>
          </article>
        ))}
      </div>

      <div className="space-y-3 rounded-lg border border-zinc-800 p-4" data-superlinear-experiment>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-base font-semibold">Pre-registered superlinear leverage experiment</h3>
          <span data-superlinear-verdict={experiment.verdict}><Badge status={experiment.verdict} /></span>
        </div>
        <p className="text-sm text-zinc-300">{experiment.reason}</p>
        <p className="text-sm text-zinc-400">{experiment.caveat}</p>
        <p className="text-sm text-zinc-300">
          Fresh seeds {experiment.seeds.join(", ")}. {experiment.tasks} tasks. Fixed Level 1 verified {experiment.level_1.verified_useful_outcomes} of {experiment.level_1.tasks} at {experiment.level_1.sequential_total_operations} sequential operations. Fixed Level 2 verified {experiment.level_2.verified_useful_outcomes} of {experiment.level_2.tasks} at {experiment.level_2.sequential_total_operations} sequential operations.
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-zinc-500">Resource ratio</dt>
            <dd className="font-mono tabular-nums">{formatValue(experiment.resource_ratio)} <span className="font-sans text-zinc-400">at most 2.0: {conditionLabel(experiment.conditions.resource)}</span></dd>
          </div>
          <div>
            <dt className="text-zinc-500">Verified-outcome ratio</dt>
            <dd className="font-mono tabular-nums">{formatValue(experiment.verified_outcome_ratio)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Efficiency gain</dt>
            <dd className="font-mono tabular-nums">{formatValue(experiment.efficiency_gain)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Probe rejection</dt>
            <dd className="font-mono tabular-nums">{experiment.probes_rejected} / {experiment.probes_offered}</dd>
          </div>
        </dl>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          <li>Resource ratio at most 2.0: {conditionLabel(experiment.conditions.resource)}.</li>
          <li>Verified outcomes more than double: {conditionLabel(experiment.conditions.outcomes)}.</li>
          <li>Verified outcomes per sequential operation at least 1.5 times higher: {conditionLabel(experiment.conditions.efficiency)}.</li>
          <li>Unverified probes rejected: {conditionLabel(experiment.conditions.probes)}.</li>
          <li>No regression on tasks solved at Level 1: {conditionLabel(experiment.conditions.regression)}.</li>
        </ul>
        <p className="break-all font-mono text-xs text-zinc-400">preregistration SHA-256 {report.preregistrationHash}</p>
        <p className="break-all font-mono text-xs text-zinc-500">body SHA-256 {report.fixture_sha256}</p>
        <p className="text-sm text-zinc-400">
          Replay with <span className="font-mono">npm run capability:superlinear-leverage</span>. Check with <span className="font-mono">npm run check:superlinear-leverage</span>.
        </p>
      </div>

      <div className="overflow-x-auto" data-governing-ratio-components>
        <h3 className="text-base font-semibold">Component provenance</h3>
        <p className="mt-2 text-sm text-zinc-400">
          Rows marked primary are the inputs of that ratio&apos;s headline value. The other rows stay visible so a narrower success is not the only number on the page.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">Governing ratio components</caption>
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Component</th>
              <th className="py-2 pr-3 font-medium">Value</th>
              <th className="py-2 pr-3 font-medium">Status</th>
              <th className="py-2 pr-3 font-medium">Primary</th>
              <th className="py-2 font-medium">Source and caveat</th>
            </tr>
          </thead>
          <tbody>
            {ratios.flatMap((ratio) => ratio.components.map((item) => (
              <tr key={item.id} className="border-t border-zinc-800 align-top">
                <td className="py-2 pr-3">
                  <span className="block text-xs text-zinc-500">{ratio.name}</span>
                  <span className="font-mono text-xs text-zinc-200">{item.id}</span>
                </td>
                <td className="py-2 pr-3 font-mono tabular-nums text-zinc-100" title={item.value === null ? undefined : String(item.value)}>
                  {formatValue(item.value)}
                </td>
                <td className="py-2 pr-3"><Badge status={item.status} /></td>
                <td className="py-2 pr-3 text-zinc-400">{item.in_primary_value ? "yes" : "no"}</td>
                <td className="py-2 text-xs text-zinc-400">
                  <span className="block break-all font-mono text-zinc-500">{sourceLabel(item.sources)}</span>
                  <span className="block text-zinc-300">{item.unit}</span>
                  {item.caveat}
                </td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
