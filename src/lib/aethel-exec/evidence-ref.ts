/**
 * aethel.exec/1 — static provenance for the sealed ACV-2.8 evidence. These values are cited, never measured or recomputed
 * at runtime. scripts/check-aethel-exec.ts compares every value with reports/acv-2-8/seal.json and
 * reports/acv-2-8/heldout/result.json (gates G8 and G9). The ACV-2.8 sealed files are not imported.
 */
export const ACV28_EVIDENCE = {
  milestone: "ACV-2.8",
  status: "SEALED_MET",
  seal_path: "reports/acv-2-8/seal.json",
  seal_sha256: "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d",
  engine: "scp4d_hybrid_ff",
  selector: "acv28-predictive-tb-selector",
  evidence_class: "SOFTWARE_SIMULATION_RESEARCH",
  execution: "Icarus Verilog software simulation of the untouched RTL engine pair (testbench-only selector); not a board run, not a physical chip, no power measurement",
  heldout: {
    seeds_first: 60007300,
    seeds_last: 60007392,
    instances: 30,
    clocks_predictive: 104866,
    clocks_pure_n4: 113859,
    clocks_pure_k1: 325335,
    worst_family_regret: 0.022181,
    worst_regret_family: "light-steady",
    families_positive: 7,
    families_measured: 10,
    early_stops: 273,
    tokens_compared: 257556,
    bit_mismatches: 0,
  },
  cost_unit: "RTL simulation clocks from reset release through done (full-cost accounting); not wall time",
} as const;

/** Hardware status, mirrored from the sealed ACV-2.8 HARDWARE_STATUS (parity checked by gate G3). */
export const EXEC_HARDWARE_STATUS = {
  cpu: "live",
  gpu: "NOT_AVAILABLE",
  tpu: "NOT_AVAILABLE",
  virtualSilicon: "software simulation only",
  scp4d: "STUB",
  scp4dPower: "needs real board",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED (0 of 5)",
} as const;
