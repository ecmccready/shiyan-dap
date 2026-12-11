# TRC-1 Protocol Clarification

Status: pre-registered and sealed **2026-12-11 02:59:40 PST** (2026-12-11T10:59:40Z), before any future run.
Protocol SHA-256: `b1aa7945ccf85105ca9ec221c29536aecc48fbc96623d6c167e3f18f6e1c6508`
(SHA-256 of the canonical JSON, sorted keys, of `PROTOCOL_CORE` in `src/lib/trc1-protocol-clarification/spec.ts`; the seal commit is the commit that first adds that file.)

This is a reporting-protocol clarification. It adds **no measurement, no benchmark drive and no amendment**. It changes **no gate
definition, threshold, the 5% relative margin, the 10% regret limit, ordering, restart, learning charge or amortization rule**, and it
changes **no historical result**. Base: `origin/main` at `2447e3b6` (which contains #121's merge `e588df44`; #121's head is `0eb464c9`).

## 1. What is accepted exactly as sealed (#121, Amendment I)

The primary 88-workload carried verdict is **NOT MET: 19 of 20 carried gates MET, NC2 NOT MET.** This stays NOT MET. It is not re-run,
reopened or relabelled, and this clarification claims no overall MET.

NC2 (88 workloads): median |log error| refined `0.1345` vs frozen `0.1419` (the median condition is met); paired mean gain
`+0.008677`; 95% CI `[-0.000715, 0.017992]`, which crosses zero. Closure row 19 stays NOT CLOSED.

## 2. The pre-registered split

| Part | Sequence | Deciding gates | Status of the definitions |
| --- | --- | --- | --- |
| **Primary economic verdict** | the 88-workload carried sequence (S1 + S2; 42 unseen-family workloads) | A1-A10, N1-N2, NC1, NC3-NC5, EW1-EW3 (verdict-bearing); EW4, DP1, EP1, EP2 reported alongside with their existing, non-verdict-bearing status | unchanged; learning charged once and in full; 5% margin; 10% regret limit; 10,000-resample paired bootstrap |
| **Prediction-refinement confirmation** | the pre-registered 440-workload replication (S1 + S2 + S3 + R1-R3; 210 unseen) | RNC2 (NC2's identical metric and paired CI over the 440 pooled predictions: median refined error below median frozen error AND the 95% paired CI entirely above zero); R3, R4, R6, R9 reported alongside | unchanged (#118's definition, imported as is) |

Reporting rules for every future run: both parts are reported side by side together with the original carried-style result (NC2 on the 88
workloads with its own MET or NOT MET); no part substitutes for another; NC2 on the 88 is never removed; a RNC2 NOT MET is reported
as NOT MET; any pass is reported next to the multi-try history below.

No further amendment is made whose only purpose is to turn the 88-workload NC2 gate green. The pre-seal leave-one-run-out estimate for
NC2 at N = 88 was about 0.42 (0.00, 0.89, 0.75, 0.43, 0.44, 0.00 over the six recorded runs; about 0 on a zero-bias draw), so further
calibration on 88 workloads has a low chance of passing and a non-zero chance of reopening economic gates that are currently MET.

## 3. Locked economic result (the demonstrated commercial claim; #121's recorded numbers, N = 88)

| Gate | Result |
| --- | --- |
| A4 vs the development-selected baseline B | C `0.018612` vs B `0.022375`, dC `+0.003763` (**+16.8%**, 5% margin MET); 95% CI `[0.002009, 0.005664]`, entirely above zero |
| A4 vs the ex-post strongest baseline (also B) | 95% CI `[0.001978, 0.005585]`, entirely above zero |
| A3 break-even | **n = 25**, sustained; bootstrap CI `[11, 42]` |
| A5 after learning | **+22.5%** (C `0.017349` vs `0.022375`), CI `[0.003220, 0.006880]` |
| A6 unseen families (42 workloads) | **+21.1%** (C `0.014305` vs `0.018119`), CI `[0.001775, 0.006072]` |
| A9 stopping-depth regret | **0.42%** at tau = 0.9 (limit 10%) |
| EW1-EW3 | MET; EW2 **+28.1%** over 24 packets (plain `0.024880` vs reuse `0.017889` priced s), CI `[0.004129, 0.010108]` |
| EW4 (reported) | MET; **+24.3%** over 48 packets, CI `[0.011534, 0.025995]` |
| DP1 (reported, 176 workloads) | MET; **+20.3%**, CI `[0.003310, 0.006015]` vs the development-selected, `[0.003277, 0.006007]` vs the strongest |
| EP1 (reported, 84 unseen) | MET; **+23.0%**, CI `[0.002651, 0.005683]` |
| EP2 (reported) | MET; regret **0.55%** |

Learning remains charged in full (priced s): CREATE `0.111164` (47 entries), LOAD `0.025672` (6 entries), COORDINATION `0.037069` (88 entries).

## 4. The 440-workload replication in #121 (recorded as sealed)

#121 pre-registered its 440-workload replication as **supporting evidence only**, and it **already passed RNC2**: refined `0.1495` vs
frozen `0.1581`, paired mean gain `+0.018983`, 95% CI `[0.012146, 0.025858]` (entirely above zero). Alongside: R3 break-even **25**,
sustained (CI `[10, 38]`); R4 **+23.0%**, CI `[0.004596, 0.006319]`; R6 **+25.0%** over 210 unseen workloads, CI `[0.003596, 0.005596]`;
R9 regret **0.40%**. Replication verdict MET.

## 5. Multi-try history (permanent)

TRC-1 (#112) and Amendments A-I (#113-#121) were **all sealed NOT MET on the carried verdict**: ten sealed runs, nine of them amendments.

NC2 on the 88-workload primary was **NOT MET in #115, #116, #118, #119, #120 and #121**. It was MET in #117, which missed A3, A4 and A6.
#112-#114 had no NC2 gate; #114's refined prediction was worse than frozen (0.335 vs 0.211).

| PR | Run | Carried verdict | NC2 (88) | Note |
| --- | --- | --- | --- | --- |
| #112 | TRC-1 | NOT MET | n/a | G7, G8 NOT MET |
| #113 | A | NOT MET | n/a | A3, A6 NOT MET |
| #114 | B | NOT MET | n/a | A3, A4, A5, A6, A9 NOT MET; refined 0.335 vs frozen 0.211 |
| #115 | C | NOT MET | NOT MET | A4, NC2; refined 0.230 vs 0.192 |
| #116 | D | NOT MET | NOT MET | NC2, A6, A9; refined 0.1917 vs 0.1803 |
| #117 | E | NOT MET | MET | A3, A4, A6 NOT MET |
| #118 | F | NOT MET | NOT MET | A4, A5, NC2, EW2; refined 0.1457 vs 0.1381 |
| #119 | G | NOT MET | NOT MET | NC2 only; refined 0.1327 vs 0.1310 |
| #120 | H | NOT MET | NOT MET | NC2 only; refined 0.1434 vs 0.1353 |
| #121 | I | NOT MET | NOT MET | NC2 only; refined 0.1345 vs 0.1419, CI crosses zero |

RNC2 on the 440-workload replication (first reported in #118): MET in #118, MET in #119, **NOT MET in #120** (0.1531 vs 0.1476), MET in #121.

## 6. What this clarification does not do

- It does not change #121's sealed verdict, and it claims no overall MET.
- It does not turn #121's RNC2 MET into a prospective confirmation: #121 pre-registered the 440-workload replication as supporting
  evidence, and this clarification is made after #121's outcome was known. The result is recorded as sealed, as descriptive evidence.
  The first prospective confirmation is the first future run sealed under this protocol.
- The 440 pooled workloads contain the 88 primary workloads, so RNC2 is not independent of the 88-workload NC2 result.
- RNC2 is not a guaranteed pass (NOT MET in #120).
- No run is scheduled or authorized here, and no benchmark drive was run to produce this clarification.

Evidence boundary: a measured software-runtime result on this shared virtual machine's CPUs only. No GPU, FPGA, ASIC or silicon claim.
4D-SCP STUB; power: needs real board; energy figures are proxies; acquisition gate LOCKED (0 of 5). No health data and no clinical claim.
Not a customer-facing product.

Check: `npm run check:trc1-protocol-clarification` (re-asserts every number against #121's generated report data, recomputes the hash and verifies the seal commit).
