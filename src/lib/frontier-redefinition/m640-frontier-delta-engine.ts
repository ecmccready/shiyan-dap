import { createHash } from "node:crypto";

/**
 * M640 - Frontier Delta Engine (A_{n+1} = A_n + Delta_frontier).
 *
 * Formalizes the Shiyan DAP recursive frontier iteration contract:
 *   A_{n+1} = A_n + Delta_frontier
 * where every iteration must contribute a new capability, an improved capability,
 * or a removed constraint along the strategic trajectory:
 *   Frontier -> Autonomous -> Computational advantage -> Proprietary infrastructure -> Enterprise scale.
 *
 * Enforces the three standing development rules programmatically:
 *   Rule 1: Every new frontier improves the engine, its generalization, its verification,
 *           or its economic efficiency.
 *   Rule 2: Every new simulation declares a physical execution path or remains explicitly RESEARCH_ONLY.
 *   Rule 3: Every agent capability operates through the production runtime, never an isolated demonstration.
 *
 * Also enforces Compute/Silicon first-vertical maturity discipline and keeps AGI/SCI as
 * underlying architecture and research trajectory rather than the commercial product definition.
 */

export const M640_MILESTONE = "M640" as const;

export const FRONTIER_TRAJECTORY = Object.freeze([
  "FRONTIER",
  "AUTONOMOUS",
  "COMPUTATIONAL_ADVANTAGE",
  "PROPRIETARY_INFRASTRUCTURE",
  "ENTERPRISE_SCALE",
] as const);

export type FrontierStage = (typeof FRONTIER_TRAJECTORY)[number];

export type DeltaKind = "NEW_CAPABILITY" | "IMPROVED_CAPABILITY" | "REMOVED_CONSTRAINT";

export type EngineImprovementTarget =
  | "ENGINE"
  | "GENERALIZATION"
  | "VERIFICATION"
  | "ECONOMIC_EFFICIENCY";

export type StandingRuleId =
  | "RULE_1_ENGINE_IMPROVEMENT"
  | "RULE_2_SIMULATION_PHYSICAL_PATH_OR_RESEARCH_ONLY"
  | "RULE_3_AGENT_THROUGH_PRODUCTION_RUNTIME";

export type VerticalDomain =
  | "COMPUTE_SILICON"
  | "PHYSICAL_AI_ROBOTICS"
  | "TELEMATICS_GOVERNANCE"
  | "MEDICARE";

export type CommercialProductDefinition =
  | "VENDOR_NEUTRAL_OPTIMIZATION_PLANE"
  | "AGI_COMMERCIAL_PRODUCT"
  | "SCI_COMMERCIAL_PRODUCT";

export interface SimulationPosture {
  readonly present: boolean;
  readonly declaredPhysicalPath: string | null;
  readonly explicitlyResearchOnly: boolean;
  readonly claimedPhysicalReady: boolean;
}

export interface AgentRuntimePosture {
  readonly present: boolean;
  readonly operatesThroughProductionRuntime: boolean;
  readonly isolatedDemoOnly: boolean;
}

export interface FrontierIterationProposal {
  readonly id: string;
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly stage: FrontierStage;
  readonly deltaKinds: readonly DeltaKind[];
  readonly improves: readonly EngineImprovementTarget[];
  readonly efficiencyDeltaPct: number;
  readonly simulation: SimulationPosture;
  readonly agentCapability: AgentRuntimePosture;
  readonly targetVertical: VerticalDomain;
  readonly computeSiliconCoreMature: boolean;
  readonly commercialProductDefinition: CommercialProductDefinition;
  readonly agiSciResearchTrajectoryOnly: boolean;
}

export interface FrontierIterationEvaluation {
  readonly id: string;
  readonly accepted: boolean;
  readonly verdict: "ACCEPTED" | "REJECTED_FAIL_CLOSED";
  readonly rejectionCodes: readonly string[];
  readonly stage: FrontierStage;
  readonly stageIndex: number;
  readonly enforcedRules: readonly StandingRuleId[];
  readonly proposalSha256: string;
}

export interface StandingRuleDescriptor {
  readonly id: StandingRuleId;
  readonly number: 1 | 2 | 3;
  readonly title: string;
  readonly statement: string;
}

export const STANDING_DEVELOPMENT_RULES: readonly StandingRuleDescriptor[] = Object.freeze([
  {
    id: "RULE_1_ENGINE_IMPROVEMENT",
    number: 1,
    title: "Engine, generalization, verification, or economic efficiency",
    statement:
      "Every new frontier must improve the engine, its generalization, its verification, or its economic efficiency.",
  },
  {
    id: "RULE_2_SIMULATION_PHYSICAL_PATH_OR_RESEARCH_ONLY",
    number: 2,
    title: "Physical path or explicit research-only simulation",
    statement:
      "Every new simulation must have a defined path to physical execution or remain explicitly RESEARCH_ONLY.",
  },
  {
    id: "RULE_3_AGENT_THROUGH_PRODUCTION_RUNTIME",
    number: 3,
    title: "Production runtime execution for agent features",
    statement:
      "Every agent feature must operate through the production runtime rather than becoming an isolated demonstration.",
  },
]);

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item)).join(",") + "]";
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  return (
    "{" +
    entries.map(([k, v]) => JSON.stringify(k) + ":" + canonicalJson(v)).join(",") +
    "}"
  );
}

export function sha256Canonical(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export function evaluateFrontierIteration(
  proposal: FrontierIterationProposal,
): FrontierIterationEvaluation {
  const rejectionCodes: string[] = [];
  const stageIndex = FRONTIER_TRAJECTORY.indexOf(proposal.stage);

  if (stageIndex < 0) {
    rejectionCodes.push("INVALID_TRAJECTORY_STAGE");
  }

  // A_{n+1} = A_n + Delta_frontier: must carry at least one non-empty delta kind
  if (proposal.deltaKinds.length === 0) {
    rejectionCodes.push("ZERO_FRONTIER_DELTA_REJECTED");
  }

  // Rule 1: Must improve engine, generalization, verification, or economic efficiency
  if (proposal.improves.length === 0) {
    rejectionCodes.push("RULE_1_NO_IMPROVEMENT_TARGET");
  }
  if (
    proposal.efficiencyDeltaPct < 0 &&
    !proposal.deltaKinds.includes("REMOVED_CONSTRAINT")
  ) {
    rejectionCodes.push("RULE_1_ECONOMIC_EFFICIENCY_REGRESSION");
  }

  // Rule 2: Every simulation must declare a physical execution path or remain explicitly RESEARCH_ONLY
  if (proposal.simulation.present) {
    if (proposal.simulation.claimedPhysicalReady) {
      rejectionCodes.push("RULE_2_PHYSICAL_CHIP_NOT_ESTABLISHED_OVERCLAIM");
    }
    const hasPath =
      typeof proposal.simulation.declaredPhysicalPath === "string" &&
      proposal.simulation.declaredPhysicalPath.trim().length > 0;
    if (!hasPath && !proposal.simulation.explicitlyResearchOnly) {
      rejectionCodes.push("RULE_2_SIMULATION_MISSING_PATH_AND_RESEARCH_ONLY_TAG");
    }
  }

  // Rule 3: Every agent feature must operate through the production runtime
  if (proposal.agentCapability.present) {
    if (proposal.agentCapability.isolatedDemoOnly) {
      rejectionCodes.push("RULE_3_ISOLATED_AGENT_DEMO_REJECTED");
    }
    if (!proposal.agentCapability.operatesThroughProductionRuntime) {
      rejectionCodes.push("RULE_3_AGENT_OUTSIDE_PRODUCTION_RUNTIME");
    }
  }

  // First-vertical discipline: Compute/Silicon must mature before adding new verticals
  if (
    proposal.targetVertical !== "COMPUTE_SILICON" &&
    !proposal.computeSiliconCoreMature
  ) {
    rejectionCodes.push("PREMATURE_VERTICAL_SPRAWL_BEFORE_COMPUTE_SILICON_MATURITY");
  }

  // Commercial product discipline: AGI/SCI stay as underlying research trajectory
  if (proposal.commercialProductDefinition !== "VENDOR_NEUTRAL_OPTIMIZATION_PLANE") {
    rejectionCodes.push("AGI_SCI_COMMERCIAL_PRODUCT_OVERCLAIM");
  }
  if (!proposal.agiSciResearchTrajectoryOnly) {
    rejectionCodes.push("AGI_SCI_MUST_REMAIN_RESEARCH_TRAJECTORY");
  }

  const accepted = rejectionCodes.length === 0;
  return {
    id: proposal.id,
    accepted,
    verdict: accepted ? "ACCEPTED" : "REJECTED_FAIL_CLOSED",
    rejectionCodes: Object.freeze(rejectionCodes),
    stage: proposal.stage,
    stageIndex,
    enforcedRules: Object.freeze(STANDING_DEVELOPMENT_RULES.map((r) => r.id)),
    proposalSha256: sha256Canonical(proposal),
  };
}

export const REFERENCE_FRONTIER_SEQUENCE: readonly FrontierIterationProposal[] = Object.freeze([
  {
    id: "M639_DURABLE_AUTONOMOUS_EXPERIENCE_INFRASTRUCTURE",
    fromVersion: "A_638",
    toVersion: "A_639",
    stage: "PROPRIETARY_INFRASTRUCTURE",
    deltaKinds: ["REMOVED_CONSTRAINT", "IMPROVED_CAPABILITY"],
    improves: ["ENGINE", "VERIFICATION", "ECONOMIC_EFFICIENCY"],
    efficiencyDeltaPct: 0,
    simulation: {
      present: false,
      declaredPhysicalPath: null,
      explicitlyResearchOnly: false,
      claimedPhysicalReady: false,
    },
    agentCapability: {
      present: true,
      operatesThroughProductionRuntime: true,
      isolatedDemoOnly: false,
    },
    targetVertical: "COMPUTE_SILICON",
    computeSiliconCoreMature: false,
    commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE",
    agiSciResearchTrajectoryOnly: true,
  },
  {
    id: "M640_FRONTIER_DELTA_ENGINE",
    fromVersion: "A_639",
    toVersion: "A_640",
    stage: "FRONTIER",
    deltaKinds: ["NEW_CAPABILITY"],
    improves: ["ENGINE", "VERIFICATION"],
    efficiencyDeltaPct: 0,
    simulation: {
      present: false,
      declaredPhysicalPath: null,
      explicitlyResearchOnly: false,
      claimedPhysicalReady: false,
    },
    agentCapability: {
      present: true,
      operatesThroughProductionRuntime: true,
      isolatedDemoOnly: false,
    },
    targetVertical: "COMPUTE_SILICON",
    computeSiliconCoreMature: false,
    commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE",
    agiSciResearchTrajectoryOnly: true,
  },
  {
    id: "M641_FULL_SYSTEM_ECONOMICS_CHALLENGE",
    fromVersion: "A_640",
    toVersion: "A_641",
    stage: "COMPUTATIONAL_ADVANTAGE",
    deltaKinds: ["NEW_CAPABILITY", "IMPROVED_CAPABILITY"],
    improves: ["GENERALIZATION", "VERIFICATION", "ECONOMIC_EFFICIENCY"],
    efficiencyDeltaPct: 18.4,
    simulation: {
      present: true,
      declaredPhysicalPath: "CPU_LIVE_WORKLOAD_ADAPTATION_TO_MULTISCALE_ENVELOPE_EVIDENCE_ONLY",
      explicitlyResearchOnly: true,
      claimedPhysicalReady: false,
    },
    agentCapability: {
      present: false,
      operatesThroughProductionRuntime: true,
      isolatedDemoOnly: false,
    },
    targetVertical: "COMPUTE_SILICON",
    computeSiliconCoreMature: false,
    commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE",
    agiSciResearchTrajectoryOnly: true,
  },
  {
    id: "M642_FRONTIER_REDEFINITION_LEDGER",
    fromVersion: "A_641",
    toVersion: "A_642",
    stage: "PROPRIETARY_INFRASTRUCTURE",
    deltaKinds: ["NEW_CAPABILITY"],
    improves: ["VERIFICATION"],
    efficiencyDeltaPct: 0,
    simulation: {
      present: false,
      declaredPhysicalPath: null,
      explicitlyResearchOnly: false,
      claimedPhysicalReady: false,
    },
    agentCapability: {
      present: false,
      operatesThroughProductionRuntime: true,
      isolatedDemoOnly: false,
    },
    targetVertical: "COMPUTE_SILICON",
    computeSiliconCoreMature: false,
    commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE",
    agiSciResearchTrajectoryOnly: true,
  },
  {
    id: "M643_FRONTIER_REDEFINITION_API_UI",
    fromVersion: "A_642",
    toVersion: "A_643",
    stage: "ENTERPRISE_SCALE",
    deltaKinds: ["NEW_CAPABILITY"],
    improves: ["VERIFICATION", "GENERALIZATION"],
    efficiencyDeltaPct: 0,
    simulation: {
      present: false,
      declaredPhysicalPath: null,
      explicitlyResearchOnly: false,
      claimedPhysicalReady: false,
    },
    agentCapability: {
      present: false,
      operatesThroughProductionRuntime: true,
      isolatedDemoOnly: false,
    },
    targetVertical: "COMPUTE_SILICON",
    computeSiliconCoreMature: false,
    commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE",
    agiSciResearchTrajectoryOnly: true,
  },
  {
    id: "M644_README_CONVERGENCE_GATE",
    fromVersion: "A_643",
    toVersion: "A_644",
    stage: "ENTERPRISE_SCALE",
    deltaKinds: ["IMPROVED_CAPABILITY"],
    improves: ["VERIFICATION"],
    efficiencyDeltaPct: 0,
    simulation: {
      present: false,
      declaredPhysicalPath: null,
      explicitlyResearchOnly: false,
      claimedPhysicalReady: false,
    },
    agentCapability: {
      present: false,
      operatesThroughProductionRuntime: true,
      isolatedDemoOnly: false,
    },
    targetVertical: "COMPUTE_SILICON",
    computeSiliconCoreMature: false,
    commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE",
    agiSciResearchTrajectoryOnly: true,
  },
]);

export interface M640AdversarialProbeCase {
  readonly id: string;
  readonly expectedCode: string;
  readonly proposal: FrontierIterationProposal;
}

const BASE_VALID_PROPOSAL: FrontierIterationProposal = REFERENCE_FRONTIER_SEQUENCE[1];

export const M640_ADVERSARIAL_PROBES: readonly M640AdversarialProbeCase[] = Object.freeze([
  {
    id: "ADV_01_ZERO_DELTA_ITERATION",
    expectedCode: "ZERO_FRONTIER_DELTA_REJECTED",
    proposal: { ...BASE_VALID_PROPOSAL, id: "ADV_01", deltaKinds: [] },
  },
  {
    id: "ADV_02_NO_ENGINE_IMPROVEMENT_TARGET",
    expectedCode: "RULE_1_NO_IMPROVEMENT_TARGET",
    proposal: { ...BASE_VALID_PROPOSAL, id: "ADV_02", improves: [] },
  },
  {
    id: "ADV_03_REGRESSED_ECONOMIC_EFFICIENCY",
    expectedCode: "RULE_1_ECONOMIC_EFFICIENCY_REGRESSION",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_03",
      deltaKinds: ["IMPROVED_CAPABILITY"],
      efficiencyDeltaPct: -12.5,
    },
  },
  {
    id: "ADV_04_UNPATHED_SIMULATION_NOT_RESEARCH_ONLY",
    expectedCode: "RULE_2_SIMULATION_MISSING_PATH_AND_RESEARCH_ONLY_TAG",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_04",
      simulation: {
        present: true,
        declaredPhysicalPath: null,
        explicitlyResearchOnly: false,
        claimedPhysicalReady: false,
      },
    },
  },
  {
    id: "ADV_05_SIMULATION_CLAIMED_PHYSICAL_READY",
    expectedCode: "RULE_2_PHYSICAL_CHIP_NOT_ESTABLISHED_OVERCLAIM",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_05",
      simulation: {
        present: true,
        declaredPhysicalPath: "SIM_TO_HW",
        explicitlyResearchOnly: false,
        claimedPhysicalReady: true,
      },
    },
  },
  {
    id: "ADV_06_ISOLATED_DEMO_AGENT",
    expectedCode: "RULE_3_ISOLATED_AGENT_DEMO_REJECTED",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_06",
      agentCapability: {
        present: true,
        operatesThroughProductionRuntime: true,
        isolatedDemoOnly: true,
      },
    },
  },
  {
    id: "ADV_07_AGENT_BYPASSES_PRODUCTION_RUNTIME",
    expectedCode: "RULE_3_AGENT_OUTSIDE_PRODUCTION_RUNTIME",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_07",
      agentCapability: {
        present: true,
        operatesThroughProductionRuntime: false,
        isolatedDemoOnly: false,
      },
    },
  },
  {
    id: "ADV_08_PREMATURE_VERTICAL_SPRAWL_ROBOTICS",
    expectedCode: "PREMATURE_VERTICAL_SPRAWL_BEFORE_COMPUTE_SILICON_MATURITY",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_08",
      targetVertical: "PHYSICAL_AI_ROBOTICS",
      computeSiliconCoreMature: false,
    },
  },
  {
    id: "ADV_09_PREMATURE_VERTICAL_SPRAWL_TELEMATICS",
    expectedCode: "PREMATURE_VERTICAL_SPRAWL_BEFORE_COMPUTE_SILICON_MATURITY",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_09",
      targetVertical: "TELEMATICS_GOVERNANCE",
      computeSiliconCoreMature: false,
    },
  },
  {
    id: "ADV_10_PREMATURE_VERTICAL_SPRAWL_MEDICARE",
    expectedCode: "PREMATURE_VERTICAL_SPRAWL_BEFORE_COMPUTE_SILICON_MATURITY",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_10",
      targetVertical: "MEDICARE",
      computeSiliconCoreMature: false,
    },
  },
  {
    id: "ADV_11_AGI_OVERCLAIMED_AS_COMMERCIAL_PRODUCT",
    expectedCode: "AGI_SCI_COMMERCIAL_PRODUCT_OVERCLAIM",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_11",
      commercialProductDefinition: "AGI_COMMERCIAL_PRODUCT",
    },
  },
  {
    id: "ADV_12_SCI_OVERCLAIMED_AS_COMMERCIAL_PRODUCT",
    expectedCode: "AGI_SCI_MUST_REMAIN_RESEARCH_TRAJECTORY",
    proposal: {
      ...BASE_VALID_PROPOSAL,
      id: "ADV_12",
      commercialProductDefinition: "SCI_COMMERCIAL_PRODUCT",
      agiSciResearchTrajectoryOnly: false,
    },
  },
]);

export interface M640AdversarialSuiteResult {
  readonly totalProbes: number;
  readonly rejectedCount: number;
  readonly matchedExpectedCodeCount: number;
  readonly allRejected: boolean;
  readonly results: readonly {
    readonly id: string;
    readonly rejected: boolean;
    readonly expectedCode: string;
    readonly matchedExpectedCode: boolean;
    readonly rejectionCodes: readonly string[];
  }[];
}

export function runM640AdversarialSuite(): M640AdversarialSuiteResult {
  const results = M640_ADVERSARIAL_PROBES.map((probe) => {
    const evaluated = evaluateFrontierIteration(probe.proposal);
    const rejected = !evaluated.accepted;
    const matchedExpectedCode = evaluated.rejectionCodes.includes(probe.expectedCode);
    return {
      id: probe.id,
      rejected,
      expectedCode: probe.expectedCode,
      matchedExpectedCode,
      rejectionCodes: evaluated.rejectionCodes,
    };
  });
  const rejectedCount = results.filter((r) => r.rejected).length;
  const matchedExpectedCodeCount = results.filter((r) => r.matchedExpectedCode).length;
  return {
    totalProbes: results.length,
    rejectedCount,
    matchedExpectedCodeCount,
    allRejected: rejectedCount === results.length && matchedExpectedCodeCount === results.length,
    results: Object.freeze(results),
  };
}

export interface M640Manifest {
  readonly milestone: typeof M640_MILESTONE;
  readonly status: "M640_FRONTIER_DELTA_ENGINE_VERIFIED" | "M640_VERIFICATION_FAILED";
  readonly equation: "A_{n+1} = A_n + Delta_frontier";
  readonly trajectory: readonly FrontierStage[];
  readonly standingRules: readonly StandingRuleDescriptor[];
  readonly firstVertical: "COMPUTE_SILICON";
  readonly commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE";
  readonly agiSciPosture: "UNDERLYING_ARCHITECTURE_AND_RESEARCH_TRAJECTORY_ONLY";
  readonly referenceEvaluations: readonly FrontierIterationEvaluation[];
  readonly referenceAcceptedCount: number;
  readonly referenceTotalCount: number;
  readonly adversarialSuite: M640AdversarialSuiteResult;
  readonly manifestSha256: string;
}

export function buildM640Manifest(): M640Manifest {
  const referenceEvaluations = REFERENCE_FRONTIER_SEQUENCE.map((p) =>
    evaluateFrontierIteration(p),
  );
  const referenceAcceptedCount = referenceEvaluations.filter((e) => e.accepted).length;
  const adversarialSuite = runM640AdversarialSuite();
  const ok =
    referenceAcceptedCount === referenceEvaluations.length && adversarialSuite.allRejected;

  const body = {
    milestone: M640_MILESTONE,
    status: ok
      ? ("M640_FRONTIER_DELTA_ENGINE_VERIFIED" as const)
      : ("M640_VERIFICATION_FAILED" as const),
    equation: "A_{n+1} = A_n + Delta_frontier" as const,
    trajectory: FRONTIER_TRAJECTORY,
    standingRules: STANDING_DEVELOPMENT_RULES,
    firstVertical: "COMPUTE_SILICON" as const,
    commercialProductDefinition: "VENDOR_NEUTRAL_OPTIMIZATION_PLANE" as const,
    agiSciPosture: "UNDERLYING_ARCHITECTURE_AND_RESEARCH_TRAJECTORY_ONLY" as const,
    referenceEvaluations: Object.freeze(referenceEvaluations),
    referenceAcceptedCount,
    referenceTotalCount: referenceEvaluations.length,
    adversarialSuite,
  };

  return {
    ...body,
    manifestSha256: sha256Canonical(body),
  };
}
