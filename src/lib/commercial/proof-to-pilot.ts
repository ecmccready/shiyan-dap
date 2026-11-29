/**
 * Shared commercial copy for the Compute / Silicon Proof-to-Pilot front door.
 * Pages import these strings so the offer, the pilot, Computational Improvement Proof,
 * the homepage, and the README stay on the same sentences.
 * Prices are a hypothesis, not established rates. No 4D-SCP implementation import.
 */

export const ENGINE_LEAD =
  "Aethel Node is the underlying proprietary engine. Compute / Silicon is the first commercial product through which its value is proved.";

export const PRICE_HYPOTHESIS_LABEL =
  "PROPOSED TEST PRICES / HYPOTHESIS, NOT ESTABLISHED RATES";

export const ARCHITECTURE = [
  {
    name: "Aethel Node",
    statement:
      "Proprietary optimization engine, execution engine, and evidence-retention system (core IP).",
  },
  {
    name: "4D-SCP",
    statement:
      "Computational and state-compression technology. Unwired from production routes. Synthetic and fixture data only.",
  },
  {
    name: "Shiyan DAP",
    statement: "Product and demonstration environment.",
  },
  {
    name: "Compute / Silicon",
    statement: "First market-facing commercial application.",
  },
  {
    name: "Proof-to-Pilot",
    statement: "Mechanism for acquiring paying customers.",
  },
] as const;

export const CUSTOMER_STAGES = [
  {
    n: "01",
    name: "Discover",
    summary: "Customer submits a workload and desired improvement.",
    href: "/assess",
  },
  {
    n: "02",
    name: "Characterize",
    summary: "Capture baseline, constraints, and correctness requirements.",
    href: "/journey/characterize",
  },
  {
    n: "03",
    name: "Optimize",
    summary: "Test candidate computational strategies.",
    href: "/journey/optimize",
  },
  {
    n: "04",
    name: "Prove",
    summary: "Produce reproducible performance and correctness evidence.",
    href: "/journey/prove",
  },
  {
    n: "05",
    name: "Deploy / License",
    summary: "Convert accepted evidence into a paid pilot or enterprise agreement.",
    href: "/journey/deploy",
  },
] as const;

export const COMMERCIAL_PRICES = [
  { name: "Workload assessment", terms: "free qualification" },
  { name: "Focused optimization proof", terms: "$500-$1,500" },
  { name: "Paid engineering pilot", terms: "$2,500-$5,000" },
  { name: "Enterprise licensing", terms: "negotiated" },
] as const;

export const OFFER_FLOW = [
  "The customer declares a computational workload.",
  "Aethel Node establishes a baseline.",
  "The system measures improvement.",
  "The customer receives an evidence package.",
] as const;

export const THIRTY_DAY_PATH = [
  {
    name: "Assessment",
    detail: "Qualify the computational workload. Nothing is billed.",
    href: "/assess",
  },
  {
    name: "Baseline",
    detail: "Capture the current implementation, constraints, and correctness requirements.",
    href: "/journey/characterize",
  },
  {
    name: "Measured proof",
    detail: "Retain a result only when the improvement is measured and correctness holds.",
    href: "/workbench/compute-proof",
  },
  {
    name: "Paid pilot or licensing offer",
    detail: "Convert accepted evidence into a paid pilot or an enterprise agreement.",
    href: "/workbench/offer",
  },
] as const;

/** Published wiring position. Both commercial pages render this string. Do not wire 4D-SCP from here. */
export const WIRING_STATUS =
  "4D-SCP is the computational and state-compression technology. It remains unwired from production routes. All 4D-SCP results are synthetic and fixture data only. The production core is the Level 4 plant plus the M1–M5 4D state-compression engine. 4D-SCP will stay unwired until at least one of the following is true: (1) a physical ECP5 Versa board run has produced a signed, bit-exact receipt that matches the software golden model, (2) a paying pilot customer explicitly requests the 4D-SCP path under the current evidence boundary, or (3) it is offered as an optional, default-off codec behind a clear feature flag. Power remains “needs real board.” No PHI. No clinical claims. Level 4 plant untouched.";

const wiringMatch = WIRING_STATUS.match(/^(.*true:) \(1\) (.*), \(2\) (.*), or \(3\) (.*)\. (Power remains.*)$/);
if (!wiringMatch) throw new Error("WIRING_STATUS no longer matches the three-condition shape");

export const WIRING_STATUS_LEAD = wiringMatch[1]!;
export const WIRING_STATUS_CONDITIONS = [wiringMatch[2]!, wiringMatch[3]!, wiringMatch[4]!] as const;
export const WIRING_STATUS_CLOSE = wiringMatch[5]!;

export const VERSA_SUMMARY_PATH = "fixtures/scp/versa-bitstream/summary.json";

export type VersaSummaryLike = {
  fmax_mhz_median: number;
  power: string;
  device: string;
  seeds: readonly {
    exit_code: number;
    trellis_comb?: { used?: number; available?: number };
  }[];
};

/** Display figures for the v0.1.31 reference card. Rounded from the Versa summary fixture. */
export function versaReferenceCard(summary: VersaSummaryLike) {
  const used = summary.seeds[0]?.trellis_comb?.used ?? 0;
  const avail = summary.seeds[0]?.trellis_comb?.available ?? 0;
  const ratio = avail > 0 ? (used / avail) * 100 : 0;
  return {
    source: VERSA_SUMMARY_PATH,
    device: summary.device,
    shownFmax: summary.fmax_mhz_median.toFixed(2),
    exactFmax: summary.fmax_mhz_median,
    shownPct: avail > 0 ? ratio.toFixed(1) : "",
    used,
    avail,
    usedLabel: used.toLocaleString("en-US"),
    availLabel: avail.toLocaleString("en-US"),
    routes: summary.seeds.filter((seed) => seed.exit_code === 0).length,
    seeds: summary.seeds.length,
    power: summary.power,
  };
}
