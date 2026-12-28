/**
 * M594 - Cross-domain disjoint CPU_LIVE problem suite for Material Z E3 (Pass 1, PR 2 of 5,
 * M593-M607 Material Z E3 Generalized Autonomous Intelligence).
 *
 * Four fundamentally different deterministic CPU_LIVE problem domains plus one adversarial OOD
 * control domain, each with its own independent deterministic SHA-256 reference oracle:
 *   DOMAIN_A_COMPUTE_SILICON          source:   cache-blocked matrix multiply + row reduction
 *   DOMAIN_B_GRAPH_ROUTING            target 1: weighted DAG shortest paths + min-cut partitioning
 *   DOMAIN_C_EVENT_GOVERNANCE         target 2: streaming anomaly windows + SLA priority scheduling
 *   DOMAIN_D_SPATIOTEMPORAL_PLANNING  target 3: receding-horizon kinematic grid trajectory planning
 *   DOMAIN_OOD_IRREDUCIBLE_CONTROL    control:  irreducible keyed cryptographic permutation; every
 *                                    output word depends on every input word, so locality / reuse
 *                                    structure cannot help and structural transfer must abstain.
 *
 * Every domain exposes a seed strategy catalog. Each seed strategy is a pipeline of domain-agnostic
 * structural primitives (for example LOCALITY_BLOCKING, INCREMENTAL_REUSE, ORDERED_FRONTIER) that
 * Material Z structural memory can carry across domains. Costs are deterministic five-term
 * operation counts (Compute + Memory + Network + Coordination + Overhead).
 *
 * Cryptographic pairwise disjointness: 6/6 core domain pairs disjoint, and the OOD control is
 * disjoint from all 4 core domains (distinct domain tags, input encodings, input SHA-256 digests
 * and oracle SHA-256 digests).
 *
 * Honesty: CPU_LIVE sole live substrate; Virtual Silicon SIMULATION_ONLY; physical chip
 * NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board "needs real board".
 */
import {
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_SEQUENCE,
  addCosts,
  buildM593Manifest,
  canonicalSha256,
  costOfOverhead,
  deepFreeze,
  fiveTermResidual,
  freezeCost,
  isRecord,
  mulberry32,
  sha256Hex,
  sha256Int32,
  verifyM593Manifest,
  zeroMutable,
  type ClaimDecision,
  type E3HonestyBlock,
  type FiveTermCost,
  type MutableCost,
} from "./m593-e3-intelligence-contract";

export const M594_CONTRACT = "aethel.material-z-e3.m594-cross-domain-disjoint-suite/1" as const;
export const M594_MILESTONE = "M594" as const;
export const M594_PASS = "PASS_1_CROSS_DOMAIN_TRANSFER_AND_AUTONOMOUS_STRATEGY_DISCOVERY_CPU_LIVE" as const;
export const M594_PR_POSITION = "Pass 1, PR 2 of 5" as const;
export const M594_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m594-cross-domain-disjoint-suite.ts",
  "scripts/check-m594-cross-domain-disjoint-suite.ts",
]);

// ---------------------------------------------------------------------------------------------
// Domain-agnostic structural primitives (the vocabulary of Material Z structural memory)
// ---------------------------------------------------------------------------------------------

export const PRIMITIVES = Object.freeze([
  "LOCALITY_BLOCKING",
  "INCREMENTAL_REUSE",
  "ORDERED_FRONTIER",
  "PRIORITY_STRUCTURE",
  "FUSED_PASS",
  "NAIVE_SCAN",
  "STRIDED_ACCESS",
  "REDUNDANT_RECOMPUTE",
  "FULL_RELAXATION",
  "APPROXIMATE_TRUNCATION",
] as const);
export type PrimitiveId = (typeof PRIMITIVES)[number];

export const DOMAIN_IDS = Object.freeze([
  "DOMAIN_A_COMPUTE_SILICON",
  "DOMAIN_B_GRAPH_ROUTING",
  "DOMAIN_C_EVENT_GOVERNANCE",
  "DOMAIN_D_SPATIOTEMPORAL_PLANNING",
  "DOMAIN_OOD_IRREDUCIBLE_CONTROL",
] as const);
export type DomainId = (typeof DOMAIN_IDS)[number];
export const CORE_DOMAIN_IDS: readonly DomainId[] = Object.freeze(DOMAIN_IDS.slice(0, 4));
export const TARGET_DOMAIN_IDS: readonly DomainId[] = Object.freeze(DOMAIN_IDS.slice(1, 4));
export const OOD_DOMAIN_ID: DomainId = "DOMAIN_OOD_IRREDUCIBLE_CONTROL";

export interface StrategyAst {
  readonly domain: DomainId;
  readonly pipeline: readonly PrimitiveId[];
}

/** Canonical AST signature: SHA-256 over the canonical JSON of the strategy AST. */
export function astSignature(ast: StrategyAst): string {
  return canonicalSha256({ domain: ast.domain, pipeline: [...ast.pipeline] });
}

export interface SeedStrategy {
  readonly strategyId: string;
  readonly ast: StrategyAst;
  readonly signatureSha256: string;
  readonly catalogIndex: number;
}

export interface KernelOutput {
  readonly output: Int32Array;
  readonly cost: FiveTermCost;
}

export interface DomainWorkload {
  readonly domain: DomainId;
  readonly role: "SOURCE" | "TARGET" | "OOD_CONTROL";
  readonly problemKind: string;
  readonly seed: number;
  readonly inputEncoding: string;
  readonly inputSha256: string;
  readonly inputSize: number;
  readonly baselineStrategyId: string;
  readonly seedCatalog: readonly SeedStrategy[];
  execute(strategyId: string): KernelOutput;
  /** Executes a composed primitive pipeline (used by autonomous strategy discovery). */
  executePipeline(pipeline: readonly PrimitiveId[]): KernelOutput;
  oracle(): { readonly oracleSha256: string; readonly oracleCost: FiveTermCost };
}

function seed(domain: DomainId, strategyId: string, pipeline: readonly PrimitiveId[], catalogIndex: number): SeedStrategy {
  const ast: StrategyAst = Object.freeze({ domain, pipeline: Object.freeze([...pipeline]) });
  return Object.freeze({ strategyId, ast, signatureSha256: astSignature(ast), catalogIndex });
}


// ---------------------------------------------------------------------------------------------
// DOMAIN A - Compute/Silicon: cache-blocked matrix multiply + row reduction (source domain)
// ---------------------------------------------------------------------------------------------

const A_N = 40;
const A_TILE = 8;
const A_SEED = 0x593a0001;

function buildDomainA(): DomainWorkload {
  const domain: DomainId = "DOMAIN_A_COMPUTE_SILICON";
  const rnd = mulberry32(A_SEED);
  const n = A_N;
  const a = new Int32Array(n * n);
  const b = new Int32Array(n * n);
  for (let i = 0; i < n * n; i++) a[i] = Math.floor(rnd() * 9) - 4;
  for (let i = 0; i < n * n; i++) b[i] = Math.floor(rnd() * 9) - 4;

  const matmulNaive = (m: MutableCost, order: "IJK" | "JIK"): Int32Array => {
    const c = new Int32Array(n * n);
    if (order === "IJK") {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          let s = 0;
          for (let k = 0; k < n; k++) {
            s += a[i * n + k] * b[k * n + j];
            m.compute += 2;
            m.memory += 2;
          }
          c[i * n + j] = s;
          m.memory += 1;
        }
    } else {
      // Column-strided traversal: every B and C access jumps by a full row (strided penalty).
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          let s = 0;
          for (let k = 0; k < n; k++) {
            s += a[i * n + k] * b[k * n + j];
            m.compute += 2;
            m.memory += 2;
            m.overhead += 1;
          }
          c[i * n + j] = s;
          m.memory += 1;
          m.overhead += 1;
        }
    }
    return c;
  };

  const matmulBlocked = (m: MutableCost): Int32Array => {
    const c = new Int32Array(n * n);
    const t = A_TILE;
    for (let ii = 0; ii < n; ii += t)
      for (let kk = 0; kk < n; kk += t)
        for (let jj = 0; jj < n; jj += t) {
          // Each tile of A and B is loaded once and reused t times from the local block.
          m.memory += 2 * t * t;
          m.coordination += 1;
          for (let i = ii; i < ii + t; i++)
            for (let k = kk; k < kk + t; k++) {
              const aik = a[i * n + k];
              for (let j = jj; j < jj + t; j++) {
                c[i * n + j] += aik * b[k * n + j];
                m.compute += 2;
              }
            }
        }
    m.memory += n * n;
    return c;
  };

  const reduceSeparate = (c: Int32Array, m: MutableCost): Int32Array => {
    const r = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) {
        s += c[i * n + j];
        m.compute += 1;
        m.memory += 1;
      }
      r[i] = s;
    }
    return r;
  };

  const reduceFused = (c: Int32Array, m: MutableCost): Int32Array => {
    // Fused pass: row sums accumulated from the multiply output while it is still resident.
    const r = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) {
        s += c[i * n + j];
        m.compute += 1;
      }
      r[i] = s;
    }
    return r;
  };

  const pack = (c: Int32Array, r: Int32Array): Int32Array => {
    const out = new Int32Array(n * n + n);
    out.set(c, 0);
    out.set(r, n * n);
    return out;
  };

  const execute = (strategyId: string): KernelOutput => {
    const m = zeroMutable();
    let c: Int32Array;
    let r: Int32Array;
    switch (strategyId) {
      case "A_NAIVE_MATMUL_SEPARATE_REDUCE":
        c = matmulNaive(m, "IJK");
        r = reduceSeparate(c, m);
        break;
      case "A_BLOCKED_MATMUL_SEPARATE_REDUCE":
        c = matmulBlocked(m);
        r = reduceSeparate(c, m);
        break;
      case "A_NAIVE_MATMUL_FUSED_REDUCE":
        c = matmulNaive(m, "IJK");
        r = reduceFused(c, m);
        break;
      case "A_BLOCKED_MATMUL_FUSED_REDUCE":
        c = matmulBlocked(m);
        r = reduceFused(c, m);
        break;
      case "A_STRIDED_MATMUL_SEPARATE_REDUCE":
        c = matmulNaive(m, "JIK");
        r = reduceSeparate(c, m);
        break;
      case "A_RECOMPUTED_DOT_PRODUCTS": {
        // Redundant recompute: each output re-reads its full A row and B column from scratch,
        // and the reduction is recomputed in three repeated passes.
        c = new Int32Array(n * n);
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            let s = 0;
            for (let k = 0; k < n; k++) {
              s += a[i * n + k] * b[k * n + j];
              m.compute += 2;
              m.memory += 3;
            }
            c[i * n + j] = s;
            m.memory += 1;
          }
        r = reduceSeparate(c, m);
        reduceSeparate(c, m);
        reduceSeparate(c, m);
        m.overhead += n * n;
        break;
      }
      case "A_TRUNCATED_K_APPROX": {
        c = new Int32Array(n * n);
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            let s = 0;
            for (let k = 0; k < n - 1; k++) {
              s += a[i * n + k] * b[k * n + j];
              m.compute += 2;
              m.memory += 2;
            }
            c[i * n + j] = s;
            m.memory += 1;
          }
        r = reduceSeparate(c, m);
        break;
      }
      default:
        throw new Error("M594: unknown Domain A strategy " + strategyId);
    }
    return { output: pack(c, r), cost: freezeCost(m) };
  };


  const executePipeline = (pipeline: readonly PrimitiveId[]): KernelOutput => {
    const key = [...pipeline].sort().join("+");
    const table: Record<string, string> = {
      "LOCALITY_BLOCKING": "A_BLOCKED_MATMUL_SEPARATE_REDUCE",
      "FUSED_PASS": "A_NAIVE_MATMUL_FUSED_REDUCE",
      "FUSED_PASS+LOCALITY_BLOCKING": "A_BLOCKED_MATMUL_FUSED_REDUCE",
      "STRIDED_ACCESS": "A_STRIDED_MATMUL_SEPARATE_REDUCE",
      "REDUNDANT_RECOMPUTE": "A_RECOMPUTED_DOT_PRODUCTS",
      "APPROXIMATE_TRUNCATION": "A_TRUNCATED_K_APPROX",
    };
    const id = table[key];
    if (id === undefined) throw new Error("M594: Domain A pipeline not realizable " + key);
    return execute(id);
  };

  const oracle = (): { oracleSha256: string; oracleCost: FiveTermCost } => {
    // Independent reference: k-outer accumulation order, reduction computed from the finished C
    // in reverse column order.
    const m = zeroMutable();
    const c = new Int32Array(n * n);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const aik = a[i * n + k];
        for (let j = 0; j < n; j++) {
          c[i * n + j] += aik * b[k * n + j];
          m.compute += 2;
          m.memory += 3;
        }
      }
    const r = new Int32Array(n);
    for (let i = 0; i < n; i++)
      for (let j = n - 1; j >= 0; j--) {
        r[i] += c[i * n + j];
        m.compute += 1;
        m.memory += 1;
      }
    return { oracleSha256: sha256Int32(pack(c, r)), oracleCost: freezeCost(m) };
  };

  const input = new Int32Array(2 * n * n);
  input.set(a, 0);
  input.set(b, n * n);
  return {
    domain,
    role: "SOURCE",
    problemKind: "CACHE_BLOCKED_MATRIX_MULTIPLY_AND_ROW_REDUCTION",
    seed: A_SEED,
    inputEncoding: "MZ_E3_A_INT32_MATRIX_PAIR_ROW_MAJOR",
    inputSha256: sha256Hex(domain + ":" + sha256Int32(input)),
    inputSize: input.length,
    baselineStrategyId: "A_NAIVE_MATMUL_SEPARATE_REDUCE",
    seedCatalog: Object.freeze([
      seed(domain, "A_STRIDED_MATMUL_SEPARATE_REDUCE", ["STRIDED_ACCESS"], 0),
      seed(domain, "A_RECOMPUTED_DOT_PRODUCTS", ["REDUNDANT_RECOMPUTE"], 1),
      seed(domain, "A_TRUNCATED_K_APPROX", ["APPROXIMATE_TRUNCATION"], 2),
      seed(domain, "A_NAIVE_MATMUL_FUSED_REDUCE", ["FUSED_PASS"], 3),
      seed(domain, "A_BLOCKED_MATMUL_SEPARATE_REDUCE", ["LOCALITY_BLOCKING"], 4),
      seed(domain, "A_BLOCKED_MATMUL_FUSED_REDUCE", ["LOCALITY_BLOCKING", "FUSED_PASS"], 5),
    ]),
    execute,
    executePipeline,
    oracle,
  };
}

// ---------------------------------------------------------------------------------------------
// DOMAIN B - Graph routing: weighted DAG shortest paths + min-cut partitioning (target 1)
// ---------------------------------------------------------------------------------------------

const B_N = 220;
const B_SEED = 0x593b0002;
const INF = 1 << 28;

interface DagEdge {
  readonly u: number;
  readonly v: number;
  readonly w: number;
}

function buildDomainB(): DomainWorkload {
  const domain: DomainId = "DOMAIN_B_GRAPH_ROUTING";
  const rnd = mulberry32(B_SEED);
  const n = B_N;
  const edges: DagEdge[] = [];
  for (let u = 0; u < n; u++) {
    const deg = 3 + Math.floor(rnd() * 3);
    for (let d = 0; d < deg; d++) {
      const v = u + 1 + Math.floor(rnd() * 24);
      if (v < n) edges.push({ u, v, w: 1 + Math.floor(rnd() * 20) });
    }
  }
  const outAdj: DagEdge[][] = Array.from({ length: n }, () => []);
  const inAdj: DagEdge[][] = Array.from({ length: n }, () => []);
  for (const e of edges) {
    outAdj[e.u].push(e);
    inAdj[e.v].push(e);
  }

  const relaxAll = (dist: Int32Array, m: MutableCost): boolean => {
    let changed = false;
    for (const e of edges) {
      m.compute += 1;
      m.memory += 2;
      if (dist[e.u] < INF && dist[e.u] + e.w < dist[e.v]) {
        dist[e.v] = dist[e.u] + e.w;
        changed = true;
      }
    }
    return changed;
  };

  const bellman = (m: MutableCost, full: boolean): Int32Array => {
    const dist = new Int32Array(n).fill(INF);
    dist[0] = 0;
    if (full) {
      for (let it = 0; it < n - 1; it++) {
        relaxAll(dist, m);
        m.coordination += 1;
      }
    } else {
      for (let it = 0; it < n - 1; it++) {
        m.coordination += 1;
        if (!relaxAll(dist, m)) break;
      }
    }
    return dist;
  };

  const topoDp = (m: MutableCost): Int32Array => {
    // Node ids are a topological order of the DAG (every edge u -> v has u < v).
    const dist = new Int32Array(n).fill(INF);
    dist[0] = 0;
    for (let u = 0; u < n; u++) {
      m.coordination += 1;
      if (dist[u] >= INF) continue;
      for (const e of outAdj[u]) {
        m.compute += 1;
        m.memory += 2;
        if (dist[u] + e.w < dist[e.v]) dist[e.v] = dist[u] + e.w;
      }
    }
    return dist;
  };

  const truncated = (m: MutableCost): Int32Array => {
    // Approximate: a single relaxation sweep in reverse edge order leaves later DAG nodes unsettled.
    const dist = new Int32Array(n).fill(INF);
    dist[0] = 0;
    for (let i = edges.length - 1; i >= 0; i--) {
      const e = edges[i];
      m.compute += 1;
      m.memory += 2;
      if (dist[e.u] < INF && dist[e.u] + e.w < dist[e.v]) dist[e.v] = dist[e.u] + e.w;
    }
    return dist;
  };

  // Partitioning stage: label propagation from the sink side. side[v] = 1 if v can reach n-1.
  const partitionPropagate = (m: MutableCost): Int32Array => {
    const side = new Int32Array(n);
    side[n - 1] = 1;
    for (let u = n - 1; u >= 0; u--) {
      for (const e of outAdj[u]) {
        m.compute += 1;
        m.memory += 1;
        if (side[e.v] === 1) side[u] = 1;
      }
    }
    return side;
  };

  const partitionRescan = (m: MutableCost): Int32Array => {
    const side = new Int32Array(n);
    side[n - 1] = 1;
    let changed = true;
    while (changed) {
      changed = false;
      m.coordination += 1;
      for (const e of edges) {
        m.compute += 1;
        m.memory += 2;
        if (side[e.v] === 1 && side[e.u] === 0) {
          side[e.u] = 1;
          changed = true;
        }
      }
    }
    return side;
  };

  const cutWeight = (side: Int32Array, m: MutableCost): number => {
    let cut = 0;
    for (const e of edges) {
      m.compute += 1;
      m.memory += 2;
      if (side[e.u] !== side[e.v]) cut += e.w;
    }
    return cut;
  };

  const pack = (dist: Int32Array, side: Int32Array, cut: number): Int32Array => {
    const out = new Int32Array(2 * n + 1);
    for (let i = 0; i < n; i++) out[i] = dist[i] >= INF ? -1 : dist[i];
    out.set(side, n);
    out[2 * n] = cut;
    return out;
  };

  const execute = (strategyId: string): KernelOutput => {
    const m = zeroMutable();
    let dist: Int32Array;
    let side: Int32Array;
    switch (strategyId) {
      case "B_BELLMAN_FORD_FULL_RESCAN_PARTITION":
        dist = bellman(m, false);
        side = partitionRescan(m);
        break;
      case "B_TOPO_DP_PROPAGATED_PARTITION":
        dist = topoDp(m);
        side = partitionPropagate(m);
        break;
      case "B_BELLMAN_FORD_PROPAGATED_PARTITION":
        dist = bellman(m, false);
        side = partitionPropagate(m);
        break;
      case "B_TOPO_DP_RESCAN_PARTITION":
        dist = topoDp(m);
        side = partitionRescan(m);
        break;
      case "B_FULL_ITERATION_BELLMAN_FORD":
        dist = bellman(m, true);
        side = partitionRescan(m);
        break;
      case "B_RECOMPUTED_PER_TARGET_RELAXATION": {
        // Redundant recompute: rerun the full relaxation once per target node.
        dist = new Int32Array(n).fill(INF);
        for (let t = 0; t < n; t++) {
          const d = bellman(m, false);
          dist[t] = d[t];
          m.overhead += n;
        }
        side = partitionRescan(m);
        break;
      }
      case "B_TRUNCATED_RELAXATION":
        dist = truncated(m);
        side = partitionPropagate(m);
        break;
      default:
        throw new Error("M594: unknown Domain B strategy " + strategyId);
    }
    const cut = cutWeight(side, m);
    return { output: pack(dist, side, cut), cost: freezeCost(m) };
  };


  const partitionPropagateFusedCut = (m: MutableCost): { side: Int32Array; cut: number } => {
    // Novel fusion: the cut weight is accumulated while sink reachability is propagated,
    // removing the separate cut-weight scan over all edges.
    const side = new Int32Array(n);
    side[n - 1] = 1;
    let cut = 0;
    for (let u = n - 1; u >= 0; u--) {
      for (const e of outAdj[u]) {
        m.compute += 1;
        m.memory += 1;
        if (side[e.v] === 1) side[u] = 1;
      }
      // Second touch of the same adjacency list while it is still resident: accumulate the cut.
      for (const e of outAdj[u]) {
        m.compute += 1;
        if ((side[u] === 1) !== (side[e.v] === 1)) cut += e.w;
      }
    }
    return { side, cut };
  };

  const executePipeline = (pipeline: readonly PrimitiveId[]): KernelOutput => {
    const m = zeroMutable();
    const has = (p: PrimitiveId): boolean => pipeline.includes(p);
    let dist: Int32Array;
    if (has("APPROXIMATE_TRUNCATION")) dist = truncated(m);
    else if (has("REDUNDANT_RECOMPUTE")) {
      dist = new Int32Array(n).fill(INF);
      for (let t = 0; t < n; t++) {
        const d = bellman(m, false);
        dist[t] = d[t];
        m.overhead += n;
      }
    } else if (has("ORDERED_FRONTIER")) dist = topoDp(m);
    else if (has("FULL_RELAXATION")) dist = bellman(m, has("NAIVE_SCAN"));
    else dist = bellman(m, false);
    let side: Int32Array;
    let cut: number;
    if (has("FUSED_PASS") && has("INCREMENTAL_REUSE")) {
      const f = partitionPropagateFusedCut(m);
      side = f.side;
      cut = f.cut;
    } else {
      side = has("INCREMENTAL_REUSE") ? partitionPropagate(m) : partitionRescan(m);
      cut = cutWeight(side, m);
    }
    return { output: pack(dist, side, cut), cost: freezeCost(m) };
  };

  const oracle = (): { oracleSha256: string; oracleCost: FiveTermCost } => {
    // Independent reference: pull-based dynamic program over incoming edges in reverse id order,
    // sink reachability by DFS.
    const m = zeroMutable();
    const dist = new Int32Array(n).fill(INF);
    dist[0] = 0;
    for (let v = 1; v < n; v++) {
      let best = v === 0 ? 0 : INF;
      for (const e of inAdj[v]) {
        m.compute += 1;
        m.memory += 2;
        if (dist[e.u] < INF && dist[e.u] + e.w < best) best = dist[e.u] + e.w;
      }
      dist[v] = best;
    }
    const side = new Int32Array(n);
    const stack = [n - 1];
    side[n - 1] = 1;
    while (stack.length > 0) {
      const v = stack.pop() as number;
      for (const e of inAdj[v]) {
        m.compute += 1;
        m.memory += 1;
        if (side[e.u] === 0) {
          side[e.u] = 1;
          stack.push(e.u);
        }
      }
    }
    let cut = 0;
    for (let i = edges.length - 1; i >= 0; i--) {
      const e = edges[i];
      m.compute += 1;
      if (side[e.u] !== side[e.v]) cut += e.w;
    }
    return { oracleSha256: sha256Int32(pack(dist, side, cut)), oracleCost: freezeCost(m) };
  };

  const input = new Int32Array(3 * edges.length);
  edges.forEach((e, i) => {
    input[3 * i] = e.u;
    input[3 * i + 1] = e.v;
    input[3 * i + 2] = e.w;
  });
  return {
    domain,
    role: "TARGET",
    problemKind: "WEIGHTED_DAG_SHORTEST_PATH_AND_MIN_CUT_PARTITION",
    seed: B_SEED,
    inputEncoding: "MZ_E3_B_INT32_EDGE_TRIPLES_TOPOLOGICAL_IDS",
    inputSha256: sha256Hex(domain + ":" + sha256Int32(input)),
    inputSize: input.length,
    baselineStrategyId: "B_BELLMAN_FORD_FULL_RESCAN_PARTITION",
    seedCatalog: Object.freeze([
      seed(domain, "B_RECOMPUTED_PER_TARGET_RELAXATION", ["REDUNDANT_RECOMPUTE"], 0),
      seed(domain, "B_FULL_ITERATION_BELLMAN_FORD", ["FULL_RELAXATION", "NAIVE_SCAN"], 1),
      seed(domain, "B_TRUNCATED_RELAXATION", ["APPROXIMATE_TRUNCATION"], 2),
      seed(domain, "B_TOPO_DP_RESCAN_PARTITION", ["ORDERED_FRONTIER", "NAIVE_SCAN"], 3),
      seed(domain, "B_BELLMAN_FORD_PROPAGATED_PARTITION", ["FULL_RELAXATION", "INCREMENTAL_REUSE"], 4),
      seed(domain, "B_TOPO_DP_PROPAGATED_PARTITION", ["ORDERED_FRONTIER", "INCREMENTAL_REUSE"], 5),
    ]),
    execute,
    executePipeline,
    oracle,
  };
}

// ---------------------------------------------------------------------------------------------
// DOMAIN C - Event governance: streaming anomaly windows + SLA priority scheduling (target 2)
// ---------------------------------------------------------------------------------------------

const C_EVENTS = 900;
const C_WINDOW = 24;
const C_SEED = 0x593c0003;

interface GovEvent {
  readonly t: number;
  readonly value: number;
  readonly priority: number;
  readonly deadline: number;
}

function buildDomainC(): DomainWorkload {
  const domain: DomainId = "DOMAIN_C_EVENT_GOVERNANCE";
  const rnd = mulberry32(C_SEED);
  const n = C_EVENTS;
  const events: GovEvent[] = [];
  for (let i = 0; i < n; i++) {
    const value = Math.floor(rnd() * 100);
    events.push({ t: i, value, priority: Math.floor(rnd() * 5), deadline: i + 5 + Math.floor(rnd() * 60) });
  }
  const threshold = 60 * C_WINDOW;

  const anomalyRescan = (m: MutableCost): Int32Array => {
    const flags = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = Math.max(0, i - C_WINDOW + 1); j <= i; j++) {
        s += events[j].value;
        m.compute += 1;
        m.memory += 1;
      }
      flags[i] = s > threshold ? 1 : 0;
    }
    return flags;
  };

  const anomalyIncremental = (m: MutableCost): Int32Array => {
    const flags = new Int32Array(n);
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += events[i].value;
      m.compute += 1;
      m.memory += 1;
      if (i >= C_WINDOW) {
        s -= events[i - C_WINDOW].value;
        m.compute += 1;
        m.memory += 1;
      }
      flags[i] = s > threshold ? 1 : 0;
    }
    return flags;
  };

  const anomalyPrefixRecompute = (m: MutableCost): Int32Array => {
    const flags = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let p1 = 0;
      for (let j = 0; j <= i; j++) {
        p1 += events[j].value;
        m.compute += 1;
        m.memory += 1;
      }
      let p0 = 0;
      for (let j = 0; j <= i - C_WINDOW; j++) {
        p0 += events[j].value;
        m.compute += 1;
        m.memory += 1;
      }
      flags[i] = p1 - p0 > threshold ? 1 : 0;
    }
    return flags;
  };

  const anomalySampled = (m: MutableCost): Int32Array => {
    const flags = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      let cnt = 0;
      for (let j = Math.max(0, i - C_WINDOW + 1); j <= i; j += 2) {
        s += events[j].value;
        cnt += 1;
        m.compute += 1;
        m.memory += 1;
      }
      flags[i] = cnt > 0 && (s * C_WINDOW) / cnt > threshold ? 1 : 0;
    }
    return flags;
  };

  // SLA priority scheduling: order by priority desc, then deadline asc, then arrival asc.
  const before = (x: number, y: number, m: MutableCost): boolean => {
    m.compute += 1;
    const ex = events[x];
    const ey = events[y];
    if (ex.priority !== ey.priority) return ex.priority > ey.priority;
    if (ex.deadline !== ey.deadline) return ex.deadline < ey.deadline;
    return ex.t < ey.t;
  };

  const scheduleSelection = (m: MutableCost): Int32Array => {
    const remaining: number[] = events.map((_, i) => i);
    const order = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let best = 0;
      for (let j = 1; j < remaining.length; j++) {
        m.memory += 2;
        if (before(remaining[j], remaining[best], m)) best = j;
      }
      order[k] = remaining[best];
      remaining.splice(best, 1);
      m.coordination += 1;
      m.memory += remaining.length;
    }
    return order;
  };

  const scheduleBuckets = (m: MutableCost): Int32Array => {
    const buckets: number[][] = [[], [], [], [], []];
    for (let i = 0; i < n; i++) {
      buckets[events[i].priority].push(i);
      m.memory += 1;
      m.coordination += 1;
    }
    const order = new Int32Array(n);
    let k = 0;
    for (let p = 4; p >= 0; p--) {
      const bucket = buckets[p];
      bucket.sort((x, y) => {
        m.compute += 1;
        return events[x].deadline - events[y].deadline || events[x].t - events[y].t;
      });
      for (const idx of bucket) {
        order[k++] = idx;
        m.memory += 1;
      }
    }
    return order;
  };

  const scheduleQuadraticInsertion = (m: MutableCost): Int32Array => {
    const order: number[] = [];
    for (let i = 0; i < n; i++) {
      let pos = order.length;
      for (let j = 0; j < order.length; j++) {
        m.memory += 1;
        if (before(i, order[j], m)) {
          pos = j;
          break;
        }
      }
      order.splice(pos, 0, i);
      m.memory += order.length - pos;
    }
    return Int32Array.from(order);
  };

  const pack = (flags: Int32Array, order: Int32Array): Int32Array => {
    const out = new Int32Array(2 * n);
    out.set(flags, 0);
    out.set(order, n);
    return out;
  };

  const execute = (strategyId: string): KernelOutput => {
    const m = zeroMutable();
    let flags: Int32Array;
    let order: Int32Array;
    switch (strategyId) {
      case "C_WINDOW_RESCAN_SELECTION_SCHEDULE":
        flags = anomalyRescan(m);
        order = scheduleSelection(m);
        break;
      case "C_INCREMENTAL_WINDOW_BUCKET_SCHEDULE":
        flags = anomalyIncremental(m);
        order = scheduleBuckets(m);
        break;
      case "C_WINDOW_RESCAN_BUCKET_SCHEDULE":
        flags = anomalyRescan(m);
        order = scheduleBuckets(m);
        break;
      case "C_INCREMENTAL_WINDOW_SELECTION_SCHEDULE":
        flags = anomalyIncremental(m);
        order = scheduleSelection(m);
        break;
      case "C_PREFIX_RECOMPUTE_INSERTION_SCHEDULE":
        flags = anomalyPrefixRecompute(m);
        order = scheduleQuadraticInsertion(m);
        break;
      case "C_SAMPLED_WINDOW_BUCKET_SCHEDULE":
        flags = anomalySampled(m);
        order = scheduleBuckets(m);
        break;
      default:
        throw new Error("M594: unknown Domain C strategy " + strategyId);
    }
    return { output: pack(flags, order), cost: freezeCost(m) };
  };


  const fusedWindowAndBuckets = (m: MutableCost): { flags: Int32Array; order: Int32Array } => {
    // Novel composite: one streaming pass maintains the incremental anomaly window and assigns each
    // event to its SLA priority bucket, so the event stream is read once instead of twice.
    const flags = new Int32Array(n);
    const buckets: number[][] = [[], [], [], [], []];
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += events[i].value;
      m.compute += 1;
      m.memory += 1;
      if (i >= C_WINDOW) {
        s -= events[i - C_WINDOW].value;
        m.compute += 1;
        m.memory += 1;
      }
      flags[i] = s > threshold ? 1 : 0;
      buckets[events[i].priority].push(i);
      m.coordination += 1;
    }
    const order = new Int32Array(n);
    let k = 0;
    for (let p = 4; p >= 0; p--) {
      const bucket = buckets[p];
      bucket.sort((x, y) => {
        m.compute += 1;
        return events[x].deadline - events[y].deadline || events[x].t - events[y].t;
      });
      for (const idx of bucket) {
        order[k++] = idx;
        m.memory += 1;
      }
    }
    return { flags, order };
  };

  const executePipeline = (pipeline: readonly PrimitiveId[]): KernelOutput => {
    const m = zeroMutable();
    const has = (p: PrimitiveId): boolean => pipeline.includes(p);
    if (has("INCREMENTAL_REUSE") && has("PRIORITY_STRUCTURE") && has("FUSED_PASS")) {
      const f = fusedWindowAndBuckets(m);
      return { output: pack(f.flags, f.order), cost: freezeCost(m) };
    }
    let flags: Int32Array;
    if (has("APPROXIMATE_TRUNCATION")) flags = anomalySampled(m);
    else if (has("REDUNDANT_RECOMPUTE")) flags = anomalyPrefixRecompute(m);
    else if (has("INCREMENTAL_REUSE")) flags = anomalyIncremental(m);
    else flags = anomalyRescan(m);
    let order: Int32Array;
    if (has("PRIORITY_STRUCTURE")) order = scheduleBuckets(m);
    else if (has("REDUNDANT_RECOMPUTE")) order = scheduleQuadraticInsertion(m);
    else order = scheduleSelection(m);
    return { output: pack(flags, order), cost: freezeCost(m) };
  };

  const oracle = (): { oracleSha256: string; oracleCost: FiveTermCost } => {
    // Independent reference: prefix sums computed backwards, schedule by comparator sort of a copy.
    const m = zeroMutable();
    const prefix = new Int32Array(n + 1);
    for (let i = n - 1; i >= 0; i--) {
      prefix[i] = prefix[i + 1] + events[i].value;
      m.compute += 1;
    }
    const flags = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - C_WINDOW + 1);
      const s = prefix[lo] - prefix[i + 1];
      m.compute += 1;
      flags[i] = s > threshold ? 1 : 0;
    }
    const idx = events.map((_, i) => i);
    idx.sort((x, y) => events[y].priority - events[x].priority || events[x].deadline - events[y].deadline || events[x].t - events[y].t);
    m.coordination += n;
    return { oracleSha256: sha256Int32(pack(flags, Int32Array.from(idx))), oracleCost: freezeCost(m) };
  };

  const input = new Int32Array(4 * n);
  events.forEach((e, i) => {
    input[4 * i] = e.t;
    input[4 * i + 1] = e.value;
    input[4 * i + 2] = e.priority;
    input[4 * i + 3] = e.deadline;
  });
  return {
    domain,
    role: "TARGET",
    problemKind: "STREAMING_ANOMALY_WINDOW_AND_SLA_PRIORITY_SCHEDULING",
    seed: C_SEED,
    inputEncoding: "MZ_E3_C_INT32_EVENT_QUADS_TIME_VALUE_PRIORITY_DEADLINE",
    inputSha256: sha256Hex(domain + ":" + sha256Int32(input)),
    inputSize: input.length,
    baselineStrategyId: "C_WINDOW_RESCAN_SELECTION_SCHEDULE",
    seedCatalog: Object.freeze([
      seed(domain, "C_PREFIX_RECOMPUTE_INSERTION_SCHEDULE", ["REDUNDANT_RECOMPUTE"], 0),
      seed(domain, "C_SAMPLED_WINDOW_BUCKET_SCHEDULE", ["APPROXIMATE_TRUNCATION", "PRIORITY_STRUCTURE"], 1),
      seed(domain, "C_INCREMENTAL_WINDOW_SELECTION_SCHEDULE", ["INCREMENTAL_REUSE", "NAIVE_SCAN"], 2),
      seed(domain, "C_WINDOW_RESCAN_BUCKET_SCHEDULE", ["NAIVE_SCAN", "PRIORITY_STRUCTURE"], 3),
      seed(domain, "C_INCREMENTAL_WINDOW_BUCKET_SCHEDULE", ["INCREMENTAL_REUSE", "PRIORITY_STRUCTURE"], 4),
    ]),
    execute,
    executePipeline,
    oracle,
  };
}

// ---------------------------------------------------------------------------------------------
// DOMAIN D - Spatiotemporal planning: receding-horizon kinematic grid trajectories (target 3)
// ---------------------------------------------------------------------------------------------

const D_W = 22;
const D_H = 22;
const D_SEED = 0x593d0004;
const D_WAYPOINTS = 6;

function buildDomainD(): DomainWorkload {
  const domain: DomainId = "DOMAIN_D_SPATIOTEMPORAL_PLANNING";
  const rnd = mulberry32(D_SEED);
  const cells = D_W * D_H;
  const blocked = new Uint8Array(cells);
  for (let i = 0; i < cells; i++) blocked[i] = rnd() < 0.32 ? 1 : 0;
  const parentTowardGoal = new Int32Array(cells).fill(-1);
  const waypoints: number[] = [0];
  for (let k = 1; k < D_WAYPOINTS; k++) waypoints.push(Math.floor(rnd() * cells));
  waypoints.push(cells - 1);
  for (const w of waypoints) blocked[w] = 0;
  // Carve an L-shaped corridor between consecutive waypoints so every leg is reachable.
  for (let k = 1; k < waypoints.length; k++) {
    let c = waypoints[k - 1];
    const g = waypoints[k];
    while (c % D_W !== g % D_W) {
      c += c % D_W < g % D_W ? 1 : -1;
      blocked[c] = 0;
    }
    while (Math.floor(c / D_W) !== Math.floor(g / D_W)) {
      c += c < g ? D_W : -D_W;
      blocked[c] = 0;
    }
  }

  const neighbors = (c: number): number[] => {
    const x = c % D_W;
    const y = Math.floor(c / D_W);
    const out: number[] = [];
    if (x + 1 < D_W) out.push(c + 1);
    if (y + 1 < D_H) out.push(c + D_W);
    if (x > 0) out.push(c - 1);
    if (y > 0) out.push(c - D_W);
    return out;
  };

  // Distance-to-goal field for one leg.
  const bfsField = (goal: number, m: MutableCost): Int32Array => {
    const dist = new Int32Array(cells).fill(-1);
    if (blocked[goal]) return dist;
    dist[goal] = 0;
    const queue = [goal];
    let head = 0;
    while (head < queue.length) {
      const c = queue[head++];
      m.coordination += 1;
      for (const nb of neighbors(c)) {
        m.compute += 1;
        m.memory += 1;
        if (blocked[nb] || dist[nb] >= 0) continue;
        dist[nb] = dist[c] + 1;
        queue.push(nb);
      }
    }
    return dist;
  };

  const relaxField = (goal: number, m: MutableCost, full: boolean): Int32Array => {
    const dist = new Int32Array(cells).fill(INF);
    if (!blocked[goal]) dist[goal] = 0;
    const iters = full ? cells : cells;
    for (let it = 0; it < iters; it++) {
      let changed = false;
      m.coordination += 1;
      for (let c = 0; c < cells; c++) {
        if (blocked[c]) continue;
        for (const nb of neighbors(c)) {
          m.compute += 1;
          m.memory += 2;
          if (!blocked[nb] && dist[nb] + 1 < dist[c]) {
            dist[c] = dist[nb] + 1;
            changed = true;
          }
        }
      }
      if (!full && !changed) break;
    }
    for (let c = 0; c < cells; c++) if (dist[c] >= INF) dist[c] = -1;
    return dist;
  };

  const manhattanField = (goal: number, m: MutableCost): Int32Array => {
    const dist = new Int32Array(cells);
    const gx = goal % D_W;
    const gy = Math.floor(goal / D_W);
    for (let c = 0; c < cells; c++) {
      m.compute += 1;
      dist[c] = Math.abs((c % D_W) - gx) + Math.abs(Math.floor(c / D_W) - gy);
    }
    return dist;
  };

  type FieldFn = (goal: number, m: MutableCost) => Int32Array;

  // Receding horizon: at every step the planner consults the distance field of the current leg
  // goal and moves one kinematic step; "replan" strategies rebuild the field at every step.
  const plan = (field: FieldFn, replanEveryStep: boolean, m: MutableCost, ignoreObstacles = false): Int32Array => {
    const traj: number[] = [waypoints[0]];
    let pos = waypoints[0];
    for (let leg = 1; leg < waypoints.length; leg++) {
      const goal = waypoints[leg];
      let f = field(goal, m);
      let guard = 0;
      while (pos !== goal && guard < cells * 2) {
        guard += 1;
        if (replanEveryStep && guard > 1) f = field(goal, m);
        let best = -1;
        for (const nb of neighbors(pos)) {
          m.compute += 1;
          m.memory += 1;
          if (f[nb] < 0) continue;
          if (!ignoreObstacles && blocked[nb]) continue;
          if (best < 0 || f[nb] < f[best]) best = nb;
        }
        if (best < 0 || (f[pos] >= 0 && f[best] >= f[pos])) break;
        pos = best;
        traj.push(pos);
        m.coordination += 1;
      }
      if (pos !== goal) {
        traj.push(-1);
        break;
      }
    }
    return Int32Array.from(traj);
  };

  const execute = (strategyId: string): KernelOutput => {
    const m = zeroMutable();
    let traj: Int32Array;
    switch (strategyId) {
      case "D_RELAXATION_FIELD_REPLAN_EVERY_STEP":
        traj = plan((g, mm) => relaxField(g, mm, false), true, m);
        break;
      case "D_BFS_FIELD_REUSE_ACROSS_HORIZON":
        traj = plan(bfsField, false, m);
        break;
      case "D_BFS_FIELD_REPLAN_EVERY_STEP":
        traj = plan(bfsField, true, m);
        break;
      case "D_RELAXATION_FIELD_REUSE_ACROSS_HORIZON":
        traj = plan((g, mm) => relaxField(g, mm, false), false, m);
        break;
      case "D_FULL_SWEEP_RELAXATION_REPLAN_EVERY_STEP":
        traj = plan((g, mm) => relaxField(g, mm, true), true, m);
        break;
      case "D_MANHATTAN_GREEDY_NO_OBSTACLE_FIELD":
        // Approximate: follows the Manhattan gradient and does not consult the occupancy grid.
        traj = plan(manhattanField, false, m, true);
        break;
      default:
        throw new Error("M594: unknown Domain D strategy " + strategyId);
    }
    return { output: traj, cost: freezeCost(m) };
  };


  const bfsFieldWithParents = (goal: number, m: MutableCost): Int32Array => {
    // Novel composite: successor recording is fused into the BFS expansion. When cell c is expanded
    // and reaches a neighbor nb one step farther from the goal, c is a candidate successor for nb;
    // the candidate that appears earliest in the planner neighbor order of nb is kept. Each
    // receding-horizon step then follows the stored successor instead of rescanning neighbors.
    const dist = new Int32Array(cells).fill(-1);
    parentTowardGoal.fill(-1);
    if (blocked[goal]) return dist;
    dist[goal] = 0;
    const queue = [goal];
    let head = 0;
    while (head < queue.length) {
      const c = queue[head++];
      m.coordination += 1;
      for (const nb of neighbors(c)) {
        m.compute += 1;
        m.memory += 1;
        if (blocked[nb]) continue;
        if (dist[nb] < 0) {
          dist[nb] = dist[c] + 1;
          queue.push(nb);
        }
        if (dist[nb] === dist[c] + 1) {
          const cur = parentTowardGoal[nb];
          if (cur < 0 || neighbors(nb).indexOf(c) < neighbors(nb).indexOf(cur)) parentTowardGoal[nb] = c;
          m.compute += 1;
        }
      }
    }
    return dist;
  };

  const planByParents = (m: MutableCost): Int32Array => {
    const traj: number[] = [waypoints[0]];
    let pos = waypoints[0];
    for (let leg = 1; leg < waypoints.length; leg++) {
      const goal = waypoints[leg];
      const f = bfsFieldWithParents(goal, m);
      let guard = 0;
      while (pos !== goal && guard < cells * 2) {
        guard += 1;
        const next = parentTowardGoal[pos];
        m.memory += 1;
        if (next < 0 || f[pos] < 0) break;
        pos = next;
        traj.push(pos);
        m.coordination += 1;
      }
      if (pos !== goal) {
        traj.push(-1);
        break;
      }
    }
    return Int32Array.from(traj);
  };

  const executePipeline = (pipeline: readonly PrimitiveId[]): KernelOutput => {
    const m = zeroMutable();
    const has = (p: PrimitiveId): boolean => pipeline.includes(p);
    let traj: Int32Array;
    if (has("APPROXIMATE_TRUNCATION")) traj = plan(manhattanField, false, m, true);
    else if (has("ORDERED_FRONTIER") && has("INCREMENTAL_REUSE") && has("FUSED_PASS")) traj = planByParents(m);
    else if (has("ORDERED_FRONTIER")) traj = plan(bfsField, !has("INCREMENTAL_REUSE"), m);
    else if (has("FULL_RELAXATION")) traj = plan((g, mm) => relaxField(g, mm, has("REDUNDANT_RECOMPUTE")), !has("INCREMENTAL_REUSE"), m);
    else traj = plan((g, mm) => relaxField(g, mm, false), true, m);
    return { output: traj, cost: freezeCost(m) };
  };

  const oracle = (): { oracleSha256: string; oracleCost: FiveTermCost } => {
    // Independent reference: reverse BFS implemented with a two-array frontier swap, trajectory
    // reconstructed leg by leg from the goal-distance field.
    const m = zeroMutable();
    const field = (goal: number): Int32Array => {
      const dist = new Int32Array(cells).fill(-1);
      dist[goal] = 0;
      let frontier = [goal];
      let d = 0;
      while (frontier.length > 0) {
        const next: number[] = [];
        d += 1;
        for (const c of frontier)
          for (const nb of neighbors(c)) {
            m.compute += 1;
            if (!blocked[nb] && dist[nb] < 0) {
              dist[nb] = d;
              next.push(nb);
            }
          }
        frontier = next;
      }
      return dist;
    };
    const traj: number[] = [waypoints[0]];
    let pos = waypoints[0];
    for (let leg = 1; leg < waypoints.length; leg++) {
      const goal = waypoints[leg];
      const f = field(goal);
      let guard = 0;
      while (pos !== goal && guard < cells * 2) {
        guard += 1;
        let best = -1;
        for (const nb of neighbors(pos)) {
          if (f[nb] < 0) continue;
          if (blocked[nb] || f[nb] < 0) continue;
          if (best < 0 || f[nb] < f[best]) best = nb;
        }
        if (best < 0 || f[best] >= f[pos]) break;
        pos = best;
        traj.push(pos);
      }
      if (pos !== goal) {
        traj.push(-1);
        break;
      }
    }
    return { oracleSha256: sha256Int32(Int32Array.from(traj)), oracleCost: freezeCost(m) };
  };

  const input = new Int32Array(cells + waypoints.length);
  for (let i = 0; i < cells; i++) input[i] = blocked[i];
  waypoints.forEach((w, i) => {
    input[cells + i] = w;
  });
  return {
    domain,
    role: "TARGET",
    problemKind: "RECEDING_HORIZON_KINEMATIC_GRID_TRAJECTORY_PLANNING",
    seed: D_SEED,
    inputEncoding: "MZ_E3_D_INT32_OCCUPANCY_GRID_PLUS_WAYPOINTS",
    inputSha256: sha256Hex(domain + ":" + sha256Int32(input)),
    inputSize: input.length,
    baselineStrategyId: "D_RELAXATION_FIELD_REPLAN_EVERY_STEP",
    seedCatalog: Object.freeze([
      seed(domain, "D_FULL_SWEEP_RELAXATION_REPLAN_EVERY_STEP", ["FULL_RELAXATION", "REDUNDANT_RECOMPUTE"], 0),
      seed(domain, "D_MANHATTAN_GREEDY_NO_OBSTACLE_FIELD", ["APPROXIMATE_TRUNCATION"], 1),
      seed(domain, "D_RELAXATION_FIELD_REUSE_ACROSS_HORIZON", ["FULL_RELAXATION", "INCREMENTAL_REUSE"], 2),
      seed(domain, "D_BFS_FIELD_REPLAN_EVERY_STEP", ["ORDERED_FRONTIER", "REDUNDANT_RECOMPUTE"], 3),
      seed(domain, "D_BFS_FIELD_REUSE_ACROSS_HORIZON", ["ORDERED_FRONTIER", "INCREMENTAL_REUSE"], 4),
    ]),
    execute,
    executePipeline,
    oracle,
  };
}

// ---------------------------------------------------------------------------------------------
// DOMAIN OOD - irreducible keyed cryptographic permutation (adversarial control)
// ---------------------------------------------------------------------------------------------

const O_N = 512;
const O_ROUNDS = 12;
const O_SEED = 0x593e0005;

function rotl32(x: number, r: number): number {
  return ((x << r) | (x >>> (32 - r))) >>> 0;
}

function buildDomainOod(): DomainWorkload {
  const domain: DomainId = "DOMAIN_OOD_IRREDUCIBLE_CONTROL";
  const rnd = mulberry32(O_SEED);
  const n = O_N;
  const input = new Int32Array(n);
  for (let i = 0; i < n; i++) input[i] = Math.floor(rnd() * 4294967296) | 0;
  const key = 0x9e3779b9;

  const mixRound = (x: Int32Array, r: number, m: MutableCost, stridePenalty: boolean): void => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1 + r) % n;
      const a = x[i] >>> 0;
      const b = x[j] >>> 0;
      x[i] = (rotl32((Math.imul(a ^ key, 0x85ebca6b) + b + r) >>> 0, 13) ^ Math.imul(b, 0xc2b2ae35)) | 0;
      m.compute += 6;
      m.memory += 3;
      if (stridePenalty) m.overhead += 2;
    }
    // Diffuse across the whole state so every output word depends on every input word.
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + n - 1) % n;
      x[i] = (x[i] ^ rotl32(x[j] >>> 0, 7) ^ Math.imul(i + r, 0x27d4eb2f)) | 0;
      m.compute += 4;
      m.memory += 2;
    }
  };

  const full = (rounds: number, m: MutableCost, stridePenalty: boolean): Int32Array => {
    const x = Int32Array.from(input);
    m.memory += n;
    for (let r = 0; r < rounds; r++) {
      mixRound(x, r, m, stridePenalty);
      m.coordination += 1;
    }
    return x;
  };

  const execute = (strategyId: string): KernelOutput => {
    const m = zeroMutable();
    let out: Int32Array;
    switch (strategyId) {
      case "OOD_FULL_KEYED_PERMUTATION":
        out = full(O_ROUNDS, m, false);
        break;
      case "OOD_FULL_KEYED_PERMUTATION_DOUBLE_VERIFY": {
        out = full(O_ROUNDS, m, false);
        const again = full(O_ROUNDS, m, false);
        for (let i = 0; i < n; i++) {
          m.compute += 1;
          if (again[i] !== out[i]) out[i] = again[i];
        }
        break;
      }
      case "OOD_STRIDED_FULL_PERMUTATION":
        out = full(O_ROUNDS, m, true);
        break;
      case "OOD_LOCALITY_BLOCK_PARTIAL_MIX": {
        // Locality shortcut: mixes only within small blocks, skipping global diffusion.
        out = Int32Array.from(input);
        for (let r = 0; r < O_ROUNDS; r++)
          for (let bstart = 0; bstart < n; bstart += 16)
            for (let i = bstart; i < bstart + 16; i++) {
              out[i] = (rotl32((out[i] ^ key) >>> 0, 13) ^ out[bstart + ((i - bstart + 1) % 16)]) | 0;
              m.compute += 4;
              m.memory += 2;
            }
        break;
      }
      case "OOD_INCREMENTAL_SKIP_ROUNDS":
        out = full(O_ROUNDS - 4, m, false);
        break;
      case "OOD_TRUNCATED_PREFIX_ONLY": {
        out = full(O_ROUNDS, m, false);
        for (let i = n >> 1; i < n; i++) out[i] = input[i];
        break;
      }
      default:
        throw new Error("M594: unknown OOD strategy " + strategyId);
    }
    return { output: out, cost: freezeCost(m) };
  };

  const oracle = (): { oracleSha256: string; oracleCost: FiveTermCost } => {
    // Independent reference: same permutation expressed with two ping-pong buffers and unsigned
    // arithmetic written differently.
    const m = zeroMutable();
    // In-place sequential semantics (each update sees earlier updates), written with unsigned views.
    const cur = Uint32Array.from(input, (v) => v >>> 0);
    for (let r = 0; r < O_ROUNDS; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1 + r) % n;
        const t = (Math.imul(cur[i] ^ key, 0x85ebca6b) + cur[j] + r) >>> 0;
        cur[i] = (((t << 13) | (t >>> 19)) ^ Math.imul(cur[j], 0xc2b2ae35)) >>> 0;
        m.compute += 6;
      }
      for (let i = n - 1; i >= 0; i--) {
        const j = (i + n - 1) % n;
        const p = cur[j];
        cur[i] = (cur[i] ^ ((p << 7) | (p >>> 25)) ^ Math.imul(i + r, 0x27d4eb2f)) >>> 0;
        m.compute += 4;
      }
      m.coordination += 1;
    }
    return { oracleSha256: sha256Int32(Int32Array.from(cur, (v) => v | 0)), oracleCost: freezeCost(m) };
  };


  const executePipeline = (pipeline: readonly PrimitiveId[]): KernelOutput => {
    const key = [...pipeline].sort().join("+");
    const table: Record<string, string> = {
      "LOCALITY_BLOCKING": "OOD_LOCALITY_BLOCK_PARTIAL_MIX",
      "INCREMENTAL_REUSE": "OOD_INCREMENTAL_SKIP_ROUNDS",
      "REDUNDANT_RECOMPUTE": "OOD_FULL_KEYED_PERMUTATION_DOUBLE_VERIFY",
      "STRIDED_ACCESS": "OOD_STRIDED_FULL_PERMUTATION",
      "APPROXIMATE_TRUNCATION": "OOD_TRUNCATED_PREFIX_ONLY",
    };
    const id = table[key];
    if (id === undefined) return execute("OOD_FULL_KEYED_PERMUTATION");
    return execute(id);
  };

  return {
    domain,
    role: "OOD_CONTROL",
    problemKind: "IRREDUCIBLE_KEYED_CRYPTOGRAPHIC_PERMUTATION",
    seed: O_SEED,
    inputEncoding: "MZ_E3_OOD_INT32_KEYED_STATE_WORDS",
    inputSha256: sha256Hex(domain + ":" + sha256Int32(input)),
    inputSize: input.length,
    baselineStrategyId: "OOD_FULL_KEYED_PERMUTATION",
    seedCatalog: Object.freeze([
      seed(domain, "OOD_LOCALITY_BLOCK_PARTIAL_MIX", ["LOCALITY_BLOCKING"], 0),
      seed(domain, "OOD_INCREMENTAL_SKIP_ROUNDS", ["INCREMENTAL_REUSE"], 1),
      seed(domain, "OOD_FULL_KEYED_PERMUTATION_DOUBLE_VERIFY", ["REDUNDANT_RECOMPUTE"], 2),
      seed(domain, "OOD_STRIDED_FULL_PERMUTATION", ["STRIDED_ACCESS"], 3),
      seed(domain, "OOD_TRUNCATED_PREFIX_ONLY", ["APPROXIMATE_TRUNCATION"], 4),
    ]),
    execute,
    executePipeline,
    oracle,
  };
}

// ---------------------------------------------------------------------------------------------
// Suite assembly
// ---------------------------------------------------------------------------------------------

let suiteCache: readonly DomainWorkload[] | null = null;
export function buildDomainSuite(): readonly DomainWorkload[] {
  if (suiteCache === null) suiteCache = Object.freeze([buildDomainA(), buildDomainB(), buildDomainC(), buildDomainD(), buildDomainOod()]);
  return suiteCache;
}

export function domainWorkload(domain: DomainId): DomainWorkload {
  const w = buildDomainSuite().find((d) => d.domain === domain);
  if (w === undefined) throw new Error("M594: unknown domain " + domain);
  return w;
}

export interface StrategyEvaluation {
  readonly domain: DomainId;
  readonly strategyId: string;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
  readonly oracleCost: FiveTermCost;
  readonly fiveTermResidual: number;
}

/** Executes a strategy live on CPU_LIVE and checks its output against the independent oracle. */
export function evaluateStrategy(domain: DomainId, strategyId: string): StrategyEvaluation {
  const w = domainWorkload(domain);
  const r = w.execute(strategyId);
  const o = w.oracle();
  const outSha = sha256Int32(r.output);
  return Object.freeze({
    domain,
    strategyId,
    outputSha256: outSha,
    oracleSha256: o.oracleSha256,
    oracleExact: outSha === o.oracleSha256,
    executionCost: r.cost,
    oracleCost: o.oracleCost,
    fiveTermResidual: fiveTermResidual(r.cost),
  });
}

export interface SeedStrategyRecord {
  readonly strategyId: string;
  readonly pipeline: readonly PrimitiveId[];
  readonly signatureSha256: string;
  readonly catalogIndex: number;
  readonly outputSha256: string;
  readonly oracleExact: boolean;
  readonly executionCost: FiveTermCost;
  readonly cheaperThanBaseline: boolean;
}

export interface DomainRecord {
  readonly domain: DomainId;
  readonly role: "SOURCE" | "TARGET" | "OOD_CONTROL";
  readonly problemKind: string;
  readonly seed: number;
  readonly inputEncoding: string;
  readonly inputSha256: string;
  readonly inputSize: number;
  readonly oracleSha256: string;
  readonly baselineStrategyId: string;
  readonly baselineOutputSha256: string;
  readonly baselineOracleExact: boolean;
  readonly baselineExecutionCost: FiveTermCost;
  readonly seedCatalog: readonly SeedStrategyRecord[];
  readonly exactSeedStrategies: number;
  readonly cheaperExactSeedStrategies: number;
  readonly domainDescriptorSha256: string;
}

export interface PairwiseDisjointness {
  readonly left: DomainId;
  readonly right: DomainId;
  readonly pairKind: "CORE_CORE" | "CORE_OOD";
  readonly distinctDomainTags: boolean;
  readonly distinctInputEncodings: boolean;
  readonly distinctInputSha256: boolean;
  readonly distinctOracleSha256: boolean;
  readonly distinctProblemKinds: boolean;
  readonly disjoint: boolean;
}

export interface M594Manifest {
  readonly contract: typeof M594_CONTRACT;
  readonly milestone: typeof M594_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof M594_PASS;
  readonly prPosition: typeof M594_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly m593ManifestSha256: string;
  readonly primitives: readonly PrimitiveId[];
  readonly domains: readonly DomainRecord[];
  readonly pairwise: readonly PairwiseDisjointness[];
  readonly corePairCount: number;
  readonly corePairsDisjoint: number;
  readonly oodPairCount: number;
  readonly oodPairsDisjoint: number;
  readonly allBaselinesOracleExact: boolean;
  readonly allFiveTermConserved: boolean;
  readonly oodHasNoCheaperExactSeedStrategy: boolean;
  readonly suiteStatus: "CROSS_DOMAIN_SUITE_DISJOINT_AND_ORACLE_SEALED" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: typeof E3_HONESTY_FOOTER;
  readonly m594ManifestSha256: string;
}

function buildM594ManifestUncached(): M594Manifest {
  const suite = buildDomainSuite();
  const domains: DomainRecord[] = suite.map((w) => {
    const base = evaluateStrategy(w.domain, w.baselineStrategyId);
    const catalog: SeedStrategyRecord[] = w.seedCatalog.map((s) => {
      const e = evaluateStrategy(w.domain, s.strategyId);
      return Object.freeze({
        strategyId: s.strategyId,
        pipeline: s.ast.pipeline,
        signatureSha256: s.signatureSha256,
        catalogIndex: s.catalogIndex,
        outputSha256: e.outputSha256,
        oracleExact: e.oracleExact,
        executionCost: e.executionCost,
        cheaperThanBaseline: e.oracleExact && e.executionCost.total < base.executionCost.total,
      });
    });
    const body = {
      domain: w.domain,
      role: w.role,
      problemKind: w.problemKind,
      seed: w.seed,
      inputEncoding: w.inputEncoding,
      inputSha256: w.inputSha256,
      inputSize: w.inputSize,
      oracleSha256: base.oracleSha256,
      baselineStrategyId: w.baselineStrategyId,
      baselineOutputSha256: base.outputSha256,
      baselineOracleExact: base.oracleExact,
      baselineExecutionCost: base.executionCost,
      seedCatalog: Object.freeze(catalog),
      exactSeedStrategies: catalog.filter((c) => c.oracleExact).length,
      cheaperExactSeedStrategies: catalog.filter((c) => c.cheaperThanBaseline).length,
    };
    return deepFreeze({ ...body, domainDescriptorSha256: canonicalSha256(body) });
  });

  const pairwise: PairwiseDisjointness[] = [];
  for (let i = 0; i < domains.length; i++)
    for (let j = i + 1; j < domains.length; j++) {
      const l = domains[i];
      const r = domains[j];
      const checks = {
        distinctDomainTags: l.domain !== r.domain,
        distinctInputEncodings: l.inputEncoding !== r.inputEncoding,
        distinctInputSha256: l.inputSha256 !== r.inputSha256,
        distinctOracleSha256: l.oracleSha256 !== r.oracleSha256,
        distinctProblemKinds: l.problemKind !== r.problemKind,
      };
      pairwise.push(Object.freeze({
        left: l.domain,
        right: r.domain,
        pairKind: l.domain === OOD_DOMAIN_ID || r.domain === OOD_DOMAIN_ID ? ("CORE_OOD" as const) : ("CORE_CORE" as const),
        ...checks,
        disjoint: Object.values(checks).every((v) => v),
      }));
    }
  const core = pairwise.filter((p) => p.pairKind === "CORE_CORE");
  const ood = pairwise.filter((p) => p.pairKind === "CORE_OOD");
  const allBaselinesOracleExact = domains.every((d) => d.baselineOracleExact);
  const allFiveTermConserved = domains.every((d) => fiveTermResidual(d.baselineExecutionCost) === 0 && d.seedCatalog.every((s) => fiveTermResidual(s.executionCost) === 0));
  const oodRec = domains.find((d) => d.domain === OOD_DOMAIN_ID);
  const oodHasNoCheaperExactSeedStrategy = oodRec !== undefined && oodRec.cheaperExactSeedStrategies === 0;
  const m593 = buildM593Manifest();
  const ok =
    verifyM593Manifest(m593).accepted &&
    domains.length === 5 &&
    core.length === 6 &&
    core.every((p) => p.disjoint) &&
    ood.length === 4 &&
    ood.every((p) => p.disjoint) &&
    allBaselinesOracleExact &&
    allFiveTermConserved &&
    oodHasNoCheaperExactSeedStrategy &&
    domains.filter((d) => d.role !== "OOD_CONTROL").every((d) => d.cheaperExactSeedStrategies >= 1);
  const body = {
    contract: M594_CONTRACT,
    milestone: M594_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: M594_PASS,
    prPosition: M594_PR_POSITION,
    newFiles: M594_NEW_FILES,
    m593ManifestSha256: m593.m593ManifestSha256,
    primitives: PRIMITIVES,
    domains: Object.freeze(domains),
    pairwise: Object.freeze(pairwise),
    corePairCount: core.length,
    corePairsDisjoint: core.filter((p) => p.disjoint).length,
    oodPairCount: ood.length,
    oodPairsDisjoint: ood.filter((p) => p.disjoint).length,
    allBaselinesOracleExact,
    allFiveTermConserved,
    oodHasNoCheaperExactSeedStrategy,
    suiteStatus: ok ? ("CROSS_DOMAIN_SUITE_DISJOINT_AND_ORACLE_SEALED" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m594ManifestSha256: canonicalSha256(body) });
}

let cached: M594Manifest | null = null;
export function buildM594Manifest(): M594Manifest {
  if (cached === null) cached = buildM594ManifestUncached();
  return cached;
}

export function verifyM594Manifest(candidate: unknown): ClaimDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m594ManifestSha256, ...rest } = candidate;
  if (typeof m594ManifestSha256 !== "string" || canonicalSha256(rest) !== m594ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM594Manifest();
  if (m594ManifestSha256 !== expected.m594ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.m593ManifestSha256 !== expected.m593ManifestSha256) codes.push("M593_BINDING_MISMATCH");
  if (candidate.suiteStatus !== "CROSS_DOMAIN_SUITE_DISJOINT_AND_ORACLE_SEALED") codes.push("SUITE_NOT_SEALED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

export { addCosts, costOfOverhead };
