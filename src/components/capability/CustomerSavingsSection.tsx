import { AcquisitionGateAudit } from "@/components/capability/AcquisitionGateAudit";
import {
  buildCustomerSavings,
  formatFixtureNumber,
  type MeasuredComparison,
  type MeasuredComparisonV10,
  type ProxyArm,
  type SavingsRow,
} from "@/lib/capability/customer-savings";

function show(value: number): string {
  return formatFixtureNumber(value);
}

function ProxyCells({ proxy }: { proxy: ProxyArm[] }) {
  return (
    <table className="w-full min-w-[40rem] text-left text-sm">
      <thead className="text-xs uppercase tracking-wider text-zinc-500">
        <tr>
          <th className="px-3 py-2 font-medium">Arm</th>
          <th className="px-3 py-2 font-medium">proxy, not market price</th>
        </tr>
      </thead>
      <tbody className="text-zinc-200">
        {proxy.map((arm) => (
          <tr key={arm.id} className="border-t border-zinc-800" data-proxy-arm={arm.id} data-proxy-cost={arm.estimatedCostPerVerifiedOutcome}>
            <th className="px-3 py-3 font-medium text-zinc-100">{arm.label}</th>
            <td className="px-3 py-3 font-mono">{show(arm.estimatedCostPerVerifiedOutcome)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SavingsTable({ rows }: { rows: SavingsRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-700">
      <table className="w-full min-w-[72rem] text-left text-sm">
        <caption className="sr-only">MET Virtual Silicon operation counts</caption>
        <thead className="text-xs uppercase tracking-wider text-zinc-500">
          <tr>
            <th className="px-3 py-2 font-medium">Milestone</th>
            <th className="px-3 py-2 font-medium">Scope</th>
            <th className="px-3 py-2 font-medium">Operations saved</th>
            <th className="px-3 py-2 font-medium">computationsAvoided B</th>
            <th className="px-3 py-2 font-medium">computationsAvoided G</th>
            <th className="px-3 py-2 font-medium">Ops / verified outcome B</th>
            <th className="px-3 py-2 font-medium">Ops / verified outcome G</th>
            <th className="px-3 py-2 font-medium">leverageGvsB</th>
            <th className="px-3 py-2 font-medium">Verified outcomes</th>
          </tr>
        </thead>
        <tbody className="text-zinc-200">
          {rows.map((row) => (
            <tr
              key={`${row.milestone}-${row.scope}`}
              className="border-t border-zinc-800 align-top"
              data-savings-row={`${row.milestone}:${row.scope}`}
              data-verdict={row.verdict}
              data-operations-saved={row.operationsSaved}
              data-operations-saved-source={row.operationsSavedSource}
              data-avoided-b={row.computationsAvoidedB}
              data-avoided-g={row.computationsAvoidedG}
              data-ops-b={row.opsPerVerifiedOutcomeB}
              data-ops-g={row.opsPerVerifiedOutcomeG}
              data-leverage={row.leverageGvsB}
              data-verified={row.verifiedOutcomes}
            >
              <th className="px-3 py-3 font-medium text-zinc-100">{row.milestone}</th>
              <td className="px-3 py-3">{row.scope}</td>
              <td className="px-3 py-3 font-mono">
                {show(row.operationsSaved)}
                {row.operationsSavedSource === "fixture"
                  ? " (fixture field computationsAvoided_delta_G_minus_B)"
                  : " (derived from fixture data)"}
              </td>
              <td className="px-3 py-3 font-mono">{show(row.computationsAvoidedB)}</td>
              <td className="px-3 py-3 font-mono">{show(row.computationsAvoidedG)}</td>
              <td className="px-3 py-3 font-mono">{show(row.opsPerVerifiedOutcomeB)}</td>
              <td className="px-3 py-3 font-mono">{show(row.opsPerVerifiedOutcomeG)}</td>
              <td className="px-3 py-3 font-mono">{show(row.leverageGvsB)}</td>
              <td className="px-3 py-3 font-mono">{show(row.verifiedOutcomes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shared measured-savings section. Numbers are read from the frozen fixtures at render. */
function percent(fraction: number): string {
  return `${formatFixtureNumber(Math.round(fraction * 1000) / 10)}%`;
}

function MeasuredBlock({ item }: { item: MeasuredComparison }) {
  const rows = [
    { id: "flat", label: "Flat 16-cell reference", ops: item.opsPerVerifiedOutcome.flat, proxy: item.proxyCostPerVerifiedOutcome.flat },
    { id: "v08", label: "Hierarchical V0.8", ops: item.opsPerVerifiedOutcome.v08, proxy: item.proxyCostPerVerifiedOutcome.v08 },
    { id: "v09", label: "Hierarchical V0.9", ops: item.opsPerVerifiedOutcome.v09, proxy: item.proxyCostPerVerifiedOutcome.v09 },
  ];
  return (
    <div className="space-y-2" data-measured-comparison={item.milestone} data-measured-verdict={item.verdict} data-proxy-label={item.label}>
      <h3 className="text-base font-semibold text-zinc-100">{item.milestone} measured comparison ({item.label})</h3>
      <p className="text-sm text-zinc-300">
        Verdict {item.verdict}. Read from {item.fixturePath} through a frozen field map. Counted operations per verified outcome change by {percent(item.opsReductionVsFlat)} against flat
        (positive means fewer). The proxy cost per verified outcome changes by {percent(item.proxyReductionVsFlat)} against flat.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-zinc-400">
            <tr>
              <th className="px-3 py-2 font-medium">Arm</th>
              <th className="px-3 py-2 font-medium">Ops / verified outcome</th>
              <th className="px-3 py-2 font-medium">{item.label}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-zinc-800" data-measured-arm={row.id}>
                <td className="px-3 py-2">{row.label}</td>
                <td className="px-3 py-2 font-mono">{show(row.ops)}</td>
                <td className="px-3 py-2 font-mono">{show(row.proxy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-zinc-300" data-measured-statement>{item.statement}</p>
    </div>
  );
}

const V10_BASELINE_LABELS: Record<string, string> = {
  flat: "Flat 16-cell reference",
  "flat-closed-form": "Flat + same closed forms",
  "hierarchical-v0.9": "Hierarchical V0.9",
};

function MeasuredBlockV10({ item }: { item: MeasuredComparisonV10 }) {
  const rows = [
    { id: "flat", label: V10_BASELINE_LABELS.flat, ops: item.opsPerVerifiedOutcome.flat, proxy: item.proxyCostPerVerifiedOutcome.flat },
    { id: "flat-closed-form", label: V10_BASELINE_LABELS["flat-closed-form"], ops: item.opsPerVerifiedOutcome.flatClosedForm, proxy: item.proxyCostPerVerifiedOutcome.flatClosedForm },
    { id: "hierarchical-v0.9", label: V10_BASELINE_LABELS["hierarchical-v0.9"], ops: item.opsPerVerifiedOutcome.v09, proxy: item.proxyCostPerVerifiedOutcome.v09 },
    { id: "hierarchical-v1.0", label: "Hierarchical V1.0", ops: item.opsPerVerifiedOutcome.v10, proxy: item.proxyCostPerVerifiedOutcome.v10 },
  ];
  return (
    <div className="space-y-2" data-measured-comparison={item.milestone} data-measured-verdict={item.verdict} data-proxy-label={item.label}>
      <h3 className="text-base font-semibold text-zinc-100">{item.milestone} measured comparison ({item.label})</h3>
      <p className="text-sm text-zinc-300">
        Verdict {item.verdict}. Read from {item.fixturePath} through a frozen field map. Against hierarchical V0.9, counted operations per verified outcome change by {percent(item.opsReductionVsV09)} and the proxy cost per verified outcome changes by {percent(item.proxyReductionVsV09)}.
        Against flat, they change by {percent(item.opsReductionVsFlat)} and {percent(item.proxyReductionVsFlat)} (positive means fewer).
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-zinc-400">
            <tr>
              <th className="px-3 py-2 font-medium">Arm</th>
              <th className="px-3 py-2 font-medium">Ops / verified outcome</th>
              <th className="px-3 py-2 font-medium">{item.label}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-zinc-800" data-measured-arm={row.id}>
                <td className="px-3 py-2">{row.label}</td>
                <td className="px-3 py-2 font-mono">{show(row.ops)}</td>
                <td className="px-3 py-2 font-mono">{show(row.proxy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-zinc-300" data-measured-saving-baselines>
        Proxy saving shown only against: {item.savingBaselines.length > 0 ? item.savingBaselines.map((id) => V10_BASELINE_LABELS[id] ?? id).join(", ") : "none"}.
        No proxy saving against: {item.noSavingBaselines.length > 0 ? item.noSavingBaselines.map((id) => V10_BASELINE_LABELS[id] ?? id).join(", ") : "none"}.
      </p>
      <p className="text-sm text-zinc-300" data-measured-statement>{item.statement}</p>
    </div>
  );
}

export function CustomerSavingsSection() {
  const report = buildCustomerSavings();
  const proxyRows = report.rows.filter((row) => row.proxy !== null);
  return (
    <section id="customer-savings" className="scroll-mt-8 space-y-4 rounded-xl border border-zinc-700 p-5" data-customer-savings>
      <h2 className="text-xl font-semibold">{report.title}</h2>
      <p className="text-sm text-zinc-300">
        Operations saved and ops-per-verified-outcome reductions below are MET results only.
        Arm G is the lower ops-per-verified-outcome arm when leverageGvsB is above 1.
        Both ops figures and leverageGvsB are fixture fields.
      </p>
      <p className="text-sm text-zinc-200">{report.stubLabel}</p>
      <p className="text-sm text-zinc-300">
        {report.statements.countedOps} {report.statements.noByteEnergy} {report.statements.unwired} {report.statements.proposed}
      </p>
      <p className="text-sm font-medium text-amber-100" data-customer-savings-boundaries>
        {report.statements.power} {report.statements.billing} {report.statements.chip} {report.statements.phi}
      </p>
      <SavingsTable rows={report.rows} />
      {report.rows.filter((row) => row.edgeNodeNote).map((row) => (
        <p key={`${row.milestone}-edge-nodes`} className="text-sm text-zinc-300" data-edge-node-note={row.milestone}>
          {row.milestone} {row.scope}. {row.edgeNodeNote}
        </p>
      ))}
      <div className="space-y-3" data-economic-proxy data-proxy-label={report.proxyLabel}>
        <h3 className="text-base font-semibold text-zinc-100">V0.3 economic proxy</h3>
        <p className="text-sm text-zinc-300">
          Shown only for the V0.3 fixture, which defines it. Software-op cost {show(report.proxyUnits.softwareOpUnitCost)}. Memory-op cost {show(report.proxyUnits.memoryOpUnitCost)}.
          Label: {report.proxyLabel}.
        </p>
        {proxyRows.map((row) => (
          <div key={`${row.milestone}-${row.scope}`} data-proxy-scope={`${row.milestone}:${row.scope}`}>
            <p className="mb-2 text-sm text-zinc-400">{row.milestone} {row.scope}</p>
            {row.proxy ? <ProxyCells proxy={row.proxy} /> : null}
          </div>
        ))}
      </div>
      {report.measured.map((item) => <MeasuredBlock key={item.milestone} item={item} />)}
      {report.measuredV10.map((item) => <MeasuredBlockV10 key={item.milestone} item={item} />)}
      <div
        className="space-y-2 rounded-xl border border-amber-900/80 bg-amber-950/30 p-4"
        data-hardware-performance
        data-pnr-label={report.hardware.label}
        data-lut={report.hardware.lutTrellisComb}
        data-ff={report.hardware.ffTrellisFf}
        data-bram={report.hardware.bramDp16kd}
        data-fmax={report.hardware.fmaxMhz}
        data-chosen-seed={report.hardware.chosenSeed}
        data-device={report.hardware.device}
      >
        <h3 className="text-base font-semibold text-amber-100">V0.3 ECP5 place-and-route</h3>
        <p className="text-sm font-medium text-amber-100">{report.hardware.label}</p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-zinc-500">LUT TRELLIS_COMB</dt>
            <dd className="mt-1 font-mono text-zinc-100">{show(report.hardware.lutTrellisComb)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">FF TRELLIS_FF</dt>
            <dd className="mt-1 font-mono text-zinc-100">{show(report.hardware.ffTrellisFf)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">BRAM DP16KD</dt>
            <dd className="mt-1 font-mono text-zinc-100">{show(report.hardware.bramDp16kd)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Fmax MHz</dt>
            <dd className="mt-1 font-mono text-zinc-100">{show(report.hardware.fmaxMhz)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Chosen seed</dt>
            <dd className="mt-1 font-mono text-zinc-100">{show(report.hardware.chosenSeed)}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Device</dt>
            <dd className="mt-1 font-mono text-zinc-100">{report.hardware.device}</dd>
          </div>
        </dl>
        <p className="text-sm text-zinc-300">{report.hardware.disclosure}</p>
        <p className="text-sm text-zinc-400">Source: {report.hardware.fixturePath}</p>
      </div>
      <div className="space-y-2" data-not-savings>
        <h3 className="text-base font-semibold text-zinc-100">Not savings</h3>
        {report.notSavings.map((note) => (
          <p key={note.milestone} className="text-sm text-zinc-300" data-not-savings-milestone={note.milestone} data-not-savings-verdict={note.verdict}>
            {note.milestone} verdict is {note.verdict}. {note.leverageName} is {show(note.leverage)}. This milestone is not reported as savings.
          </p>
        ))}
        {report.omitted.map((item) => (
          <p key={item.milestone} className="text-sm text-zinc-300" data-omitted-milestone={item.milestone}>
            {item.reason}
          </p>
        ))}
        {report.unmapped.map((item) => (
          <p key={item.milestone} className="text-sm text-zinc-300" data-unmapped-milestone={item.milestone} data-unmapped-verdict={item.verdict}>
            {item.milestone} is {item.verdict}. {item.reason}
          </p>
        ))}
      </div>
      <AcquisitionGateAudit />
    </section>
  );
}
