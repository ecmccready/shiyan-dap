/**
 * TRC-1 Protocol Clarification — a pre-registered, prospective reporting protocol. It adds NO measurement, NO benchmark
 * drive and NO amendment; it changes NO gate definition, threshold, margin, ordering, restart, learning charge or
 * amortization rule; and it changes NO historical result. #121's sealed 88-workload verdict (carried gates 19 of 20 MET,
 * NC2 NOT MET) is accepted exactly as sealed. Every number below is copied from #121's committed, generated report data
 * (src/components/capability/trc1-acvr2i-data.ts, regenerated from fixtures/capability/trc1-acvr2i/result.json by
 * npm run check:trc1-acvr2i) and is re-asserted against it, to six decimals, by npm run check:trc1-protocol-clarification.
 * The SHA-256 of the canonical JSON of PROTOCOL_CORE (stableJson, sorted keys) is PROTOCOL_SHA256; the seal commit is the
 * commit that first adds this file, made before any future run.
 */
export const PROTOCOL_NAME = "TRC-1 Protocol Clarification";
export const SECTION_ID = "trc-1-protocol-clarification";
/** Sealed before any future run; the same instant in Pacific time (UTC-8) and in UTC. */
export const SEALED_AT_PT = "2026-12-11 02:59:40 PST";
export const SEALED_AT_UTC = "2026-12-11T10:59:40Z";

type Num = string;
type Interval = readonly [Num, Num];
type Comparison = { readonly Cprimary: Num; readonly Cbaseline: Num; readonly dC: Num; readonly relativePct: Num; readonly ci: Interval };

/** #121's recorded numbers (6 decimals; percentages to 1 decimal unless stated). Read-only copies, asserted against #121's data. */
export const LOCKED_ECONOMIC = {
  source: "#121 (Amendment I), preregistration a29809c871d5e71cb6aa1d9847d8e0f9373516c55fbb7168b4f466afc59e72b8, sealed 2026-12-11 01:54:46 PST",
  primarySequence: { workloads: 88, unseen: 42 },
  A4VsDevSelectedBaselineB: { Cprimary: "0.018612", Cbaseline: "0.022375", dC: "0.003763", relativePct: "16.8", ci: ["0.002009", "0.005664"] } satisfies Comparison,
  A4VsStrongestBaselineB: { Cprimary: "0.018612", Cbaseline: "0.022375", dC: "0.003763", relativePct: "16.8", ci: ["0.001978", "0.005585"] } satisfies Comparison,
  A3: { breakEvenN: 25, sustained: true, bootstrapCi: [11, 42] as const },
  A5AfterLearning: { Cprimary: "0.017349", Cbaseline: "0.022375", dC: "0.005026", relativePct: "22.5", ci: ["0.003220", "0.006880"] } satisfies Comparison,
  A6UnseenFamilies: { Cprimary: "0.014305", Cbaseline: "0.018119", dC: "0.003814", relativePct: "21.1", ci: ["0.001775", "0.006072"] } satisfies Comparison,
  A9: { regretPct: "0.42", tau: "0.9", limitPct: "10" },
  EW2: { packets: 24, Cplain: "0.024880", Creuse: "0.017889", dC: "0.006991", relativePct: "28.1", ci: ["0.004129", "0.010108"] as Interval },
  EW4Reported: { packets: 48, Cplain: "0.076143", Creuse: "0.057609", dC: "0.018534", relativePct: "24.3", ci: ["0.011534", "0.025995"] as Interval },
  DP1Reported: { sequence: 176, relativePct: "20.3", ciVsDevSelected: ["0.003310", "0.006015"] as Interval, ciVsStrongest: ["0.003277", "0.006007"] as Interval },
  EP1Reported: { unseen: 84, relativePct: "23.0", ci: ["0.002651", "0.005683"] as Interval },
  EP2Reported: { regretPct: "0.55" },
  learningChargedInFull: { createPricedS: "0.111164", createEntries: 47, loadPricedS: "0.025672", loadEntries: 6, coordinationPricedS: "0.037069", coordinationEntries: 88 },
  marginRelativeMin: "5%",
  depthRegretMax: "10%",
  bootstrapResamples: 10000,
} as const;

/** #121's primary-sequence NC2 result, accepted as sealed (NOT MET). */
export const ACCEPTED_NC2_88 = {
  gate: "NC2",
  status: "NOT MET",
  workloads: 88,
  medianAbsLogErrorRefined: "0.1345",
  medianAbsLogErrorFrozen: "0.1419",
  medianConditionMet: true,
  pairedMeanGain: "0.008677",
  ci: ["-0.000715", "0.017992"] as Interval,
  ciEntirelyAboveZero: false,
  carriedGatesMet: "19 of 20",
  closureRow19: "NOT CLOSED",
} as const;

/** #121's 440-workload replication (pre-registered at the time of #121 as supporting evidence only), RNC2 MET. */
export const REPLICATION_440 = {
  workloads: 440,
  unseen: 210,
  verdict: "MET",
  RNC2: { status: "MET", medianAbsLogErrorRefined: "0.1495", medianAbsLogErrorFrozen: "0.1581", pairedMeanGain: "0.018983", ci: ["0.012146", "0.025858"] as Interval },
  R3: { status: "MET", breakEvenN: 25, sustained: true, bootstrapCi: [10, 38] as const },
  R4: { status: "MET", relativePct: "23.0", ci: ["0.004596", "0.006319"] as Interval },
  R6: { status: "MET", relativePct: "25.0", ci: ["0.003596", "0.005596"] as Interval },
  R9: { status: "MET", regretPct: "0.40", tau: "0.9" },
} as const;

/** Every sealed run on the carried verdict. NC2 is "n/a" where the run had no NC2 gate (#112-#114). All were sealed NOT MET. */
export const MULTI_TRY_HISTORY = [
  { pr: "#112", name: "TRC-1", carriedVerdict: "NOT MET", nc2: "n/a (no NC2 gate)", note: "G7 and G8 NOT MET; dC -0.007522" },
  { pr: "#113", name: "Amendment A", carriedVerdict: "NOT MET", nc2: "n/a (no NC2 gate)", note: "A3 and A6 NOT MET" },
  { pr: "#114", name: "Amendment B", carriedVerdict: "NOT MET", nc2: "n/a (no NC2 gate)", note: "A3, A4, A5, A6, A9 NOT MET; refined prediction worse than frozen, 0.335 vs 0.211" },
  { pr: "#115", name: "Amendment C", carriedVerdict: "NOT MET", nc2: "NOT MET", note: "A4 and NC2 NOT MET; refined 0.230 vs frozen 0.192" },
  { pr: "#116", name: "Amendment D", carriedVerdict: "NOT MET", nc2: "NOT MET", note: "NC2, A6 and A9 NOT MET; refined 0.1917 vs frozen 0.1803" },
  { pr: "#117", name: "Amendment E", carriedVerdict: "NOT MET", nc2: "MET", note: "NC2 MET, but A3, A4 and A6 NOT MET" },
  { pr: "#118", name: "Amendment F", carriedVerdict: "NOT MET", nc2: "NOT MET", note: "A4, A5, NC2 and EW2 NOT MET; refined 0.1457 vs frozen 0.1381; replication RNC2 MET, R3 NOT MET" },
  { pr: "#119", name: "Amendment G", carriedVerdict: "NOT MET", nc2: "NOT MET", note: "NC2 only; refined 0.1327 vs frozen 0.1310, CI [-0.0082, 0.0166]; replication MET, RNC2 0.1538 vs 0.1585" },
  { pr: "#120", name: "Amendment H", carriedVerdict: "NOT MET", nc2: "NOT MET", note: "NC2 only; refined 0.1434 vs frozen 0.1353, CI [-0.0066, 0.0060]; replication RNC2 NOT MET, 0.1531 vs 0.1476" },
  { pr: "#121", name: "Amendment I", carriedVerdict: "NOT MET", nc2: "NOT MET", note: "NC2 only; refined 0.1345 vs frozen 0.1419, CI [-0.000715, 0.017992]; replication RNC2 MET, 0.1495 vs 0.1581" },
] as const;

/** NC2 on the 88-workload primary: NOT MET in exactly these sealed runs. */
export const NC2_FAILED_ON_88 = ["#115", "#116", "#118", "#119", "#120", "#121"] as const;
/** RNC2 on the 440-workload replication, as sealed, #118 onward (the replication block first appears in #118). */
export const RNC2_RECORD_440 = [
  { pr: "#118", status: "MET" },
  { pr: "#119", status: "MET" },
  { pr: "#120", status: "NOT MET" },
  { pr: "#121", status: "MET" },
] as const;

/** The pre-registered split, in force for every future run that reports a TRC-1 result. */
export const PROTOCOL_RULES = {
  primaryEconomicVerdict: {
    sequence: "the 88-workload carried sequence (S1 + S2; 42 workloads from unseen families)",
    verdictBearingGates: ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "N1", "N2", "NC1", "NC3", "NC4", "NC5", "EW1", "EW2", "EW3"],
    reportedAlongside: ["EW4", "DP1", "EP1", "EP2"],
    reportedAlongsideNote: "EW4, DP1, EP1 and EP2 keep their existing status: computed and reported next to the verdict with their identical definitions, not verdict-bearing.",
    unchanged: "Every gate definition, the 5% relative margin, the 10% regret limit, the 10,000-resample paired bootstrap, learning charged once and in full, no hypothetical volume.",
  },
  predictionRefinementConfirmation: {
    sequence: "the pre-registered 440-workload replication (S1 + S2 + S3 + R1-R3; 210 workloads from unseen families)",
    decidingGate: "RNC2 (NC2's identical metric and paired CI over the 440 pooled predictions: median refined |log error| below median frozen AND the 95% paired CI entirely above zero)",
    reportedAlongside: ["R3", "R4", "R6", "R9"],
    unchanged: "RNC2's definition is #118's, imported unchanged; no threshold or resample count changes.",
  },
  reporting: [
    "A future run reports both parts side by side, plus the original carried-style result (the NC2 gate on the 88-workload primary with its own MET or NOT MET); no part substitutes for another.",
    "NC2 on the 88-workload primary stays computed and displayed with its original definition; it is neither removed nor relabelled, and #121's NOT MET stays NOT MET.",
    "Any pass of RNC2 is reported next to the full multi-try history (MULTI_TRY_HISTORY, NC2_FAILED_ON_88 and RNC2_RECORD_440), including that RNC2 was NOT MET in #120.",
    "A NOT MET on RNC2 in a future run is reported as NOT MET; the protocol offers no re-run, no re-label and no substitute.",
  ],
  noFurtherTuning:
    "No further amendment is made whose only purpose is to turn the 88-workload NC2 gate green: the pre-seal leave-one-run-out estimate for NC2 at N = 88 was about 0.42 (mean of 0.00, 0.89, 0.75, 0.43, 0.44, 0.00 over the six recorded runs; about 0 on a zero-bias draw), so further 88-workload calibration has a low chance of passing and a non-zero chance of reopening economic gates that are currently MET.",
} as const;

/** What this clarification does NOT do. */
export const LIMITS = [
  "It does not change #121's sealed carried verdict: NOT MET, 19 of 20 carried gates MET, NC2 NOT MET. No overall MET is claimed.",
  "It does not turn #121's RNC2 MET into a prospective confirmation: #121 pre-registered its 440-workload replication as supporting evidence only, and this clarification is made after #121's outcome was known. #121's RNC2 result is recorded as sealed, as descriptive evidence.",
  "The 440 pooled workloads contain the 88 primary workloads, so RNC2 is not independent of the 88-workload NC2 result; the first prospective confirmation is the first future run sealed under this protocol.",
  "RNC2 is not a guaranteed pass: it was NOT MET in #120's replication.",
  "No run is scheduled or authorized by this clarification, and no benchmark drive was run to produce it.",
] as const;

/** Standing boundaries, carried verbatim in spirit from every earlier section. */
export const EVIDENCE_BOUNDARY =
  "Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs only. No GPU, FPGA, ASIC or silicon claim. 4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim. Not a customer-facing product.";

export const PROTOCOL_CORE = {
  name: PROTOCOL_NAME,
  sealedAtPT: SEALED_AT_PT,
  sealedAtUTC: SEALED_AT_UTC,
  baseCommit: "2447e3b6bb80f5c0dfc3ab7c5189638d1ce3ea35",
  acceptedRun: { pr: "#121", headCommit: "0eb464c947c2287d93b3ea46553f1c77d9ad9d55", mergeCommit: "e588df443d863f24aa2d422df4cb0b6d12c00214" },
  lockedEconomic: LOCKED_ECONOMIC,
  acceptedNc2On88: ACCEPTED_NC2_88,
  replication440: REPLICATION_440,
  multiTryHistory: MULTI_TRY_HISTORY,
  nc2FailedOn88: NC2_FAILED_ON_88,
  rnc2Record440: RNC2_RECORD_440,
  rules: PROTOCOL_RULES,
  limits: LIMITS,
  evidenceBoundary: EVIDENCE_BOUNDARY,
} as const;

/** SHA-256 of stableJson(PROTOCOL_CORE); verified by the check script. */
export const PROTOCOL_SHA256 = "b1aa7945ccf85105ca9ec221c29536aecc48fbc96623d6c167e3f18f6e1c6508";
