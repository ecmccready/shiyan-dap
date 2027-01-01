/**
 * M696 protocol: ECP5 Fmax search, Shiyan vs Optuna vs random, equal full-cost wall-time budgets.
 * Toolchain timing ESTIMATE from nextpnr only. Not silicon, not a board measurement. ECP5 board readiness stays 0 of 5.
 * Physical board: needs real board.
 */
import { sha256Canonical } from "../optimization-intelligence-plane/m686-hash";

export const M696_PROTOCOL_REL_PATH = "src/lib/ecp5-fmax-search/receipts/m696-protocol.json";
export const M696_RECEIPT_REL_PATH = "src/lib/ecp5-fmax-search/receipts/m696-receipt.json";
// Both files were relocated unchanged after the evaluation, because fixtures/ is a protected path.
export const M696_ORIGINAL_FREEZE_COMMIT = "664666c46d5e84dd7be505c4b74dff463f44fb6f";
export const M696_ORIGINAL_PROTOCOL_REL_PATH = "fixtures/scp/m696-ecp5-fmax/m696-protocol.json";
export const M696_DOC_REL_PATH = "docs/hw/m696-ecp5-fmax-search.md";

export type M696Synth = "default" | "noflatten" | "dff" | "noflatten_dff";
export type M696Placer = "heap" | "sa";
export type M696Router = "router1" | "router2";

export type M696Config = {
  synth: M696Synth;
  placer: M696Placer;
  router: M696Router;
  freq: number;
  seed: number;
};

export const M696_SPACE = {
  synth: ["default", "noflatten", "dff", "noflatten_dff"] as M696Synth[],
  placer: ["heap", "sa"] as M696Placer[],
  router: ["router1", "router2"] as M696Router[],
  freq: [25, 50, 100, 150],
  seedCount: 16,
} as const;

export const M696_BUDGET_WALL_S = 540;
export const M696_MAX_FULL_TRIALS_SAFETY = 80;
export const M696_REPETITIONS = 3;
export const M696_ARMS = ["RANDOM", "OPTUNA", "SHIYAN"] as const;
export type M696Arm = (typeof M696_ARMS)[number];

export const M696_SHIYAN = {
  expertSeeds: [
    { synth: "default", placer: "heap", router: "router2", freq: 100, seedSlot: 0 },
    { synth: "dff", placer: "heap", router: "router2", freq: 100, seedSlot: 0 },
  ] as { synth: M696Synth; placer: M696Placer; router: M696Router; freq: number; seedSlot: number }[],
  proxyPoolSize: 24,
  proxyPlacer: "heap" as M696Placer,
  proxyRouter: "router2" as M696Router,
  saReserveFullTrials: 2,
} as const;

export const M696_DESIGN = {
  top: "wrap_uart_versa",
  files: [
    "hw/scp4d/rtl/scp4d_uart_ff.v",
    "hw/scp4d/rtl/scp4d_uart_ff_pipe.v",
    "hw/scp4d/rtl/scp4d_uart_versa.v",
    "hw/scp4d/rtl/scp4d_hybrid_ff.v",
    "hw/scp4d/rtl/scp4d_ede_coh.v",
    "hw/scp4d/rtl/scp4d_fsd_n_coh.v",
  ],
  lpf: "hw/scp4d/constraints/ecp5-versa-uart.lpf",
  device: "LFE5UM-45F",
  deviceFlag: "--um-45k",
  package: "CABGA381",
  clock: "$glbnet$clk20",
} as const;

export const M696_TOOLCHAIN = {
  ossCadSuite: "20261118",
  yosysSha: "583f380c6",
  nextpnrSha: "e811ba48",
} as const;

export const M696_TIMEOUTS_S = { synth: 600, proxy: 600, full: 900 } as const;

export const M696_PROTOCOL_BODY = {
  milestone: "M696",
  title: "ECP5 Fmax search: Shiyan (expert seeds + pruning + placement-only proxy) vs Optuna TPE vs random, equal full-cost wall-time budgets",
  evidenceLabel: "TOOLCHAIN_TIMING_ESTIMATE",
  evidenceClass: "SIMULATION_ONLY",
  notCpuLive: true,
  design: M696_DESIGN,
  toolchain: M696_TOOLCHAIN,
  objective:
    "Maximise the nextpnr-ecp5 post-route reported max frequency (MHz) of clock $glbnet$clk20 for wrap_uart_versa on LFE5UM-45F CABGA381.",
  correctnessGate: {
    perTrial: "nextpnr-ecp5 exits 0 and writes a post-route report with a positive achieved Fmax (the design routed). --timing-allow-fail is always set, so missing the target frequency is not a failure.",
    perDesign: "The repo's existing Icarus simulation of the Versa UART logic (scripts/check-scp-v0131.ts seed 9 and seed 13 prefixes through hw/scp4d/tb/scp4d_uart_file_tb.v, which drives wrap_uart_ff_pipe, the core inside wrap_uart_versa) must pass once before the search. It is an RTL simulation, run once, not per trial; yosys/nextpnr options do not change the RTL.",
  },
  searchSpace: {
    synth: {
      default: "synth_ecp5 defaults (flatten, abc9)",
      noflatten: "synth_ecp5 -noflatten",
      dff: "synth_ecp5 -dff (abc9 with flip-flops, sequential optimisation / retiming)",
      noflatten_dff: "synth_ecp5 -noflatten -dff",
    },
    placer: M696_SPACE.placer,
    router: M696_SPACE.router,
    freqMhz: M696_SPACE.freq,
    seed: "16 nextpnr seeds per repetition, seed_j = 1 + ((S + 7919*rep + 104729*j) mod 100000) for j in 0..15, S = evaluation seed, rep = 0..2",
    size: 4 * 2 * 2 * 4 * 16,
  },
  budget: {
    kind: "equal full-cost wall time",
    wallSecondsPerArmPerRepetition: M696_BUDGET_WALL_S,
    repetitions: M696_REPETITIONS,
    rule: "Each arm may start a new toolchain step (synthesis, placement-only proxy, or full P&R) only while its charged full-cost wall time in that repetition is below 540 s. The step that crosses 540 s runs to completion and is charged in full, so an arm's spend is 540 s plus at most one step. Trial counts are not equalised: in the pre-freeze development dry run (seed 123, repetition 0 only, 12 full trials per arm) SA trials took about 66-112 s against about 11-21 s for heap trials, so equal trial counts would not be equal cost. RANDOM and OPTUNA stop by this rule (safety cap 80 full trials). Failed and timed-out runs are charged.",
    sizing: "Development dry run, seed 123, repetition 0: SHIYAN about 620 s, OPTUNA about 500 s, RANDOM about 625 s of wall time for 12 full trials each. At 540 s per arm, 3 arms x 3 repetitions is about 81 minutes plus at most one crossing step per arm, about 90 minutes in total.",
  },
  arms: {
    RANDOM: "Draw configs uniformly without replacement from the 2048-config space with mulberry32(S + 1000*rep + 1); run each full.",
    OPTUNA: "optuna 4.6.0 TPESampler(seed=S + 1000*rep + 2), categorical suggestions over the five knobs, objective = routed Fmax (failed = 0). Duplicates are allowed and re-run.",
    SHIYAN: [
      "Expert seeds (2 full trials): the repo's Versa runbook flow (synth_ecp5 default, placer heap, router2, --freq 100) with seed slot 0, and the same with synth dff (abc9 -dff) with seed slot 0.",
      "Pruning (structural, no runs): the target frequency does not change the routed netlist objective and proxy runs use one fixed setting, so proxies are keyed by (synth, seed slot). SA placement costs about 5x heap in pre-freeze exploration, so the proxy screens with heap + router2.",
      "Cheap proxy: for 24 distinct (synth, seed slot) pairs drawn with mulberry32(S + 1000*rep + 3), skipping pairs already fully run as expert seeds, run nextpnr-ecp5 --no-route (pack + heap placement only) and read the placement-estimated Fmax.",
      "Promotion: rank proxy pairs by placement Fmax (ties: draw order). Take pairs in rank order; for each pair run full P&R with router2 then router1 at --freq 100, while charged wall time is below 75% of the 540 s budget (405 s).",
      "SA reserve: the top 2 proxy pairs, full P&R with placer sa, router2, --freq 100, each started only while charged wall time is below 540 s.",
      "Fill: while charged wall time is below 540 s, continue with the next ranked promoted configs, then with remaining (synth, seed slot) pairs at heap, router2, --freq 100.",
      "Proxies are not started once charged wall time reaches 50% of the budget (270 s).",
    ],
  },
  costAccounting: {
    fullCost: "Sum over every toolchain process the arm starts in that repetition: yosys synthesis (each distinct synth variant once per arm per repetition, cached afterwards within the arm), placement-only proxies, full P&R runs, and failed or timed-out runs. Wall seconds and core seconds (user + sys CPU time from os.times).",
    optimiserOverhead: "Optuna suggestion overhead and the Icarus design gate are recorded separately and not charged to an arm.",
    host: "Shared 8-vCPU Linux VM; runs are serial, one toolchain process at a time.",
  },
  metrics: [
    "best routed Fmax per arm per repetition",
    "full-cost wall and core seconds per arm per repetition",
    "trials-to-best: 1-based index of the full trial that first reached the arm's best Fmax",
    "charged wall seconds at which the best was first reached (time-to-best)",
    "best-so-far Fmax after each full trial",
    "Spearman rank correlation between placement-only proxy Fmax and routed Fmax for the same (synth, seed) with heap placer (proxy fidelity)",
  ],
  verdictRule: {
    perRepetition: "SHIYAN_HIGHER if Shiyan best > max(RANDOM best, OPTUNA best); TIE if equal; FREE_HIGHER otherwise.",
    overall:
      "SHIYAN_FMAX_WIN only if SHIYAN_HIGHER in all 3 repetitions. FREE_TOOLS_HIGHER if FREE_HIGHER in a majority of repetitions. Otherwise INCONCLUSIVE. Ties count against a win.",
    costNote: "Cost is reported alongside and does not change the Fmax verdict.",
  },
  freezeRule:
    "Protocol, runner, checker and doc are committed in a clean freeze commit. The evaluation seed is drawn from crypto randomness strictly after the freeze commit time, excluding seeds used before. No tuning after the seed is drawn.",
  honesty: {
    ecp5BoardReadiness: "0 of 5",
    physicalBoardStatus: "needs real board",
    statement: "nextpnr timing estimates from the open toolchain. Not measured on silicon or on a board. Not CPU_LIVE.",
  },
} as const;

export const M696_PROTOCOL_SHA256 = sha256Canonical(M696_PROTOCOL_BODY);
