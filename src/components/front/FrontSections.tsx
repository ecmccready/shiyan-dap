import Link from "next/link";
import CoreMetric from "@/components/metric/CoreMetric";

/**
 * Front page sections (UI/UX PR 1). Static copy only: no API calls and no invented figures.
 * Wording follows the owner's commercial framing (DAP = Declare, Assets & Proof). Live run figures stay on
 * Workbench B and Proof, next to the workload that produced them.
 */

const link = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const card = "min-w-0 rounded-xl border border-zinc-800/80 bg-[#12141a] p-5 shadow-[0_0_0_1px_rgba(244,241,234,0.03)]";

/** The seven boundary lines, shown at the foot of the front page. */
export const BOUNDARY_LINES = [
  "CPU is the sole live customer execution substrate.",
  "GPU/TPU NOT_AVAILABLE.",
  "Virtual Silicon SIMULATION_ONLY.",
  "4D-SCP STUB_ONLY.",
  "Physical chip NOT_ESTABLISHED.",
  "Acquisition gate LOCKED (0 of 5).",
  "Physical board remains \"needs real board\".",
] as const;

/** The customer pipeline, in order. Workspace A is the start and the return point. */
export const CUSTOMER_PIPELINE = [
  { label: "Commercial Entry", href: "/" },
  { label: "Workspace A", href: "/workspace" },
  { label: "Workbench B", href: "/workbench#run-your-workload" },
  { label: "Proof", href: "/workbench/proof" },
  { label: "Acceptance", href: "/workbench/acceptance" },
  { label: "Paid conversion", href: "/workbench/convert" },
  { label: "back to Workspace A", href: "/workspace" },
] as const;

/** The commercial path from the framing, mapped to the pages that already do each step. */
export const COMMERCIAL_PATH = [
  { label: "Assessment", href: "/assess" },
  { label: "Characterization", href: "/journey/characterize" },
  { label: "Optimization", href: "/journey/optimize" },
  { label: "Proof", href: "/journey/prove" },
  { label: "Pilot or license", href: "/workbench/pilot" },
] as const;

const LIVE_STEPS = [
  ["Submit", "A workload and its size and seed are submitted on Workbench B with a tenant key."],
  ["Run on CPU", "The run executes on the server CPU and selects among candidate implementations (arms)."],
  ["Verify", "The output is checked against the reference output, and every step is appended to a hash-chained event log."],
  ["Cost", "A verified run carries its measured CPU time and, when a rate is configured, its cost. Unverified runs are never charged."],
  ["Statement", "Operators can download a usage statement (CSV) of verified runs for a date range. It is not an invoice."],
] as const;

export function LiveCpuProof() {
  return (
    <section id="live-proof" data-front-live-proof className="scroll-mt-8 space-y-5 rounded-2xl border border-emerald-900/50 bg-[#12141a] p-6">
      <p className="text-xs uppercase tracking-widest text-emerald-400">Live today</p>
      <h2 className="text-2xl font-semibold">Verified runs on CPU</h2>
      <p className="max-w-3xl text-zinc-300">
        Customer Execution is the live product today. A workload runs on the server CPU, its result is verified and recorded,
        and its measured cost is attached. This page shows no run figures: results appear on Workbench B and in Proof, next
        to the workload that produced them.
      </p>
      <CoreMetric />
      <ol className="grid list-none gap-3 p-0 sm:grid-cols-5">
        {LIVE_STEPS.map(([name, text], i) => (
          <li key={name} className={card}>
            <p className="font-mono text-xs text-emerald-400">{String(i + 1).padStart(2, "0")} · {name}</p>
            <p className="mt-2 text-sm text-zinc-300">{text}</p>
          </li>
        ))}
      </ol>
      <p className="text-sm">
        <Link className={link} href="/workbench#run-your-workload">Run a workload on Workbench B</Link>
        {" · "}
        <Link className={link} href="/workbench/proof">See the proof</Link>
      </p>
    </section>
  );
}

export function DeclareAssetsProof() {
  const parts = [
    ["Declare", "State the goal: the workload, its correctness requirements, and the baseline it is measured against."],
    ["Assets", "Workspace A holds the declared goals and the records. Workbench B runs the bounded work and keeps every run inspectable."],
    ["Proof", "Results are measured against the baseline, verified, costed, and packaged as reproducible evidence for review and acceptance."],
  ] as const;
  return (
    <section id="declare-assets-proof" data-front-dap className="scroll-mt-8 space-y-4">
      <h2 className="text-2xl font-semibold">Declare, Assets &amp; Proof</h2>
      <p className="max-w-3xl text-zinc-300">
        Shiyan DAP is built on two parts: Workspace A, where goals are declared and records are kept, and Workbench B, where
        the work runs. The technology is predictive workload orchestration and verifiable execution.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {parts.map(([name, text]) => (
          <div key={name} className={card}>
            <h3 className="font-semibold">{name}</h3>
            <p className="mt-2 text-sm text-zinc-300">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function CustomerPath() {
  return (
    <div className="space-y-4" data-front-customer-path>
      <h2 className="text-2xl font-semibold">The customer path</h2>
      <ol aria-label="Customer pipeline" className="flex list-none flex-wrap items-center gap-2 p-0 text-sm">
        {CUSTOMER_PIPELINE.map((step, i) => (
          <li key={step.label} className="flex items-center gap-2">
            {i > 0 ? <span aria-hidden="true" className="text-zinc-600">→</span> : null}
            <Link href={step.href} className="rounded-full border border-zinc-700 px-3 py-1 text-zinc-100 hover:border-emerald-500">{step.label}</Link>
          </li>
        ))}
      </ol>
      <p className="text-sm text-zinc-400">
        A customer enters here, declares the goal in Workspace A, runs it on Workbench B, reviews the proof, accepts it, and
        decides on paid conversion. Accepted results return to Workspace A as retained experience. Conversion stays a human decision.
      </p>
      <h3 className="pt-2 text-lg font-semibold">From assessment to pilot or license</h3>
      <ol aria-label="Commercial path" className="flex list-none flex-wrap items-center gap-2 p-0 text-sm">
        {COMMERCIAL_PATH.map((step, i) => (
          <li key={step.label} className="flex items-center gap-2">
            {i > 0 ? <span aria-hidden="true" className="text-zinc-600">→</span> : null}
            <Link href={step.href} className={link}>{step.label}</Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function FrontWhatYouGet() {
  const items = [
    "A baseline for your workload, labelled with how it was measured.",
    "Candidate strategies evaluated against that baseline, including the ones that did not help.",
    "Verified, reproducible results with measured CPU time and cost.",
    "A proof package for review and acceptance.",
  ] as const;
  return (
    <section id="what-you-get" data-front-what-you-get className="scroll-mt-8 space-y-3">
      <h2 className="text-2xl font-semibold">What you get</h2>
      <ul className="list-disc space-y-1 pl-5 text-zinc-300">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
      <p className="max-w-3xl text-sm text-amber-200" data-hypothesis-note>
        Commercial outcomes, including savings, retention and willingness to pay, remain hypotheses until demonstrated with external customers.
      </p>
    </section>
  );
}

export function StageOne() {
  return (
    <div className={card} data-stage="1">
      <p className="font-mono text-xs text-emerald-400">Stage 1 · LIVE ON CPU</p>
      <h3 className="mt-1 text-lg font-semibold">Make existing chips work harder</h3>
      <p className="mt-2 text-sm text-zinc-300">
        Live today on the server CPU: verified, costed customer runs. See <a className={link} href="#live-proof">Verified runs on CPU</a> above,
        or <Link className={link} href="/workbench#run-your-workload">run a workload</Link>.
      </p>
    </div>
  );
}

export function StageTwoIntro() {
  return (
    <div className="space-y-2" data-stage="2">
      <p className="font-mono text-xs text-amber-300">Stage 2 · SIMULATION ONLY</p>
      <h3 className="text-lg font-semibold">Design specialized compute</h3>
      <p className="max-w-3xl text-sm text-zinc-300">
        Virtual Silicon and 4D-SCP are simulation and stub work. Their results appear only as added evidence in proof and
        acceptance. The reference material below opened this page before; it is kept here in full.
      </p>
    </div>
  );
}

export function StageThree() {
  return (
    <div className={card} data-stage="3">
      <p className="font-mono text-xs text-zinc-400">Stage 3 · PLANNED, NOT BUILT</p>
      <h3 className="mt-1 text-lg font-semibold">Help others build better compute</h3>
      <p className="mt-2 text-sm text-zinc-300">
        Bring your own board: customers connect their own hardware and get the same verify-and-cost flow. This is a planned
        design only. Nothing is built yet, and no board is connected.
      </p>
    </div>
  );
}

export function OtherVerticals() {
  const verticals = [
    { name: "Physical AI / Robotics", text: "Long-horizon robotics policies and benchmarks (synthetic fixtures).", links: [
      { label: "Robotics hub", href: "/robotics" },
      { label: "Robotics", href: "/workbench/robotics" },
      { label: "Benchmark", href: "/workbench/robotics/benchmark" },
    ] },
    { name: "Telematics / Governance", text: "Level 4 runs, status, evidence conditions, and global health evidence pages.", links: [
      { label: "Telematics hub", href: "/telematics" },
      { label: "Level 4 status", href: "/workbench/status" },
      { label: "Evidence conditions", href: "/workbench/conditions" },
      { label: "Global health evidence", href: "/workbench/global" },
    ] },
    { name: "Medicare", text: "Public-data intelligence over a synthetic fixture.", links: [
      { label: "Medicare hub", href: "/medicare" },
      { label: "Medicare · Public Data Intelligence", href: "/workbench/medicare" },
    ] },
  ] as const;
  return (
    <section id="verticals" data-front-verticals className="scroll-mt-8 space-y-3">
      <h2 className="text-2xl font-semibold">Other verticals</h2>
      <p className="text-sm text-zinc-400">Separate verticals with their own pages. Every page stays reachable from the Verticals menu in the header.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {verticals.map((v) => (
          <div key={v.name} className={card}>
            <h3 className="font-semibold">{v.name}</h3>
            <p className="mt-2 text-sm text-zinc-400">{v.text}</p>
            <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
              {v.links.map((l) => <Link key={l.href} className={link} href={l.href}>{l.label}</Link>)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FrontFooter() {
  return (
    <footer data-front-footer className="space-y-3 border-t border-zinc-800 pt-6 text-sm text-zinc-400">
      <p>
        Shiyan DAP is the product and demonstration environment for Aethel Node. Technology: predictive workload orchestration
        and verifiable execution. Core architecture: Workspace A / Workbench B.
      </p>
      <ul aria-label="Boundaries" className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-zinc-800 bg-[#12141a] p-3 text-xs text-zinc-400" data-boundary-strip>
        {BOUNDARY_LINES.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </footer>
  );
}
