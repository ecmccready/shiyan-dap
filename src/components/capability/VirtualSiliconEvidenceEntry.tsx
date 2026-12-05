/**
 * Compact Virtual Silicon V1.0 evidence entry for the existing proof and acceptance surfaces.
 * Every number is copied from fixtures/capability/virtual-silicon-v1.0.json; the V1.0 check compares them.
 * Additional evidence only. It does not replace any step of the customer journey.
 * The V1.1 lines are copied from fixtures/capability/virtual-silicon-v1.1.json; the V1.1 check compares them.
 * The V1.1 amendment A lines are copied from fixtures/capability/virtual-silicon-v1.1-amendment-a.json; the amendment check compares them.
 * The V1.2 lines are copied from fixtures/capability/virtual-silicon-v1.2.json; the V1.2 check compares them.
 * The V1.2 amendment A lines are copied from fixtures/capability/virtual-silicon-v1.2-amendment-a.json; the amendment check compares them.
 * The V1.3 lines are copied from fixtures/capability/virtual-silicon-v1.3.json; the V1.3 check compares them.
 * The V1.3 amendment A line is copied from fixtures/capability/virtual-silicon-v1.3-amendment-a.json; the amendment check compares it.
 */
import Link from "next/link";

const ENTRY_V13A = {
  "verdict": "MET",
  "originalVerdict": "NOT MET",
  "a": "met on shared-clusters",
  "b": "met on every family",
  "separation": "recurring-superclusters confirmed (D_f 600, fresh-seed D_actual 600, tau 0)"
} as const;

const ENTRY_V13 = {
  "verdict": "NOT MET",
  "a": "met on shared-clusters",
  "b": "failed on recurring-superclusters",
  "win": "shared-clusters: L1-reuse 355338 vs optimized L0 539712"
} as const;

const ENTRY_V12A = {
  "verdict": "MET",
  "originalVerdict": "NOT MET",
  "amortized": "909869",
  "choices": "repeat-cycle: L0-execute 202392 (best fixed 202392); repeat-spread: L0-execute 202392 (best fixed 202392); hot-cold: L0-execute 202392 (best fixed 202392); hot-cold-replay: L0-execute 202392 (best fixed 202392); no-repeat: L0-execute 202392 (best fixed 202392); cross-run: L0-execute 202392 (best fixed 202392)"
} as const;

const ENTRY_V12 = {
  "verdict": "NOT MET",
  "adaptive": "2124221",
  "learning": "907871",
  "bestFixed": "flat-closed-form 1214352",
  "choices": "repeat-cycle: L0-execute; repeat-spread: L0-execute; hot-cold: L0-execute; hot-cold-replay: L0-execute; no-repeat: L0-execute; cross-run: L0-execute"
} as const;

const ENTRY = {
  verdict: "MET",
  flatOps: "5211",
  v09Ops: "4835.763888888889",
  v10Ops: "4369.423611111112",
  flatProxy: "5435",
  v09Proxy: "6671.125",
  v10Proxy: "6441.479166666667",
  proxyBelowFlat: false,
} as const;

const ENTRY_V11 = {
  "verdict": "NOT MET",
  "allFlat": true,
  "workloads": [
    {
      "id": "repeat-cycle",
      "choice": "flat-closed-form",
      "proxy": "2812.833333333334",
      "bestFixed": "2811"
    },
    {
      "id": "hot-cold",
      "choice": "flat-closed-form",
      "proxy": "2812.833333333334",
      "bestFixed": "2811"
    },
    {
      "id": "no-repeat",
      "choice": "flat-closed-form",
      "proxy": "2812.833333333334",
      "bestFixed": "2811"
    },
    {
      "id": "cross-run",
      "choice": "flat-closed-form",
      "proxy": "2812.833333333334",
      "bestFixed": "2811"
    },
    {
      "id": "repeat-cycle-b",
      "choice": "flat-closed-form",
      "proxy": "2813.319444444445",
      "bestFixed": "2811"
    },
    {
      "id": "no-repeat-b",
      "choice": "flat-closed-form",
      "proxy": "2813.319444444445",
      "bestFixed": "2811"
    }
  ]
} as const;

const ENTRY_V11A = {
  "verdict": "MET",
  "originalVerdict": "NOT MET",
  "oneTime": "4325979",
  "workloads": [
    {
      "id": "repeat-cycle",
      "choice": "flat-closed-form",
      "proxy": "2811",
      "bestFixed": "2811"
    },
    {
      "id": "hot-cold",
      "choice": "flat-closed-form",
      "proxy": "2811",
      "bestFixed": "2811"
    },
    {
      "id": "no-repeat",
      "choice": "flat-closed-form",
      "proxy": "2811",
      "bestFixed": "2811"
    },
    {
      "id": "cross-run",
      "choice": "flat-closed-form",
      "proxy": "2811",
      "bestFixed": "2811"
    },
    {
      "id": "repeat-cycle-b",
      "choice": "flat-closed-form",
      "proxy": "2811",
      "bestFixed": "2811"
    },
    {
      "id": "no-repeat-b",
      "choice": "flat-closed-form",
      "proxy": "2811",
      "bestFixed": "2811"
    }
  ]
} as const;

export function VirtualSiliconEvidenceEntry() {
  return (
    <div className="space-y-1 rounded-lg border border-zinc-700 p-3 text-sm text-zinc-300" data-virtual-silicon-evidence="V1.0">
      <p className="font-semibold text-zinc-100">Additional evidence: Virtual Silicon V1.0 (software simulation, verdict {ENTRY.verdict})</p>
      <p>
        Counted ops per verified outcome: flat {ENTRY.flatOps}, V0.9 {ENTRY.v09Ops}, V1.0 {ENTRY.v10Ops}.
        Proxy per verified outcome (proxy, not market price): flat {ENTRY.flatProxy}, V0.9 {ENTRY.v09Proxy}, V1.0 {ENTRY.v10Proxy}.
        {ENTRY.proxyBelowFlat ? " The proxy is lower than flat." : " No proxy saving against flat is claimed."}
      </p>
      <p>
        Supporting evidence only. Power needs real board. No live customer billing is claimed.{" "}
        <Link href="/workbench/virtual-silicon#v10-persistent-memory" className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">V1.0 record</Link>
      </p>
      <p data-virtual-silicon-evidence-v11={ENTRY_V11.verdict}>
        Additional evidence, Virtual Silicon V1.1 autonomous strategy selection (software simulation, verdict {ENTRY_V11.verdict}). Selected strategy and held-out proxy per verified outcome with every policy operation counted (proxy, not market price):{" "}
        {ENTRY_V11.workloads.map((w) => `${w.id} ${w.choice} ${w.proxy} (best fixed ${w.bestFixed})`).join("; ")}.
        {ENTRY_V11.allFlat ? " The cheapest verified path on every workload was flat + closed-form formulas; it did not use the hierarchy." : ""}{" "}
        <Link href="/workbench/virtual-silicon#v11-autonomous-selection" className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">V1.1 record</Link>
      </p>
      <p data-virtual-silicon-evidence-v11a={ENTRY_V11A.verdict}>
        Additional evidence, V1.1 amendment A offline policy (verdict {ENTRY_V11A.verdict}; the original sealed V1.1 result stays {ENTRY_V11A.originalVerdict}). Frozen choice and held-out proxy per verified outcome, zero policy operations charged per workload (proxy, not market price):{" "}
        {ENTRY_V11A.workloads.map((w) => `${w.id} ${w.choice} ${w.proxy} (best fixed ${w.bestFixed})`).join("; ")}.
        {" "}The decision cost is a one-time calibration, proxy numerator {ENTRY_V11A.oneTime}, amortized and not charged per workload.
      </p>
      <p data-virtual-silicon-evidence-v12={ENTRY_V12.verdict}>
        Additional evidence, Virtual Silicon V1.2 probabilistic multiscale autonomy (software simulation, verdict {ENTRY_V12.verdict}). Expected-cost choice per workload: {ENTRY_V12.choices}.
        {" "}Aggregate proxy numerator with all learning and policy operations counted (proxy, not market price): adaptive {ENTRY_V12.adaptive}, of which one-time learning {ENTRY_V12.learning}; best fixed arm {ENTRY_V12.bestFixed}.{" "}
        <Link href="/workbench/virtual-silicon#v12-probabilistic-autonomy" className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">V1.2 record</Link>
      </p>
      <p data-virtual-silicon-evidence-v12a={ENTRY_V12A.verdict}>
        Additional evidence, V1.2 amendment A offline frozen choice (verdict {ENTRY_V12A.verdict}; the original sealed V1.2 result stays {ENTRY_V12A.originalVerdict}). Frozen choice and held-out proxy numerator, zero policy operations charged per workload (proxy, not market price): {ENTRY_V12A.choices}.
        {" "}Learning cost {ENTRY_V12A.amortized}, amortized, not part of the per-workload success condition.
      </p>
      <p data-virtual-silicon-evidence-v13={ENTRY_V13.verdict}>Additional evidence, V1.3 hierarchy advantage test (verdict {ENTRY_V13.verdict}): hard requirement (a) {ENTRY_V13.a} ({ENTRY_V13.win}); condition (b) {ENTRY_V13.b}. Proxy numerators, proxy, not market price.</p>
      <p data-virtual-silicon-evidence-amendment-v13a={ENTRY_V13A.verdict}>Additional evidence, V1.3 amendment A measured L1-vs-L2 separation (verdict {ENTRY_V13A.verdict}; the original V1.3 result stays {ENTRY_V13A.originalVerdict}): requirement (a) {ENTRY_V13A.a}; condition (b) {ENTRY_V13A.b}; {ENTRY_V13A.separation}. Constants measured in the original V1.3 run, fresh seeds; proxy, not market price.</p>
    </div>
  );
}
