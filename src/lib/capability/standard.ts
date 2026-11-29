/**
 * Copy for the Aethel Node Capability & Evidence Standard v1.0.
 * The page, the homepage note, and Computational Improvement Proof render these strings.
 * Status labels cite files that already exist. They do not invent measurements.
 * The five capabilities stay separate. This module does not fold them into one number.
 */

export const STANDARD_TITLE = "Aethel Node Capability & Evidence Standard v1.0";

export const STANDARD_HREF = "/workbench/capability-standard";

/** Shown on the standard page, the homepage, Computational Improvement Proof, and the README. */
export const GOVERNS =
  "The capability framework sits above the existing optimization machinery and evaluates and governs it. It does not replace the Level 4 plant or the ROE.";

export const SEPARATE =
  "The five capabilities stay separate. This standard does not fold them into one number.";

export const STACK_LABEL =
  "Conceptual, not a claim that every part is already implemented.";

export const PROPOSED_BADGE = "PROPOSED, NOT YET IMPLEMENTED";

export type CapabilityStatus = "implemented" | "partial" | "design rule" | "planned";

export type InterfaceStatus = "proposed" | "implemented (Self-improvement only)";

export type CitedLink = { href: string; label: string };

export type Capability = {
  name: string;
  aim: string;
  evidence: string;
  status: CapabilityStatus;
  statusNote: string;
  sources: readonly string[];
  links: readonly CitedLink[];
};

export const CAPABILITIES: readonly Capability[] = [
  {
    name: "Generalization",
    aim: "Understand unfamiliar problems.",
    evidence: "Solve previously unseen workloads against predefined acceptance criteria.",
    status: "partial",
    statusNote:
      "Partial. The silicon track measures held-out workloads that were not used to choose the candidate. Seeds 9 and 13 are held out. The freeze was written from training seeds 31 and 35 before either held-out run. That is one computational family, not a general evaluator for unfamiliar problems.",
    sources: [
      "fixtures/scp/v0130-freeze.json",
      "fixtures/scp/v0130-heldout.json",
      "scripts/scp-v0130-heldout.ts",
      "src/app/workbench/compute-proof/page.tsx",
    ],
    links: [
      { href: "/assess", label: "Discover" },
      { href: "/workbench/compute-proof", label: "Computational Improvement Proof" },
    ],
  },
  {
    name: "Self-improvement",
    aim: "Improve its own strategies.",
    evidence: "Repeatable improvement on held-out tests without degrading other capabilities.",
    status: "implemented",
    statusNote:
      "Implemented for the Level 4 plant, and the evaluator is now operational for the silicon track. This is where ROE, recursive feedback, and Self() already live. Self() names the next action from outcomes. A qualifying experience is reused only when it is eligible, COMPLETE, and its phi is greater than zero, ahead of the cold Self() baseline, plus the tensor and eligibility gates in the durable feed. The ROE slice reads recorded gates and does not drive that loop. On silicon, the Self-improvement evaluator reads the committed v0.1.30 held-out results and retains scp4d_hybrid_ff only when the pre-registered wall-time rule and the correctness checks pass. A retained silicon row does not rewrite the next place-and-route by itself. A gate that also checks the other four capabilities is proposed, not implemented.",
    sources: [
      "src/lib/outcomes.ts",
      "src/lib/level4/durable-self.ts",
      "src/lib/level4/roe.ts",
      "src/lib/semiconductor/loop.ts",
      "src/lib/capability/self-improvement-evaluator.ts",
      "fixtures/capability/self-improvement-v1.json",
    ],
    links: [
      { href: "/workbench/autonomous", label: "Level 4 run" },
      { href: "/workbench/proof", label: "Proof" },
      { href: "/workbench/loop", label: "Recursive improvement" },
      { href: "/workbench/compute-proof#self-improvement-evaluator", label: "Self-improvement evaluator" },
    ],
  },
  {
    name: "Transfer",
    aim: "Carry knowledge between domains.",
    evidence: "Apply a learned method to a different domain and independently verify the result.",
    status: "planned",
    statusNote:
      "Planned. No path applies a learned method in a different domain and independently verifies it there. The current rule points the other way: nothing writes a bitstream measurement into a robotics policy. Next-run reuse of the robotics fixtures is planned. Synthetic records are excluded from next-action reuse.",
    sources: [
      "src/app/page.tsx",
      "src/lib/semiconductor/loop.ts",
      "src/core/roe-next-action.ts",
    ],
    links: [{ href: "/#measured-improvement", label: "Measured improvement" }],
  },
  {
    name: "Autonomy",
    aim: "Plan and execute.",
    evidence: "Complete a multi-step task with a traceable plan, bounded permissions, and a verifiable outcome.",
    status: "partial",
    statusNote:
      "Partial. Workspace A names the outcome and the reference. Workbench B runs the bounded sequence. The Level 4 plant completes a multi-step run, and a recorded run can be replayed. Tenant and MCP boundaries exist. There is no AutonomyPolicy module, and a general permission policy for an arbitrary plan is not implemented.",
    sources: [
      "src/product/saas.ts",
      "src/product/run.ts",
      "src/lib/mcp/handler.ts",
      "src/app/api/level4/verify/route.ts",
    ],
    links: [
      { href: "/workspace", label: "Workspace A" },
      { href: "/workbench", label: "Workbench B" },
      { href: "/workbench/autonomous", label: "Level 4 run" },
    ],
  },
  {
    name: "Reliability",
    aim: "Know when it is wrong.",
    evidence: "Detect incorrect results, identify uncertainty, recover safely, and avoid presenting unverified output as fact.",
    status: "partial",
    statusNote:
      "Partial. Reliability governs every other capability. What exists today is the verify endpoint, which recomputes a stored run and returns a verdict, the honesty labels on the front door, and the not-yet-externally-confirmed list. The honesty labels include Power: needs real board, Not yet physically validated, the synthetic status, and the design-rule lines. There is no ReliabilityGate module.",
    sources: [
      "src/app/api/level4/verify/route.ts",
      "src/lib/level4/verify-run.ts",
      "src/components/ExternalConfirmation.tsx",
      "src/app/page.tsx",
      "scripts/check-semiconductor-nav.ts",
    ],
    links: [
      { href: "/api/level4/verify", label: "Verify endpoint" },
      { href: "/workbench/pilot", label: "Pilot, including external confirmation" },
      { href: "/workbench/proof", label: "Proof" },
    ],
  },
];

export const STACK: readonly { name: string; detail: string }[] = [
  {
    name: "AETHEL NODE: CAPABILITY FRAMEWORK (Generalization, Self-improvement, Transfer, Autonomy, Reliability)",
    detail: "Five separate capabilities. This tier evaluates and governs the machinery below it. It does not replace the Level 4 plant or the ROE.",
  },
  {
    name: "INTELLIGENCE & ORCHESTRATION",
    detail: "How a declared goal becomes a bounded run. Workspace A names the outcome. Workbench B executes.",
  },
  {
    name: "RECURSIVE OPTIMIZATION ENGINE (Observe -> Hypothesize -> Act -> Measure -> Learn)",
    detail: "The live path is the existing ROE and Self() plant. This diagram does not replace that plant.",
  },
  {
    name: "EVIDENCE & STATE INFRASTRUCTURE",
    detail: "Ledgers, the experience store, and replay. A result stays attached to the artifact that produced it.",
  },
  {
    name: "WORKSPACE / WORKBENCH (Compute / Silicon, Physical AI, Telemetry, Other verticals)",
    detail: "Domain verticals are workspaces. They are not stages of the silicon journey.",
  },
];

export const CULTURE: readonly { name: string; principle: string }[] = [
  { name: "Explore", principle: "Do not confuse familiar tasks with general problem-solving." },
  { name: "Improve", principle: "Never claim improvement without a measured comparison." },
  { name: "Transfer", principle: "Knowledge must prove itself in its new environment." },
  { name: "Act responsibly", principle: "Autonomy requires boundaries, permissions, and accountability." },
  { name: "Verify", principle: "An uncertain result must be identified, not disguised." },
];

export const EVIDENCE_LEVELS: readonly { name: string; definition: string; current: string }[] = [
  {
    name: "Demonstrated",
    definition: "A result has been shown against its acceptance rule.",
    current: "No item is listed only here. Results that can be regenerated are placed on Reproducible.",
  },
  {
    name: "Reproducible",
    definition: "The same result can be regenerated from committed artifacts, commands, or a replay.",
    current: "The silicon and Level 4 items below sit on this rung.",
  },
  {
    name: "Generalized",
    definition: "The method holds on a workload or setting it was not tuned on.",
    current:
      "No item is placed here. Held-out seeds 9 and 13 were not used to choose the candidate, and they stay inside one silicon workload. They are counted under Reproducible, not as Generalized.",
  },
  {
    name: "Independently validated",
    definition: "An outside party has replicated or attested the result.",
    current:
      "Nothing has reached Independently validated. That matches the not-yet-externally-confirmed list: no paid pilot, no third-party attestation, and the proof plants and the commercial case are our own constructed cases.",
  },
];

export const EVIDENCE_PLACEMENTS: readonly { level: string; title: string; note: string; sources: readonly string[] }[] = [
  {
    level: "Reproducible",
    title: "v0.1.30 hybrid and the v0.1.31 Versa image",
    note: "Reproducible in simulation and place-and-route only. Not yet physically validated. Power: needs real board. Not a commercial chip claim.",
    sources: [
      "fixtures/scp/versa-bitstream/summary.json",
      "fixtures/scp/v0130-heldout.json",
      "fixtures/virtual-chip/ledger.json",
    ],
  },
  {
    level: "Reproducible",
    title: "Level 4 plant, cold Self() against reuse",
    note: "A recorded run can be recomputed at the verify endpoint, and the proof page recomputes its plants in the browser. These are our own constructed cases. They are not independently validated.",
    sources: [
      "src/lib/outcomes.ts",
      "src/lib/level4/verify-run.ts",
      "src/app/api/level4/verify/route.ts",
      "src/components/ExternalConfirmation.tsx",
    ],
  },
];

export const PROPOSED_INTERFACES: readonly { name: string; responsibility: string; status: InterfaceStatus }[] = [
  {
    name: "CapabilityRegistry",
    responsibility: "Record each capability as its own entry.",
    status: "proposed",
  },
  {
    name: "CapabilityEvaluator",
    responsibility: "Judge one capability against its own evidence requirement.",
    status: "implemented (Self-improvement only)",
  },
  {
    name: "CapabilityEvidence",
    responsibility: "Attach one result to one capability and one rung of the evidence ladder.",
    status: "proposed",
  },
  {
    name: "ImprovementGate",
    responsibility: "Retain a candidate only when a measured comparison shows improvement and the other capabilities do not degrade.",
    status: "implemented (Self-improvement only)",
  },
  {
    name: "TransferGate",
    responsibility: "Accept a method in a new domain only after an independent check in that domain.",
    status: "proposed",
  },
  {
    name: "AutonomyPolicy",
    responsibility: "Require a traceable plan, named permissions, and a verifiable outcome before a multi-step run.",
    status: "proposed",
  },
  {
    name: "ReliabilityGate",
    responsibility: "Refuse to present an unverified result as fact, and require uncertainty to be named.",
    status: "proposed",
  },
];

export const WORKLOAD_INTRO =
  "One customer silicon workload, read across the five capabilities and the five stages of the Silicon Proof-to-Pilot journey. The stages already have pages. CapabilityEvaluator and ImprovementGate are implemented for Self-improvement only. The other gates named here stay proposed.";

export const WORKLOAD_STAGES: readonly { name: string; href: string; note: string }[] = [
  { name: "Discover", href: "/assess", note: "The existing page is Workload assessment." },
  { name: "Characterize", href: "/journey/characterize", note: "Baseline, constraints, and correctness requirements." },
  { name: "Optimize", href: "/journey/optimize", note: "Candidate strategies, including the ones that stop." },
  { name: "Prove", href: "/journey/prove", note: "Bit-exact checks and place-and-route, labeled separately." },
  { name: "Deploy / License", href: "/journey/deploy", note: "The existing page is Deploy or hand off. Physical programming is still outstanding." },
];

export const WORKLOAD_MAP: readonly { capability: string; stage: string; href: string; text: string }[] = [
  {
    capability: "Generalization",
    stage: "Discover",
    href: "/assess",
    text: "An unseen workload is the problem. It counts only against acceptance criteria written before the run.",
  },
  {
    capability: "Self-improvement",
    stage: "Optimize",
    href: "/journey/optimize",
    text: "Candidate strategies are retained only on a measured improvement. On the Level 4 plant that comparison is Self() against the cold baseline. On the silicon track the Self-improvement evaluator is operational and retains the v0.1.30 hybrid when the held-out comparison passes. A gate that also checks the other four capabilities is still proposed.",
  },
  {
    capability: "Transfer",
    stage: "Characterize",
    href: "/journey/characterize",
    text: "Reusing a method from another domain requires an independent check in this workload. That check is planned. Characterize is where the new environment is written down.",
  },
  {
    capability: "Autonomy",
    stage: "Deploy / License",
    href: "/journey/deploy",
    text: "A traceable multi-step run with bounded permissions. Workspace A names the outcome. Workbench B is the execution side. The existing page is Deploy or hand off, and physical programming is still outstanding.",
  },
  {
    capability: "Reliability",
    stage: "Prove",
    href: "/journey/prove",
    text: "Correctness against golden outputs, an uncertainty flag when a result is not confirmed, and Power: needs real board. Reliability governs every other capability on this workload.",
  },
];

export const BOUNDARIES = [
  "No PHI. No clinical claims.",
  "The Level 4 plant is linked, not modified. The ROE is not replaced.",
  "4D-SCP stays unwired from production routes.",
  "Power: needs real board. No physical FPGA validation is claimed. Not yet physically validated.",
] as const;
