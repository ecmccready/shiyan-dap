/**
 * ExperienceGraph. Read-only nodes for retained and rejected results, and for
 * principles. A principle is supported only when at least two retained results
 * in different domains satisfy Promote and are attached to that same claim.
 * The optional v2 fixture is loaded only when the file exists.
 * This module does not write into Level 4.
 * The interface literal stays status "proposed" so existing assignments stay valid.
 */
import type { ExperienceGraph } from "../universal-interfaces";
import type { CounterfactualRow } from "./counterfactual-engine";
import type { Evidence } from "./evidence";
import { FORBIDDEN_NEW_SEEDS } from "./constants";

export const experienceGraph: ExperienceGraph = {
  kind: "ExperienceGraph",
  status: "proposed",
};

export type ConditionReading = {
  readonly id: "C" | "P" | "R" | "G";
  readonly evaluated: boolean;
  readonly pass: boolean | null;
  readonly reason: string;
};

export type ResultNode = {
  readonly id: string;
  readonly kind: "result";
  readonly title: string;
  readonly domain: "silicon" | "robotics" | "silicon-to-robotics";
  readonly disposition: "RETAINED" | "REJECTED" | "INSUFFICIENT_EVIDENCE";
  readonly fixture_path: string;
  readonly fixture_sha256: string;
  readonly dependencies: readonly string[];
  readonly reusable_when: string;
  readonly conditions: readonly ConditionReading[];
  readonly promote_satisfied: boolean;
};

export type PrincipleNode = {
  readonly id: string;
  readonly kind: "principle";
  readonly claim: string;
  readonly applicability: string;
  readonly backing_result_ids: readonly string[];
  readonly status: "supported" | "candidate" | "unsupported";
  readonly dependencies: readonly string[];
};

export type GateNode = {
  readonly id: string;
  readonly kind: "gate";
  readonly title: string;
  readonly status_line: "LOCKED";
  readonly met_count: number;
  readonly condition_count: number;
  readonly fixture_path: string;
  readonly fixture_sha256: string;
  readonly note: string;
};

export type V2Node = {
  readonly id: string;
  readonly kind: "optional-fixture";
  readonly present: boolean;
  readonly fixture_path: string;
  readonly fixture_sha256: string | null;
  readonly verdict: string | null;
  readonly note: string;
};

export type ExperienceGraphResult = {
  readonly results: readonly ResultNode[];
  readonly principles: readonly PrincipleNode[];
  readonly gate: GateNode;
  readonly v2: V2Node;
};

function reading(id: ConditionReading["id"], pass: boolean, reason: string): ConditionReading {
  return { id, evaluated: true, pass, reason };
}

function satisfied(conditions: readonly ConditionReading[]): boolean {
  return conditions.every((item) => item.evaluated && item.pass === true);
}

function rowValue(rows: readonly CounterfactualRow[], id: string): number {
  const row = rows.find((item) => item.id === id);
  if (!row || row.measured.value === null) throw new Error(`missing measured row ${id}`);
  return row.measured.value;
}

function siliconV03(evidence: Evidence, rows: readonly CounterfactualRow[]): ResultNode {
  const selectedExact = evidence.v03.cells.every((cell) => cell.strategies[cell.predicted_strategy].bit_exact === true);
  const seedsOk = evidence.v03.held_out_seeds.length >= 2 && evidence.v03.held_out_seeds.every((seed) => !FORBIDDEN_NEW_SEEDS.includes(seed as 9 | 13));
  const seedPositive = evidence.v03.held_out_seeds.every((seed) => rowValue(rows, `silicon-v03-seed-${seed}-vs-always-hybrid`) > 0);
  const conditions = [
    reading("C", evidence.v03.correctness_pass && selectedExact, selectedExact
      ? "Every held-out cell's selected strategy is bit-exact in the v0.3 fixture, and correctness.pass is true."
      : "A selected held-out cell is not bit-exact, or correctness.pass is false."),
    reading("P", evidence.v03.suite_beats_best_fixed && evidence.v03.suite_improvement_us > 0, `Suite improvement_us is ${evidence.v03.suite_improvement_us}. beats_best_fixed is ${evidence.v03.suite_beats_best_fixed}. The baseline is ${evidence.v03.suite_best_fixed_strategy}.`),
    reading("R", seedsOk && seedPositive, seedsOk && seedPositive
      ? `Seeds ${evidence.v03.held_out_seeds.join(" and ")} both have a positive recomputed ΔV against always-hybrid.`
      : "The seed-level sign does not repeat, or a forbidden seed was in the held-out list."),
    reading("G", evidence.v03.processor_rewritten === false, "processor_rewritten is false. This reading does not write into Level 4. Power still needs a real board, and that limit stays a separate unmet physical check."),
  ];
  return {
    id: "silicon-v03",
    kind: "result",
    title: "Adaptive compute v0.3 selector",
    domain: "silicon",
    disposition: evidence.v03.verdict,
    fixture_path: evidence.v03.path,
    fixture_sha256: evidence.v03.sha256,
    dependencies: ["silicon-v02"],
    reusable_when: "Only for the committed v0.3 activity grid and its held-out seeds. Not a physical board result. Not a robotics result.",
    conditions,
    promote_satisfied: satisfied(conditions),
  };
}

function siliconV02(evidence: Evidence): ResultNode {
  const conditions = [
    reading("C", evidence.v02.correctness_pass, "The v0.2 fixture correctness.pass flag."),
    reading("P", evidence.v02.suite_improvement_us > 0 && evidence.v02.suite_beats_best_fixed, `Published improvement_us_6 is ${evidence.v02.suite_improvement_us_6}. A tie is not an improvement.`),
    reading("R", false, "This engine does not use historical seeds 9 and 13 as a new reproducibility claim. The fixture verdict is already REJECTED."),
    reading("G", evidence.v02.processor_rewritten === false, "processor_rewritten is false. No Level 4 write."),
  ];
  if (evidence.v02.verdict !== "REJECTED") throw new Error(`v02 fixture verdict is ${evidence.v02.verdict}`);
  return {
    id: "silicon-v02",
    kind: "result",
    title: "Adaptive compute v0.2 selector",
    domain: "silicon",
    disposition: evidence.v02.verdict,
    fixture_path: evidence.v02.path,
    fixture_sha256: evidence.v02.sha256,
    dependencies: [],
    reusable_when: "Only as a negative result: predicting hybrid for every class tied the best fixed baseline.",
    conditions,
    promote_satisfied: satisfied(conditions),
  };
}

function packNode(evidence: Evidence, packId: string, dependencies: readonly string[]): ResultNode {
  const pack = evidence.packs.find((item) => item.id === packId);
  if (!pack) throw new Error(`missing pack ${packId}`);
  const correct = pack.seeds.every((seed) => seed.look_back.correct === true);
  const positive = pack.seeds.every((seed) => seed.delta_phi > 0);
  const repeated = pack.seeds.length >= 2 && pack.seeds.every((seed) => Math.sign(seed.delta_phi) === Math.sign(pack.seeds[0]!.delta_phi));
  const conditions = [
    reading("C", correct, correct ? "Look-back correct is true on every seed in this pack." : "Look-back correct is not true on every seed in this pack."),
    reading("P", positive, positive ? "paired.delta_phi is positive on every seed." : `paired.delta_phi values: ${pack.seeds.map((seed) => `${seed.seed}:${seed.delta_phi}`).join(", ")}.`),
    reading("R", repeated && positive, pack.seeds.length < 2 ? "One seed cannot show that the relation repeats." : "The sign of ΔΦ is compared across the pack's seeds, and performance still has to be an improvement."),
    reading("G", pack.synthetic === true && pack.live === false && pack.gate_locked === true && pack.gate_met === 0, "Synthetic fixture, not a live Isaac Lab run, acquisition gate locked at 0. No Level 4 write."),
  ];
  return {
    id: pack.id,
    kind: "result",
    title: `Robotics PR ${pack.pr}`,
    domain: "robotics",
    disposition: pack.verdict,
    fixture_path: pack.path,
    fixture_sha256: pack.sha256,
    dependencies,
    reusable_when: "Only as the committed rejection for this pack. Not a source observation. The acquisition gate stays LOCKED, 0 of 5.",
    conditions,
    promote_satisfied: satisfied(conditions),
  };
}

function transferNode(evidence: Evidence): ResultNode {
  const conditions = (["C", "P", "R", "G"] as const).map((id) => reading(id, evidence.transferV1.conditions[id].pass, evidence.transferV1.conditions[id].reason));
  return {
    id: "transfer-v1",
    kind: "result",
    title: "Silicon-to-robotics transfer v1",
    domain: "silicon-to-robotics",
    disposition: evidence.transferV1.verdict,
    fixture_path: evidence.transferV1.path,
    fixture_sha256: evidence.transferV1.sha256,
    dependencies: ["silicon-v03", "robotics-pr48-depth8", "robotics-pr49-depth4", "robotics-pr51-controller"],
    reusable_when: evidence.transferV1.page_statement,
    conditions,
    promote_satisfied: satisfied(conditions),
  };
}

function featureNode(evidence: Evidence): ResultNode | null {
  const fixture = evidence.featureSelected;
  if (!fixture.present || !fixture.sha256 || !fixture.verdict || !fixture.conditions || !fixture.page_statement || !fixture.settles || !fixture.does_not_settle) return null;
  const conditions = (["C", "P", "R", "G"] as const).map((id) => reading(id, fixture.conditions![id].pass, fixture.conditions![id].reason));
  return {
    id: "transfer-feature-selected",
    kind: "result",
    title: "Feature-selected silicon-to-robotics log",
    domain: "silicon-to-robotics",
    disposition: fixture.verdict,
    fixture_path: fixture.path,
    fixture_sha256: fixture.sha256,
    dependencies: ["transfer-v1", "transfer-v2", "silicon-v03"],
    reusable_when: `${fixture.settles} ${fixture.does_not_settle} ${fixture.page_statement}`,
    conditions,
    promote_satisfied: satisfied(conditions),
  };
}

function discoveryNode(evidence: Evidence): ResultNode | null {
  const fixture = evidence.discovery;
  if (!fixture.present || !fixture.sha256 || !fixture.verdict || !fixture.conditions || !fixture.page_statement || !fixture.settles || !fixture.does_not_settle || !fixture.remaining_uncertainty) return null;
  const conditions = (["C", "P", "R", "G"] as const).map((id) => reading(id, fixture.conditions![id].pass, fixture.conditions![id].reason));
  const promote = satisfied(conditions);
  if ((fixture.verdict === "RETAINED") !== promote) throw new Error("adaptive discovery Promote does not match its verdict");
  if (fixture.verdict === "INSUFFICIENT_EVIDENCE" && fixture.degenerate !== true) {
    throw new Error("insufficient evidence requires an explicit degeneracy report");
  }
  return {
    id: "adaptive-model-discovery",
    kind: "result",
    title: "Adaptive model discovery",
    domain: "robotics",
    disposition: fixture.verdict,
    fixture_path: fixture.path,
    fixture_sha256: fixture.sha256,
    dependencies: ["transfer-v1", "transfer-v2", "transfer-feature-selected"],
    reusable_when: `${fixture.settles} ${fixture.does_not_settle} ${fixture.remaining_uncertainty} ${fixture.page_statement}`,
    conditions,
    promote_satisfied: promote,
  };
}

function transferV2Node(evidence: Evidence): ResultNode | null {
  const fixture = evidence.v2;
  if (!fixture.present || !fixture.sha256 || !fixture.verdict || !fixture.conditions || !fixture.page_statement || !fixture.v1_evidence_relation_reason) return null;
  const conditions = (["C", "P", "R", "G"] as const).map((id) => reading(id, fixture.conditions![id].pass, fixture.conditions![id].reason));
  return {
    id: "transfer-v2",
    kind: "result",
    title: "Silicon-to-robotics transfer v2",
    domain: "silicon-to-robotics",
    disposition: fixture.verdict,
    fixture_path: fixture.path,
    fixture_sha256: fixture.sha256,
    dependencies: ["transfer-v1", "silicon-v03"],
    reusable_when: `${fixture.v1_evidence_relation ?? "unspecified"} v1. ${fixture.page_statement} ${fixture.v1_evidence_relation_reason}`,
    conditions,
    promote_satisfied: satisfied(conditions),
  };
}

function principleStatus(backing: readonly ResultNode[], weakened: boolean): PrincipleNode["status"] {
  if (weakened) return "unsupported";
  const retained = backing.filter((item) => item.disposition === "RETAINED" && item.promote_satisfied);
  const domains = new Set(retained.map((item) => item.domain));
  if (retained.length >= 2 && domains.size >= 2) return "supported";
  if (retained.length >= 1) return "candidate";
  return "unsupported";
}

export function buildExperienceGraph(evidence: Evidence, rows: readonly CounterfactualRow[]): ExperienceGraphResult {
  if (evidence.v03.v02_verdict !== evidence.v02.verdict) throw new Error("v03 history does not match the v02 fixture verdict");
  const v2Node = transferV2Node(evidence);
  const selectedNode = featureNode(evidence);
  const discovery = discoveryNode(evidence);
  const results = [
    siliconV02(evidence),
    siliconV03(evidence, rows),
    packNode(evidence, "robotics-pr48-depth8", []),
    packNode(evidence, "robotics-pr49-depth4", ["robotics-pr48-depth8"]),
    packNode(evidence, "robotics-pr51-controller", ["robotics-pr48-depth8", "robotics-pr49-depth4"]),
    transferNode(evidence),
    ...(v2Node ? [v2Node] : []),
    ...(selectedNode ? [selectedNode] : []),
    ...(discovery ? [discovery] : []),
  ];
  for (const result of results) {
    if (result.disposition === "RETAINED" && !result.promote_satisfied) throw new Error(`${result.id} is RETAINED without Promote`);
    if (result.disposition === "REJECTED" && result.promote_satisfied) throw new Error(`${result.id} is REJECTED while Promote passes`);
  }
  const byId = new Map(results.map((item) => [item.id, item]));
  const weakened = evidence.v2.present && evidence.v2.v1_evidence_relation === "WEAKENS";
  const principle = (id: string, claim: string, applicability: string, backingIds: readonly string[], block: boolean): PrincipleNode => {
    const backing = backingIds.map((backingId) => {
      const node = byId.get(backingId);
      if (!node) throw new Error(`principle ${id} cites missing result ${backingId}`);
      return node;
    });
    return {
      id,
      kind: "principle",
      claim,
      applicability,
      backing_result_ids: backingIds,
      status: principleStatus(backing, block),
      dependencies: backingIds,
    };
  };
  const transferBacking = [
    "transfer-v1",
    ...(v2Node ? ["transfer-v2"] : []),
    ...(selectedNode ? ["transfer-feature-selected"] : []),
  ];
  const v2Seeds = evidence.v2.seeds.map((seed) => seed.seed).join(", ");
  const selectedSeeds = evidence.featureSelected.seeds.map((seed) => seed.seed).join(", ");
  const selectedNote = evidence.featureSelected.present
    ? ` The feature-selected log on seeds ${selectedSeeds} is ${evidence.featureSelected.verdict}. ${evidence.featureSelected.settles ?? ""} ${evidence.featureSelected.does_not_settle ?? ""}`
    : "";
  const principles = [
    principle(
      "principle-v03-suite",
      "On the committed v0.3 held-out grid, the class selector is faster than always-hybrid.",
      "Silicon only. Seeds 53 and 59. Activity classes in that fixture. Icarus simulation, not a physical board. This claim does not extend to robotics.",
      ["silicon-v03"],
      false,
    ),
    principle(
      "principle-silicon-selector-transfer",
      "The retained silicon class rule transfers to robotics recovery.",
      weakened
        ? `v1 retained a narrow window prior on seeds 71 and 89. v2 on seeds ${v2Seeds} is ${evidence.v2.verdict} and its v1_evidence_relation is WEAKENS. The silicon-selector transfer principle stays unsupported.${selectedNote}`
        : `v1 is one retained fixture. A second retained Promote result in another domain is not attached, so this is not supported.${selectedNote}`,
      transferBacking,
      weakened,
    ),
    principle(
      "principle-general-cross-domain",
      "The retained silicon class rule transfers across domains as a general rule.",
      weakened
        ? `v2 WEAKENS the narrow v1 evidence and does not add a second retained domain. General cross-domain transfer stays unsupported.${selectedNote}`
        : `Would require at least two retained Promote results in different domains that are attached to this same claim.${selectedNote}`,
      weakened ? transferBacking : [],
      weakened,
    ),
    principle(
      "principle-lookback-depth",
      "Look-back depth alone beats greedy on the lateral-impulse-then-chirp packs.",
      "The depth-8 and depth-4 packs would have to be retained. They are rejected, so they are not attached as support.",
      [],
      false,
    ),
    ...(discovery
      ? [principle(
        "principle-low-residual-greedy",
        "Greedy can replace look-back in a low-residual region without a Φ or correctness loss.",
        `${discovery.reusable_when} This claim stays unsupported unless Promote passes.`,
        ["adaptive-model-discovery"],
        false,
      )]
      : []),
  ];
  const gatePack = evidence.packs[0]!;
  return {
    results,
    principles,
    gate: {
      id: "acquisition-gate",
      kind: "gate",
      title: "Acquisition gate",
      status_line: "LOCKED",
      met_count: gatePack.gate_met,
      condition_count: gatePack.gate_of,
      fixture_path: gatePack.path,
      fixture_sha256: gatePack.sha256,
      note: "LOCKED, 0 of 5. Simulation evidence is not a non-synthetic source observation. The same locked gate is on the later robotics packs and on the v1 transfer fixture.",
    },
    v2: {
      id: "transfer-v2-fixture",
      kind: "optional-fixture",
      present: evidence.v2.present,
      fixture_path: evidence.v2.path,
      fixture_sha256: evidence.v2.sha256,
      verdict: evidence.v2.verdict,
      note: evidence.v2.present
        ? `v2 fixture verdict ${evidence.v2.verdict}. v1_evidence_relation ${evidence.v2.v1_evidence_relation}. Seeds ${evidence.v2.seeds.map((seed) => seed.seed).join(", ")} are already used.`
        : "The optional v2 fixture is not in this tree. The engine runs without it.",
    },
  };
}
