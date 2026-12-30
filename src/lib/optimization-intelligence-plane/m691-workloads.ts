import type { LlmWorkload, MatrixWorkload, PlaneWorkload } from "./m686-protocol";
import { M691_V2_BUDGETS } from "./m691-v2-protocol";
import { mulberry32 } from "./m686-hash";

const NAMES = ["Atlas", "Meridian", "Kepler", "Nimbus", "Orion", "Vesper", "Helios", "Quarry"] as const;
const PLACES = ["Gate C14", "Hall East", "Dock 7", "Bay 3", "Room 19", "Pier 4"] as const;
const PEOPLE = ["Priya Nair", "Omar Haddad", "Lena Ortiz", "Kenji Sato", "Amira Cole"] as const;

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!;
}

export function generateLlmTask(rng: () => number): {
  readonly trafficPattern: string;
  readonly prompt: string;
  readonly maxTokens: number;
  readonly requiredSubstrings: readonly string[];
} {
  const kind = Math.floor(rng() * 3);
  if (kind === 0) {
    const flight = `${pick(rng, NAMES)} ${100 + Math.floor(rng() * 800)}`;
    const gate = pick(rng, PLACES);
    return {
      trafficPattern: "short_qa",
      prompt: `Record: Flight ${flight} departs ${gate} at 09:20.\nQuestion: Where does Flight ${flight} depart from? Answer in one short sentence.`,
      maxTokens: 48,
      requiredSubstrings: [gate.toLowerCase()],
    };
  }
  if (kind === 1) {
    const build = String(1000 + Math.floor(rng() * 8000));
    const person = pick(rng, PEOPLE);
    return {
      trafficPattern: "medium_extract",
      prompt: `Report: Service ${pick(rng, NAMES)} deployed build ${build}. The on-call engineer was ${person}.\nQuestion: What build number was deployed and who was the on-call engineer?`,
      maxTokens: 80,
      requiredSubstrings: [build, person.toLowerCase()],
    };
  }
  const count = 10 + Math.floor(rng() * 80);
  return {
    trafficPattern: "long_context_short_ans",
    prompt: `Memo: Warehouse ${pick(rng, NAMES)} counted ${count} pallets of resin and 9 pallets of labels. Question: How many pallets of resin were counted? Answer with the number only.`,
    maxTokens: 32,
    requiredSubstrings: [String(count)],
  };
}

export function deriveWorkloads(seed: number, prefix: "train" | "heldout"): readonly PlaneWorkload[] {
  const rng = mulberry32(seed);
  const nextInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
  const matrices: MatrixWorkload[] = [
    {
      family: "small_matrix_kernel",
      workloadId: `${prefix}-gemm-${seed}-a`,
      kernelFamily: "batched_gemm",
      m: nextInt(5, 9),
      n: nextInt(5, 9),
      k: nextInt(5, 9),
      batchCount: M691_V2_BUDGETS.matrixBatchSmall,
      inputSeed: seed ^ 0xabc1,
    },
    {
      family: "small_matrix_kernel",
      workloadId: `${prefix}-gemm-${seed}-b`,
      kernelFamily: "batched_gemm",
      m: nextInt(13, 20),
      n: nextInt(13, 20),
      k: nextInt(13, 20),
      batchCount: M691_V2_BUDGETS.matrixBatchMedium,
      inputSeed: seed ^ 0xabc2,
    },
    {
      family: "small_matrix_kernel",
      workloadId: `${prefix}-fused-${seed}-a`,
      kernelFamily: "fused_gemm_bias_relu",
      m: nextInt(5, 9),
      n: nextInt(5, 9),
      k: nextInt(5, 9),
      batchCount: M691_V2_BUDGETS.matrixBatchSmall,
      inputSeed: seed ^ 0xabc3,
    },
    {
      family: "small_matrix_kernel",
      workloadId: `${prefix}-fused-${seed}-b`,
      kernelFamily: "fused_gemm_bias_relu",
      m: nextInt(13, 20),
      n: nextInt(13, 20),
      k: nextInt(13, 20),
      batchCount: M691_V2_BUDGETS.matrixBatchMedium,
      inputSeed: seed ^ 0xabc4,
    },
  ];
  const models: LlmWorkload["modelId"][] = ["smol135-q4", "smol360-q4", "qwen05-q4"];
  const llms: LlmWorkload[] = models.map((modelId) => {
    const task = generateLlmTask(rng);
    return {
      family: "cpu_llm_inference",
      workloadId: `${prefix}-llm-${modelId}-${task.trafficPattern}-${seed}`,
      modelId,
      trafficPattern: task.trafficPattern,
      prompt: task.prompt,
      maxTokens: task.maxTokens,
      requiredSubstrings: task.requiredSubstrings,
    };
  });
  return [...matrices, ...llms];
}

export function deriveHeldOutWorkloads(seed: number): readonly PlaneWorkload[] {
  return deriveWorkloads(seed, "heldout");
}

export function searchSeedsFor(seed: number, workloadIndex: number, repeats = 3): readonly number[] {
  return Array.from({ length: repeats }, (_, i) => (seed + 10007 * (workloadIndex + 1) + 97 * i) >>> 0);
}

export function shuffledOrder<T>(items: readonly T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}
