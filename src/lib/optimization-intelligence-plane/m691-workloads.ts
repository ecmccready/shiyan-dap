import type { LlmWorkload, MatrixWorkload, PlaneWorkload } from "./m686-protocol";
import { M691_BUDGETS } from "./m686-protocol";
import { mulberry32 } from "./m686-hash";

const LLM_PROMPTS: ReadonlyArray<{
  readonly trafficPattern: string;
  readonly prompt: string;
  readonly maxTokens: number;
  readonly requiredSubstrings: readonly string[];
}> = [
  {
    trafficPattern: "short_qa",
    prompt: "Record: Flight Meridian 418 departs Gate C14 at 09:20 for Denver.\nQuestion: Which gate does Flight Meridian 418 depart from? Answer in one short sentence.",
    maxTokens: 48,
    requiredSubstrings: ["c14"],
  },
  {
    trafficPattern: "medium_extract",
    prompt: "Report: On Tuesday morning, Service Atlas deployed build 7412 to region us-west-2. The on-call engineer was Priya Nair.\nQuestion: What build number was deployed and who was the on-call engineer?",
    maxTokens: 80,
    requiredSubstrings: ["7412", "priya nair"],
  },
  {
    trafficPattern: "long_context_short_ans",
    prompt: "Memo: Warehouse 12 counted 48 pallets of resin, 16 pallets of film, and 9 pallets of labels. The night supervisor was Omar Haddad. Question: How many pallets of resin were counted? Answer with the number only.",
    maxTokens: 32,
    requiredSubstrings: ["48"],
  },
];

export function deriveHeldOutWorkloads(seed: number): readonly PlaneWorkload[] {
  const rng = mulberry32(seed);
  const nextInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
  const matrices: MatrixWorkload[] = [
    {
      family: "small_matrix_kernel",
      workloadId: `heldout-gemm-${seed}-a`,
      kernelFamily: "batched_gemm",
      m: nextInt(5, 9),
      n: nextInt(5, 9),
      k: nextInt(5, 9),
      batchCount: M691_BUDGETS.matrixBatchSmall,
      inputSeed: seed ^ 0xabc1,
    },
    {
      family: "small_matrix_kernel",
      workloadId: `heldout-gemm-${seed}-b`,
      kernelFamily: "batched_gemm",
      m: nextInt(13, 20),
      n: nextInt(13, 20),
      k: nextInt(13, 20),
      batchCount: M691_BUDGETS.matrixBatchMedium,
      inputSeed: seed ^ 0xabc2,
    },
    {
      family: "small_matrix_kernel",
      workloadId: `heldout-fused-${seed}-a`,
      kernelFamily: "fused_gemm_bias_relu",
      m: nextInt(5, 9),
      n: nextInt(5, 9),
      k: nextInt(5, 9),
      batchCount: M691_BUDGETS.matrixBatchSmall,
      inputSeed: seed ^ 0xabc3,
    },
    {
      family: "small_matrix_kernel",
      workloadId: `heldout-fused-${seed}-b`,
      kernelFamily: "fused_gemm_bias_relu",
      m: nextInt(13, 20),
      n: nextInt(13, 20),
      k: nextInt(13, 20),
      batchCount: M691_BUDGETS.matrixBatchMedium,
      inputSeed: seed ^ 0xabc4,
    },
  ];
  const models: LlmWorkload["modelId"][] = ["smol135-q4", "smol360-q4", "qwen05-q4"];
  const llms: LlmWorkload[] = models.map((modelId, i) => {
    const prompt = LLM_PROMPTS[(Math.floor(rng() * LLM_PROMPTS.length) + i) % LLM_PROMPTS.length]!;
    return {
      family: "cpu_llm_inference",
      workloadId: `heldout-llm-${modelId}-${prompt.trafficPattern}-${seed}`,
      modelId,
      trafficPattern: prompt.trafficPattern,
      prompt: prompt.prompt,
      maxTokens: prompt.maxTokens,
      requiredSubstrings: prompt.requiredSubstrings,
    };
  });
  return [...matrices, ...llms];
}

export function searchSeedsFor(heldOutSeed: number, workloadIndex: number): readonly number[] {
  return [0, 1, 2].map((i) => (heldOutSeed + 10007 * (workloadIndex + 1) + 97 * i) >>> 0);
}
