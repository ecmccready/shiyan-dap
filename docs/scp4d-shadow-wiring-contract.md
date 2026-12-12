# 4D-SCP shadow wiring contract — aethel.scp-shadow/1 (first controlled wiring step)

Status: frozen scope for the first controlled 4D-SCP wiring step. Base: origin/main d9134bae (after PR #135 ACV-2.8 and PR #136 aethel.exec/1).
This step makes no new measurement. It adds no sealed result, no seed block and no API route.

## 1. What "wired" means in this step

Software-model shadow wiring only. The shadow runner (src/lib/aethel-scp-shadow/index.ts) is a pure, deterministic TypeScript module that:

1. asks the frozen aethel.exec/1 advisory logic (adviseEngineSelection, the TypeScript port of the sealed ACV-2.8 predictive selector) for the
   per-frame routes and its canonical request_sha256 / response_sha256 (no constant is duplicated or retuned); and
2. runs a bit-exact software-model integer round trip: each frame's events are placed on 256 slots, the routed path is modelled in software
   (codes 0 and 3: N=4 four-lane scan; codes 1 and 2: K1 event order), and every output token is compared with a direct CPU reference.
   The result is bit_exact: true, bit_mismatches: 0 and a roundtrip_sha256 over the routed tokens. A mismatch fails closed (no response body).

Every valid response carries, verbatim:

| Field | Value |
|---|---|
| contract_version | "aethel.scp-shadow/1" |
| advisory | true |
| executed | false |
| executed_on | "software-model" |
| substrate | "4d-scp" |
| availability | "STUB_ONLY" |
| timing_ms | null |
| power | "needs real board" |
| acquisition_gate | "LOCKED (0 of 5)" |
| customer_execution_substrate | "cpu" |

plus request_sha256, response_sha256 (aethel.exec/1 hashes for advisory tenant "shadow-preview"; request_sha256 equals what
POST /api/v1/exec/advise returns for the same request_id and events), frames, summary, bit_exact, bit_mismatches, roundtrip_sha256, the honest
substrate table, hardware_status and the ACV-2.8 evidence (SEALED_MET, seal SHA-256 902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d).

CPU remains the only substrate that executes customer workloads. No Verilog or RTL runs on production servers or in the browser.

## 2. Target surface and untouched surfaces

Attaches to (additive, read-only):

- src/lib/aethel-scp-shadow/index.ts — isolated shadow runner.
- src/components/virtual-silicon/ScpShadowAdvisoryPanel.tsx — read-only trace viewer (presets alternating, bursty, sparse-steady, phase-shift,
  plus custom input of 1..1024 frames with 0..256 events per frame), mounted with one import line and one element in
  src/app/workbench/virtual-silicon/page.tsx. Nothing on that page is removed, altered or relocated. The panel links to Workspace A (/workspace)
  and Workbench B (/workbench), so the primary customer journey stays primary.
- scripts/check-scp4d-shadow-wiring.ts and scripts/scp4d-shadow-paths.ts — the acceptance check and the declared path list.

Untouched (0 edits, enforced by scripts/check-scp4d-shadow-wiring.ts):

- src/lib/level4/** (the Level 4 production plant)
- hw/scp4d/rtl/** (all 4D-SCP RTL) and hw/scp4d/**
- src/app/api/** (aethel.run/1, the aethel.exec/1 route; no new route)
- src/lib/aethel-v1/** (Platform Contract 1.1, hash-pinned compute-abstraction.ts) and src/lib/aethel-exec/** (frozen aethel.exec/1)
- sealed residuals and results: ACV-2.7 (20f9a8ea, SEALED_RESIDUAL_MET), ACV-2.7-SCP (7fd9f779…, SEALED_RESIDUAL_NOT_MET), ACV-2.8 (902f03ad…,
  SEALED_MET); reports/acv-2-7/**, reports/acv-2-7-scp/**, reports/acv-2-8/**, reports/aethel-exec/**, src/acv/**
- README.md, package.json, package-lock.json, tsconfig.tsbuildinfo

## 3. Protection of Level 4, sealed residuals and the acquisition gate

- The shadow module imports only ../aethel-exec (read-only) and ../aethel-v1/sha256. It imports nothing from src/lib/level4, src/scp, hw/scp4d,
  reports or src/acv, and reads no environment, clock, randomness, storage or network.
- scripts/check-scp-boundary.ts stays unchanged and passing: nothing outside tests/ and scripts/ imports src/scp.
- Prior checks keep their exit codes and failing-condition lists. Where a prior check pins changed paths, it gains one strictly additive
  SCP4D_SHADOW guard line that only exempts the declared paths in scripts/scp4d-shadow-paths.ts (the PR #136 convention). No gate is relaxed.
- All sealed files stay byte-identical; check-acv-2-8-predictive still exits 0 and the ACV-2.7-SCP residual stays SEALED_RESIDUAL_NOT_MET.
- The acquisition gate stays LOCKED (0 of 5). 4d-scp stays UnavailableAdapter("4d-scp") with refusal STUB_ONLY in compute-abstraction.ts.

## 4. Promotion criteria out of STUB_ONLY

4d-scp cannot leave STUB_ONLY until all four are complete and sealed under fresh preregistered gates:

1. Synthesizable RTL for the ACV-2.8 predictive selector, bit-exact in co-simulation (0 mismatches) against the untouched engine pair
   (scp4d_ede_coh K1 + scp4d_fsd_n_coh N=4, scp4d_hybrid_ff).
2. Physical FPGA board bring-up: real bitstream, host transport, and bit-exact held-out verification on that board.
3. Measured real wall-clock throughput and real board power on that physical board.
4. Explicit owner approval to lift the UnavailableAdapter("4d-scp") refusal and to update the acquisition gate criteria.

This step satisfies none of the four and claims none of them.

## 5. Hardware boundary

Physical FPGA and silicon performance and board power remain unmeasured: "needs real board". CPU stays live, GPU and TPU stay NOT_AVAILABLE,
Virtual Silicon stays software simulation only, 4D-SCP stays STUB_ONLY, Physical chip stays NOT_ESTABLISHED, and the acquisition gate stays
LOCKED (0 of 5). The ACV-2.8 numbers shown by the panel are cited from the seal (RTL simulation clocks, not wall time) and are not re-measured.
