/**
 * Compact Virtual Silicon V1.0 evidence entry for the existing proof and acceptance surfaces.
 * Every number is copied from fixtures/capability/virtual-silicon-v1.0.json; the V1.0 check compares them.
 * Additional evidence only. It does not replace any step of the customer journey.
 */
import Link from "next/link";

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
    </div>
  );
}
