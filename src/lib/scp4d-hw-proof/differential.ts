/**
 * Independent Seeded Randomized Differential Stream Generator &
 * EDE Workload-Challenge Suite for 4D-SCP.
 * Uses a deterministic mulberry32 PRNG so every seed is 100% reproducible
 * and any failing seed can be preserved and replayed identically.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  INT32_MAX,
  INT32_MIN,
  deepFreeze,
  type Scp4dFanConfig,
  type Scp4dProgram,
  type Scp4dStreamBeat,
} from "./oracle";

export interface DifferentialStreamSpec {
  readonly seed: number;
  readonly program: Scp4dProgram;
}

export type WorkloadRegimeId =
  | "sparse_temporal"
  | "medium_density"
  | "dense_high_churn"
  | "adversarial_relational_fanout";

export interface WorkloadChallengeSpec {
  readonly regimeId: WorkloadRegimeId;
  readonly label: string;
  readonly seed: number;
  readonly cfgD: number;
  readonly frames: number;
  readonly expectedChurnFraction: number;
  readonly modeRelations: boolean;
  readonly program: Scp4dProgram;
}

export interface WorkloadChallengeMeasurement {
  readonly regimeId: WorkloadRegimeId;
  readonly label: string;
  readonly seed: number;
  readonly cfgD: number;
  readonly frames: number;
  readonly modeRelations: boolean;
  readonly fsdCycles: number;
  readonly edeCycles: number;
  readonly fsdEvals: number;
  readonly edeEvals: number;
  readonly cycleRatioFsdOverEde: number;
  readonly evalRatioFsdOverEde: number;
  readonly winnerByCycles: "EDE" | "FSD" | "TIE";
  readonly winnerByEvals: "EDE" | "FSD" | "TIE";
  readonly decisionsEquivalent: boolean;
  readonly oracleVerified: boolean;
}

export interface DifferentialSummary {
  readonly schema: "aethel.scp4d-differential/1";
  readonly totalSeedsRun: number;
  readonly seedsPassed: number;
  readonly failingSeeds: readonly number[];
  readonly seedList: readonly number[];
  readonly totalBeatsTested: number;
  readonly totalFramesTested: number;
  readonly allPassed: boolean;
  readonly summaryDigest: string;
}

/** Deterministic 32-bit PRNG (Mulberry32). */
export function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, minInclusive: number, maxInclusive: number): number {
  return minInclusive + Math.floor(rng() * (maxInclusive - minInclusive + 1));
}

function pickSignedCode(rng: () => number, threshold: number): number {
  const r = rng();
  if (r < 0.08) return INT32_MIN;
  if (r < 0.16) return INT32_MAX;
  if (r < 0.30) return threshold;
  if (r < 0.44) return (threshold + 1) | 0;
  if (r < 0.58) return (threshold - 1) | 0;
  return ((rng() * 2000) | 0) - 1000;
}

/**
 * Generates an independent randomized differential 4D-SCP program for a given seed.
 * Covers varied cfg_D (2..32), signed thresholds, duplicate updates, empty frames,
 * and optional legal relational fan-out.
 */
export function generateDifferentialStream(seed: number): DifferentialStreamSpec {
  const rng = createMulberry32(seed);
  const cfgD = randInt(rng, 2, 32);
  const thresholdChoices = [INT32_MIN, -500, -1, 0, 1, 500, INT32_MAX];
  const threshold = thresholdChoices[randInt(rng, 0, thresholdChoices.length - 1)];
  const modeRelations = rng() < 0.35;
  const frames = randInt(rng, 2, 6);

  const fanConfigs: Scp4dFanConfig[] = [];
  if (modeRelations) {
    const numCfgs = randInt(rng, 1, Math.min(8, cfgD));
    for (let i = 0; i < numCfgs; i += 1) {
      const src = randInt(rng, 0, cfgD - 1);
      const targets = [
        randInt(rng, 0, cfgD - 1),
        randInt(rng, 0, cfgD - 1),
        randInt(rng, 0, cfgD - 1),
        randInt(rng, 0, cfgD - 1),
      ];
      const validMask = randInt(rng, 0, 15);
      fanConfigs.push({ src, targets, validMask });
    }
  }

  const beats: Scp4dStreamBeat[] = [];
  for (let f = 0; f < frames; f += 1) {
    const isLastFrame = f === frames - 1;
    // Occasionally generate an empty frame (0 events, EOF only)
    const numEvents = rng() < 0.15 ? 0 : randInt(rng, 1, Math.min(18, cfgD * 2));
    if (numEvents === 0) {
      beats.push({
        elem: 0,
        code: 0,
        isEvent: false,
        isEof: true,
        isLast: isLastFrame,
      });
    } else {
      for (let e = 0; e < numEvents; e += 1) {
        const isLastBeatOfFrame = e === numEvents - 1;
        beats.push({
          elem: randInt(rng, 0, cfgD - 1),
          code: pickSignedCode(rng, threshold),
          isEvent: true,
          isEof: isLastBeatOfFrame,
          isLast: isLastFrame && isLastBeatOfFrame,
        });
      }
    }
  }

  const program: Scp4dProgram = {
    id: `diff_seed_${seed}`,
    category: "randomized_differential",
    description: `Seeded randomized stream seed=${seed} cfg_D=${cfgD} frames=${frames} rel=${modeRelations ? 1 : 0}`,
    addrW: 8,
    fan: 4,
    cfgD,
    threshold,
    modeRelations,
    fanConfigs,
    beats,
  };
  return deepFreeze({ seed, program });
}

export const DEFAULT_DIFFERENTIAL_SEEDS: readonly number[] = deepFreeze([
  101, 202, 303, 404, 505, 606, 707, 808, 909, 1010,
  1111, 1212, 1313, 1414, 1515, 1616, 1717, 1818, 1919, 2020,
  2121, 2222, 2323, 2424,
]);

export function buildDifferentialSuite(
  seeds: readonly number[] = DEFAULT_DIFFERENTIAL_SEEDS,
): readonly DifferentialStreamSpec[] {
  return deepFreeze(seeds.map((s) => generateDifferentialStream(s)));
}

/**
 * Builds the 4-regime EDE Workload-Challenge Suite:
 *  1. sparse_temporal: ~6% churn/frame -> EDE strongly outperforms FSD on both evals and cycles
 *  2. medium_density: ~35% churn/frame -> crossover regime (EDE fewer evals, closer cycles)
 *  3. dense_high_churn: 100% churn/frame -> challenges EDE honestly (EDE loses on cycles!)
 *  4. adversarial_relational_fanout: mode_relations=1 with 40% churn & full FAN=4 fan-out
 */
export function buildEdeWorkloadChallengeSuite(): readonly WorkloadChallengeSpec[] {
  const specs: WorkloadChallengeSpec[] = [];

  // 1. Sparse temporal
  {
    const seed = 7001;
    const rng = createMulberry32(seed);
    const cfgD = 64;
    const frames = 8;
    const beats: Scp4dStreamBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      const k = 4; // 4/64 = 6.25% churn
      for (let i = 0; i < k; i += 1) {
        const elem = (f * 7 + i * 13) % cfgD;
        const code = (f + i) % 2 === 0 ? 50 : -50;
        beats.push({
          elem,
          code,
          isEvent: true,
          isEof: i === k - 1,
          isLast: f === frames - 1 && i === k - 1,
        });
      }
      void rng();
    }
    specs.push({
      regimeId: "sparse_temporal",
      label: "Sparse Temporal (~6.25% churn, D=64, 8 frames)",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: 4 / 64,
      modeRelations: false,
      program: {
        id: "challenge_sparse_temporal",
        category: "ede_workload_challenge",
        description: "Sparse temporal updates (4 of 64 cells/frame)",
        addrW: 8,
        fan: 4,
        cfgD,
        threshold: 0,
        modeRelations: false,
        fanConfigs: [],
        beats,
      },
    });
  }

  // 2. Medium density (~35% churn)
  {
    const seed = 7002;
    const rng = createMulberry32(seed);
    const cfgD = 64;
    const frames = 8;
    const k = 22; // 22/64 = 34.4%
    const beats: Scp4dStreamBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      for (let i = 0; i < k; i += 1) {
        const elem = (f * 11 + i * 3) % cfgD;
        const code = rng() < 0.5 ? 25 : -25;
        beats.push({
          elem,
          code,
          isEvent: true,
          isEof: i === k - 1,
          isLast: f === frames - 1 && i === k - 1,
        });
      }
    }
    specs.push({
      regimeId: "medium_density",
      label: "Medium Density (~34.4% churn, D=64, 8 frames)",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: k / cfgD,
      modeRelations: false,
      program: {
        id: "challenge_medium_density",
        category: "ede_workload_challenge",
        description: "Medium density updates (22 of 64 cells/frame)",
        addrW: 8,
        fan: 4,
        cfgD,
        threshold: 0,
        modeRelations: false,
        fanConfigs: [],
        beats,
      },
    });
  }

  // 3. Dense / high-churn (100% churn every frame — challenges EDE honestly)
  {
    const seed = 7003;
    const cfgD = 64;
    const frames = 6;
    const beats: Scp4dStreamBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      for (let elem = 0; elem < cfgD; elem += 1) {
        const code = (f + elem) % 2 === 0 ? 100 : -100;
        beats.push({
          elem,
          code,
          isEvent: true,
          isEof: elem === cfgD - 1,
          isLast: f === frames - 1 && elem === cfgD - 1,
        });
      }
    }
    specs.push({
      regimeId: "dense_high_churn",
      label: "Dense High-Churn (100% churn, D=64, 6 frames)",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: 1.0,
      modeRelations: false,
      program: {
        id: "challenge_dense_high_churn",
        category: "ede_workload_challenge",
        description: "Dense 100% churn every frame (honestly challenges EDE cycle overhead vs FSD)",
        addrW: 8,
        fan: 4,
        cfgD,
        threshold: 0,
        modeRelations: false,
        fanConfigs: [],
        beats,
      },
    });
  }

  // 4. Adversarial relational fan-out (mode_relations=1, 40% direct churn + FAN=4 fanout)
  {
    const seed = 7004;
    const rng = createMulberry32(seed);
    const cfgD = 64;
    const frames = 6;
    const k = 26; // ~40.6% direct events, each triggering 4 fan-out slots
    const fanConfigs: Scp4dFanConfig[] = [];
    for (let src = 0; src < cfgD; src += 1) {
      fanConfigs.push({
        src,
        targets: [(src + 1) % cfgD, (src + 7) % cfgD, (src + 19) % cfgD, (src + 31) % cfgD],
        validMask: 0b1111,
      });
    }
    const beats: Scp4dStreamBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      for (let i = 0; i < k; i += 1) {
        const elem = (f * 5 + i * 2) % cfgD;
        const code = rng() < 0.5 ? 40 : -40;
        beats.push({
          elem,
          code,
          isEvent: true,
          isEof: i === k - 1,
          isLast: f === frames - 1 && i === k - 1,
        });
      }
    }
    specs.push({
      regimeId: "adversarial_relational_fanout",
      label: "Adversarial Relational Fan-Out (mode_relations=1, 40.6% churn, FAN=4, D=64)",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: k / cfgD,
      modeRelations: true,
      program: {
        id: "challenge_adversarial_fanout",
        category: "ede_workload_challenge",
        description: "Adversarial relational fan-out exercising full FAN=4 propagation per event",
        addrW: 8,
        fan: 4,
        cfgD,
        threshold: 0,
        modeRelations: true,
        fanConfigs,
        beats,
      },
    });
  }

  return deepFreeze(specs);
}

export function summarizeDifferentialResults(
  seedList: readonly number[],
  failingSeeds: readonly number[],
  totalBeatsTested: number,
  totalFramesTested: number,
): DifferentialSummary {
  const failingSorted = Array.from(new Set(failingSeeds)).sort((a, b) => a - b);
  const seedsPassed = seedList.length - failingSorted.length;
  const allPassed = seedList.length > 0 && failingSorted.length === 0;
  const body = {
    schema: "aethel.scp4d-differential/1" as const,
    totalSeedsRun: seedList.length,
    seedsPassed,
    failingSeeds: failingSorted,
    seedList: [...seedList],
    totalBeatsTested,
    totalFramesTested,
    allPassed,
  };
  return deepFreeze({ ...body, summaryDigest: hashOf(body) });
}
