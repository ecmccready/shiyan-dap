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
    note: "BarrierNode v1 and 4D-SCP each have separate software-simulation records. Those records are not measurements of this stack. Milestone V0 calls the BarrierNode v1 loop and a 4D-SCP stub inside one software cell. That call is not this tier's production integration. 4D-SCP stays unwired from production routes. The proposed integration is NOT YET IMPLEMENTED.",
    marks: ["SIMULATION ONLY — UNWIRED", "PROPOSED INTEGRATION"],
  },
  {
    id: "3",
    kicker: "Tier 3",
    name: "TETRAHEDRAL MULTISCALE FABRIC",
    detail: "Computational cells · clusters · interconnect · hierarchical state",
    note: "Milestone V0 software simulation of one cell is implemented. V0.7 tests four cells as one Level 1 unit. The full cluster and the interconnect in this stack are NOT YET IMPLEMENTED.",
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
    detail: "Four vertices, six edges, four faces, local state. Milestone V0 simulates this cell in software. The level stays proposed as part of the stack.",
  },
  {
    id: "2",
    name: "Tetrahedral cluster",
    detail: "A proposed grouping of cells in the full stack. V0.7 runs a small-scale Level 1 test of four V0 cells. That test does not complete this level, and it does not complete milestone V1.",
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
    intent: "Specification and types, and a tetrahedral cell software simulation",
    status: "IMPLEMENTED",
    evidence:
      "A sealed pre-registration, fresh seeds, and a software simulation of one tetrahedral cell across four configurations. Counted software operations only. The 4D-SCP path is a stub, not RTL hardware. No cluster. Power stays needs real board.",
  },
  {
    id: "V1",
    intent: "Cell and cluster software simulation and a pre-registered benchmark",
    status: "PROPOSED",
    evidence:
      "A frozen pre-registration of one cell and one cluster together, covering the full milestone scope. V0.7 records a small-scale Level 1 test of four cells. That test does not complete this milestone.",
  },
  {
    id: "V2",
    intent: "RTL generation and cycle-accurate verification",
    status: "PROPOSED",
    evidence:
      "Generated RTL for this architecture and a cycle-accurate check against a frozen reference. Existing 4D-SCP RTL simulation is a separate research track and is not this milestone.",
  },
  {
    id: "V3",
    intent: "FPGA hardware bring-up and real-board power and timing measurement",
    status: "PROPOSED",
    evidence:
      "A programmed board, a measured power result, and a measured timing result. Until that measurement exists, power stays needs real board.",
  },
  {
    id: "V4",
    intent: "ASIC design handoff and independent signoff",
    status: "PROPOSED",
    evidence:
      "A design package handed off for ASIC design and a signoff written by a reviewer who did not author the design. No handoff exists.",
  },
] as const;

const V0_ROWS = [
  {
    id: "baseline",
    label: "Baseline",
    totalOps: 16192,
    computeOps: 14656,
    communicationOps: 768,
    edgeMessages: 384,
    commPercent: "4.743083",
    barrierLoopOps: 0,
    scpStubOps: 0,
    memoryStore: 0,
    memoryRetrieve: 320,
    memoryVerify: 448,
    computationsAvoided: 0,
    verified: "64/64",
    probesRejected: 64,
    opsPerVerifiedOutcome: "253",
    leverageVsBaseline: "1",
  },
  {
    id: "barrier",
    label: "BarrierNode only",
    totalOps: 8400,
    computeOps: 3664,
    communicationOps: 192,
    edgeMessages: 96,
    commPercent: "2.285714",
    barrierLoopOps: 2944,
    scpStubOps: 0,
    memoryStore: 176,
    memoryRetrieve: 640,
    memoryVerify: 784,
    computationsAvoided: 10992,
    verified: "64/64",
    probesRejected: 64,
    opsPerVerifiedOutcome: "131.25",
    leverageVsBaseline: "1.927619047619",
  },
  {
    id: "scp-stub",
    label: "4D-SCP stub only",
    totalOps: 17408,
    computeOps: 14656,
    communicationOps: 768,
    edgeMessages: 384,
    commPercent: "4.411765",
    barrierLoopOps: 0,
    scpStubOps: 1216,
    memoryStore: 0,
    memoryRetrieve: 320,
    memoryVerify: 448,
    computationsAvoided: 0,
    verified: "64/64",
    probesRejected: 64,
    opsPerVerifiedOutcome: "272",
    leverageVsBaseline: "0.930147058824",
  },
  {
    id: "integrated",
    label: "Integrated",
    totalOps: 9616,
    computeOps: 3664,
    communicationOps: 192,
    edgeMessages: 96,
    commPercent: "1.996672",
    barrierLoopOps: 2944,
    scpStubOps: 1216,
    memoryStore: 176,
    memoryRetrieve: 640,
    memoryVerify: 784,
    computationsAvoided: 10992,
    verified: "64/64",
    probesRejected: 64,
    opsPerVerifiedOutcome: "150.25",
    leverageVsBaseline: "1.683860232945",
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

const V01_VERDICT = "NOT MET" as const;

const V01_ROWS = [
  {
    id: "baseline",
    label: "Baseline",
    role: "Bit-exact reference",
    totalOps: 16192,
    computeOps: 14656,
    communicationOps: 768,
    edgeMessages: 384,
    commPercent: "4.743083",
    barrierLoopOps: 0,
    scpStubOps: 0,
    stubOnReused: 0,
    stubOnComputed: 0,
    memoryStore: 0,
    memoryRetrieve: 320,
    memoryVerify: 448,
    computationsAvoided: 0,
    verified: "64/64",
    probesRejected: "64/64",
    bitExact: "64/64",
    opsPerVerifiedOutcome: "253",
  },
  {
    id: "B",
    label: "Arm B — BarrierNode only",
    role: "No 4D-SCP stub",
    totalOps: 8400,
    computeOps: 3664,
    communicationOps: 192,
    edgeMessages: 96,
    commPercent: "2.285714",
    barrierLoopOps: 2944,
    scpStubOps: 0,
    stubOnReused: 0,
    stubOnComputed: 0,
    memoryStore: 176,
    memoryRetrieve: 640,
    memoryVerify: 784,
    computationsAvoided: 10992,
    verified: "64/64",
    probesRejected: "64/64",
    bitExact: "64/64",
    opsPerVerifiedOutcome: "131.25",
  },
  {
    id: "D",
    label: "Arm D — Integrated",
    role: "4D-SCP stub on every task",
    totalOps: 9616,
    computeOps: 3664,
    communicationOps: 192,
    edgeMessages: 96,
    commPercent: "1.996672",
    barrierLoopOps: 2944,
    scpStubOps: 1216,
    stubOnReused: 912,
    stubOnComputed: 304,
    memoryStore: 176,
    memoryRetrieve: 640,
    memoryVerify: 784,
    computationsAvoided: 10992,
    verified: "64/64",
    probesRejected: "64/64",
    bitExact: "64/64",
    opsPerVerifiedOutcome: "150.25",
  },
  {
    id: "F",
    label: "Arm F — Tight-coupled Integrated",
    role: "4D-SCP stub on newly computed tasks only",
    totalOps: 8704,
    computeOps: 3664,
    communicationOps: 192,
    edgeMessages: 96,
    commPercent: "2.205882",
    barrierLoopOps: 2944,
    scpStubOps: 304,
    stubOnReused: 0,
    stubOnComputed: 304,
    memoryStore: 176,
    memoryRetrieve: 640,
    memoryVerify: 784,
    computationsAvoided: 10992,
    verified: "64/64",
    probesRejected: "64/64",
    bitExact: "64/64",
    opsPerVerifiedOutcome: "136",
  },
] as const;

type V02Verdict = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
const V02_VERDICT: V02Verdict = "MET";

const V02_ROWS = [
  {
    id: "baseline",
    label: "Baseline",
    role: "Bit-exact reference",
    totalOps: 16448,
    computeOps: 14656,
    vertexOps: 8704,
    faceOps: 4608,
    outcomeOps: 1344,
    communicationOps: 768,
    edgeMessages: 384,
    commPercent: "4.669261",
    barrierLoopOps: 0,
    scpStubOps: 0,
    recoveryOps: 0,
    stubOnReused: 0,
    recoveryOnReused: 0,
    memoryStore: 0,
    memoryRetrieve: 320,
    memoryVerify: 704,
    computationsAvoided: 0,
    verified: "64/64",
    probesRejected: "64/64",
    bitExact: "64/64",
    opsPerVerifiedOutcome: "257",
  },
  {
    id: "B",
    label: "Arm B — BarrierNode only",
    role: "No 4D-SCP stub",
    totalOps: 8464,
    computeOps: 3664,
    vertexOps: 2176,
    faceOps: 1152,
    outcomeOps: 336,
    communicationOps: 192,
    edgeMessages: 96,
    commPercent: "2.268431",
    barrierLoopOps: 2944,
    scpStubOps: 0,
    recoveryOps: 0,
    stubOnReused: 0,
    recoveryOnReused: 0,
    memoryStore: 176,
    memoryRetrieve: 640,
    memoryVerify: 848,
    computationsAvoided: 10992,
    verified: "64/64",
    probesRejected: "64/64",
    bitExact: "64/64",
    opsPerVerifiedOutcome: "132.25",
  },
  {
    id: "G",
    label: "Arm G — Tight-coupled 4D-SCP STUB",
    role: "Skip-and-recovery on memory misses only",
    totalOps: 7840,
    computeOps: 2512,
    vertexOps: 2176,
    faceOps: 0,
    outcomeOps: 336,
    communicationOps: 192,
    edgeMessages: 96,
    commPercent: "2.44898",
    barrierLoopOps: 2944,
    scpStubOps: 192,
    recoveryOps: 336,
    stubOnReused: 0,
    recoveryOnReused: 0,
    memoryStore: 176,
    memoryRetrieve: 640,
    memoryVerify: 848,
    computationsAvoided: 12144,
    verified: "64/64",
    probesRejected: "64/64",
    bitExact: "64/64",
    opsPerVerifiedOutcome: "122.5",
  },
] as const;

function Mark({ label }: { label: string }) {
  const implemented = label.startsWith("IMPLEMENTED");
  const simulation = label.startsWith("SIMULATION");
  const proposed = label.startsWith("PROPOSED");
  const tone = implemented
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : simulation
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

function VerdictBadge({ verdict }: { verdict: typeof V01_VERDICT }) {
  return (
    <span
      className="inline-flex whitespace-nowrap rounded-full border border-rose-700 bg-rose-950 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-rose-100"
      data-v01-verdict={verdict}
    >
      {verdict}
    </span>
  );
}

function V02VerdictBadge({ verdict }: { verdict: V02Verdict }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : verdict === "NOT MET"
      ? "border-rose-700 bg-rose-950 text-rose-100"
      : "border-amber-700 bg-amber-950 text-amber-100";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}
      data-v02-verdict={verdict}
    >
      {verdict}
    </span>
  );
}

type V03Verdict = "MET" | "NOT MET";
const V03_VERDICT: V03Verdict = "MET";

const V03_PROXY_FORMULA =
  "estimatedCostPerVerifiedOutcome = ((totalOps * softwareOpUnitCost) + (memoryOps * memoryOpUnitCost)) / verifiedOutcomes, where memoryOps = memoryStoreOps + memoryRetrieveOps + memoryVerifyOps. softwareOpUnitCost is the frozen integer 1 and memoryOpUnitCost is the frozen integer 2. Both are proxy weights. The label is proxy, not market price. memoryOps are already inside totalOps; the memory term adds the frozen memory weight on those same operations. The numerator is the exact integer (totalOps * softwareOpUnitCost) + (memoryOps * memoryOpUnitCost). The denominator is verifiedOutcomes. estimatedCostPerVerifiedOutcome is that quotient rounded to 12 decimal places.";

const V03_DISCLOSURE =
  "software simulation + place-and-route estimate only; power needs real board; not a physical chip claim.";

const V03_BINS = [
  {
    id: "low",
    missRate: "16/128",
    missRateValue: "0.125",
    leverageGvsB: "1.050649350649",
    verdict: "MET" as const,
    residues: "5 / 3 / 4 / 4",
    arms: [
      { id: "baseline", label: "Baseline", totalOps: "32896", verified: "128/128", avoided: "0", stub: "0", recovery: "0", faceOps: "9216", cost: "289", fraction: "36992/128" },
      { id: "B", label: "Arm B", totalOps: "12944", verified: "128/128", avoided: "25648", stub: "0", recovery: "0", faceOps: "1152", cost: "151.125", fraction: "19344/128" },
      { id: "G", label: "Arm G", totalOps: "12320", verified: "128/128", avoided: "26800", stub: "192", recovery: "336", faceOps: "0", cost: "146.25", fraction: "18720/128" },
    ],
  },
  {
    id: "medium",
    missRate: "16/48",
    missRateValue: "0.333333333333",
    leverageGvsB: "1.092857142857",
    verdict: "MET" as const,
    residues: "5 / 5 / 3 / 3",
    arms: [
      { id: "baseline", label: "Baseline", totalOps: "12336", verified: "48/48", avoided: "0", stub: "0", recovery: "0", faceOps: "3456", cost: "289", fraction: "13872/48" },
      { id: "B", label: "Arm B", totalOps: "7344", verified: "48/48", avoided: "7328", stub: "0", recovery: "0", faceOps: "1152", cost: "206.333333333333", fraction: "9904/48" },
      { id: "G", label: "Arm G", totalOps: "6720", verified: "48/48", avoided: "8480", stub: "192", recovery: "336", faceOps: "0", cost: "193.333333333333", fraction: "9280/48" },
    ],
  },
  {
    id: "high",
    missRate: "16/24",
    missRateValue: "0.666666666667",
    leverageGvsB: "1.12380952381",
    verdict: "MET" as const,
    residues: "2 / 6 / 4 / 4",
    arms: [
      { id: "baseline", label: "Baseline", totalOps: "6168", verified: "24/24", avoided: "0", stub: "0", recovery: "0", faceOps: "1728", cost: "289", fraction: "6936/24" },
      { id: "B", label: "Arm B", totalOps: "5664", verified: "24/24", avoided: "1832", stub: "0", recovery: "0", faceOps: "1152", cost: "294.666666666667", fraction: "7072/24" },
      { id: "G", label: "Arm G", totalOps: "5040", verified: "24/24", avoided: "2984", stub: "192", recovery: "336", faceOps: "0", cost: "268.666666666667", fraction: "6448/24" },
    ],
  },
] as const;

type V04Verdict = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
const V04_VERDICT: V04Verdict = "MET";

const V04_CLUSTERS = [
  {
    id: "two-cell",
    label: "2-cell",
    topology: "Cell 0 edge k is bonded to cell 1 edge k for every edge k from 0 through 5. Six bonds. Each payload is one residue of that edge.",
    tasks: "64",
    misses: "16",
    hits: "48",
    leverageGvsB: "1.084051724138",
    leverageGvsBaseline: "2.784482758621",
    avoidedB: "23136",
    avoidedG: "25440",
    avoidedDelta: "2304",
    integerTest: "1030144 > 950272",
    verdict: "MET" as const,
    arms: [
      {
        id: "baseline",
        label: "Baseline",
        totalOps: "41344",
        per: "646",
        verified: "64/64",
        exact: "128/128",
        probes: "128/128",
        edges: "2304",
        localEdges: "768",
        inter: "1536",
        comm: "8448",
        share: "0.204334",
        avoided: "0",
        stub: "0",
        recovery: "0",
        barrier: "0",
        faceOps: "9216",
        cells: [
          { cell: "0", totalOps: "20672", per: "323", edges: "1152", inter: "768", comm: "4224", share: "0.204334" },
          { cell: "1", totalOps: "20672", per: "323", edges: "1152", inter: "768", comm: "4224", share: "0.204334" },
        ],
      },
      {
        id: "B",
        label: "Arm B",
        totalOps: "16096",
        per: "251.5",
        verified: "64/64",
        exact: "128/128",
        probes: "128/128",
        edges: "576",
        localEdges: "192",
        inter: "384",
        comm: "2112",
        share: "0.131213",
        avoided: "23136",
        stub: "0",
        recovery: "0",
        barrier: "2944",
        faceOps: "2304",
        cells: [
          { cell: "0", totalOps: "6576", per: "102.75", edges: "288", inter: "192", comm: "1056", share: "0.160584" },
          { cell: "1", totalOps: "6576", per: "102.75", edges: "288", inter: "192", comm: "1056", share: "0.160584" },
        ],
      },
      {
        id: "G",
        label: "Arm G",
        totalOps: "14848",
        per: "232",
        verified: "64/64",
        exact: "128/128",
        probes: "128/128",
        edges: "576",
        localEdges: "192",
        inter: "384",
        comm: "2112",
        share: "0.142241",
        avoided: "25440",
        stub: "384",
        recovery: "672",
        barrier: "2944",
        faceOps: "0",
        cells: [
          { cell: "0", totalOps: "5952", per: "93", edges: "288", inter: "192", comm: "1056", share: "0.177419" },
          { cell: "1", totalOps: "5952", per: "93", edges: "288", inter: "192", comm: "1056", share: "0.177419" },
        ],
      },
    ],
  },
  {
    id: "four-cell",
    label: "4-cell",
    topology: "Six bonds, one for each edge of a tetrahedron of cells: 0-1, 0-2, 0-3, 1-2, 1-3, and 2-3. Each cell bonds edges 0, 1, and 2. Edges 3, 4, and 5 stay inside the cell.",
    tasks: "64",
    misses: "16",
    hits: "48",
    leverageGvsB: "1.101298701299",
    leverageGvsBaseline: "3.012987012987",
    avoidedB: "45120",
    avoidedG: "49728",
    avoidedDelta: "4608",
    integerTest: "1736704 > 1576960",
    verdict: "MET" as const,
    arms: [
      {
        id: "baseline",
        label: "Baseline",
        totalOps: "74240",
        per: "1160",
        verified: "64/64",
        exact: "256/256",
        probes: "256/256",
        edges: "3072",
        localEdges: "1536",
        inter: "1536",
        comm: "9984",
        share: "0.134483",
        avoided: "0",
        stub: "0",
        recovery: "0",
        barrier: "0",
        faceOps: "18432",
        cells: [
          { cell: "0", totalOps: "18560", per: "290", edges: "768", inter: "384", comm: "2496", share: "0.134483" },
          { cell: "1", totalOps: "18560", per: "290", edges: "768", inter: "384", comm: "2496", share: "0.134483" },
          { cell: "2", totalOps: "18560", per: "290", edges: "768", inter: "384", comm: "2496", share: "0.134483" },
          { cell: "3", totalOps: "18560", per: "290", edges: "768", inter: "384", comm: "2496", share: "0.134483" },
        ],
      },
      {
        id: "B",
        label: "Arm B",
        totalOps: "27136",
        per: "424",
        verified: "64/64",
        exact: "256/256",
        probes: "256/256",
        edges: "768",
        localEdges: "384",
        inter: "384",
        comm: "2496",
        share: "0.091981",
        avoided: "45120",
        stub: "0",
        recovery: "0",
        barrier: "2944",
        faceOps: "4608",
        cells: [
          { cell: "0", totalOps: "6048", per: "94.5", edges: "192", inter: "96", comm: "624", share: "0.103175" },
          { cell: "1", totalOps: "6048", per: "94.5", edges: "192", inter: "96", comm: "624", share: "0.103175" },
          { cell: "2", totalOps: "6048", per: "94.5", edges: "192", inter: "96", comm: "624", share: "0.103175" },
          { cell: "3", totalOps: "6048", per: "94.5", edges: "192", inter: "96", comm: "624", share: "0.103175" },
        ],
      },
      {
        id: "G",
        label: "Arm G",
        totalOps: "24640",
        per: "385",
        verified: "64/64",
        exact: "256/256",
        probes: "256/256",
        edges: "768",
        localEdges: "384",
        inter: "384",
        comm: "2496",
        share: "0.101299",
        avoided: "49728",
        stub: "768",
        recovery: "1344",
        barrier: "2944",
        faceOps: "0",
        cells: [
          { cell: "0", totalOps: "5424", per: "84.75", edges: "192", inter: "96", comm: "624", share: "0.115044" },
          { cell: "1", totalOps: "5424", per: "84.75", edges: "192", inter: "96", comm: "624", share: "0.115044" },
          { cell: "2", totalOps: "5424", per: "84.75", edges: "192", inter: "96", comm: "624", share: "0.115044" },
          { cell: "3", totalOps: "5424", per: "84.75", edges: "192", inter: "96", comm: "624", share: "0.115044" },
        ],
      },
    ],
  },
] as const;

type V05Verdict = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

const V05_VERDICT: V05Verdict = "MET";
const V05_INTEGER_TEST = "1792000 > 1632256";

const V05_NODE_PLACEMENT = [
  { id: "intersection-0", bond: "0-1", cell: "0", edge: "0", endpoints: "0 and 1", other: "cell 1 edge 0" },
  { id: "intersection-1", bond: "0-2", cell: "0", edge: "1", endpoints: "0 and 2", other: "cell 2 edge 0" },
  { id: "intersection-2", bond: "0-3", cell: "0", edge: "2", endpoints: "0 and 3", other: "cell 3 edge 0" },
  { id: "fixed-point", bond: "2-3", cell: "2", edge: "2", endpoints: "0 and 3", other: "cell 3 edge 2" },
] as const;

const V05_ARMS = [
  {
    id: "baseline",
    label: "Baseline",
    totalOps: "77696",
    per: "1214",
    verified: "64/64",
    exact: "256/256",
    probes: "256/256",
    edges: "3072",
    localEdges: "1536",
    inter: "1536",
    directed: "768",
    comm: "9984",
    share: "0.128501",
    nodeOps: "3456",
    nodeMsgs: "512",
    nodeShare: "0.044481",
    avoided: "0",
    stub: "0",
    recovery: "0",
    barrier: "0",
    faceOps: "18432",
    cells: [
      { cell: "0", totalOps: "19712", per: "308", edges: "768", inter: "384", comm: "2496", share: "0.126623", nodeOps: "1152", nodeShare: "0.058442" },
      { cell: "1", totalOps: "18944", per: "296", edges: "768", inter: "384", comm: "2496", share: "0.131757", nodeOps: "384", nodeShare: "0.02027" },
      { cell: "2", totalOps: "19520", per: "305", edges: "768", inter: "384", comm: "2496", share: "0.127869", nodeOps: "960", nodeShare: "0.04918" },
      { cell: "3", totalOps: "19520", per: "305", edges: "768", inter: "384", comm: "2496", share: "0.127869", nodeOps: "960", nodeShare: "0.04918" },
    ],
    nodes: [
      { id: "intersection-0", to: "128", from: "128", ops: "768" },
      { id: "intersection-1", to: "128", from: "128", ops: "768" },
      { id: "intersection-2", to: "128", from: "128", ops: "768" },
      { id: "fixed-point", to: "128", from: "128", ops: "1152" },
    ],
  },
  {
    id: "B",
    label: "Arm B",
    totalOps: "28000",
    per: "437.5",
    verified: "64/64",
    exact: "256/256",
    probes: "256/256",
    edges: "768",
    localEdges: "384",
    inter: "384",
    directed: "192",
    comm: "2496",
    share: "0.089143",
    nodeOps: "864",
    nodeMsgs: "128",
    nodeShare: "0.030857",
    avoided: "45120",
    stub: "0",
    recovery: "0",
    barrier: "2944",
    faceOps: "4608",
    cells: [
      { cell: "0", totalOps: "6336", per: "99", edges: "192", inter: "96", comm: "624", share: "0.098485", nodeOps: "288", nodeShare: "0.045455" },
      { cell: "1", totalOps: "6144", per: "96", edges: "192", inter: "96", comm: "624", share: "0.101563", nodeOps: "96", nodeShare: "0.015625" },
      { cell: "2", totalOps: "6288", per: "98.25", edges: "192", inter: "96", comm: "624", share: "0.099237", nodeOps: "240", nodeShare: "0.038168" },
      { cell: "3", totalOps: "6288", per: "98.25", edges: "192", inter: "96", comm: "624", share: "0.099237", nodeOps: "240", nodeShare: "0.038168" },
    ],
    nodes: [
      { id: "intersection-0", to: "32", from: "32", ops: "192" },
      { id: "intersection-1", to: "32", from: "32", ops: "192" },
      { id: "intersection-2", to: "32", from: "32", ops: "192" },
      { id: "fixed-point", to: "32", from: "32", ops: "288" },
    ],
  },
  {
    id: "G",
    label: "Arm G",
    totalOps: "25504",
    per: "398.5",
    verified: "64/64",
    exact: "256/256",
    probes: "256/256",
    edges: "768",
    localEdges: "384",
    inter: "384",
    directed: "192",
    comm: "2496",
    share: "0.097867",
    nodeOps: "864",
    nodeMsgs: "128",
    nodeShare: "0.033877",
    avoided: "49728",
    stub: "768",
    recovery: "1344",
    barrier: "2944",
    faceOps: "0",
    cells: [
      { cell: "0", totalOps: "5712", per: "89.25", edges: "192", inter: "96", comm: "624", share: "0.109244", nodeOps: "288", nodeShare: "0.05042" },
      { cell: "1", totalOps: "5520", per: "86.25", edges: "192", inter: "96", comm: "624", share: "0.113043", nodeOps: "96", nodeShare: "0.017391" },
      { cell: "2", totalOps: "5664", per: "88.5", edges: "192", inter: "96", comm: "624", share: "0.110169", nodeOps: "240", nodeShare: "0.042373" },
      { cell: "3", totalOps: "5664", per: "88.5", edges: "192", inter: "96", comm: "624", share: "0.110169", nodeOps: "240", nodeShare: "0.042373" },
    ],
    nodes: [
      { id: "intersection-0", to: "32", from: "32", ops: "192" },
      { id: "intersection-1", to: "32", from: "32", ops: "192" },
      { id: "intersection-2", to: "32", from: "32", ops: "192" },
      { id: "fixed-point", to: "32", from: "32", ops: "288" },
    ],
  },
] as const;

function V05VerdictBadge({ verdict }: { verdict: V05Verdict }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : verdict === "NOT MET"
      ? "border-rose-700 bg-rose-950 text-rose-100"
      : "border-amber-700 bg-amber-950 text-amber-100";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}
      data-v05-verdict={verdict}
    >
      {verdict}
    </span>
  );
}

function V04VerdictBadge({ verdict }: { verdict: V04Verdict }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : verdict === "NOT MET"
      ? "border-rose-700 bg-rose-950 text-rose-100"
      : "border-amber-700 bg-amber-950 text-amber-100";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}
      data-v04-verdict={verdict}
    >
      {verdict}
    </span>
  );
}

function V03VerdictBadge({ verdict }: { verdict: V03Verdict }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : "border-rose-700 bg-rose-950 text-rose-100";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}
      data-v03-verdict={verdict}
    >
      {verdict}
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

const COMPOSITION = [
  {
    scale: "V0",
    name: "V0 cell",
    mark: "SOFTWARE CELL",
    detail: "Level 0. Four vertices and six edges. This is the existing V0 cell.",
  },
  {
    scale: "V1",
    name: "V1 cluster",
    mark: "SMALL-SCALE TEST",
    detail: "The Level 1 unit tested in V0.7. Four V0 cells and the six V0.4 bonds, addressed through the same interface. Milestone V1 stays proposed.",
  },
  {
    scale: "V2",
    name: "V2 supercluster",
    mark: "PROPOSED",
    detail: "V0.8 runs one tetrahedron of four Level 1 clusters, 16 cells. That test does not finish a larger composition. This label stays PROPOSED.",
  },
  {
    scale: "V3",
    name: "V3 virtual chip",
    mark: "PROPOSED",
    detail: "A composition of superclusters. Not a physical chip. Not built.",
  },
] as const;

const V07 = {
  hash: "45d9f5190a21ac90593ab72d610a3a7165a42a7eef4e6e2a3275c4818f511bf3",
  body: "513c8170dfa419e82ca578e054b46f384adefe614f7d876f9a4398364b260d17",
  seeds: "7303003, 7303031, 7303061, 7303063",
  verdict: "MET",
  bound: "227/196",
  ratio: "1.158163265306",
  test: "25627392 <= 25627392",
  flatOps: "18816",
  flatPer: "1176",
  flatMessages: "1088",
  flatMessageOps: "2560",
  hierarchicalOps: "21792",
  hierarchicalPer: "1362",
  hierarchicalMessages: "1872",
  hierarchicalMessageOps: "4784",
  verified: "16/16",
  exact: "64/64",
  probes: "64/64",
  workloads: [
    {
      id: "compact",
      tasks: "8",
      flatOps: "9408",
      hierarchicalOps: "10896",
      flatMessages: "544",
      hierarchicalMessages: "936",
      flatMessageOps: "1280",
      hierarchicalMessageOps: "2392",
      test: "12813696 <= 12813696",
    },
    {
      id: "spread",
      tasks: "8",
      flatOps: "9408",
      hierarchicalOps: "10896",
      flatMessages: "544",
      hierarchicalMessages: "936",
      flatMessageOps: "1280",
      hierarchicalMessageOps: "2392",
      test: "12813696 <= 12813696",
    },
  ],
  channels: {
    flat: { feature: "256", featureOps: "512", publish: "640", publishOps: "1280", parent: "0", parentOps: "0", routes: "192", routeOps: "768", aggregations: "0", aggregationOps: "0" },
    hierarchical: { feature: "512", featureOps: "1024", publish: "816", publishOps: "1632", parent: "176", parentOps: "352", routes: "192", routeOps: "768", aggregations: "176", aggregationOps: "1008" },
  },
} as const;

const V08_SEQUENCE = [
  { code: "V0.8", name: "Level 2 supercluster", mark: "RECORDED" },
  { code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED" },
  { code: "V1.0", name: "Recursive verified memory", mark: "RECORDED" },
  { code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "RECORDED" },
  { code: "V1.2", name: "Probabilistic multiscale autonomy", mark: "RECORDED" },
  { code: "V1.3", name: "Hierarchy advantage test", mark: "RECORDED" },
  { code: "V1.4", name: "Scaled L1 advantage and genuine L2 test", mark: "CURRENT" },
  { code: "V1.5", name: "Hardware correspondence", mark: "PROPOSED" },
] as const;

const V08 = {
  hash: "b7aac07820bdb6b5006d39da487238406a200f792eee2d8157c7152726217d4c",
  hashFile: "399eaa3c5e92ca87bf939acc303ef79f99cb31160c653aedb249073a11aaeeda",
  body: "8001930a82f5a805a22ac1774073000c09fcb9d1fe6a50561d10b59f6caf7730",
  bodyFile: "3ce3fe85b9737dc0acbe28f45267f9c8fe57c6634ab77627539d6061340102a5",
  seeds: "9408419, 9408433, 9408451, 9408467",
  verdict: "MET",
  bound: "51529/38416",
  ratio: "1.101899827288",
  test: "3529354752 <= 4296281904",
  flatOps: "83376",
  flatPer: "5211",
  flatMessages: "5424",
  flatMessageOps: "16048",
  hierarchicalOps: "91872",
  hierarchicalPer: "5742",
  hierarchicalMessages: "9232",
  hierarchicalMessageOps: "23664",
  verified: "16/16",
  exact: "256/256",
  probes: "256/256",
  speedup: "not claimed",
  children: "4",
  cells: "16",
  workloads: [
    { id: "compact", tasks: "8", flatOps: "41688", hierarchicalOps: "45936", flatMessages: "2712", hierarchicalMessages: "4616", flatMessageOps: "8024", hierarchicalMessageOps: "11832", test: "1764677376 <= 2148140952" },
    { id: "spread", tasks: "8", flatOps: "41688", hierarchicalOps: "45936", flatMessages: "2712", hierarchicalMessages: "4616", flatMessageOps: "8024", hierarchicalMessageOps: "11832", test: "1764677376 <= 2148140952" },
  ],
  levels: [
    { level: "0", flatOps: "74496", hierarchicalOps: "74496", flatInter: "7168", hierarchicalInter: "7168" },
    { level: "1", flatOps: "7104", hierarchicalOps: "12672", flatInter: "7104", hierarchicalInter: "11968" },
    { level: "2", flatOps: "1776", hierarchicalOps: "4704", flatInter: "1776", hierarchicalInter: "4528" },
  ],
  acceptance: [
    { id: "1", name: "Hierarchy", detail: "4 Level 1 children" },
    { id: "2", name: "Base units", detail: "16 cells per task" },
    { id: "3", name: "Interface isolation", detail: "6 private reads rejected" },
    { id: "4", name: "Correctness", detail: "bit-exact against the flat 16-cell reference" },
    { id: "5", name: "Routing", detail: "undeclared route rejected; declared bonds delivered on both arms" },
    { id: "6", name: "Accounting", detail: "level and message rows sum to totalOps" },
    { id: "7", name: "Repeatability", detail: "two runs matched" },
    { id: "8", name: "Regression", detail: "42 frozen files hashed" },
    { id: "9", name: "Evidence", detail: "npm run virtual-silicon:v0.8-benchmark" },
  ],
  messages: {
    flat: [
      { level: "0", type: "cell-compute", count: "256", ops: "63232" },
      { level: "0", type: "feature-crossing", count: "1024", ops: "2048" },
      { level: "0", type: "publish", count: "2560", ops: "5120" },
      { level: "0", type: "probe", count: "256", ops: "1792" },
      { level: "0", type: "verify", count: "256", ops: "2304" },
      { level: "1", type: "route", count: "768", ops: "3072" },
      { level: "1", type: "aggregate", count: "704", ops: "4032" },
      { level: "2", type: "route", count: "192", ops: "768" },
      { level: "2", type: "aggregate", count: "176", ops: "1008" },
    ],
    hierarchical: [
      { level: "0", type: "cell-compute", count: "256", ops: "63232" },
      { level: "0", type: "feature-crossing", count: "1024", ops: "2048" },
      { level: "0", type: "publish", count: "2560", ops: "5120" },
      { level: "0", type: "probe", count: "256", ops: "1792" },
      { level: "0", type: "verify", count: "256", ops: "2304" },
      { level: "1", type: "feature-crossing", count: "1024", ops: "2048" },
      { level: "1", type: "publish", count: "704", ops: "1408" },
      { level: "1", type: "parent-read", count: "704", ops: "1408" },
      { level: "1", type: "route", count: "768", ops: "3072" },
      { level: "1", type: "aggregate", count: "704", ops: "4032" },
      { level: "1", type: "verify", count: "64", ops: "704" },
      { level: "2", type: "feature-crossing", count: "1024", ops: "2048" },
      { level: "2", type: "publish", count: "176", ops: "352" },
      { level: "2", type: "parent-read", count: "176", ops: "352" },
      { level: "2", type: "route", count: "192", ops: "768" },
      { level: "2", type: "aggregate", count: "176", ops: "1008" },
      { level: "2", type: "verify", count: "16", ops: "176" },
    ],
  },
} as const;

function V08VerdictBadge({ verdict }: { verdict: string }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : verdict === "NOT MET"
      ? "border-rose-700 bg-rose-950 text-rose-100"
      : "border-amber-700 bg-amber-950 text-amber-100";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}
      data-v08-verdict={verdict}
    >
      {verdict}
    </span>
  );
}

/** Presentational page. Milestone V0 numbers are copied from the sealed software-simulation fixture. No engine import. */
function V07VerdictBadge({ verdict }: { verdict: string }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : verdict === "NOT MET"
      ? "border-rose-700 bg-rose-950 text-rose-100"
      : "border-amber-700 bg-amber-950 text-amber-100";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}
      data-v07-verdict={verdict}
    >
      {verdict}
    </span>
  );
}

function V06VerdictBadge({ verdict }: { verdict: string }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : verdict === "NOT MET"
      ? "border-rose-700 bg-rose-950 text-rose-100"
      : "border-amber-700 bg-amber-950 text-amber-100";
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`}
      data-v06-verdict={verdict}
    >
      {verdict}
    </span>
  );
}

const V06 = {
  hash: "04549fb796df85fdbf0ff7d257f5538b59c849c94a5946f2f3288215c17ae9cc",
  body: "38f8c3663903bcd431f2d72f144cb806d2c64b20cecbe40200bc4a6bc855a9e8",
  seeds: "5182031, 5182043, 5182061, 5182073, 5182091, 5182117, 5182129, 5182141",
  choice: "predicate-dependent-contraction",
  falseOps: "7",
  trueOps: "9",
  checked: "65536",
  only: "0",
  retained: "64",
  rejected: "0",
  memorySummary: "64 of 64 calibration placements were retained. 0 were rejected. The cost policy's selected mask on each workload is listed with the same retain-or-reject reason.",
  best: "E",
  evalTasks: "44",
  context: "V0.5 charged 864 edge-node operations on both reuse arms and 3456 on its full recompute. Those arms shared the nodes, so the cost cancelled in the comparison. The seed sets differ. This is context, not a paired test.",
  questions: [
    { id: "Q1", prompt: "Does the edge topology itself help?", verdict: "NOT MET", failing: "repeat, once, wide-comm, heavy", aggregate: "did not pass" },
    { id: "Q2", prompt: "Does BarrierNode improve the result?", verdict: "NOT MET", failing: "once", aggregate: "passed" },
    { id: "Q3", prompt: "Does skip-and-recovery add further improvement?", verdict: "MET", failing: "none", aggregate: "passed" },
    { id: "Q4", prompt: "Does adaptive placement beat the best fixed arm on the held-out evaluation?", verdict: "MET", failing: "none", aggregate: "passed" },
  ],
  workloads: [
    { id: "repeat", passes: "4", profile: "compact", cell: "1", commWeight: "1", tasks: "16", bonds: "none", best: "E", arms: [
      { id: "A", label: "Arm A", totalOps: "18560", per: "1160", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "0", comm: "2496", hits: "0/16" },
      { id: "B", label: "Arm B", totalOps: "19360", per: "1210", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "800", comm: "2496", hits: "0/16" },
      { id: "C", label: "Arm C", totalOps: "6784", per: "424", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "0", comm: "624", hits: "12/4" },
      { id: "D", label: "Arm D", totalOps: "6984", per: "436.5", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "200", comm: "624", hits: "12/4" },
      { id: "E", label: "Arm E", totalOps: "6360", per: "397.5", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "200", comm: "624", hits: "12/4" },
      { id: "F", label: "Arm F", totalOps: "6160", per: "385", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "0", comm: "624", hits: "12/4" },
    ] },
    { id: "once", passes: "1", profile: "compact", cell: "1", commWeight: "1", tasks: "4", bonds: "none", best: "A", arms: [
      { id: "A", label: "Arm A", totalOps: "4640", per: "1160", verified: "4/4", exact: "16/16", probes: "16/16", nodeOps: "0", comm: "624", hits: "0/4" },
      { id: "B", label: "Arm B", totalOps: "4840", per: "1210", verified: "4/4", exact: "16/16", probes: "16/16", nodeOps: "200", comm: "624", hits: "0/4" },
      { id: "C", label: "Arm C", totalOps: "5080", per: "1270", verified: "4/4", exact: "16/16", probes: "16/16", nodeOps: "0", comm: "624", hits: "0/4" },
      { id: "D", label: "Arm D", totalOps: "5280", per: "1320", verified: "4/4", exact: "16/16", probes: "16/16", nodeOps: "200", comm: "624", hits: "0/4" },
      { id: "E", label: "Arm E", totalOps: "4656", per: "1164", verified: "4/4", exact: "16/16", probes: "16/16", nodeOps: "200", comm: "624", hits: "0/4" },
      { id: "F", label: "Arm F", totalOps: "4456", per: "1114", verified: "4/4", exact: "16/16", probes: "16/16", nodeOps: "0", comm: "624", hits: "0/4" },
    ] },
    { id: "wide-comm", passes: "4", profile: "spread", cell: "1", commWeight: "4", tasks: "16", bonds: "none", best: "E", arms: [
      { id: "A", label: "Arm A", totalOps: "26048", per: "1628", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "0", comm: "9984", hits: "0/16" },
      { id: "B", label: "Arm B", totalOps: "26848", per: "1678", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "800", comm: "9984", hits: "0/16" },
      { id: "C", label: "Arm C", totalOps: "8656", per: "541", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "0", comm: "2496", hits: "12/4" },
      { id: "D", label: "Arm D", totalOps: "8856", per: "553.5", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "200", comm: "2496", hits: "12/4" },
      { id: "E", label: "Arm E", totalOps: "8232", per: "514.5", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "200", comm: "2496", hits: "12/4" },
      { id: "F", label: "Arm F", totalOps: "8032", per: "502", verified: "16/16", exact: "64/64", probes: "64/64", nodeOps: "0", comm: "2496", hits: "12/4" },
    ] },
    { id: "heavy", passes: "2", profile: "compact", cell: "3", commWeight: "1", tasks: "8", bonds: "none", best: "E", arms: [
      { id: "A", label: "Arm A", totalOps: "17984", per: "2248", verified: "8/8", exact: "32/32", probes: "32/32", nodeOps: "0", comm: "1248", hits: "0/8" },
      { id: "B", label: "Arm B", totalOps: "18384", per: "2298", verified: "8/8", exact: "32/32", probes: "32/32", nodeOps: "400", comm: "1248", hits: "0/8" },
      { id: "C", label: "Arm C", totalOps: "10000", per: "1250", verified: "8/8", exact: "32/32", probes: "32/32", nodeOps: "0", comm: "624", hits: "4/4" },
      { id: "D", label: "Arm D", totalOps: "10200", per: "1275", verified: "8/8", exact: "32/32", probes: "32/32", nodeOps: "200", comm: "624", hits: "4/4" },
      { id: "E", label: "Arm E", totalOps: "9576", per: "1197", verified: "8/8", exact: "32/32", probes: "32/32", nodeOps: "200", comm: "624", hits: "4/4" },
      { id: "F", label: "Arm F", totalOps: "9376", per: "1172", verified: "8/8", exact: "32/32", probes: "32/32", nodeOps: "0", comm: "624", hits: "4/4" },
    ] },
  ],
  aggregate: [
    { id: "A", totalOps: "67232", per: "1528", verified: "44", nodeOps: "0", comm: "14352" },
    { id: "B", totalOps: "69432", per: "1578", verified: "44", nodeOps: "2200", comm: "14352" },
    { id: "C", totalOps: "30520", per: "693.636363636364", verified: "44", nodeOps: "0", comm: "4368" },
    { id: "D", totalOps: "31320", per: "711.818181818182", verified: "44", nodeOps: "800", comm: "4368" },
    { id: "E", totalOps: "28824", per: "655.090909090909", verified: "44", nodeOps: "800", comm: "4368" },
    { id: "F", totalOps: "28024", per: "636.909090909091", verified: "44", nodeOps: "0", comm: "4368" },
  ],
  selected: [
    { workload: "repeat", mask: "0", bonds: "none", retained: "retained", reason: "retained: bit-exact and strictly cheaper than the same-mask full recompute" },
    { workload: "once", mask: "0", bonds: "none", retained: "retained", reason: "retained: bit-exact and strictly cheaper than the same-mask full recompute" },
    { workload: "wide-comm", mask: "0", bonds: "none", retained: "retained", reason: "retained: bit-exact and strictly cheaper than the same-mask full recompute" },
    { workload: "heavy", mask: "0", bonds: "none", retained: "retained", reason: "retained: bit-exact and strictly cheaper than the same-mask full recompute" },
  ],
} as const;

export function VirtualSiliconProposal() {
  return (
    <div className="space-y-10" data-virtual-silicon-proposal>
      <section id="proposed-stack" className="scroll-mt-8 space-y-4" aria-labelledby="stack-heading">
        <div className="space-y-2">
          <h2 id="stack-heading" className="text-xl font-semibold">Proposed technology stack</h2>
          <p className="text-sm text-zinc-400">
            Four tiers, read from orchestration at the top to engineering handoff at the bottom.
            Milestone V0 simulates one tetrahedral cell in software. The rest of this stack is not implemented as virtual silicon.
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
            The composition scale below uses different labels and does not mark these four levels complete.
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

      <section id="composition-hierarchy" className="scroll-mt-8 space-y-4" aria-labelledby="composition-heading" data-composition-hierarchy>
        <div className="space-y-2">
          <h2 id="composition-heading" className="text-xl font-semibold">Composition hierarchy</h2>
          <p className="text-sm text-zinc-400">
            The same four-vertex, six-edge topology is the building block at every scale.
            This scale is separate from milestones V0–V4. V0.7 tests only the step from the V0 cell to the V1 cluster.
            V0.8 records one Level 2 parent over four Level 1 clusters. The composition labels V2 supercluster and V3 virtual chip stay PROPOSED. Level 3 is not built.
          </p>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2">
          {COMPOSITION.map((item) => (
            <li key={item.scale} className="space-y-2 rounded-xl border border-zinc-700 p-4" data-composition={item.scale}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-300">{item.name}</p>
                {item.mark === "PROPOSED" ? <ProposedMarks /> : <Mark label={item.mark} />}
              </div>
              <p className="text-sm text-zinc-400">{item.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="milestones" className="scroll-mt-8 space-y-3" aria-labelledby="milestones-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="milestones-heading" className="text-xl font-semibold">Milestones V0–V4</h2>
        </div>
        <p className="text-sm text-zinc-400">
          Milestone V0 is IMPLEMENTED — SOFTWARE SIMULATION of one tetrahedral cell.
          Milestones V1, V2, V3, and V4 are PROPOSED and NOT YET IMPLEMENTED.
        </p>
        <p className="text-sm text-zinc-400" data-earlier-roadmap>
          This V0–V4 list is an earlier proposal. It is superseded by the sequence V0.8 Level 2 supercluster, V0.9 Adaptive multiscale execution, V1.0 Recursive verified memory, and V1.1 Hardware correspondence. The earlier rows stay on this page. Milestone V1 stays proposed.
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
                  <td className="px-3 py-3">
                    {row.status === "IMPLEMENTED" ? <Mark label="IMPLEMENTED — SOFTWARE SIMULATION" /> : <ProposedMarks />}
                  </td>
                  <td className="px-3 py-3 text-zinc-400">{row.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="v0-software-simulation" className="scroll-mt-8 space-y-4" aria-labelledby="v0-heading" data-v0-simulation>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v0-heading" className="text-xl font-semibold">Milestone V0 software simulation</h2>
          <Mark label="IMPLEMENTED — SOFTWARE SIMULATION" />
        </div>
        <p className="text-sm font-medium text-amber-200" data-architecture-framing>
          This is a proposed architecture, not an established performance theorem.
        </p>
        <p className="text-sm text-zinc-300">
          One tetrahedral cell, run in software on a sealed pre-registration. The same 64 tasks run in four configurations.
          Counts are software operations. There is no physical FPGA result, no ASIC result, and no measured power.
          Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5. No PHI. No clinical claims.
        </p>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact lossless delta placeholder. This is not the RTL 4D-SCP hardware.
            4D-SCP stays unwired from production routes. The encoded form is 5 integers and the raw vertex state is 4 integers.
            The stub adds counted operations and skips no vertex or face update. No byte, energy, or bandwidth saving is claimed.
          </p>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-800 p-3">
            <dt className="text-zinc-500">Cell geometry</dt>
            <dd className="mt-1 text-zinc-200">
              4 vertices (V_0, V_1, V_2, V_3), 6 undirected edges ((0,1), (0,2), (0,3), (1,2), (1,3), (2,3)), and 4 triangular faces ((0,1,2), (0,1,3), (0,2,3), (1,2,3)).
              Euler characteristic V - E + F = 2.
            </dd>
          </div>
          <div className="rounded-lg border border-zinc-800 p-3">
            <dt className="text-zinc-500">Fresh seeds and suite</dt>
            <dd className="mt-1 font-mono text-zinc-200">810011, 810019, 810023, 660017</dd>
            <dd className="mt-1 text-zinc-400">64 tasks. 16 first-seen signatures and 48 repeats. Local state S_i is four integers from the current task. It is not a running accumulator.</dd>
          </div>
        </dl>
        <div className="grid gap-3 sm:grid-cols-2">
          {V0_ROWS.map((row) => (
            <article key={row.id} className="space-y-1 rounded-xl border border-zinc-700 p-4" data-v0-summary={row.id}>
              <h3 className="font-semibold text-zinc-100">{row.label}</h3>
              <p className="font-mono text-sm">totalOps {row.totalOps}</p>
              <p className="font-mono text-sm">leverage vs baseline {row.leverageVsBaseline}</p>
              <p className="text-sm text-zinc-400">
                compute {row.computeOps} · communication {row.communicationOps} · barrier {row.barrierLoopOps} · stub {row.scpStubOps}
              </p>
              <p className="text-sm text-zinc-400">
                memory {row.memoryStore}/{row.memoryRetrieve}/{row.memoryVerify} · avoided {row.computationsAvoided} · verified {row.verified} · probes rejected {row.probesRejected}/64
              </p>
            </article>
          ))}
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[64rem] text-left text-sm">
            <caption className="sr-only">Measured software-operation comparison of the four Milestone V0 configurations</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Configuration</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Leverage vs baseline</th>
                <th className="px-3 py-2 font-medium">Verified</th>
                <th className="px-3 py-2 font-medium">Probes rejected</th>
                <th className="px-3 py-2 font-medium">Compute</th>
                <th className="px-3 py-2 font-medium">Communication</th>
                <th className="px-3 py-2 font-medium">Barrier loop</th>
                <th className="px-3 py-2 font-medium">4D-SCP stub</th>
                <th className="px-3 py-2 font-medium">Memory store / retrieve / verify</th>
                <th className="px-3 py-2 font-medium">Avoided</th>
                <th className="px-3 py-2 font-medium">Ops / verified</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V0_ROWS.map((row) => (
                <tr key={row.id} className="border-t border-zinc-800 align-top" data-v0-config={row.id}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{row.label}</th>
                  <td className="px-3 py-3 font-mono">{row.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{row.leverageVsBaseline}</td>
                  <td className="px-3 py-3 font-mono">{row.verified}</td>
                  <td className="px-3 py-3 font-mono">{row.probesRejected}/64</td>
                  <td className="px-3 py-3 font-mono">{row.computeOps}</td>
                  <td className="px-3 py-3 font-mono">{row.communicationOps} ops · {row.edgeMessages} messages · {row.commPercent}%</td>
                  <td className="px-3 py-3 font-mono">{row.barrierLoopOps}</td>
                  <td className="px-3 py-3 font-mono">{row.scpStubOps}</td>
                  <td className="px-3 py-3 font-mono">{row.memoryStore} / {row.memoryRetrieve} / {row.memoryVerify}</td>
                  <td className="px-3 py-3 font-mono">{row.computationsAvoided}</td>
                  <td className="px-3 py-3 font-mono">{row.opsPerVerifiedOutcome}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-400">
          Every configuration verified 64 of 64 tasks and matched Baseline bit-exactly. Every unverified probe was rejected: 64 of 64 in each configuration.
          BarrierNode only reuses 48 repeated signatures, so its counted-operation leverage versus Baseline is 1.927619047619.
          The 4D-SCP stub only configuration avoids 0 computations. Its leverage versus Baseline is 0.930147058824 because the stub adds operations.
          Integrated leverage versus Baseline is 1.683860232945. These ratios are counted software operations. They are not a device speedup.
        </p>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300">
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">cc1e8658d40d4792c8b4cc13077adc1fde1e01166dfe06bc5131fb9bc8967254</dd></div>
          <div><dt className="text-zinc-500">Preregistration file SHA-256</dt><dd className="break-all">20dd0ee48eadce8199178082a308c657376e8758f5df0d287a174f638e371981</dd></div>
          <div><dt className="text-zinc-500">Canonical body SHA-256</dt><dd className="break-all">333eb16c69f18f33bd0df9f165e99756484184e7e6e0e1bf1b514079a4b54e2f</dd></div>
          <div><dt className="text-zinc-500">Fixture file SHA-256</dt><dd className="break-all">bf6fdca11b2e418d3bb7701548a72e3620f6d331cd19854b5041250ef3ec7fb2</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0-benchmark</code>
        </p>
      </section>

      <section id="v01-coupling-test" className="scroll-mt-8 space-y-4" aria-labelledby="v01-heading" data-v01-coupling>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v01-heading" className="text-xl font-semibold">V0.1 — 4D-SCP Stub + BarrierNode Coupling Test</h2>
          <Mark label="RECORDED — SOFTWARE COUPLING TEST" />
          <VerdictBadge verdict={V01_VERDICT} />
        </div>
        <p className="text-sm font-medium text-amber-200" data-architecture-framing>
          This is a proposed architecture, not an established performance theorem.
        </p>
        <p className="text-sm text-zinc-300">
          Same tetrahedral cell and the same BarrierNode causal verified-experience path as Milestone V0.
          Fresh seeds. 64 tasks: 16 newly computed signatures and 48 repeats.
          Arm B is BarrierNode only. Arm D applies the 4D-SCP STUB on every task.
          Arm F applies that stub only to newly computed state and never applies it to state reused from verified memory.
          Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.
          Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5. No PHI. No clinical claims.
        </p>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v01-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact lossless delta placeholder. This is not the RTL 4D-SCP hardware.
            4D-SCP stays unwired from production routes. The encoded form is 5 integers and the raw vertex state is 4 integers.
            On a task where it runs, the stub adds 19 counted operations and skips no vertex or face update.
            Arm F runs it on 16 memory misses (304 stub operations) and on 0 memory hits.
            No byte, energy, or bandwidth saving is claimed.
          </p>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-800 p-3">
            <dt className="text-zinc-500">Cell geometry</dt>
            <dd className="mt-1 text-zinc-200">
              4 vertices, 6 undirected edges, 4 faces. Euler characteristic V - E + F = 2.
            </dd>
          </div>
          <div className="rounded-lg border border-zinc-800 p-3">
            <dt className="text-zinc-500">Fresh seeds and suite</dt>
            <dd className="mt-1 font-mono text-zinc-200">410027, 410039, 410047, 410059</dd>
            <dd className="mt-1 text-zinc-400">64 tasks. 16 first-seen signatures and 48 repeats. Counts are software operations.</dd>
          </div>
        </dl>
        <div className="grid gap-3 lg:grid-cols-3">
          {V01_ROWS.filter((row) => row.id !== "baseline").map((row) => (
            <article key={row.id} className="space-y-1 rounded-xl border border-zinc-700 p-4" data-v01-summary={row.id}>
              <h3 className="font-semibold text-zinc-100">{row.label}</h3>
              <p className="text-sm text-zinc-400">{row.role}</p>
              <p className="font-mono text-sm">totalOps {row.totalOps}</p>
              <p className="font-mono text-sm">ops / verified {row.opsPerVerifiedOutcome}</p>
              <p className="text-sm text-zinc-400">
                stub {row.scpStubOps} · reused tasks {row.stubOnReused} · newly computed {row.stubOnComputed} · avoided {row.computationsAvoided}
              </p>
              <p className="text-sm text-zinc-400">
                verified {row.verified} · probes rejected {row.probesRejected} · bit-exact {row.bitExact}
              </p>
            </article>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-rose-900/80 bg-rose-950/30 p-4" data-v01-leverage="F-vs-B">
            <p className="text-sm text-zinc-400">leverageFvsB</p>
            <p className="mt-1 font-mono text-lg text-zinc-100">0.965073529412</p>
            <p className="mt-2 text-sm text-zinc-300">
              (verified_F / totalOps_F) / (verified_B / totalOps_B) = (64 / 8704) / (64 / 8400).
              Integer test: 64 × 8400 = 537600 and 64 × 8704 = 557056. 537600 is not greater than 557056.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-700 p-4" data-v01-leverage="F-vs-D">
            <p className="text-sm text-zinc-400">leverageFvsD</p>
            <p className="mt-1 font-mono text-lg text-zinc-100">1.104779411765</p>
            <p className="mt-2 text-sm text-zinc-300">
              (verified_F / totalOps_F) / (verified_D / totalOps_D) = (64 / 8704) / (64 / 9616).
              Integer test: 64 × 9616 = 615424 and 64 × 8704 = 557056. 615424 is greater than 557056.
              Secondary diagnostic only.
            </p>
          </div>
        </div>
        <p className="text-sm text-zinc-300">
          Pre-registered verdicts are MET, NOT MET, and INSUFFICIENT_EVIDENCE.
          MET requires leverageFvsB &gt; 1.0 with 100% verified outcomes, 100% probe rejection, 100% bit-exact matches versus Baseline, and every cost counted.
          This run is <VerdictBadge verdict={V01_VERDICT} />.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[72rem] text-left text-sm">
            <caption className="sr-only">Arm B, Arm D, and Arm F counted-operation comparison for the V0.1 coupling test</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / verified</th>
                <th className="px-3 py-2 font-medium">Verified</th>
                <th className="px-3 py-2 font-medium">Probes rejected</th>
                <th className="px-3 py-2 font-medium">Bit-exact</th>
                <th className="px-3 py-2 font-medium">Compute</th>
                <th className="px-3 py-2 font-medium">Communication</th>
                <th className="px-3 py-2 font-medium">Barrier loop</th>
                <th className="px-3 py-2 font-medium">4D-SCP stub</th>
                <th className="px-3 py-2 font-medium">Stub on reused / newly computed</th>
                <th className="px-3 py-2 font-medium">Memory store / retrieve / verify</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V01_ROWS.map((row) => (
                <tr key={row.id} className="border-t border-zinc-800 align-top" data-v01-arm={row.id}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{row.label}</th>
                  <td className="px-3 py-3 font-mono">{row.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{row.opsPerVerifiedOutcome}</td>
                  <td className="px-3 py-3 font-mono">{row.verified}</td>
                  <td className="px-3 py-3 font-mono">{row.probesRejected}</td>
                  <td className="px-3 py-3 font-mono">{row.bitExact}</td>
                  <td className="px-3 py-3 font-mono">{row.computeOps}</td>
                  <td className="px-3 py-3 font-mono">{row.communicationOps} ops · {row.edgeMessages} messages · {row.commPercent}%</td>
                  <td className="px-3 py-3 font-mono">{row.barrierLoopOps}</td>
                  <td className="px-3 py-3 font-mono">{row.scpStubOps}</td>
                  <td className="px-3 py-3 font-mono">{row.stubOnReused} / {row.stubOnComputed}</td>
                  <td className="px-3 py-3 font-mono">{row.memoryStore} / {row.memoryRetrieve} / {row.memoryVerify}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-v01-interpretation>
          Arm F counts 8704 operations for 64 verified outcomes (136 per verified outcome).
          Arm B counts 8400 operations for the same 64 verified outcomes (131.25 per verified outcome).
          Arm F applies the 4D-SCP STUB on 16 newly computed tasks, which is 304 stub operations, and records 0 stub operations on 48 reused tasks.
          Arm B records 0 stub operations. Compute, communication, memory, barrier, and edge-message counts are the same on Arm F and Arm B: 8400 non-stub operations.
          The additional 304 operations are the stub round trips on memory misses. They do not remove any other counted operation.
          Correctness holds on every arm: 64/64 verified, 64/64 unverified probes rejected, and 64/64 bit-exact versus Baseline.
          The success condition also requires leverageFvsB &gt; 1.0. The measured leverageFvsB is 0.965073529412. The verdict is NOT MET.
          Arm D counts 9616 operations (150.25 per verified outcome) because the stub runs on every task, including 912 stub operations on reused tasks.
          leverageFvsD is 1.104779411765, so tight coupling uses fewer counted operations per verified outcome than the unconditional stub.
          That comparison is a secondary diagnostic and is not the success condition.
          These ratios are counted software operations. They are not a device speedup.
        </p>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300">
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">6c0a99285ca21ac01aff1e2ff4476ce8c6d3ceddaf8ebb18fb554e1f1d4447b2</dd></div>
          <div><dt className="text-zinc-500">Preregistration file SHA-256</dt><dd className="break-all">18720498ba0cbb740f25a660caece7738a42e32f044f925ec4ef838ddc736c04</dd></div>
          <div><dt className="text-zinc-500">Canonical body SHA-256</dt><dd className="break-all">b040838e160454196475f93856e577286470b9444c7985dffa0c9dc1311b33a9</dd></div>
          <div><dt className="text-zinc-500">Fixture file SHA-256</dt><dd className="break-all">7bf570f4b885d851b1bdfff89e6dc89350b8d5f38501c54c36e7d1c3678b6e4c</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.1-benchmark</code>
        </p>
      </section>

      <section id="v02-skip-recovery" className="scroll-mt-8 space-y-4" aria-labelledby="v02-heading" data-v02-coupling>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v02-heading" className="text-xl font-semibold">V0.2 — Bit-Exact Skip-and-Recovery Coupling Test (Arm B vs Arm G)</h2>
          <Mark label="RECORDED — SOFTWARE SKIP-AND-RECOVERY TEST" />
          <V02VerdictBadge verdict={V02_VERDICT} />
        </div>
        <p className="text-sm font-medium text-amber-200" data-architecture-framing>
          This is a proposed architecture, not an established performance theorem.
        </p>
        <p className="text-sm text-zinc-300">
          Same tetrahedral cell and the same BarrierNode causal verified-experience path as Milestone V0.
          Fresh seeds. 64 tasks: 16 memory misses and 48 memory hits.
          Baseline is the bit-exact reference. Arm B is BarrierNode only, the current best from V0 and V0.1.
          Arm G is the tight-coupled 4D-SCP STUB. On a memory miss it skips the four face updates and reconstructs those faces from the vertex-sum residue.
          On a memory hit it performs zero stub operations and zero recovery operations, and reuse matches Arm B.
          Milestone V0 stays IMPLEMENTED. The V0.1 coupling test stays NOT MET.
          Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.
          Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5. No PHI. No clinical claims.
        </p>
        <div className="space-y-2 rounded-xl border border-zinc-700 p-4" data-v02-scope>
          <p className="text-sm font-semibold text-zinc-100">No horizontal expansion</p>
          <p className="text-sm text-zinc-300">
            This record proves only the face-sum skip-and-recovery on memory misses.
            It adds no architectural level, no cell type, and no memory system.
            The cell is the V0 tetrahedral cell. The memory is the V0 causal verified memory.
          </p>
        </div>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v02-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.
            4D-SCP stays unwired from production routes. No byte, energy, or bandwidth saving is claimed.
            The pre-declared skip is every face update: F_012 opposite V_3, F_013 opposite V_2, F_023 opposite V_1, and F_123 opposite V_0.
            The reference face update adds the three vertex residues four times modulo 65536, which equals 4 times (vertex total minus the opposite vertex) modulo 65536.
            The compressed form is a header and that vertex-sum residue. Recovery writes each skipped face from that residue.
            On each memory miss the stub counts 12 operations, recovery counts 21 operations, and 72 face operations are not performed.
            Those stub and recovery operations are inside totalOps. Arm G runs them on 16 memory misses (192 stub operations and 336 recovery operations) and records 0 stub operations and 0 recovery operations on 48 memory hits.
          </p>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-800 p-3">
            <dt className="text-zinc-500">Cell geometry</dt>
            <dd className="mt-1 text-zinc-200">
              4 vertices, 6 undirected edges, 4 faces. Euler characteristic V - E + F = 2.
            </dd>
          </div>
          <div className="rounded-lg border border-zinc-800 p-3">
            <dt className="text-zinc-500">Fresh seeds and suite</dt>
            <dd className="mt-1 font-mono text-zinc-200">910103, 910109, 910127, 910139</dd>
            <dd className="mt-1 text-zinc-400">64 tasks. 16 first-seen signatures and 48 repeats. Counts are software operations.</dd>
          </div>
        </dl>
        <div className="grid gap-3 lg:grid-cols-3">
          {V02_ROWS.map((row) => (
            <article key={row.id} className="space-y-1 rounded-xl border border-zinc-700 p-4" data-v02-summary={row.id}>
              <h3 className="font-semibold text-zinc-100">{row.label}</h3>
              <p className="text-sm text-zinc-400">{row.role}</p>
              <p className="font-mono text-sm">totalOps {row.totalOps}</p>
              <p className="font-mono text-sm">ops / verified {row.opsPerVerifiedOutcome}</p>
              <p className="text-sm text-zinc-400">
                face {row.faceOps} · stub {row.scpStubOps} · recovery {row.recoveryOps} · avoided {row.computationsAvoided}
              </p>
              <p className="text-sm text-zinc-400">
                verified {row.verified} · probes rejected {row.probesRejected} · bit-exact {row.bitExact}
              </p>
            </article>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-900/80 bg-emerald-950/30 p-4" data-v02-leverage="G-vs-B">
            <p className="text-sm text-zinc-400">leverageGvsB</p>
            <p className="mt-1 font-mono text-lg text-zinc-100">1.079591836735</p>
            <p className="mt-2 text-sm text-zinc-300">
              (verified_G / totalOps_G) / (verified_B / totalOps_B) = (64 / 7840) / (64 / 8464).
              Integer test: 64 × 8464 = 541696 and 64 × 7840 = 501760. 541696 is greater than 501760.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-700 p-4" data-v02-avoided>
            <p className="text-sm text-zinc-400">computationsAvoided delta (G − B)</p>
            <p className="mt-1 font-mono text-lg text-zinc-100">1152</p>
            <p className="mt-2 text-sm text-zinc-300">
              Arm G avoided 12144 cell operations. Arm B avoided 10992. The difference is 16 memory misses times 72 skipped face operations.
              Stub and recovery operations are not counted as computations avoided. They are counted in totalOps.
            </p>
          </div>
        </div>
        <p className="text-sm text-zinc-300">
          Pre-registered verdicts are MET, NOT MET, and INSUFFICIENT_EVIDENCE.
          MET requires leverageGvsB &gt; 1.0, computationsAvoided_G greater than computationsAvoided_B, 100% verified outcomes, 100% probe rejection, 100% bit-exact vertex state, face state, and outcome versus Baseline, and every cost counted.
          This run is <V02VerdictBadge verdict={V02_VERDICT} />.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[80rem] text-left text-sm">
            <caption className="sr-only">Baseline, Arm B, and Arm G counted-operation comparison for the V0.2 skip-and-recovery test</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / verified</th>
                <th className="px-3 py-2 font-medium">Verified</th>
                <th className="px-3 py-2 font-medium">Probes rejected</th>
                <th className="px-3 py-2 font-medium">Bit-exact</th>
                <th className="px-3 py-2 font-medium">Compute</th>
                <th className="px-3 py-2 font-medium">Vertex / face / outcome</th>
                <th className="px-3 py-2 font-medium">Communication</th>
                <th className="px-3 py-2 font-medium">Barrier loop</th>
                <th className="px-3 py-2 font-medium">scpStubOps</th>
                <th className="px-3 py-2 font-medium">recoveryOps</th>
                <th className="px-3 py-2 font-medium">Memory store / retrieve / verify</th>
                <th className="px-3 py-2 font-medium">computationsAvoided</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V02_ROWS.map((row) => (
                <tr key={row.id} className="border-t border-zinc-800 align-top" data-v02-arm={row.id}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{row.label}</th>
                  <td className="px-3 py-3 font-mono">{row.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{row.opsPerVerifiedOutcome}</td>
                  <td className="px-3 py-3 font-mono">{row.verified}</td>
                  <td className="px-3 py-3 font-mono">{row.probesRejected}</td>
                  <td className="px-3 py-3 font-mono">{row.bitExact}</td>
                  <td className="px-3 py-3 font-mono">{row.computeOps}</td>
                  <td className="px-3 py-3 font-mono">{row.vertexOps} / {row.faceOps} / {row.outcomeOps}</td>
                  <td className="px-3 py-3 font-mono">{row.communicationOps} ops · {row.edgeMessages} messages · {row.commPercent}%</td>
                  <td className="px-3 py-3 font-mono">{row.barrierLoopOps}</td>
                  <td className="px-3 py-3 font-mono">{row.scpStubOps}</td>
                  <td className="px-3 py-3 font-mono">{row.recoveryOps}</td>
                  <td className="px-3 py-3 font-mono">{row.memoryStore} / {row.memoryRetrieve} / {row.memoryVerify}</td>
                  <td className="px-3 py-3 font-mono">{row.computationsAvoided}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-v02-interpretation>
          Arm G counts 7840 operations for 64 verified outcomes (122.5 per verified outcome).
          Arm B counts 8464 operations for the same 64 verified outcomes (132.25 per verified outcome).
          Baseline counts 16448 operations (257 per verified outcome).
          On 16 memory misses Arm G performs 0 face operations, where Arm B performs 1152, and pays 192 stub operations plus 336 recovery operations.
          The miss total falls by 624, which is 1152 skipped face operations minus 192 stub operations minus 336 recovery operations.
          Arm G records 0 stub operations and 0 recovery operations on 48 memory hits, and those hits match Arm B on compute, communication, memory, and barrier cost.
          Vertex state, face state, and outcome match Baseline on every task: 64/64 bit-exact, 64/64 verified, and 64/64 unverified probes rejected.
          computationsAvoided is 12144 for Arm G and 10992 for Arm B, a difference of 1152.
          leverageGvsB is 1.079591836735. The integer comparison 541696 &gt; 501760 is true, so leverageGvsB &gt; 1.0.
          The verdict is MET.
          These ratios are counted software operations. They are not a device speedup.
        </p>
        <div className="space-y-3 rounded-xl border border-zinc-700 p-4" data-v02-software-metrics>
          <h3 className="text-base font-semibold text-zinc-100">Software-simulation-only metrics</h3>
          <p className="text-sm text-zinc-400">Software operation counts only. No wall clock. No device energy.</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-zinc-500">Operations saved</dt>
              <dd className="mt-1 text-zinc-200">computationsAvoided relative to BarrierNode-only (Arm B): 12144 − 10992 = 1152.</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Execution time</dt>
              <dd className="mt-1 text-zinc-200">totalOps 16448 / 8464 / 7840. Ops per verified outcome 257 / 132.25 / 122.5. Software op counts only.</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Memory consumption</dt>
              <dd className="mt-1 text-zinc-200">Store / retrieve / verify operation counts only. Baseline 0 / 320 / 704. Arm B and Arm G 176 / 640 / 848.</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Correctness</dt>
              <dd className="mt-1 text-zinc-200">Verified / total 64/64. Bit-exact vs baseline 64/64. Probes rejected 64/64. On Baseline, Arm B, and Arm G.</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Cost per verified outcome</dt>
              <dd className="mt-1 text-zinc-200">Counted ops per verified outcome, including stub and recovery ops: Baseline 257, Arm B 132.25, Arm G 122.5.</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Energy estimates</dt>
              <dd className="mt-1 font-mono text-zinc-100">not measured — needs real board</dd>
            </div>
          </dl>
        </div>
        <div className="space-y-2 rounded-xl border border-amber-900/80 bg-amber-950/30 p-4" data-v02-hardware-gate>
          <h3 className="text-base font-semibold text-amber-100">Hardware translation gate</h3>
          <p className="text-sm text-zinc-200">
            Can the skip-and-recovery rule be expressed as a finite, deterministic RTL fragment? <span className="font-mono">yes</span>.
          </p>
          <p className="text-sm text-zinc-300">
            The datapath is a fixed sequence of 16-bit adds, one subtraction, masks, and a multiply by the constant 4 over exactly four faces, with frozen bounds and no dynamic allocation.
          </p>
          <p className="text-sm text-zinc-300">
            Hardware path verdict: expressible — no RTL emitted. No RTL and no Verilog are in this record.
            If the answer were no, the hardware path verdict would be INSUFFICIENT_EVIDENCE even when the software metric passes.
            The software verdict above is not a hardware measurement.
          </p>
        </div>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300">
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">410d5bb1437fe8aeca3aed6256aa59f5a8c42eb72f44817f7057c19b9e54adfa</dd></div>
          <div><dt className="text-zinc-500">Preregistration file SHA-256</dt><dd className="break-all">601fc771bda7d3a563f41d8fc5f01b73603ea6fcace937e498b131da72568f0e</dd></div>
          <div><dt className="text-zinc-500">Canonical body SHA-256</dt><dd className="break-all">6689b3544dd92daa3829dc590c1db0613e54d298e0d57000a8e8ed7639b4f90c</dd></div>
          <div><dt className="text-zinc-500">Fixture file SHA-256</dt><dd className="break-all">8538beb97802c2323de3dea37e73127f94b8e19430ac0540bf86ab42a17c17cb</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.2-benchmark</code>
        </p>
      </section>

      <section id="v03-robustness" className="scroll-mt-8 space-y-4" aria-labelledby="v03-heading" data-v03-robustness>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v03-heading" className="text-xl font-semibold">V0.3 — Robustness, Hardware Translation Gate & Economic Proxy</h2>
          <Mark label="RECORDED — SOFTWARE ROBUSTNESS TEST" />
          <V03VerdictBadge verdict={V03_VERDICT} />
        </div>
        <p className="text-sm font-medium text-amber-200">This is a proposed architecture, not an established performance theorem.</p>
        <p className="text-sm text-zinc-300">
          Same face-sum skip-and-recovery rule as V0.2. The cell is the V0 tetrahedral cell. The memory is the V0 causal verified memory.
          The only changes are the miss rate and the face-sum residue distribution, across three pre-declared bins.
          Low is 16 misses out of 128 tasks. Medium is 16 misses out of 48 tasks. High is 16 misses out of 24 tasks.
          Fresh seeds. Baseline, Arm B, and Arm G run in every bin. Arm G beats Arm B on ops per verified outcome in every bin.
          Milestone V0 stays IMPLEMENTED. The V0.1 coupling test stays NOT MET. The V0.2 skip-and-recovery test stays MET.
          Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.
          Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5. No PHI. No clinical claims.
        </p>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v03-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.
            On a memory miss the stub counts 12 operations and recovery counts 21 operations. Those operations are inside totalOps.
            On a memory hit both stay zero. Failing bins: none. The overall verdict is MET only because every bin is MET.
          </p>
        </div>
        <p className="text-sm text-zinc-300" data-v03-proxy-formula>{V03_PROXY_FORMULA}</p>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[72rem] text-left text-sm">
            <caption className="sr-only">V0.3 miss-rate bins for Baseline, Arm B, and Arm G</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Bin</th>
                <th className="px-3 py-2 font-medium">Miss rate</th>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Verified</th>
                <th className="px-3 py-2 font-medium">computationsAvoided</th>
                <th className="px-3 py-2 font-medium">leverageGvsB</th>
                <th className="px-3 py-2 font-medium">Bin result</th>
                <th className="px-3 py-2 font-medium">Estimated cost / verified outcome (proxy, not market price)</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V03_BINS.map((bin) => bin.arms.map((arm, index) => (
                <tr key={`${bin.id}-${arm.id}`} className="border-t border-zinc-800 align-top" data-v03-arm={`${bin.id}-${arm.id}`}>
                  {index === 0 ? <th className="px-3 py-3 font-medium text-zinc-100" rowSpan={3}>{bin.id}</th> : null}
                  {index === 0 ? <td className="px-3 py-3 font-mono" rowSpan={3}>{bin.missRate}</td> : null}
                  <th className="px-3 py-3 font-medium text-zinc-100">{arm.label}</th>
                  <td className="px-3 py-3 font-mono">{arm.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{arm.verified}</td>
                  <td className="px-3 py-3 font-mono">{arm.avoided}</td>
                  {index === 0 ? <td className="px-3 py-3 font-mono" rowSpan={3}>{bin.leverageGvsB}</td> : null}
                  {index === 0 ? <td className="px-3 py-3 font-mono" rowSpan={3}>{bin.verdict}</td> : null}
                  <td className="px-3 py-3 font-mono">{arm.cost} ({arm.fraction})</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          {V03_BINS.map((bin) => (
            <div key={bin.id} className="rounded-lg border border-zinc-800 p-3" data-v03-residue={bin.id}>
              <dt className="text-zinc-500">{bin.id} residue histogram</dt>
              <dd className="mt-1 font-mono text-zinc-200">{bin.residues}</dd>
              <dd className="mt-1 text-zinc-400">Counts in [0, 16384), [16384, 32768), [32768, 49152), [49152, 65536). Face stub {bin.arms[2].stub}, recovery {bin.arms[2].recovery}, face ops on Arm G {bin.arms[2].faceOps}.</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-zinc-300" data-v03-interpretation>
          Every bin verified 100% of its tasks, rejected 100% of unverified probes, and matched Baseline bit for bit.
          computationsAvoided is higher for Arm G than Arm B in every bin: 26800 &gt; 25648, 8480 &gt; 7328, and 2984 &gt; 1832.
          leverageGvsB is 1.050649350649, 1.092857142857, and 1.12380952381. The overall sum is 24080 operations for Arm G and 25952 for Arm B across 200 verified outcomes.
          That aggregate leverage is 1.077740863787 and does not override a bin. Failing bins: none. The verdict is MET.
          Estimated cost / verified outcome (proxy, not market price) uses frozen weights 1 and 2. It is not a market price.
        </p>
        <div
          className="space-y-2 rounded-xl border border-amber-900/80 bg-amber-950/30 p-4"
          data-v03-hardware
          data-v03-lut="328"
          data-v03-ff="136"
          data-v03-bram="0"
          data-v03-fmax="123.31976318359375"
        >
          <h3 className="text-base font-semibold text-amber-100">Move 2 — ECP5 place-and-route estimate</h3>
          <p className="text-sm text-zinc-200">
            Target LFE5UM-45F, flag --um-45k, package CABGA381, router2, frequency argument 100 MHz.
            Median of place-and-route seeds 1 through 5 is seed 4.
            LUT TRELLIS_COMB 328. FF TRELLIS_FF 136. BRAM DP16KD 0. Post-route Fmax 123.31976318359375 MHz.
          </p>
          <p className="text-sm text-zinc-300">
            Tool output: Yosys 0.33 (git sha1 2584903a060); nextpnr-ecp5 0.6-3build5; Icarus Verilog 12.0.
            RTL simulation compared 129 vectors with the frozen face-sum rule and recorded 0 mismatches.
          </p>
          <p className="text-sm font-medium text-amber-100">{V03_DISCLOSURE}</p>
        </div>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300" data-v03-hashes>
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">3dd98bae1e0a8461534bf6bb1811c6693b6e01339bc622a2688a028aa8d23b92</dd></div>
          <div><dt className="text-zinc-500">Preregistration file SHA-256</dt><dd className="break-all">b8345537d0ac6feb3c7a466be5507b2c6687dadbbd13a4087f08d7a2ba45d1fd</dd></div>
          <div><dt className="text-zinc-500">Canonical body SHA-256</dt><dd className="break-all">ac7b096907f1c1c84148d8d94e79cef57e6f71e26e04f3d5274ab6c4d7ea734d</dd></div>
          <div><dt className="text-zinc-500">Fixture file SHA-256</dt><dd className="break-all">93d2bcbdd19aa9b53d628637e244cde613110bca3bc4b69332ba8e2fadc1d2c1</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="break-all">1830211, 1830223, 1830253, 1830263, 1830287, 1830307, 1830319, 1830331, 1830337, 1830341, 1830343, 1830347</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.3-benchmark</code>
        </p>
      </section>

      <section id="v04-multicell" className="scroll-mt-8 space-y-4" aria-labelledby="v04-heading" data-v04-multicell>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v04-heading" className="text-xl font-semibold">V0.4 — Multi-cell Edge Interaction</h2>
          <Mark label="RECORDED — SOFTWARE MULTI-CELL TEST" />
          <V04VerdictBadge verdict={V04_VERDICT} />
        </div>
        <p className="text-sm font-medium text-amber-200">This is a proposed architecture, not an established performance theorem.</p>
        <p className="text-sm text-zinc-300">
          Same face-sum skip-and-recovery rule as V0.2 and V0.3, applied inside each cell on a miss.
          Cells interact only through declared edges of the V0 tetrahedron. Each cell has 4 vertices, 6 edges, and 4 faces, with V - E + F = 2.
          A payload is one residue, (S_u + S_v) mod 65536, for the two endpoints of the bonded edge. The other two vertex words are not sent.
          No all-to-all channel. No shared bus. Each cell keeps its own V0 causal verified memory and does not read another cell&apos;s memory.
          The 2-cell schedule was evaluated first. It was MET, so the pre-registered 4-cell schedule was evaluated too.
          Milestone V0 stays IMPLEMENTED. V0.1 stays NOT MET. V0.2 and V0.3 stay MET.
          Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.
          Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5. No PHI. No clinical claims.
        </p>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v04-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.
            On a cell miss the stub counts 12 operations and recovery counts 21 operations. Those operations are inside totalOps.
            On a hit both stay zero. Exchange, barrier, memory, stub, and recovery costs are counted. Failing clusters: none.
          </p>
        </div>
        {V04_CLUSTERS.map((cluster) => (
          <div key={cluster.id} className="space-y-3" data-v04-cluster={cluster.id}>
            <h3 className="text-lg font-semibold text-zinc-100">{cluster.label}</h3>
            <p className="text-sm text-zinc-300">{cluster.topology}</p>
            <p className="text-sm text-zinc-300">
              {cluster.tasks} cluster tasks, {cluster.misses} misses, {cluster.hits} hits.
              Aggregate leverage G vs B is {cluster.leverageGvsB}. Leverage G vs Baseline is {cluster.leverageGvsBaseline}.
              computationsAvoided is {cluster.avoidedG} for Arm G and {cluster.avoidedB} for Arm B, a difference of {cluster.avoidedDelta}.
              The integer test is {cluster.integerTest}. The cluster result is {cluster.verdict}.
            </p>
            <div className="overflow-x-auto rounded-xl border border-zinc-700">
              <table className="w-full min-w-[72rem] text-left text-sm">
                <caption className="sr-only">{cluster.label} aggregate totals for Baseline, Arm B, and Arm G</caption>
                <thead className="text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Arm</th>
                    <th className="px-3 py-2 font-medium">totalOps</th>
                    <th className="px-3 py-2 font-medium">Ops / verified outcome</th>
                    <th className="px-3 py-2 font-medium">Verified</th>
                    <th className="px-3 py-2 font-medium">Bit-exact</th>
                    <th className="px-3 py-2 font-medium">Probes rejected</th>
                    <th className="px-3 py-2 font-medium">Edge messages</th>
                    <th className="px-3 py-2 font-medium">Inter-cell messages</th>
                    <th className="px-3 py-2 font-medium">Comm ops</th>
                    <th className="px-3 py-2 font-medium">Comm share</th>
                    <th className="px-3 py-2 font-medium">Avoided</th>
                    <th className="px-3 py-2 font-medium">Stub / recovery</th>
                    <th className="px-3 py-2 font-medium">Barrier</th>
                  </tr>
                </thead>
                <tbody className="text-zinc-200">
                  {cluster.arms.map((arm) => (
                    <tr
                      key={arm.id}
                      className="border-t border-zinc-800 align-top"
                      data-v04-arm={`${cluster.id}-${arm.id}`}
                      data-v04-summary={`${cluster.id}|${arm.id}|${arm.totalOps}|${arm.per}|${arm.edges}|${arm.inter}|${arm.comm}|${arm.share}|${arm.avoided}|${arm.stub}|${arm.recovery}|${arm.barrier}`}
                    >
                      <th className="px-3 py-3 font-medium text-zinc-100">{arm.label}</th>
                      <td className="px-3 py-3 font-mono">{arm.totalOps}</td>
                      <td className="px-3 py-3 font-mono">{arm.per}</td>
                      <td className="px-3 py-3 font-mono">{arm.verified}</td>
                      <td className="px-3 py-3 font-mono">{arm.exact}</td>
                      <td className="px-3 py-3 font-mono">{arm.probes}</td>
                      <td className="px-3 py-3 font-mono">{arm.edges} ({arm.localEdges} local)</td>
                      <td className="px-3 py-3 font-mono">{arm.inter}</td>
                      <td className="px-3 py-3 font-mono">{arm.comm}</td>
                      <td className="px-3 py-3 font-mono">{arm.share}</td>
                      <td className="px-3 py-3 font-mono">{arm.avoided}</td>
                      <td className="px-3 py-3 font-mono">{arm.stub} / {arm.recovery}</td>
                      <td className="px-3 py-3 font-mono">{arm.barrier}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="overflow-x-auto rounded-xl border border-zinc-700">
              <table className="w-full min-w-[64rem] text-left text-sm">
                <caption className="sr-only">{cluster.label} per-cell totals</caption>
                <thead className="text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Cell</th>
                    <th className="px-3 py-2 font-medium">Arm</th>
                    <th className="px-3 py-2 font-medium">totalOps</th>
                    <th className="px-3 py-2 font-medium">Ops / verified outcome</th>
                    <th className="px-3 py-2 font-medium">Edge messages</th>
                    <th className="px-3 py-2 font-medium">Inter-cell messages</th>
                    <th className="px-3 py-2 font-medium">Comm ops</th>
                    <th className="px-3 py-2 font-medium">Comm share</th>
                  </tr>
                </thead>
                <tbody className="text-zinc-200">
                  {cluster.arms.flatMap((arm) => arm.cells.map((cell) => (
                    <tr
                      key={`${arm.id}-${cell.cell}`}
                      className="border-t border-zinc-800"
                      data-v04-cell={`${cluster.id}-${arm.id}-${cell.cell}`}
                      data-v04-cell-summary={`${cluster.id}|${arm.id}|${cell.cell}|${cell.totalOps}|${cell.per}|${cell.edges}|${cell.inter}|${cell.comm}|${cell.share}`}
                    >
                      <th className="px-3 py-3 font-medium text-zinc-100">{cell.cell}</th>
                      <td className="px-3 py-3">{arm.label}</td>
                      <td className="px-3 py-3 font-mono">{cell.totalOps}</td>
                      <td className="px-3 py-3 font-mono">{cell.per}</td>
                      <td className="px-3 py-3 font-mono">{cell.edges}</td>
                      <td className="px-3 py-3 font-mono">{cell.inter}</td>
                      <td className="px-3 py-3 font-mono">{cell.comm}</td>
                      <td className="px-3 py-3 font-mono">{cell.share}</td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
        <p className="text-sm text-zinc-300" data-v04-interpretation>
          Per-cell totalOps omits the shared BarrierNode cost. Aggregate totalOps adds that cost once: 2944 on Arm B and on Arm G in each cluster, and 0 on Baseline.
          On the 2-cell cluster, Arm B and Arm G each spend 2112 communication ops. The aggregate gap is 16096 − 14848 = 1248, which is 39 operations on each of 32 cell misses: 72 skipped face operations minus 12 stub operations minus 21 recovery operations.
          On the 4-cell cluster, Arm B and Arm G each spend 2496 communication ops. The aggregate gap is 27136 − 24640 = 2496, again 39 operations on each of 64 cell misses.
          Edge exchange is charged in full on every miss and does not erase the skip. Hit rows record 0 stub operations and 0 recovery operations.
          Every cell row matches Baseline bit for bit. Every unverified probe is rejected. Failing clusters: none. The verdict is MET.
          These ratios are counted software operations. They are not a device speedup.
        </p>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300" data-v04-hashes>
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">3611cdab209af8696fd2f710cdd2293172055b58898be45b3171970d4b9faafc</dd></div>
          <div><dt className="text-zinc-500">Preregistration file SHA-256</dt><dd className="break-all">74637047e0e0dbf990088afdf35f3ed461eb517a85b8c05da87fe137a4eefcc8</dd></div>
          <div><dt className="text-zinc-500">Canonical body SHA-256</dt><dd className="break-all">ed0e18b59c4a836d3cbdd640cef3d4d31c64d60f80ddab5c38a412e0a51784c1</dd></div>
          <div><dt className="text-zinc-500">Fixture file SHA-256</dt><dd className="break-all">bf6d8deb0fd24783ad0c7898e7c5fe0b004450cc1b26691d7a1740d6c6e66be5</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="break-all">2741111, 2741123, 2741147, 2741161, 2741177, 2741189, 2741207, 2741231</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.4-benchmark</code>
        </p>
      </section>

      <section id="v05-edge-nodes" className="scroll-mt-8 space-y-4" aria-labelledby="v05-heading" data-v05-edge-nodes>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v05-heading" className="text-xl font-semibold">V0.5 — Four constrained edge nodes</h2>
          <Mark label="RECORDED — SOFTWARE EDGE-NODE TEST" />
          <V05VerdictBadge verdict={V05_VERDICT} />
        </div>
        <p className="text-sm font-medium text-amber-200">This is a proposed architecture, not an established performance theorem.</p>
        <p className="text-sm text-zinc-300">
          The topology is the V0.4 4-cell cluster. Four cells, six bonds, in order 0-1, 0-2, 0-3, 1-2, 1-3, and 2-3.
          Each cell still has 4 vertices, 6 edges, and 4 faces, with V - E + F = 2.
          A payload is one residue, (S_u + S_v) mod 65536. Exactly four constrained nodes sit on existing bonds.
          Three intersection nodes apply y*x + y*x = z with y = 1, so each directed residue x is replaced by (2*x) mod 65536, at a cost of 6 operations.
          The fixed-point node applies x*y + x*y = x with the same y. It evaluates the predicate and writes floor(x / 2), one contraction step, at a cost of 9 operations.
          The full BarrierNode orbit from 256 to 0 stays a separate per-task cost. It is not repeated inside the node.
          Bonds 1-2 and 1-3 have no node and forward the raw residue. No new link, no shared bus, and no new memory.
          The face-sum skip-and-recovery rule is the same rule as V0.2 and V0.3, inside each cell on a miss.
          Milestone V0 stays IMPLEMENTED. V0.1 stays NOT MET. V0.2, V0.3, and V0.4 stay MET.
          Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.
          Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5. No PHI. No clinical claims.
        </p>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v05-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.
            On a cell miss the stub counts 12 operations and recovery counts 21 operations. Those operations are inside totalOps.
            On a hit both stay zero, and the edge nodes are not visited. Every edge-node, communication, barrier, memory, stub, and recovery cost is counted.
          </p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700" data-v05-placement>
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">Placement of the four constrained edge nodes</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Node</th>
                <th className="px-3 py-2 font-medium">Bond</th>
                <th className="px-3 py-2 font-medium">Cell</th>
                <th className="px-3 py-2 font-medium">Edge</th>
                <th className="px-3 py-2 font-medium">Endpoints</th>
                <th className="px-3 py-2 font-medium">Same bond</th>
                <th className="px-3 py-2 font-medium">Position</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V05_NODE_PLACEMENT.map((node) => (
                <tr key={node.id} className="border-t border-zinc-800" data-v05-place={node.id}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{node.id}</th>
                  <td className="px-3 py-3 font-mono">{node.bond}</td>
                  <td className="px-3 py-3 font-mono">{node.cell}</td>
                  <td className="px-3 py-3 font-mono">{node.edge}</td>
                  <td className="px-3 py-3 font-mono">{node.endpoints}</td>
                  <td className="px-3 py-3">{node.other}</td>
                  <td className="px-3 py-3">integer midpoint, weights 1 and 1</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300">
          64 cluster tasks, 16 misses, 48 hits. Aggregate leverage G vs B is 1.097867001255. Leverage G vs Baseline is 3.046424090339.
          The integer test is {V05_INTEGER_TEST}. computationsAvoided is 49728 for Arm G and 45120 for Arm B, a difference of 4608.
          The result is MET.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[80rem] text-left text-sm">
            <caption className="sr-only">V0.5 aggregate totals for Baseline, Arm B, and Arm G</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / verified outcome</th>
                <th className="px-3 py-2 font-medium">Verified</th>
                <th className="px-3 py-2 font-medium">Bit-exact</th>
                <th className="px-3 py-2 font-medium">Probes rejected</th>
                <th className="px-3 py-2 font-medium">Edge messages</th>
                <th className="px-3 py-2 font-medium">Inter-cell</th>
                <th className="px-3 py-2 font-medium">Comm ops</th>
                <th className="px-3 py-2 font-medium">Comm share</th>
                <th className="px-3 py-2 font-medium">Edge-node ops</th>
                <th className="px-3 py-2 font-medium">Node share</th>
                <th className="px-3 py-2 font-medium">Avoided</th>
                <th className="px-3 py-2 font-medium">Stub / recovery</th>
                <th className="px-3 py-2 font-medium">Barrier</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V05_ARMS.map((arm) => (
                <tr
                  key={arm.id}
                  className="border-t border-zinc-800 align-top"
                  data-v05-arm={arm.id}
                  data-v05-summary={`${arm.id}|${arm.totalOps}|${arm.per}|${arm.edges}|${arm.inter}|${arm.comm}|${arm.share}|${arm.nodeOps}|${arm.nodeShare}|${arm.avoided}|${arm.stub}|${arm.recovery}|${arm.barrier}`}
                >
                  <th className="px-3 py-3 font-medium text-zinc-100">{arm.label}</th>
                  <td className="px-3 py-3 font-mono">{arm.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{arm.per}</td>
                  <td className="px-3 py-3 font-mono">{arm.verified}</td>
                  <td className="px-3 py-3 font-mono">{arm.exact}</td>
                  <td className="px-3 py-3 font-mono">{arm.probes}</td>
                  <td className="px-3 py-3 font-mono">{arm.edges} ({arm.localEdges} local)</td>
                  <td className="px-3 py-3 font-mono">{arm.inter} ({arm.directed} directed)</td>
                  <td className="px-3 py-3 font-mono">{arm.comm}</td>
                  <td className="px-3 py-3 font-mono">{arm.share}</td>
                  <td className="px-3 py-3 font-mono">{arm.nodeOps}</td>
                  <td className="px-3 py-3 font-mono">{arm.nodeShare}</td>
                  <td className="px-3 py-3 font-mono">{arm.avoided}</td>
                  <td className="px-3 py-3 font-mono">{arm.stub} / {arm.recovery}</td>
                  <td className="px-3 py-3 font-mono">{arm.barrier}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[72rem] text-left text-sm">
            <caption className="sr-only">V0.5 per-cell totals</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Cell</th>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / verified outcome</th>
                <th className="px-3 py-2 font-medium">Edge messages</th>
                <th className="px-3 py-2 font-medium">Inter-cell</th>
                <th className="px-3 py-2 font-medium">Comm ops</th>
                <th className="px-3 py-2 font-medium">Comm share</th>
                <th className="px-3 py-2 font-medium">Edge-node ops</th>
                <th className="px-3 py-2 font-medium">Node share</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V05_ARMS.flatMap((arm) => arm.cells.map((cell) => (
                <tr
                  key={`${arm.id}-${cell.cell}`}
                  className="border-t border-zinc-800"
                  data-v05-cell={`${arm.id}-${cell.cell}`}
                  data-v05-cell-summary={`${arm.id}|${cell.cell}|${cell.totalOps}|${cell.per}|${cell.edges}|${cell.inter}|${cell.comm}|${cell.share}|${cell.nodeOps}|${cell.nodeShare}`}
                >
                  <th className="px-3 py-3 font-medium text-zinc-100">{cell.cell}</th>
                  <td className="px-3 py-3">{arm.label}</td>
                  <td className="px-3 py-3 font-mono">{cell.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{cell.per}</td>
                  <td className="px-3 py-3 font-mono">{cell.edges}</td>
                  <td className="px-3 py-3 font-mono">{cell.inter}</td>
                  <td className="px-3 py-3 font-mono">{cell.comm}</td>
                  <td className="px-3 py-3 font-mono">{cell.share}</td>
                  <td className="px-3 py-3 font-mono">{cell.nodeOps}</td>
                  <td className="px-3 py-3 font-mono">{cell.nodeShare}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">Messages to and from each constrained edge node</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">Node</th>
                <th className="px-3 py-2 font-medium">Messages to</th>
                <th className="px-3 py-2 font-medium">Messages from</th>
                <th className="px-3 py-2 font-medium">Node ops</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V05_ARMS.flatMap((arm) => arm.nodes.map((node) => (
                <tr
                  key={`${arm.id}-${node.id}`}
                  className="border-t border-zinc-800"
                  data-v05-node={`${arm.id}-${node.id}`}
                  data-v05-node-summary={`${arm.id}|${node.id}|${node.to}|${node.from}|${node.ops}`}
                >
                  <th className="px-3 py-3 font-medium text-zinc-100">{arm.label}</th>
                  <td className="px-3 py-3 font-mono">{node.id}</td>
                  <td className="px-3 py-3 font-mono">{node.to}</td>
                  <td className="px-3 py-3 font-mono">{node.from}</td>
                  <td className="px-3 py-3 font-mono">{node.ops}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-v05-interpretation>
          Per-cell totalOps includes that cell&apos;s edge-node ops and omits the shared BarrierNode cost. Aggregate totalOps adds that cost once: 2944 on Arm B and on Arm G, and 0 on Baseline.
          Arm B cell totals 6336, 6144, 6288, and 6288 sum to 25056. Arm G cell totals 5712, 5520, 5664, and 5664 sum to 22560. Adding 2944 gives 28000 and 25504.
          The gap is 2496, which is 39 operations on each of 64 cell misses: 72 skipped face operations minus 12 stub operations minus 21 recovery operations.
          The four nodes add 864 operations to Arm B and the same 864 to Arm G, and 3456 to Baseline, which recomputes all 64 tasks.
          On Arm B and Arm G the edge-message total is 768, of which 384 are inter-cell endpoint counts, equal to 192 directed transmissions. 128 of those pass through the four nodes and 64 stay on the two bonds with no node.
          Each node on those arms receives 32 residues and emits 32. Baseline, with no hits, receives and emits 128 at each node.
          Messages from a node are the mapped residue leaving on the same bond. They are not a second edge.
          Communication is 2496 operations on Arm B, share 0.089143, and 2496 on Arm G, share 0.097867. Edge-node ops are 864 on each, shares 0.030857 and 0.033877.
          Every cell row matches Baseline bit for bit. Every unverified probe is rejected. The integer comparison {V05_INTEGER_TEST} is true, so leverageGvsB is 1.097867001255 and the verdict is MET.
          V0.4 4-cell context, different seed set, not a paired comparison: Arm B 27136, Arm G 24640, leverage 1.101298701299, which is 1.1013 at 4 decimal places.
          V0.5 minus that context is 864 Arm B operations, 864 Arm G operations, and leverage -0.003431700044.
          These ratios are counted software operations. They are not a device speedup.
        </p>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300" data-v05-hashes>
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">ad432f34083b858a86b7f70ae63d66027428f73ea4297715403a6704dca011ce</dd></div>
          <div><dt className="text-zinc-500">Preregistration file SHA-256</dt><dd className="break-all">612048ab29807f1d966de6624e0848d83d8b84c6bc17cd9db443b20beeef577e</dd></div>
          <div><dt className="text-zinc-500">Canonical body SHA-256</dt><dd className="break-all">1d98f8c2dac264ee7ce025567a7e1366e85fa4165dfcf5169df235e453752ce2</dd></div>
          <div><dt className="text-zinc-500">Fixture file SHA-256</dt><dd className="break-all">5f08697840c040991c15e130b9e763d64eacbf7304d357ce7abb3998e3479165</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="break-all">4182031, 4182043, 4182061, 4182073</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.5-benchmark</code>
        </p>
      </section>

      <section id="v06-adaptive-edge" className="scroll-mt-8 space-y-4" aria-labelledby="v06-heading" data-v06-adaptive-edge>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v06-heading" className="text-xl font-semibold">V0.6 — Adaptive edge placement</h2>
          <Mark label="RECORDED — SOFTWARE ADAPTIVE-EDGE TEST" />
        </div>
        <p className="text-sm font-medium text-amber-200">{FRAMING}</p>
        <p className="text-sm text-zinc-300">
          The cluster is still four cells and the six bonds 0-1, 0-2, 0-3, 1-2, 1-3, and 2-3.
          A payload is one residue, (S_u + S_v) mod 65536. No new link is added.
          Intersection nodes still write (2*x) mod 65536 at 6 operations.
          The fixed-point rule is frozen as {V06.choice}. A false predicate costs {V06.falseOps} operations and forwards the residue.
          A true predicate costs {V06.trueOps} operations and writes floor(x / 2).
          The predicate was checked on all {V06.checked} residues. It holds only at residue {V06.only}.
          The map is an identity on every residue, so the fixed-point node adds cost and does not change the bit pattern.
        </p>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v06-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.
            Stub, recovery, edge-node, communication, barrier, and memory costs are inside totalOps.
            Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5.
            No PHI. No clinical claims. Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.
          </p>
        </div>
        <p className="text-sm text-zinc-300">
          Each arm is bit-exact against its own full recompute with the same bond mask. Arms with different masks are not required to share outcomes, because an intersection node changes the residue. Vertex state and faces stay the same on every arm. A cluster outcome counts only when all four cells match and every unverified probe is rejected.
        </p>
        <div className="flex flex-wrap gap-2" data-v06-questions>
          {V06.questions.map((question) => (
            <div key={question.id} className="flex items-center gap-2 rounded-full border border-zinc-700 px-3 py-1" data-v06-question={question.id}>
              <span className="font-mono text-xs text-zinc-300">{question.id}</span>
              <V06VerdictBadge verdict={question.verdict} />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          {V06.questions.map((question) => (
            <p key={question.id} className="text-sm text-zinc-300" data-v06-question-detail={question.id}>
              {question.id}: {question.prompt} Verdict {question.verdict}.
              Failing workloads: {question.failing}.
              Aggregate comparison {question.aggregate}.
              The every-workload rule decides Q1, Q2, and Q3. Q4 also requires the aggregate.
            </p>
          ))}
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">Pre-declared V0.6 workload grid</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Workload</th>
                <th className="px-3 py-2 font-medium">Passes</th>
                <th className="px-3 py-2 font-medium">Profile</th>
                <th className="px-3 py-2 font-medium">Cell workload</th>
                <th className="px-3 py-2 font-medium">Comm weight</th>
                <th className="px-3 py-2 font-medium">Eval tasks</th>
                <th className="px-3 py-2 font-medium">Chosen bonds</th>
                <th className="px-3 py-2 font-medium">Best fixed arm</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V06.workloads.map((workload) => (
                <tr key={workload.id} className="border-t border-zinc-800" data-v06-workload={workload.id}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{workload.id}</th>
                  <td className="px-3 py-3 font-mono">{workload.passes}</td>
                  <td className="px-3 py-3 font-mono">{workload.profile}</td>
                  <td className="px-3 py-3 font-mono">{workload.cell}</td>
                  <td className="px-3 py-3 font-mono">{workload.commWeight}</td>
                  <td className="px-3 py-3 font-mono">{workload.tasks}</td>
                  <td className="px-3 py-3 font-mono">{workload.bonds}</td>
                  <td className="px-3 py-3 font-mono">{workload.best}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[72rem] text-left text-sm">
            <caption className="sr-only">V0.6 five fixed arms and adaptive arm F</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Workload</th>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / outcome</th>
                <th className="px-3 py-2 font-medium">Verified</th>
                <th className="px-3 py-2 font-medium">Bit-exact</th>
                <th className="px-3 py-2 font-medium">Probes</th>
                <th className="px-3 py-2 font-medium">Edge-node ops</th>
                <th className="px-3 py-2 font-medium">Comm ops</th>
                <th className="px-3 py-2 font-medium">Hits / misses</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V06.workloads.flatMap((workload) => workload.arms.map((arm) => (
                <tr key={`${workload.id}-${arm.id}`} className="border-t border-zinc-800" data-v06-arm={`${workload.id}-${arm.id}`}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{workload.id}</th>
                  <td className="px-3 py-3">{arm.label}</td>
                  <td className="px-3 py-3 font-mono">{arm.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{arm.per}</td>
                  <td className="px-3 py-3 font-mono">{arm.verified}</td>
                  <td className="px-3 py-3 font-mono">{arm.exact}</td>
                  <td className="px-3 py-3 font-mono">{arm.probes}</td>
                  <td className="px-3 py-3 font-mono">{arm.nodeOps}</td>
                  <td className="px-3 py-3 font-mono">{arm.comm}</td>
                  <td className="px-3 py-3 font-mono">{arm.hits}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">V0.6 aggregate across the evaluation workloads</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / outcome</th>
                <th className="px-3 py-2 font-medium">Verified outcomes</th>
                <th className="px-3 py-2 font-medium">Edge-node ops</th>
                <th className="px-3 py-2 font-medium">Comm ops</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V06.aggregate.map((arm) => (
                <tr key={arm.id} className="border-t border-zinc-800" data-v06-aggregate={arm.id}>
                  <th className="px-3 py-3 font-medium text-zinc-100">Arm {arm.id}</th>
                  <td className="px-3 py-3 font-mono">{arm.totalOps}</td>
                  <td className="px-3 py-3 font-mono">{arm.per}</td>
                  <td className="px-3 py-3 font-mono">{arm.verified}</td>
                  <td className="px-3 py-3 font-mono">{arm.nodeOps}</td>
                  <td className="px-3 py-3 font-mono">{arm.comm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300">
          Aggregate best fixed arm: {V06.best}. Evaluation cluster tasks: {V06.evalTasks}. {V06.context}
        </p>
        <div className="space-y-2 rounded-xl border border-zinc-700 p-4" data-v06-strategy-memory>
          <p className="text-sm font-semibold text-zinc-100">Strategy memory</p>
          <p className="text-sm text-zinc-300">{V06.memorySummary}</p>
          <p className="text-sm text-zinc-300">
            Retained {V06.retained}. Rejected {V06.rejected}. This record is inside the fixture. It is not a new memory system.
          </p>
          <ul className="space-y-1 text-sm text-zinc-300">
            {V06.selected.map((item) => (
              <li key={item.workload} data-v06-selected={item.workload}>
                {item.workload}: mask {item.mask}, bonds {item.bonds}, {item.retained}. {item.reason}
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300" data-v06-hashes>
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">{V06.hash}</dd></div>
          <div><dt className="text-zinc-500">Fixture body SHA-256</dt><dd className="break-all">{V06.body}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="break-all">{V06.seeds}</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.6-benchmark</code>
        </p>
      </section>

      <section id="v07-composition" className="scroll-mt-8 space-y-4" aria-labelledby="v07-heading" data-v07-composition>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v07-heading" className="text-xl font-semibold">V0.7 — Level 1 interface</h2>
          <Mark label="RECORDED — SOFTWARE LEVEL-1 INTERFACE TEST" />
          <V07VerdictBadge verdict={V07.verdict} />
        </div>
        <p className="text-sm font-medium text-amber-200">{FRAMING}</p>
        <p className="text-sm text-zinc-300">
          Level 0 is the V0 cell. Level 1 is four of those cells joined by bonds 0-1, 0-2, 0-3, 1-2, 1-3, and 2-3.
          Both implement TetrahedralUnit: four ports, six edges, load, step, and commit.
          A cluster port is the child&apos;s folded outcome. A cluster edge is the sum of the two committed bond residues, modulo 65536.
          The flat arm addresses each cell through that interface and routes the six bonds itself. The hierarchical arm addresses only the Level 1 unit.
          BarrierNode is off. Skip-and-recovery is off. Edge nodes are off. This is a small-scale Level 1 test. Milestone V1 stays proposed.
        </p>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v07-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.
            The stub is not called in V0.7, so its operation count is 0. The label stays.
            Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5.
            No PHI. No clinical claims. Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.
          </p>
        </div>
        <p className="text-sm text-zinc-300" data-v07-bound>
          Bound {V07.bound}. Ratio {V07.ratio}. Integer test {V07.test}. Verdict {V07.verdict}.
          Flat totalOps {V07.flatOps}, {V07.flatPer} per verified outcome, {V07.flatMessages} inter-level messages, {V07.flatMessageOps} inter-level ops.
          Hierarchical totalOps {V07.hierarchicalOps}, {V07.hierarchicalPer} per verified outcome, {V07.hierarchicalMessages} inter-level messages, {V07.hierarchicalMessageOps} inter-level ops.
          Verified {V07.verified}. Bit-exact {V07.exact}. Probes rejected {V07.probes}.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[64rem] text-left text-sm">
            <caption className="sr-only">V0.7 flat and hierarchical arms</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Workload</th>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / outcome</th>
                <th className="px-3 py-2 font-medium">Messages</th>
                <th className="px-3 py-2 font-medium">Message ops</th>
                <th className="px-3 py-2 font-medium">Integer test</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V07.workloads.flatMap((workload) => (["flat", "hierarchical"] as const).map((arm) => (
                <tr key={`${workload.id}-${arm}`} className="border-t border-zinc-800" data-v07-arm={`${workload.id}-${arm}`}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{workload.id}</th>
                  <td className="px-3 py-3">{arm}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? workload.flatOps : workload.hierarchicalOps}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? V07.flatPer : V07.hierarchicalPer}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? workload.flatMessages : workload.hierarchicalMessages}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? workload.flatMessageOps : workload.hierarchicalMessageOps}</td>
                  <td className="px-3 py-3 font-mono">{workload.test}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">V0.7 inter-level message channels across both workloads</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">Feature crossings</th>
                <th className="px-3 py-2 font-medium">Publishes</th>
                <th className="px-3 py-2 font-medium">Parent reads</th>
                <th className="px-3 py-2 font-medium">Bond routes</th>
                <th className="px-3 py-2 font-medium">Aggregations</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              <tr className="border-t border-zinc-800" data-v07-channels="flat">
                <th className="px-3 py-3 font-medium text-zinc-100">Flat</th>
                <td className="px-3 py-3 font-mono">{V07.channels.flat.feature} / {V07.channels.flat.featureOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.flat.publish} / {V07.channels.flat.publishOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.flat.parent} / {V07.channels.flat.parentOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.flat.routes} / {V07.channels.flat.routeOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.flat.aggregations} / {V07.channels.flat.aggregationOps}</td>
              </tr>
              <tr className="border-t border-zinc-800" data-v07-channels="hierarchical">
                <th className="px-3 py-3 font-medium text-zinc-100">Hierarchical</th>
                <td className="px-3 py-3 font-mono">{V07.channels.hierarchical.feature} / {V07.channels.hierarchical.featureOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.hierarchical.publish} / {V07.channels.hierarchical.publishOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.hierarchical.parent} / {V07.channels.hierarchical.parentOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.hierarchical.routes} / {V07.channels.hierarchical.routeOps}</td>
                <td className="px-3 py-3 font-mono">{V07.channels.hierarchical.aggregations} / {V07.channels.hierarchical.aggregationOps}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300" data-v07-hashes>
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">{V07.hash}</dd></div>
          <div><dt className="text-zinc-500">Fixture body SHA-256</dt><dd className="break-all">{V07.body}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="break-all">{V07.seeds}</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.7-benchmark</code>
        </p>
      </section>

      <section id="v08-supercluster" className="scroll-mt-8 space-y-4" aria-labelledby="v08-heading" data-v08-supercluster>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="v08-heading" className="text-xl font-semibold">V0.8 — Level 2 supercluster</h2>
          <Mark label="RECORDED — SOFTWARE LEVEL-2 SUPERCLUSTER TEST" />
          <V08VerdictBadge verdict={V08.verdict} />
        </div>
        <p className="text-sm font-medium text-amber-200">{FRAMING}</p>
        <p className="text-sm text-zinc-300">
          One Level 2 parent addresses four Level 1 children. Each child is the V0.7 four-cell cluster, so the base is 16 cells.
          The parent has four ports and six edges. It loads, steps, and commits through that interface.
          Commit is the barrier: a route reads only a committed edge, and the parent does not read a private child register.
          The six inter-cluster bonds are 0-1, 0-2, 0-3, 1-2, 1-3, and 2-3. Each bond carries the two children&apos;s committed edges 0, 1, or 2.
          Edges 3, 4, and 5 stay off those bonds. Level 3 stays proposed. V0.7 fold is unchanged, so a delivered inter-cluster residue is accepted and counted and is not folded into the child outcome.
        </p>
        <div className="space-y-2 rounded-xl border border-zinc-700 p-4" data-v08-structure>
          <p className="text-sm font-semibold text-zinc-100">Level 2 parent</p>
          <ol className="grid gap-2 text-sm text-zinc-300 sm:grid-cols-2">
            {["0", "1", "2", "3"].map((child) => (
              <li key={child} data-v08-child={child}>
                Child {child}: Level 1 cluster, cells {Number(child) * 4}–{Number(child) * 4 + 3}
              </li>
            ))}
          </ol>
          <p className="text-sm text-zinc-400">16 cells. Bonds 0-1, 0-2, 0-3, 1-2, 1-3, 2-3.</p>
        </div>
        <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v08-scp-stub-disclosure>
          <p className="text-sm font-semibold text-sky-100">4D-SCP STUB</p>
          <p className="text-sm text-zinc-200">
            Bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.
            The stub is not called in V0.8, so its operation count is 0. The label stays.
            Power stays needs real board. The acquisition gate stays LOCKED, 0 of 5.
            No PHI. No clinical claims.
          </p>
        </div>
        <p className="text-sm text-zinc-300" data-v08-bound>
          Bound {V08.bound}, the square of the V0.7 ratio 227/196. Ratio {V08.ratio}. Integer test {V08.test}. Verdict {V08.verdict}.
          Flat totalOps {V08.flatOps}, {V08.flatPer} per verified outcome, {V08.flatMessages} inter-level messages, {V08.flatMessageOps} inter-level ops.
          Hierarchical totalOps {V08.hierarchicalOps}, {V08.hierarchicalPer} per verified outcome, {V08.hierarchicalMessages} inter-level messages, {V08.hierarchicalMessageOps} inter-level ops.
          Verified {V08.verified}. Bit-exact {V08.exact}. Probes rejected {V08.probes}. Speedup {V08.speedup}: hierarchical totalOps is above the flat total.
          Children {V08.children}. Cells {V08.cells}.
        </p>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">V0.8 acceptance criteria</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Criterion</th>
                <th className="px-3 py-2 font-medium">Result</th>
                <th className="px-3 py-2 font-medium">Evidence</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V08.acceptance.map((item) => (
                <tr key={item.id} className="border-t border-zinc-800" data-v08-acceptance={item.id}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{item.id}. {item.name}</th>
                  <td className="px-3 py-3">MET</td>
                  <td className="px-3 py-3">{item.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[64rem] text-left text-sm">
            <caption className="sr-only">V0.8 flat and hierarchical arms</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Workload</th>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">totalOps</th>
                <th className="px-3 py-2 font-medium">Ops / outcome</th>
                <th className="px-3 py-2 font-medium">Messages</th>
                <th className="px-3 py-2 font-medium">Message ops</th>
                <th className="px-3 py-2 font-medium">Integer test</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V08.workloads.flatMap((workload) => (["flat", "hierarchical"] as const).map((arm) => (
                <tr key={`${workload.id}-${arm}`} className="border-t border-zinc-800" data-v08-arm={`${workload.id}-${arm}`}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{workload.id}</th>
                  <td className="px-3 py-3">{arm}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? workload.flatOps : workload.hierarchicalOps}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? V08.flatPer : V08.hierarchicalPer}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? workload.flatMessages : workload.hierarchicalMessages}</td>
                  <td className="px-3 py-3 font-mono">{arm === "flat" ? workload.flatMessageOps : workload.hierarchicalMessageOps}</td>
                  <td className="px-3 py-3 font-mono">{workload.test}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">V0.8 cost by level</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Level</th>
                <th className="px-3 py-2 font-medium">Flat totalOps</th>
                <th className="px-3 py-2 font-medium">Hierarchical totalOps</th>
                <th className="px-3 py-2 font-medium">Flat inter-level ops</th>
                <th className="px-3 py-2 font-medium">Hierarchical inter-level ops</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {V08.levels.map((level) => (
                <tr key={level.level} className="border-t border-zinc-800" data-v08-level={level.level}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{level.level}</th>
                  <td className="px-3 py-3 font-mono">{level.flatOps}</td>
                  <td className="px-3 py-3 font-mono">{level.hierarchicalOps}</td>
                  <td className="px-3 py-3 font-mono">{level.flatInter}</td>
                  <td className="px-3 py-3 font-mono">{level.hierarchicalInter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-700">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">V0.8 message costs by level and type</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Arm</th>
                <th className="px-3 py-2 font-medium">Level</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Count</th>
                <th className="px-3 py-2 font-medium">Ops</th>
              </tr>
            </thead>
            <tbody className="text-zinc-200">
              {(["flat", "hierarchical"] as const).flatMap((arm) => V08.messages[arm].map((row) => (
                <tr key={`${arm}-${row.level}-${row.type}`} className="border-t border-zinc-800" data-v08-message={`${arm}-${row.level}-${row.type}`}>
                  <th className="px-3 py-3 font-medium text-zinc-100">{arm}</th>
                  <td className="px-3 py-3 font-mono">{row.level}</td>
                  <td className="px-3 py-3">{row.type}</td>
                  <td className="px-3 py-3 font-mono">{row.count}</td>
                  <td className="px-3 py-3 font-mono">{row.ops}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        <div className="space-y-2" data-v08-sequence>
          <p className="text-sm font-semibold text-zinc-100">Sequence</p>
          <ul className="space-y-1 text-sm text-zinc-300">
            {V08_SEQUENCE.map((item) => (
              <li key={item.code} data-v08-sequence-item={item.code}>
                {item.code} {item.name}. {item.mark}.
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid gap-2 font-mono text-xs text-zinc-300" data-v08-hashes>
          <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all">{V08.hash}</dd></div>
          <div><dt className="text-zinc-500">Preregistration file SHA-256</dt><dd className="break-all">{V08.hashFile}</dd></div>
          <div><dt className="text-zinc-500">Fixture body SHA-256</dt><dd className="break-all">{V08.body}</dd></div>
          <div><dt className="text-zinc-500">Fixture file SHA-256</dt><dd className="break-all">{V08.bodyFile}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="break-all">{V08.seeds}</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">
          Replay command: <code className="font-mono text-zinc-100">npm run virtual-silicon:v0.8-benchmark</code>
        </p>
      </section>

      <section id="first-benchmark-plan" className="scroll-mt-8 space-y-3" aria-labelledby="benchmark-heading" data-benchmark-plan>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="benchmark-heading" className="text-xl font-semibold">First benchmark plan</h2>
          <Mark label="PROPOSED — NOT YET RUN" />
          <Mark label="NOT YET IMPLEMENTED" />
        </div>
        <p className="text-sm text-zinc-300">
          Four proposed configurations for the full stack. Pre-registration, fresh untouched seeds, full cost accounting, and 100% probe rejection are required before any run.
          The Milestone V0 cell simulation above is not this plan.
        </p>
        <p className="text-sm font-medium text-amber-200">Zero runs of this full-stack plan have been executed yet.</p>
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
          The Milestone V0 table on this page is a separate software cell simulation. It does not replace those records.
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
