import Link from "next/link";
import CoreMetric from "@/components/metric/CoreMetric";

const link = "text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]";
const subtleLink = "text-[#b6c0ce] underline underline-offset-4 transition-colors hover:text-[#f3f5f8]";
const card = "min-w-0 rounded-xl border border-white/[0.08] bg-[#11151c] p-5";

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
    <section
      id="live-proof"
      data-front-live-proof
      className="scroll-mt-8 space-y-6 rounded-2xl border border-[#2dd4bf]/25 bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#2dd4bf]">Live today · CPU_LIVE</p>
          <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">Verified runs on CPU</h2>
        </div>
        <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/12 px-3 py-1 font-mono text-xs text-[#2dd4bf]">
          VERIFIED EXECUTION SUBSTRATE
        </span>
      </div>

      <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
        Customer Execution is the live product today. A workload runs on the server CPU, its result is verified and recorded,
        and its measured cost is attached. This page shows no run figures: results appear on Workbench B and in Proof, next
        to the workload that produced them.
      </p>

      <CoreMetric />

      <ol className="grid list-none gap-3 p-0 sm:grid-cols-5">
        {LIVE_STEPS.map(([name, text], i) => (
          <li key={name} className="min-w-0 rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4">
            <p className="font-mono text-xs text-[#2dd4bf]">
              {String(i + 1).padStart(2, "0")} · {name}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{text}</p>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-5 pt-1 text-sm">
        <Link className={link} href="/workbench#run-your-workload">
          Run a workload on Workbench B
        </Link>
        <Link className={link} href="/workbench#proven-results">
          What we&apos;ve proven
        </Link>
        <Link className={link} href="/workbench/proof">
          See the proof
        </Link>
        <Link className={subtleLink} href="/workbench/acceptance">
          Acceptance contract
        </Link>
      </div>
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
    <section id="declare-assets-proof" data-front-dap className="scroll-mt-8 space-y-6 border-t border-white/[0.08] pt-12">
      <div className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">System architecture</p>
        <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">Declare, Assets &amp; Proof</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
          Shiyan DAP is built on two parts: Workspace A, where goals are declared and records are kept, and Workbench B, where
          the work runs. The technology is predictive workload orchestration and verifiable execution.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {parts.map(([name, text]) => (
          <div key={name} className={card}>
            <h3 className="text-base font-semibold text-[#f3f5f8]">{name}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function CustomerPath({ showStrip = true }: { showStrip?: boolean }) {
  return (
    <div className="space-y-5" data-front-customer-path>
      <div className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">Commercial workflow</p>
        <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">The customer path</h2>
      </div>
      {showStrip ? (
        <ol aria-label="Customer pipeline" className="flex list-none flex-wrap items-center gap-2 p-0 text-sm">
          {CUSTOMER_PIPELINE.map((step, i) => (
            <li key={step.label} className="flex items-center gap-2">
              {i > 0 ? <span aria-hidden="true" className="text-[#8b96a6]">→</span> : null}
              <Link
                href={step.href}
                className="rounded-full border border-white/[0.1] bg-[#11151c] px-3.5 py-1.5 text-xs text-[#f3f5f8] transition-colors hover:border-[#2dd4bf]/45"
              >
                {step.label}
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="max-w-3xl text-sm leading-relaxed text-[#9aa6b8]">
        A customer enters here, declares the goal in Workspace A, runs it on Workbench B, reviews the proof, accepts it, and
        decides on paid conversion. Accepted results return to Workspace A as retained experience. Conversion stays a human decision.
      </p>
      <div className="space-y-2 pt-2">
        <h3 className="text-sm font-medium text-[#f3f5f8]">From assessment to pilot or license</h3>
        <ol aria-label="Commercial path" className="flex list-none flex-wrap items-center gap-2 p-0 text-sm">
          {COMMERCIAL_PATH.map((step, i) => (
            <li key={step.label} className="flex items-center gap-2">
              {i > 0 ? <span aria-hidden="true" className="text-[#8b96a6]">→</span> : null}
              <Link href={step.href} className={link}>{step.label}</Link>
            </li>
          ))}
        </ol>
      </div>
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
    <section id="what-you-get" data-front-what-you-get className="scroll-mt-8 space-y-5 border-t border-white/[0.08] pt-12">
      <div className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">Deliverables</p>
        <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">What you get</h2>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item} className="rounded-xl border border-white/[0.08] bg-[#11151c] px-4 py-3.5 text-sm text-[#b6c0ce]">
            {item}
          </li>
        ))}
      </ul>
      <p className="max-w-3xl text-xs leading-relaxed text-[#8b96a6]" data-hypothesis-note>
        Commercial outcomes, including savings, retention and willingness to pay, remain hypotheses until demonstrated with external customers.
      </p>
    </section>
  );
}

export function StageOne() {
  return (
    <div className="rounded-xl border border-[#2dd4bf]/25 bg-[#11151c] p-6" data-stage="1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-[#2dd4bf]">Stage 1 · LIVE ON CPU</p>
        <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
          CPU_LIVE
        </span>
      </div>
      <h3 className="mt-2 text-lg font-semibold text-[#f3f5f8]">Make existing chips work harder</h3>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
        Live today on the server CPU: verified, costed customer runs. See{" "}
        <a className={link} href="#live-proof">Verified runs on CPU</a> above, or{" "}
        <Link className={link} href="/workbench#run-your-workload">run a workload</Link>.
      </p>
    </div>
  );
}

export function StageTwoIntro() {
  return (
    <div className="space-y-2" data-stage="2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-[#9aa6b8]">Stage 2 · SIMULATION ONLY</p>
        <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
          VIRTUAL_SILICON_SIMULATION_ONLY
        </span>
      </div>
      <h3 className="text-lg font-semibold text-[#f3f5f8]">Design specialized compute</h3>
      <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
        Virtual Silicon and 4D-SCP are simulation and stub work. Their results appear only as added evidence in proof and
        acceptance — never as live customer execution or physical hardware claims.
      </p>
    </div>
  );
}

export function StageThree() {
  return (
    <div className={card} data-stage="3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-[#8b96a6]">Stage 3 · PLANNED, NOT BUILT</p>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-[#8b96a6]">
          NO BOARD CONNECTED
        </span>
      </div>
      <h3 className="mt-2 text-lg font-semibold text-[#f3f5f8]">Help others build better compute</h3>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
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
    <section id="verticals" data-front-verticals className="scroll-mt-8 space-y-5 border-t border-white/[0.08] pt-12">
      <div className="space-y-1.5">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">Expansion trajectory</p>
        <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">Other verticals</h2>
        <p className="text-sm text-[#8b96a6]">
          Compute / Silicon → Physical AI / Robotics → Telematics / Governance: one recursively improving Aethel Node across cleanly separated verticals with their own hubs and pages.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {verticals.map((v) => (
          <div key={v.name} className={card}>
            <h3 className="text-base font-semibold text-[#f3f5f8]">{v.name}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#8b96a6]">{v.text}</p>
            <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
              {v.links.map((l) => <Link key={l.href} className={subtleLink} href={l.href}>{l.label}</Link>)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FrontFooter() {
  return (
    <footer data-front-footer className="space-y-5 border-t border-white/[0.08] pt-10 text-sm text-[#8b96a6]">
      <p className="max-w-3xl leading-relaxed text-[#b6c0ce]">
        Shiyan DAP is the product and demonstration environment for Aethel Node. Technology: predictive workload orchestration
        and verifiable execution. Core architecture: Workspace A / Workbench B.
      </p>
      <ul
        aria-label="Boundaries"
        className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-xl border border-white/[0.08] bg-[#11151c] p-4 font-mono text-xs text-[#8b96a6]"
        data-boundary-strip
      >
        {BOUNDARY_LINES.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </footer>
  );
}
