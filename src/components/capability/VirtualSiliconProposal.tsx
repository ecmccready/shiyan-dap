import Link from "next/link";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const FRAMING = "This is a proposed architecture, not an established performance theorem.";
const CELL = "T_i = (V_i, E_i, F_i, S_i)";
const EQUATION = "Z_{t+1} = A( ∪_i T_i [ B_i ( C_i(X_t), M_t ) ] )";
const OUTCOME = "Z_{t+1}";

const TIERS = [
  {
    id: "1",
    kicker: "Tier 1",
    name: "AETHEL NODE",
    detail: "Autonomous intelligence · recursive memory · orchestration",
    note: "Proposed orchestration for this stack. It is not running, and it is not the Level 4 plant.",
    marks: ["PROPOSED", "NOT YET IMPLEMENTED"],
  },
  {
    id: "2",
    kicker: "Tier 2",
    name: "Execution and optimization",
    detail: "BarrierNode v1 (bounded execution and reuse) + 4D-SCP (specialized state processing)",
    note: "BarrierNode v1 and 4D-SCP each have separate software-simulation records. Those records are not measurements of this stack. Integrating them here is proposed. 4D-SCP stays unwired from production routes. The proposed integration is NOT YET IMPLEMENTED.",
    marks: ["SIMULATION ONLY — UNWIRED", "PROPOSED INTEGRATION"],
  },
  {
    id: "3",
    kicker: "Tier 3",
    name: "TETRAHEDRAL MULTISCALE FABRIC",
    detail: "Computational cells · clusters · interconnect · hierarchical state",
    note: "A proposed fabric. No cell, cluster, or interconnect in this stack has been built.",
    marks: ["PROPOSED", "NOT YET IMPLEMENTED"],
  },
  {
    id: "4",
    kicker: "Tier 4",
    name: "VIRTUAL SILICON ENGINEERING",
    detail: "Simulation · RTL generation · verification · FPGA · ASIC design handoff",
    note: "RTL generation, verification, FPGA bring-up, and ASIC handoff for this architecture have not started. Existing 4D-SCP RTL simulation is a separate research track.",
    marks: ["NOT YET IMPLEMENTED", "PROPOSED"],
  },
] as const;

const LEVELS = [
  {
    id: "1",
    name: "Tetrahedral processing cell",
    detail: "Four vertices, six edges, four faces, local state.",
  },
  {
    id: "2",
    name: "Tetrahedral cluster",
    detail: "A proposed grouping of cells. No cluster in this stack has been built.",
  },
  {
    id: "3",
    name: "Multiscale virtual chip",
    detail: "A proposed composition of clusters. This is not a physical chip.",
  },
  {
    id: "4",
    name: "Autonomous chip orchestration",
    detail: "Aethel Node. Proposed Level 4 names orchestration of this architecture. It does not replace the Level 4 plant.",
  },
] as const;

const MILESTONES = [
  {
    id: "V0",
    intent: "Specification and types",
    evidence:
      "A committed specification and types-only descriptors for the cell, the system equation, the four levels, the milestones, and the benchmark plan. No runtime behavior. The types-only module in this repository does not close this milestone.",
  },
  {
    id: "V1",
    intent: "Cell and cluster software simulation and a pre-registered benchmark",
    evidence:
      "A frozen pre-registration, fresh untouched seeds, a software simulation of one cell and one cluster, full cost accounting, and a recorded 100% probe rejection. No such run exists.",
  },
  {
    id: "V2",
    intent: "RTL generation and cycle-accurate verification",
    evidence:
      "Generated RTL for this architecture and a cycle-accurate check against a frozen reference. Existing 4D-SCP RTL simulation is a separate research track and is not this milestone.",
  },
  {
    id: "V3",
    intent: "FPGA hardware bring-up and real-board power and timing measurement",
    evidence:
      "A programmed board, a measured power result, and a measured timing result. Until that measurement exists, power stays needs real board.",
  },
  {
    id: "V4",
    intent: "ASIC design handoff and independent signoff",
    evidence:
      "A design package handed off for ASIC design and a signoff written by a reviewer who did not author the design. No handoff exists.",
  },
] as const;

const CONFIGURATIONS = [
  {
    name: "Baseline flat/fixed",
    detail: "A flat fixed schedule. No 4D-SCP processing, no BarrierNode reuse, and no tetrahedral coordination.",
  },
  {
    name: "4D-SCP processing alone",
    detail: "C_i(X_t) only. No BarrierNode reuse and no tetrahedral coordination.",
  },
  {
    name: "BarrierNode + tetrahedral coordination",
    detail: "B_i and T_i together. This configuration does not claim the full Aethel orchestration.",
  },
  {
    name: "Full proposed integrated stack",
    detail: "A(∪_i T_i[B_i(C_i(X_t), M_t)]). Aethel orchestration around every proposed cell.",
  },
] as const;

const PRINCIPLES = [
  ["Dual-die coordination", "A principle for coordinating more than one region. Not a dual-die floorplan and not a copy of a physical die."],
  ["Specialized engines", "A principle for giving different work to different engines. 4D-SCP is the proposed specialized state processor. It is not an NVIDIA engine."],
  ["High-speed interconnect", "A principle for a fast path between regions. The six edges are the proposed interconnect. They are not a shipped link product."],
  ["Reliability", "A principle that a result is accepted only after a check. No reliability result has been measured for this stack."],
] as const;

function Mark({ label }: { label: string }) {
  const simulation = label.startsWith("SIMULATION");
  const proposed = label.startsWith("PROPOSED");
  const tone = simulation
    ? "border-sky-800 bg-sky-950 text-sky-100"
    : proposed
      ? "border-amber-700 bg-amber-950 text-amber-100"
      : "border-zinc-600 bg-zinc-900 text-zinc-200";
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}>
      {label}
    </span>
  );
}

function ProposedMarks() {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Mark label="PROPOSED" />
      <Mark label="NOT YET IMPLEMENTED" />
    </span>
  );
}

function TetrahedralDiagram() {
  const vertices = [
    { id: "V1", x: 120, y: 28 },
    { id: "V2", x: 36, y: 168 },
    { id: "V3", x: 204, y: 168 },
    { id: "V4", x: 156, y: 96 },
  ] as const;
  const edges = [
    ["V1", "V2"],
    ["V1", "V3"],
    ["V2", "V3"],
    ["V1", "V4"],
    ["V2", "V4"],
    ["V3", "V4"],
  ] as const;
  const at = Object.fromEntries(vertices.map((vertex) => [vertex.id, vertex]));
  return (
    <figure className="space-y-2" data-tetrahedral-diagram>
      <svg viewBox="0 0 240 200" role="img" aria-labelledby="tetra-title tetra-desc" className="mx-auto h-52 w-full max-w-xs">
        <title id="tetra-title">Proposed tetrahedral cell</title>
        <desc id="tetra-desc">Four vertices and six edges. A proposed topology, not a physical floorplan.</desc>
        {edges.map(([from, to]) => (
          <line
            key={`${from}-${to}`}
            x1={at[from]!.x}
            y1={at[from]!.y}
            x2={at[to]!.x}
            y2={at[to]!.y}
            stroke="currentColor"
            className="text-emerald-700"
            strokeWidth="1.5"
          />
        ))}
        {vertices.map((vertex) => (
          <g key={vertex.id}>
            <circle cx={vertex.x} cy={vertex.y} r="12" className="fill-zinc-950 stroke-amber-400" strokeWidth="1.5" />
            <text x={vertex.x} y={vertex.y + 3} textAnchor="middle" className="fill-zinc-100 text-[9px]" fontSize="9">
              {vertex.id}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="text-center text-xs text-zinc-500">
        Proposed topology. Four vertices, six edges, four faces. Not a physical floorplan.
      </figcaption>
    </figure>
  );
}

/** Presentational proposal. No fixtures, no engine imports, no measured results. */
export function VirtualSiliconProposal() {
  return (
    <div className="space-y-10" data-virtual-silicon-proposal>
      <section id="proposed-stack" className="scroll-mt-8 space-y-4" aria-labelledby="stack-heading">
        <div className="space-y-2">
          <h2 id="stack-heading" className="text-xl font-semibold">Proposed technology stack</h2>
          <p className="text-sm text-zinc-400">
            Four tiers, read from orchestration at the top to engineering handoff at the bottom.
            This is a proposed stack. Nothing in it is implemented as virtual silicon.
          </p>
        </div>
        <ol className="space-y-3">
          {TIERS.map((tier, index) => (
            <li key={tier.id} data-tier={tier.id}>
              {index > 0 ? <p className="pb-3 text-center text-lg leading-none text-zinc-600" aria-hidden="true">↓</p> : null}
              <article className={`space-y-2 rounded-xl border p-4 ${tier.id === "1" ? "border-amber-800/80 bg-amber-950/20" : "border-zinc-700"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">{tier.kicker}</p>
                  {tier.marks.map((mark) => <Mark key={mark} label={mark} />)}
                </div>
                <h3 className="text-lg font-semibold">{tier.name}</h3>
                <p className="text-sm text-zinc-200">{tier.detail}</p>
                <p className="text-sm text-zinc-400">{tier.note}</p>
              </article>
            </li>
          ))}
        </ol>
      </section>

      <section id="organizational-principles" className="scroll-mt-8 space-y-3 rounded-xl border border-zinc-700 p-5" data-blackwell-principles>
        <h2 className="text-xl font-semibold">Organizational principles reference</h2>
        <p className="text-sm text-zinc-300">
          NVIDIA Blackwell is an architectural reference for organizational principles only: dual-die coordination, specialized engines, high-speed interconnect, and reliability. This proposal is not a copy of the physical layout. It is not a physical chip. It does not compete with or replace NVIDIA Blackwell or Google&apos;s TPU.
        </p>
        <dl className="grid gap-3 sm:grid-cols-2">
          {PRINCIPLES.map(([name, detail]) => (
            <div key={name} className="rounded-lg border border-zinc-800 p-3">
              <dt className="text-sm font-semibold text-zinc-100">{name}</dt>
              <dd className="mt-1 text-sm text-zinc-400">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="mathematical-framing" className="scroll-mt-8 space-y-4" aria-labelledby="framing-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="framing-heading" className="text-xl font-semibold">Mathematical framing</h2>
          <ProposedMarks />
        </div>
        <p className="text-sm font-medium text-amber-200" data-architecture-framing>{FRAMING}</p>
        <div className="grid items-center gap-6 lg:grid-cols-[16rem_1fr]">
          <TetrahedralDiagram />
          <div className="space-y-3">
            <p className="text-sm text-zinc-300">Proposed tetrahedral cell.</p>
            <p className="overflow-x-auto font-mono text-sm text-zinc-100">{CELL}</p>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-zinc-500">V_i</dt><dd>Four vertices</dd></div>
              <div><dt className="text-zinc-500">E_i</dt><dd>Six edges</dd></div>
              <div><dt className="text-zinc-500">F_i</dt><dd>Four faces</dd></div>
              <div><dt className="text-zinc-500">S_i</dt><dd>Computational state</dd></div>
            </dl>
          </div>
        </div>
        <div className="space-y-3 rounded-xl border border-zinc-700 p-4">
          <p className="text-sm text-zinc-300">Proposed system outcome.</p>
          <p className="overflow-x-auto font-mono text-sm text-zinc-100">{EQUATION}</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="font-mono text-zinc-500">C_i</dt><dd>4D-SCP processing</dd></div>
            <div><dt className="font-mono text-zinc-500">B_i</dt><dd>BarrierNode execution and reuse control</dd></div>
            <div><dt className="font-mono text-zinc-500">M_t</dt><dd>Verified experience</dd></div>
            <div><dt className="font-mono text-zinc-500">T_i</dt><dd>Tetrahedral coordination</dd></div>
            <div><dt className="font-mono text-zinc-500">A</dt><dd>Aethel orchestration</dd></div>
            <div><dt className="font-mono text-zinc-500">X_t</dt><dd>Input at time t</dd></div>
            <div><dt className="font-mono text-zinc-500">{OUTCOME}</dt><dd>Verified system outcome</dd></div>
          </dl>
          <p className="text-sm text-zinc-400">
            No term in this expression has been measured as a combined system.
            Linked software-simulation records stay on their own evidence pages.
            They are not substituted for this expression.
          </p>
        </div>
      </section>

      <section id="four-levels" className="scroll-mt-8 space-y-4" aria-labelledby="levels-heading">
        <div className="space-y-2">
          <h2 id="levels-heading" className="text-xl font-semibold">Four levels</h2>
          <p className="text-sm text-zinc-400">
            Each level is proposed. Proposed Level 4 is Aethel Node orchestration of this architecture.
            It is not the Level 4 plant. This page does not write into Level 4.
          </p>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2">
          {LEVELS.map((level) => (
            <li key={level.id} className="space-y-2 rounded-xl border border-zinc-700 p-4" data-level={level.id}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-300">Level {level.id}</p>
                <ProposedMarks />
              </div>
              <h3 className="font-semibold">{level.name}</h3>
              <p className="text-sm text-zinc-400">{level.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="milestones" className="scroll-mt-8 space-y-3" aria-labelledby="milestones-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="milestones-heading" className="text-xl font-semibold">Milestones V0–V4</h2>
          <ProposedMarks />
        </div>
        <p className="text-sm text-zinc-400">
          Every milestone is proposed. The evidence column states what would be required.
          None of that evidence has been produced for this architecture.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">Proposed milestones V0 through V4 and the evidence each one requires</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Milestone</th>
                <th className="px-3 py-2 font-medium">Intent</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Evidence required</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {MILESTONES.map((row) => (
                <tr key={row.id} className="border-t border-zinc-800 align-top" data-milestone={row.id}>
                  <th className="px-3 py-3 font-mono font-medium text-zinc-100">{row.id}</th>
                  <td className="px-3 py-3">{row.intent}</td>
                  <td className="px-3 py-3"><ProposedMarks /></td>
                  <td className="px-3 py-3 text-zinc-400">{row.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="first-benchmark-plan" className="scroll-mt-8 space-y-3" aria-labelledby="benchmark-heading" data-benchmark-plan>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="benchmark-heading" className="text-xl font-semibold">First benchmark plan</h2>
          <Mark label="PROPOSED — NOT YET RUN" />
          <Mark label="NOT YET IMPLEMENTED" />
        </div>
        <p className="text-sm text-zinc-300">
          Four proposed configurations. Pre-registration, fresh untouched seeds, full cost accounting, and 100% probe rejection are required before any run.
        </p>
        <p className="text-sm font-medium text-amber-200">Zero runs have been executed yet.</p>
        <ol className="list-decimal space-y-3 pl-5">
          {CONFIGURATIONS.map((row) => (
            <li key={row.name} className="space-y-1">
              <p className="font-semibold text-zinc-100">{row.name}</p>
              <p className="text-sm text-zinc-400">{row.detail}</p>
              <Mark label="PROPOSED — NOT YET RUN" />
            </li>
          ))}
        </ol>
        <p className="text-sm text-zinc-400">
          This plan records no speed, power, area, or throughput. There is no result to report.
        </p>
      </section>

      <section id="separate-evidence" className="scroll-mt-8 space-y-3 rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-5" data-separate-evidence>
        <h2 className="text-xl font-semibold">Linked software simulation, separate from this proposal</h2>
        <p className="text-sm text-zinc-300">
          Adaptive v4, BarrierNode v1, and 4D-SCP RTL simulation have committed software-simulation records on the pages below.
          Those records are not measurements of Aethel Virtual Silicon.
          This page does not restate them and does not treat them as results of the proposed stack.
          No physical FPGA result and no ASIC result is claimed here.
        </p>
        <p className="text-sm">
          <Link href="/workbench/compute-proof" className={linkClass}>Computational Improvement Proof</Link>
          {" · "}
          <Link href="/workbench/universal-improvement" className={linkClass}>Universal Improvement Engine</Link>
        </p>
      </section>
    </div>
  );
}
