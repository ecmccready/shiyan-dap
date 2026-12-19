/**
 * aethel.v15-virtual-sufficiency/1 — Deterministic golden test vectors,
 * feedback perturbation probes, and coverage-tagged workloads for 4D-SCP.
 *
 * Pure TypeScript, zero Node-only imports.
 */
import {
  INT32_MAX,
  INT32_MIN,
  type Scp4dDesign,
  type Scp4dFanConfig,
  type Scp4dProgram,
  type Scp4dStreamBeat,
} from "../scp4d-hw-proof/oracle";
import type { Scp4dProgramSpec } from "../software-models/scp4d-processor";
import { deepFreeze, type V15CoverageClassId } from "./contract";

export interface V15GoldenVector {
  readonly vectorId: string;
  readonly design: Scp4dDesign;
  readonly program: Scp4dProgram;
  readonly coverageTags: readonly V15CoverageClassId[];
}

export interface V15FeedbackProbeSpec {
  readonly probeId: string;
  readonly description: string;
  readonly design: Scp4dDesign;
  readonly baseline: Scp4dProgram;
  readonly perturbed: Scp4dProgram;
}

function makePrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildRegimeProgram(opts: {
  readonly id: string;
  readonly category: string;
  readonly description: string;
  readonly cfgD: number;
  readonly frames: number;
  readonly eventsPerFrame: number;
  readonly threshold: number;
  readonly modeRelations: boolean;
  readonly seed: number;
}): Scp4dProgram {
  const rand = makePrng(opts.seed);
  const fanConfigs: Scp4dFanConfig[] = [];
  if (opts.modeRelations) {
    for (let src = 0; src < opts.cfgD; src += 1) {
      const t0 = (src + 1) % opts.cfgD;
      const t1 = (src + 3) % opts.cfgD;
      const t2 = (src + 7) % opts.cfgD;
      const t3 = (src + 13) % opts.cfgD;
      fanConfigs.push({
        src,
        targets: [t0, t1, t2, t3],
        validMask: 0b1111,
      });
    }
  }

  const beats: Scp4dStreamBeat[] = [];
  for (let f = 0; f < opts.frames; f += 1) {
    const isLastFrame = f === opts.frames - 1;
    const count = Math.max(1, opts.eventsPerFrame);
    for (let i = 0; i < count; i += 1) {
      const elem = Math.floor(rand() * opts.cfgD);
      const code = Math.floor((rand() - 0.45) * 2000);
      const isEof = i === count - 1;
      beats.push({
        elem,
        code,
        isEvent: true,
        isEof,
        isLast: isEof && isLastFrame,
      });
    }
  }

  return deepFreeze({
    id: opts.id,
    category: opts.category,
    description: opts.description,
    addrW: 8,
    fan: 4,
    cfgD: opts.cfgD,
    threshold: opts.threshold,
    modeRelations: opts.modeRelations,
    fanConfigs,
    beats,
  });
}

function buildBoundaryThresholdProgram(): Scp4dProgram {
  const beats: Scp4dStreamBeat[] = [
    { elem: 0, code: 100, isEvent: true, isEof: false, isLast: false },
    { elem: 1, code: 101, isEvent: true, isEof: false, isLast: false },
    { elem: 2, code: INT32_MIN, isEvent: true, isEof: false, isLast: false },
    { elem: 3, code: INT32_MAX, isEvent: true, isEof: true, isLast: false },
    { elem: 1, code: 100, isEvent: true, isEof: false, isLast: false },
    { elem: 0, code: 101, isEvent: true, isEof: false, isLast: false },
    { elem: 3, code: 0, isEvent: true, isEof: true, isLast: false },
    { elem: 2, code: 102, isEvent: true, isEof: true, isLast: true },
  ];

  return deepFreeze({
    id: "v15_boundary_threshold_int32",
    category: "boundary",
    description: "Exact threshold equality, threshold+1, INT32_MIN, and INT32_MAX boundary verification",
    addrW: 8,
    fan: 4,
    cfgD: 16,
    threshold: 100,
    modeRelations: false,
    fanConfigs: [],
    beats,
  });
}

function buildEmptyAndFullActiveProgram(): Scp4dProgram {
  const beats: Scp4dStreamBeat[] = [];
  beats.push({ elem: 0, code: 0, isEvent: false, isEof: true, isLast: false });
  for (let i = 0; i < 16; i += 1) {
    beats.push({
      elem: i,
      code: 500 + i,
      isEvent: true,
      isEof: i === 15,
      isLast: false,
    });
  }
  beats.push({ elem: 0, code: 0, isEvent: false, isEof: true, isLast: true });

  return deepFreeze({
    id: "v15_empty_and_full_active",
    category: "transition",
    description: "Empty frame -> full-active frame -> quiet final frame transitions",
    addrW: 8,
    fan: 4,
    cfgD: 16,
    threshold: 0,
    modeRelations: false,
    fanConfigs: [],
    beats,
  });
}

function buildOobErrorProgram(): Scp4dProgram {
  const beats: Scp4dStreamBeat[] = [
    { elem: 2, code: 250, isEvent: true, isEof: true, isLast: false },
    { elem: 16, code: 999, isEvent: true, isEof: true, isLast: true },
  ];

  return deepFreeze({
    id: "v15_oob_error_latch",
    category: "error_latch",
    description: "Out-of-bounds element index latches deterministic err=1, errCode=1",
    addrW: 8,
    fan: 4,
    cfgD: 16,
    threshold: 100,
    modeRelations: false,
    fanConfigs: [],
    beats,
  });
}

export function toSoftwareProgramSpec(design: Scp4dDesign, program: Scp4dProgram): Scp4dProgramSpec {
  const rtlModule = design === "FSD" ? "scp4d_fsd" : "scp4d_ede";
  const rtlSourcePath = design === "FSD" ? "hw/scp4d/rtl/scp4d_fsd.v" : "hw/scp4d/rtl/scp4d_ede.v";
  return deepFreeze({
    id: program.id + "_" + design.toLowerCase(),
    rtlModule,
    rtlSourcePath,
    cfgD: program.cfgD,
    threshold: program.threshold,
    modeRelations: program.modeRelations,
    fanoutRules: program.fanConfigs.map((fc) => {
      const targets: number[] = [];
      for (let i = 0; i < fc.targets.length && i < 4; i += 1) {
        if (((fc.validMask >> i) & 1) === 1) {
          targets.push(fc.targets[i]);
        }
      }
      return { src: fc.src, targets };
    }),
    beats: program.beats.map((b) => ({
      elem: b.elem,
      code: b.code,
      event: b.isEvent,
      eof: b.isEof,
      last: b.isLast,
    })),
  });
}

export function buildV15GoldenSuite(): readonly V15GoldenVector[] {
  const sparse = buildRegimeProgram({
    id: "v15_sparse_temporal",
    category: "sparse",
    description: "Sparse temporal workload (D=64, 4 frames, 4 events/frame)",
    cfgD: 64,
    frames: 4,
    eventsPerFrame: 4,
    threshold: 120,
    modeRelations: false,
    seed: 15001,
  });

  const medium = buildRegimeProgram({
    id: "v15_medium_density",
    category: "medium",
    description: "Medium density workload (D=64, 4 frames, 18 events/frame)",
    cfgD: 64,
    frames: 4,
    eventsPerFrame: 18,
    threshold: 90,
    modeRelations: false,
    seed: 15002,
  });

  const dense = buildRegimeProgram({
    id: "v15_dense_high_churn",
    category: "dense",
    description: "Dense high-churn workload (D=64, 4 frames, 48 events/frame)",
    cfgD: 64,
    frames: 4,
    eventsPerFrame: 48,
    threshold: 50,
    modeRelations: false,
    seed: 15003,
  });

  const relational = buildRegimeProgram({
    id: "v15_relational_fanout",
    category: "relational",
    description: "Relational fan-out workload (D=64, 4 frames, 10 events/frame, modeRelations=true)",
    cfgD: 64,
    frames: 4,
    eventsPerFrame: 10,
    threshold: 80,
    modeRelations: true,
    seed: 15004,
  });

  const boundary = buildBoundaryThresholdProgram();
  const emptyFull = buildEmptyAndFullActiveProgram();
  const oobErr = buildOobErrorProgram();

  const entries: readonly { readonly program: Scp4dProgram; readonly tags: readonly V15CoverageClassId[] }[] = [
    { program: sparse, tags: ["sparse_workload", "mode_temporal"] },
    { program: medium, tags: ["medium_workload", "mode_temporal"] },
    { program: dense, tags: ["dense_workload", "mode_temporal"] },
    { program: relational, tags: ["mode_relations"] },
    { program: boundary, tags: ["threshold_int32_boundary"] },
    { program: emptyFull, tags: ["empty_frame_transition", "full_active_transition"] },
    { program: oobErr, tags: ["oob_error_latch"] },
  ];

  const vectors: V15GoldenVector[] = [];
  for (const entry of entries) {
    for (const design of ["FSD", "EDE"] as const) {
      const engineTag: V15CoverageClassId = design === "FSD" ? "engine_fsd" : "engine_ede";
      vectors.push(
        deepFreeze({
          vectorId: entry.program.id + "_" + design.toLowerCase(),
          design,
          program: entry.program,
          coverageTags: [engineTag, ...entry.tags],
        }),
      );
    }
  }

  return deepFreeze(vectors);
}

export function buildV15FeedbackProbes(): readonly V15FeedbackProbeSpec[] {
  const baseTemporal: Scp4dProgram = deepFreeze({
    id: "v15_fb_base_temporal",
    category: "feedback",
    description: "Baseline temporal program for feedback sensitivity",
    addrW: 8,
    fan: 4,
    cfgD: 16,
    threshold: 100,
    modeRelations: false,
    fanConfigs: [],
    beats: [
      { elem: 1, code: 90, isEvent: true, isEof: false, isLast: false },
      { elem: 2, code: 150, isEvent: true, isEof: true, isLast: false },
      { elem: 3, code: 80, isEvent: true, isEof: true, isLast: true },
    ],
  });

  const perturbedCode: Scp4dProgram = deepFreeze({
    ...baseTemporal,
    id: "v15_fb_perturbed_code",
    beats: [
      { elem: 1, code: 180, isEvent: true, isEof: false, isLast: false },
      { elem: 2, code: 150, isEvent: true, isEof: true, isLast: false },
      { elem: 3, code: 80, isEvent: true, isEof: true, isLast: true },
    ],
  });

  const perturbedThreshold: Scp4dProgram = deepFreeze({
    ...baseTemporal,
    id: "v15_fb_perturbed_threshold",
    threshold: 75,
  });

  const baseRelational: Scp4dProgram = deepFreeze({
    id: "v15_fb_base_relational",
    category: "feedback",
    description: "Baseline relational program for feedback sensitivity",
    addrW: 8,
    fan: 4,
    cfgD: 16,
    threshold: 100,
    modeRelations: false,
    fanConfigs: [{ src: 0, targets: [1, 2, 3, 4], validMask: 0b0011 }],
    beats: [
      { elem: 1, code: 150, isEvent: true, isEof: true, isLast: false },
      { elem: 0, code: 200, isEvent: true, isEof: true, isLast: true },
    ],
  });

  const perturbedRelational: Scp4dProgram = deepFreeze({
    ...baseRelational,
    id: "v15_fb_perturbed_relational",
    threshold: 120,
    modeRelations: true,
    beats: [
      { elem: 1, code: 110, isEvent: true, isEof: true, isLast: false },
      { elem: 0, code: 200, isEvent: true, isEof: true, isLast: true },
    ],
  });

  return deepFreeze([
    {
      probeId: "FB1_FSD_CODE_CROSS_THRESHOLD",
      description: "Perturbing element 1 code from 90 to 180 flips FSD decision output deterministically",
      design: "FSD",
      baseline: baseTemporal,
      perturbed: perturbedCode,
    },
    {
      probeId: "FB2_EDE_CODE_CROSS_THRESHOLD",
      description: "Perturbing element 1 code from 90 to 180 flips EDE decision output deterministically",
      design: "EDE",
      baseline: baseTemporal,
      perturbed: perturbedCode,
    },
    {
      probeId: "FB3_EDE_THRESHOLD_SHIFT",
      description: "Lowering threshold from 100 to 75 activates additional EDE decision transitions",
      design: "EDE",
      baseline: baseTemporal,
      perturbed: perturbedThreshold,
    },
    {
      probeId: "FB4_FSD_RELATIONAL_THRESHOLD",
      description: "Changing threshold & stream code on relational baseline produces exact oracle-verified response delta",
      design: "FSD",
      baseline: baseRelational,
      perturbed: perturbedRelational,
    },
  ]);
}
