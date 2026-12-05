/**
 * Virtual Silicon V1.1 — Autonomous multiscale strategy selection.
 * Presentational section. The V11 object is copied from fixtures/capability/virtual-silicon-v1.1.json,
 * and the V1.1 check script regenerates it from the recorded fixture and compares it byte for byte. No engine import.
 * Software simulation only. Not a physical chip.
 */
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";

const V11 = {
  "hash": "3814fc8f8cdfb452f890debb2204029f896db8436ba4b4870fc1307153e611ad",
  "body": "e322a3405fbda4361740487b38c5d5fc5c846b0e1613f7ddcec7f0c4200fed78",
  "verdict": "NOT MET",
  "seeds": "13418003 to 13419287, step 12 (108 seeds; first half calibration, second half held out)",
  "allFlat": true,
  "statement": "The policy chose flat + V1.0 closed-form formulas on every held-out workload. On this workload mix the cheapest verified path did not use the hierarchy. The frozen choice equals the best fixed arm on held-out on 6 of 6 workloads. View A (held-out, every policy operation included): 0 of 6 workloads at most the best fixed arm. View B (with calibration and probes, H = 1): autonomy pays for its own exploration on 0 of 6 workloads. Proxy, not market price. No revenue and no live customer billing are claimed.",
  "parity": "24 of 24 V1.0 arm records (4 workloads x flat, flat-closed-form, hierarchical-v1.0, and three ablations) reproduced exactly by the V1.1 driver on the V1.0 schedule.",
  "pooled": {
    "verified": "432",
    "autoA": "1215214",
    "autoB": "5540299",
    "fixed": [
      {
        "id": "flat",
        "numerator": "2347920"
      },
      {
        "id": "flat-closed-form",
        "numerator": "1214352"
      },
      {
        "id": "hierarchical-no-memory",
        "numerator": "2487888"
      },
      {
        "id": "hierarchical-v1.0",
        "numerator": "2654470"
      }
    ]
  },
  "workloads": [
    {
      "id": "repeat-cycle",
      "family": "repeat-cycle",
      "seeds": "1 + 1",
      "choice": "flat-closed-form",
      "basis": "calibrated",
      "consult": "miss",
      "consultSource": "",
      "consultOps": "9",
      "changedDecision": false,
      "wouldHaveChosen": "flat-closed-form",
      "calibrationBooked": true,
      "calibrationCost": "824254",
      "calibrationAvoided": "0",
      "calibration": [
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "bitExact": true
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "bitExact": true
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "207214",
          "bitExact": true
        }
      ],
      "heldOut": [
        {
          "id": "flat",
          "numerator": "391320",
          "proxy": "5435",
          "verified": "72/72"
        },
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "proxy": "2811",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "proxy": "5759",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "207214",
          "proxy": "2877.972222222222",
          "verified": "72/72"
        }
      ],
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "policy": "consult 9, decision 15, dispatch 3, write-back 29 (numerator 132)",
      "autoA": "202524",
      "autoAProxy": "2812.833333333334",
      "viewATest": "14581728 <= 14572224",
      "viewAPassed": false,
      "excess": "132 proxy numerator (56 ops)",
      "autoB": "1028557",
      "autoBProxy": "14285.513888888889",
      "probeHarness": "1779",
      "pays": false,
      "breakEven": "flat-closed-form never; hierarchical-no-memory H = 4; hierarchical-v1.0 H = 177",
      "verdict": "NOT MET"
    },
    {
      "id": "hot-cold",
      "family": "hot-cold",
      "seeds": "10 + 10",
      "choice": "flat-closed-form",
      "basis": "calibrated",
      "consult": "miss",
      "consultSource": "",
      "consultOps": "9",
      "changedDecision": false,
      "wouldHaveChosen": "flat-closed-form",
      "calibrationBooked": true,
      "calibrationCost": "1087196",
      "calibrationAvoided": "0",
      "calibration": [
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "bitExact": true
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "bitExact": true
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "470156",
          "bitExact": true
        }
      ],
      "heldOut": [
        {
          "id": "flat",
          "numerator": "391320",
          "proxy": "5435",
          "verified": "72/72"
        },
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "proxy": "2811",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "proxy": "5759",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "470156",
          "proxy": "6529.944444444444",
          "verified": "72/72"
        }
      ],
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "policy": "consult 9, decision 15, dispatch 3, write-back 29 (numerator 132)",
      "autoA": "202524",
      "autoAProxy": "2812.833333333334",
      "viewATest": "14581728 <= 14572224",
      "viewAPassed": false,
      "excess": "132 proxy numerator (56 ops)",
      "autoB": "1289720",
      "autoBProxy": "17912.777777777777",
      "probeHarness": "0",
      "pays": false,
      "breakEven": "flat-closed-form never; hierarchical-no-memory H = 6; hierarchical-v1.0 H = 5",
      "verdict": "NOT MET"
    },
    {
      "id": "no-repeat",
      "family": "no-repeat",
      "seeds": "18 + 18",
      "choice": "flat-closed-form",
      "basis": "calibrated",
      "consult": "miss",
      "consultSource": "",
      "consultOps": "9",
      "changedDecision": false,
      "wouldHaveChosen": "flat-closed-form",
      "calibrationBooked": true,
      "calibrationCost": "1209150",
      "calibrationAvoided": "0",
      "calibration": [
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "bitExact": true
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "bitExact": true
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "592110",
          "bitExact": true
        }
      ],
      "heldOut": [
        {
          "id": "flat",
          "numerator": "391320",
          "proxy": "5435",
          "verified": "72/72"
        },
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "proxy": "2811",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "proxy": "5759",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "592110",
          "proxy": "8223.75",
          "verified": "72/72"
        }
      ],
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "policy": "consult 9, decision 15, dispatch 3, write-back 29 (numerator 132)",
      "autoA": "202524",
      "autoAProxy": "2812.833333333334",
      "viewATest": "14581728 <= 14572224",
      "viewAPassed": false,
      "excess": "132 proxy numerator (56 ops)",
      "autoB": "1411674",
      "autoBProxy": "19606.583333333332",
      "probeHarness": "0",
      "pays": false,
      "breakEven": "flat-closed-form never; hierarchical-no-memory H = 6; hierarchical-v1.0 H = 4",
      "verdict": "NOT MET"
    },
    {
      "id": "cross-run",
      "family": "cross-run",
      "seeds": "6 + 6",
      "choice": "flat-closed-form",
      "basis": "calibrated",
      "consult": "miss",
      "consultSource": "",
      "consultOps": "9",
      "changedDecision": false,
      "wouldHaveChosen": "flat-closed-form",
      "calibrationBooked": true,
      "calibrationCost": "1202706",
      "calibrationAvoided": "0",
      "calibration": [
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "bitExact": true
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "bitExact": true
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "585666",
          "bitExact": true
        }
      ],
      "heldOut": [
        {
          "id": "flat",
          "numerator": "391320",
          "proxy": "5435",
          "verified": "72/72"
        },
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "proxy": "2811",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "proxy": "5759",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "585666",
          "proxy": "8134.25",
          "verified": "72/72"
        }
      ],
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "policy": "consult 9, decision 15, dispatch 3, write-back 29 (numerator 132)",
      "autoA": "202524",
      "autoAProxy": "2812.833333333334",
      "viewATest": "14581728 <= 14572224",
      "viewAPassed": false,
      "excess": "132 proxy numerator (56 ops)",
      "autoB": "1405230",
      "autoBProxy": "19517.083333333332",
      "probeHarness": "0",
      "pays": false,
      "breakEven": "flat-closed-form never; hierarchical-no-memory H = 6; hierarchical-v1.0 H = 4",
      "verdict": "NOT MET"
    },
    {
      "id": "repeat-cycle-b",
      "family": "repeat-cycle",
      "seeds": "1 + 1",
      "choice": "flat-closed-form",
      "basis": "consulted",
      "consult": "hit",
      "consultSource": "repeat-cycle",
      "consultOps": "25",
      "changedDecision": false,
      "wouldHaveChosen": "flat-closed-form",
      "calibrationBooked": false,
      "calibrationCost": "0",
      "calibrationAvoided": "824254",
      "calibration": [
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "bitExact": true
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "bitExact": true
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "207214",
          "bitExact": true
        }
      ],
      "heldOut": [
        {
          "id": "flat",
          "numerator": "391320",
          "proxy": "5435",
          "verified": "72/72"
        },
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "proxy": "2811",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "proxy": "5759",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "207214",
          "proxy": "2877.972222222222",
          "verified": "72/72"
        }
      ],
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "policy": "consult 25, decision 2, dispatch 3, write-back 29 (numerator 167)",
      "autoA": "202559",
      "autoAProxy": "2813.319444444445",
      "viewATest": "14584248 <= 14572224",
      "viewAPassed": false,
      "excess": "167 proxy numerator (59 ops)",
      "autoB": "202559",
      "autoBProxy": "2813.319444444445",
      "probeHarness": "0",
      "pays": false,
      "breakEven": "flat-closed-form never; hierarchical-no-memory H = 1; hierarchical-v1.0 H = 1",
      "verdict": "NOT MET"
    },
    {
      "id": "no-repeat-b",
      "family": "no-repeat",
      "seeds": "18 + 18",
      "choice": "flat-closed-form",
      "basis": "consulted",
      "consult": "hit",
      "consultSource": "no-repeat",
      "consultOps": "25",
      "changedDecision": false,
      "wouldHaveChosen": "flat-closed-form",
      "calibrationBooked": false,
      "calibrationCost": "0",
      "calibrationAvoided": "1209150",
      "calibration": [
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "bitExact": true
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "bitExact": true
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "592110",
          "bitExact": true
        }
      ],
      "heldOut": [
        {
          "id": "flat",
          "numerator": "391320",
          "proxy": "5435",
          "verified": "72/72"
        },
        {
          "id": "flat-closed-form",
          "numerator": "202392",
          "proxy": "2811",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-no-memory",
          "numerator": "414648",
          "proxy": "5759",
          "verified": "72/72"
        },
        {
          "id": "hierarchical-v1.0",
          "numerator": "592110",
          "proxy": "8223.75",
          "verified": "72/72"
        }
      ],
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "policy": "consult 25, decision 2, dispatch 3, write-back 29 (numerator 167)",
      "autoA": "202559",
      "autoAProxy": "2813.319444444445",
      "viewATest": "14584248 <= 14572224",
      "viewAPassed": false,
      "excess": "167 proxy numerator (59 ops)",
      "autoB": "202559",
      "autoBProxy": "2813.319444444445",
      "probeHarness": "0",
      "pays": false,
      "breakEven": "flat-closed-form never; hierarchical-no-memory H = 1; hierarchical-v1.0 H = 1",
      "verdict": "NOT MET"
    }
  ],
  "probes": [
    {
      "id": "wrong-signature",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "identity"
    },
    {
      "id": "wrong-condition",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "condition"
    },
    {
      "id": "stale-generation",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "generation"
    },
    {
      "id": "wrong-generation",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "generation"
    },
    {
      "id": "untagged",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "admission"
    },
    {
      "id": "unverified",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "verification:outcomes"
    },
    {
      "id": "not-bit-exact",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "verification:bit-exact"
    },
    {
      "id": "probes-not-rejected",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "verification:probes"
    },
    {
      "id": "inconsistent-proxy",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "verification:proxy"
    },
    {
      "id": "self-certified-choice",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "verification:choice"
    },
    {
      "id": "mutate-admitted",
      "expect": "rejected",
      "result": "rejected",
      "reasons": "frozen"
    },
    {
      "id": "valid-control",
      "expect": "accepted",
      "result": "accepted",
      "reasons": "none"
    }
  ],
  "probeTotals": "11/11 adversarial rejected, control accepted, 593 memory ops (View B of the first workload)"
} as const;

const V11A = {
  "hash": "e20b658f6f2ac6e750542648d21094fad72971d79b4656317c91ececdfa0f6c2",
  "body": "5120181afb861fc37c0dc1cf222db38e548b8d3bc05703f9091a5cccd33a6175",
  "verdict": "MET",
  "amends": "3814fc8f8cdfb452f890debb2204029f896db8436ba4b4870fc1307153e611ad (NOT MET, unchanged)",
  "seeds": "13521011 to 13522067, step 12 (89 seeds; 35 calibration, 54 held out)",
  "statement": "Amendment A verdict MET. The original sealed V1.1 verdict stays NOT MET. The offline policy froze flat + V1.0 closed-form formulas for every family; the cheapest verified path did not use the hierarchy. The frozen choice equals the best fixed arm on fresh held-out seeds on 6 of 6 workloads. Held-out policy charges: zero. One-time ledger: proxy numerator 4325979, reported separately and not part of the per-workload test. Proxy, not market price. No revenue and no live customer billing are claimed.",
  "frozen": "cross-run: flat-closed-form; hot-cold: flat-closed-form; no-repeat: flat-closed-form; repeat-cycle: flat-closed-form",
  "calibration": [
    {
      "family": "repeat-cycle",
      "choice": "flat-closed-form",
      "cost": "824254",
      "arms": "flat-closed-form 202392; hierarchical-no-memory 414648; hierarchical-v1.0 207214"
    },
    {
      "family": "hot-cold",
      "choice": "flat-closed-form",
      "cost": "1087196",
      "arms": "flat-closed-form 202392; hierarchical-no-memory 414648; hierarchical-v1.0 470156"
    },
    {
      "family": "no-repeat",
      "choice": "flat-closed-form",
      "cost": "1209150",
      "arms": "flat-closed-form 202392; hierarchical-no-memory 414648; hierarchical-v1.0 592110"
    },
    {
      "family": "cross-run",
      "choice": "flat-closed-form",
      "cost": "1202706",
      "arms": "flat-closed-form 202392; hierarchical-no-memory 414648; hierarchical-v1.0 585666"
    }
  ],
  "workloads": [
    {
      "id": "repeat-cycle",
      "chosen": "flat-closed-form",
      "fixed": "flat 391320 / 5435 (72/72); flat-closed-form 202392 / 2811 (72/72); hierarchical-no-memory 414648 / 5759 (72/72); hierarchical-v1.0 207214 / 2877.972222222222 (72/72)",
      "auto": "202392 / 2811",
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "test": "14572224 <= 14572224 passed",
      "verdict": "MET"
    },
    {
      "id": "hot-cold",
      "chosen": "flat-closed-form",
      "fixed": "flat 391320 / 5435 (72/72); flat-closed-form 202392 / 2811 (72/72); hierarchical-no-memory 414648 / 5759 (72/72); hierarchical-v1.0 470156 / 6529.944444444444 (72/72)",
      "auto": "202392 / 2811",
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "test": "14572224 <= 14572224 passed",
      "verdict": "MET"
    },
    {
      "id": "no-repeat",
      "chosen": "flat-closed-form",
      "fixed": "flat 391320 / 5435 (72/72); flat-closed-form 202392 / 2811 (72/72); hierarchical-no-memory 414648 / 5759 (72/72); hierarchical-v1.0 592110 / 8223.75 (72/72)",
      "auto": "202392 / 2811",
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "test": "14572224 <= 14572224 passed",
      "verdict": "MET"
    },
    {
      "id": "cross-run",
      "chosen": "flat-closed-form",
      "fixed": "flat 391320 / 5435 (72/72); flat-closed-form 202392 / 2811 (72/72); hierarchical-no-memory 414648 / 5759 (72/72); hierarchical-v1.0 585666 / 8134.25 (72/72)",
      "auto": "202392 / 2811",
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "test": "14572224 <= 14572224 passed",
      "verdict": "MET"
    },
    {
      "id": "repeat-cycle-b",
      "chosen": "flat-closed-form",
      "fixed": "flat 391320 / 5435 (72/72); flat-closed-form 202392 / 2811 (72/72); hierarchical-no-memory 414648 / 5759 (72/72); hierarchical-v1.0 207214 / 2877.972222222222 (72/72)",
      "auto": "202392 / 2811",
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "test": "14572224 <= 14572224 passed",
      "verdict": "MET"
    },
    {
      "id": "no-repeat-b",
      "chosen": "flat-closed-form",
      "fixed": "flat 391320 / 5435 (72/72); flat-closed-form 202392 / 2811 (72/72); hierarchical-no-memory 414648 / 5759 (72/72); hierarchical-v1.0 592110 / 8223.75 (72/72)",
      "auto": "202392 / 2811",
      "best": "flat-closed-form",
      "choiceIsBest": true,
      "test": "14572224 <= 14572224 passed",
      "verdict": "MET"
    }
  ],
  "oneTime": "calibration 4323306; decision 60; freeze 12; probeHarness 1779; total 4325979; verification 300; writeBack 522",
  "oneTimeTotal": "4325979",
  "totals": "autonomous held-out 1214352; with one-time ledger 5540331; fixed arms held-out flat 2347920, flat-closed-form 1214352, hierarchical-no-memory 2487888, hierarchical-v1.0 2654470 (432 verified outcomes)",
  "breakEven": [
    "flat: 4 passes of the six-workload mix (per workload repeat-cycle 23, hot-cold 23, no-repeat 23, cross-run 23, repeat-cycle-b 23, no-repeat-b 23)",
    "flat-closed-form: never (per workload repeat-cycle never, hot-cold never, no-repeat never, cross-run never, repeat-cycle-b never, no-repeat-b never)",
    "hierarchical-no-memory: 4 passes of the six-workload mix (per workload repeat-cycle 21, hot-cold 21, no-repeat 21, cross-run 21, repeat-cycle-b 21, no-repeat-b 21)",
    "hierarchical-v1.0: 4 passes of the six-workload mix (per workload repeat-cycle 898, hot-cold 17, no-repeat 12, cross-run 12, repeat-cycle-b 898, no-repeat-b 12)"
  ],
  "probes": "11/11 experience probes rejected (wrong-signature: identity; wrong-condition: condition; stale-generation: generation; wrong-generation: generation; untagged: admission; unverified: verification:outcomes; not-bit-exact: verification:bit-exact; probes-not-rejected: verification:probes; inconsistent-proxy: verification:proxy; self-certified-choice: verification:choice; mutate-admitted: frozen); control accepted; offline verification consults accepted 4/4"
} as const;

const V11_ROADMAP = [
  { code: "V1.0", name: "Recursive verified memory", mark: "RECORDED", note: "Recorded. Its fixture, engine, and section are unchanged." },
  { code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "CURRENT", note: "Calibrate, freeze the cheapest bit-exact strategy by proxy cost, execute on held-out, write back verified experience." },
  { code: "V1.2", name: "Hardware correspondence", mark: "PROPOSED", note: "Renumbered from V1.1 because V1.1 is now autonomous strategy selection. Still not built. No RTL is generated by V1.1." },
] as const;

const RULES = {
  policy: "Per workload, in a pre-declared order: consult verified experience; if no record passes the gates, run (a) flat with V1.0's closed-form formulas, (b) hierarchical V1.0 with persistent memory, and (c) hierarchical without memory on a separate calibration instance (same family, different fresh seeds); keep only arms that are bit-exact with every probe rejected; freeze the one with the lowest proxy cost per verified outcome (ties: fewer total ops, then the simpler arm); run only that arm on the held-out instance; write the measured result back.",
  booking: "View A books every policy operation on held-out: consult, decision, dispatch (1 per run), and write-back. View B adds the calibration runs of all three candidates and the experience-probe harness, charged to the same workload (H = 1). The shared reference computation is charged to no arm, as in V1.0.",
  consequence: "Stated before the run: with every policy operation on held-out, the autonomous arm costs its chosen arm's held-out run plus the policy overhead, so View A can pass only with zero overhead. A NOT MET from overhead alone was expected and is reported as such.",
  experience: "Experience records are keyed by the workload family's shape, never by seeds. A consult is accepted only if identity, condition, generation, and the admission tag match, and the record re-verifies from its own counts: all outcomes verified, every cell bit-exact, every probe rejected, a consistent proxy numerator, and a choice equal to the tie-break minimum of its own calibration costs. A record cannot certify itself.",
} as const;

const cell = "px-3 py-2";
const num = "px-3 py-2 font-mono";

export function VirtualSiliconV11Section() {
  const verdict = V11.verdict;
  return (
    <section id="v11-autonomous-selection" className="scroll-mt-8 space-y-5 rounded-xl border border-emerald-800 p-5" data-v11-section>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">V1.1 — Autonomous multiscale strategy selection</h2>
        <p className="rounded bg-emerald-900 px-2 py-1 text-xs font-semibold text-emerald-100" data-v11-badge>CURRENT — SOFTWARE SIMULATION</p>
        <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v11-verdict={verdict}>Verdict {verdict}</p>
      </div>
      <p className="text-sm text-zinc-300">
        The architecture chooses its own execution strategy per workload from measured cost, using the existing V0.7 cell, V0.8 Level 1 and Level 2 shape, V0.9 ledger, and V1.0 persistent memory with no new level, then feeds a verified experience record to the next workload.
        Software simulation only. Not a physical chip. Counted operations, not time.
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all font-mono text-xs">{V11.hash}</dd></div>
        <div><dt className="text-zinc-500">Fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V11.body}</dd></div>
        <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V11.seeds}</dd></div>
      </dl>
      <div className="space-y-1 text-sm text-zinc-300" data-v11-rules>
        <p>{RULES.policy}</p>
        <p>{RULES.booking}</p>
        <p className="text-amber-100">{RULES.consequence}</p>
      </div>
      <p className="text-sm font-semibold text-zinc-100" data-v11-statement>{V11.statement}</p>
      {V11.allFlat ? <p className="text-sm text-amber-100" data-v11-all-flat>The cheapest verified path did not use the hierarchy on any held-out workload.</p> : null}
      <div className="space-y-4 rounded-lg border border-emerald-700 p-4" data-v11a-section>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold text-zinc-100">Amendment A — offline policy</h3>
          <p className="rounded bg-emerald-900 px-2 py-1 text-xs font-semibold text-emerald-100" data-v11a-badge={V11A.verdict}>Amendment A: {V11A.verdict}</p>
          <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v11a-original>Original sealed V1.1: {verdict} (kept as history)</p>
        </div>
        <p className="text-sm text-zinc-300">
          A separately sealed amendment, not an edit: the original V1.1 preregistration, fixture, hash, and verdict above are unchanged. The decision is made once, offline, on its own calibration seeds and frozen per workload family before any held-out task runs.
          On held-out workloads the autonomous arm runs only the frozen path. The decision cost is a one-time amortized calibration and is not charged per workload: zero decision, consult, dispatch, or write-back operations are charged to any held-out workload. Experience is written back offline, after held-out, and booked to the one-time ledger.
        </p>
        <p className="text-sm text-amber-100" data-v11a-construction>With zero held-out decision cost and a correct choice, the autonomous arm equals the chosen fixed arm by construction. What amendment A shows is that the offline policy selects the cheapest verified path and that the choice transfers to fresh held-out seeds.</p>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-zinc-500">Amendment preregistration hash</dt><dd className="break-all font-mono text-xs">{V11A.hash}</dd></div>
          <div><dt className="text-zinc-500">Amendment fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V11A.body}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Amends</dt><dd className="break-all font-mono text-xs">{V11A.amends}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V11A.seeds}</dd></div>
        </dl>
        <p className="text-sm font-semibold text-zinc-100" data-v11a-statement>{V11A.statement}</p>
        <div className="space-y-1 text-sm text-zinc-300" data-v11a-calibration>
          <p>Frozen choices: <span className="font-mono">{V11A.frozen}</span></p>
          {V11A.calibration.map((c) => (
            <p key={c.family} data-v11a-calibration-row={c.family}>Calibration {c.family}: <span className="font-mono">{c.arms}</span>; chose {c.choice}; cost {c.cost}.</p>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm" data-v11a-held-out>
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Held-out workload</th>
                <th className={cell}>Fixed arms: numerator / per verified outcome (proxy, not market price)</th>
                <th className={cell}>Autonomous (frozen choice, zero policy ops)</th>
                <th className={cell}>Test vs best fixed</th>
                <th className={cell}>Verdict</th>
              </tr>
            </thead>
            <tbody>
              {V11A.workloads.map((w) => (
                <tr key={w.id} className="border-t border-zinc-800" data-v11a-workload={w.id}>
                  <td className={cell}>{w.id} ({w.chosen}{w.choiceIsBest ? ", equals best fixed" : `, best fixed was ${w.best}`})</td>
                  <td className={num}>{w.fixed}</td>
                  <td className={num}>{w.auto}</td>
                  <td className={num}>{w.test}</td>
                  <td className={cell}>{w.verdict}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-1 text-sm text-zinc-300" data-v11a-one-time>
          <p>One-time ledger (reported separately, not part of the per-workload test), proxy numerator {V11A.oneTimeTotal}: <span className="font-mono">{V11A.oneTime}</span>.</p>
          <p>Total cost: <span className="font-mono">{V11A.totals}</span>.</p>
          {V11A.breakEven.map((line) => (
            <p key={line} data-v11a-break-even>Break-even against {line}.</p>
          ))}
          <p data-v11a-probes>{V11A.probes}</p>
        </div>
        <p className="font-mono text-xs text-zinc-500">npm run virtual-silicon:v1.1a-benchmark · npm run check:virtual-silicon-v1.1a</p>
      </div>
      <div className="space-y-2" data-v11-choices>
        <h3 className="text-base font-semibold text-zinc-100">Per workload: consult, calibration, choice, and verdict</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Workload</th>
                <th className={cell}>Seeds (cal + held-out)</th>
                <th className={cell}>Consult</th>
                <th className={cell}>Calibration proxy numerators (bit-exact)</th>
                <th className={cell}>Calibration booked</th>
                <th className={cell}>Choice</th>
                <th className={cell}>Policy ops on held-out</th>
                <th className={cell}>Verdict</th>
              </tr>
            </thead>
            <tbody>
              {V11.workloads.map((w) => (
                <tr key={w.id} className="border-t border-zinc-800" data-v11-workload={w.id}>
                  <td className={cell}>{w.id}</td>
                  <td className={num}>{w.seeds}</td>
                  <td className={cell}>{w.consult}{w.consultSource ? ` (from ${w.consultSource})` : ""}, {w.consultOps} ops</td>
                  <td className={num}>{w.calibration.map((arm) => `${arm.id} ${arm.numerator}${arm.bitExact ? "" : " not bit-exact"}`).join("; ")}{w.calibrationBooked ? "" : " (counterfactual, not booked)"}</td>
                  <td className={num}>{w.calibrationBooked ? w.calibrationCost : `0 (avoided ${w.calibrationAvoided})`}</td>
                  <td className={cell}>{w.choice} ({w.basis}{w.choiceIsBest ? ", equals best fixed on held-out" : `, best fixed was ${w.best}`})</td>
                  <td className={num}>{w.policy}</td>
                  <td className={cell}>{w.verdict}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="space-y-2" data-v11-view-a>
        <h3 className="text-base font-semibold text-zinc-100">View A — held-out proxy numerator per arm (proxy, not market price)</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Workload</th>
                <th className={cell}>Fixed arms: numerator / per verified outcome</th>
                <th className={cell}>Autonomous (all policy ops)</th>
                <th className={cell}>Test vs best fixed</th>
                <th className={cell}>Excess over best fixed</th>
              </tr>
            </thead>
            <tbody>
              {V11.workloads.map((w) => (
                <tr key={w.id} className="border-t border-zinc-800" data-v11-view-a-row={w.id}>
                  <td className={cell}>{w.id}</td>
                  <td className={num}>{w.heldOut.map((arm) => `${arm.id} ${arm.numerator} / ${arm.proxy} (${arm.verified})`).join("; ")}</td>
                  <td className={num}>{w.autoA} / {w.autoAProxy}</td>
                  <td className={num}>{w.viewATest} {w.viewAPassed ? "passed" : "failed"}</td>
                  <td className={num}>{w.excess}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="space-y-2" data-v11-view-b>
        <h3 className="text-base font-semibold text-zinc-100">View B — total with calibration and exploration (H = 1)</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Workload</th>
                <th className={cell}>Autonomous total numerator / per verified outcome</th>
                <th className={cell}>Experience-probe harness</th>
                <th className={cell}>Pays for its exploration</th>
                <th className={cell}>Held-out instances to repay calibration</th>
              </tr>
            </thead>
            <tbody>
              {V11.workloads.map((w) => (
                <tr key={w.id} className="border-t border-zinc-800" data-v11-view-b-row={w.id}>
                  <td className={cell}>{w.id}</td>
                  <td className={num}>{w.autoB} / {w.autoBProxy}</td>
                  <td className={num}>{w.probeHarness}</td>
                  <td className={cell}>{w.pays ? "yes" : "no"}</td>
                  <td className={num}>{w.breakEven}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-v11-pooled>
          Pooled over {V11.pooled.verified} verified outcomes: autonomous View A {V11.pooled.autoA}, View B {V11.pooled.autoB}; fixed arms {V11.pooled.fixed.map((arm) => `${arm.id} ${arm.numerator}`).join(", ")}.
        </p>
      </div>
      <div className="space-y-2 text-sm text-zinc-300" data-v11-consult>
        <h3 className="text-base font-semibold text-zinc-100">Closed loop: consult and write-back effects</h3>
        <p>{RULES.experience}</p>
        {V11.workloads.map((w) => (
          <p key={w.id} data-v11-consult-row={w.id}>
            {w.id}: consult {w.consult}{w.consultSource ? ` on the record from ${w.consultSource}` : ""}; calibration would have chosen {w.wouldHaveChosen}; the consult {w.changedDecision ? "changed" : "did not change"} the decision{w.calibrationBooked ? "" : ` and avoided calibration proxy numerator ${w.calibrationAvoided}`}.
          </p>
        ))}
      </div>
      <div className="space-y-2" data-v11-probes>
        <h3 className="text-base font-semibold text-zinc-100">Experience probes</h3>
        <p className="text-sm text-zinc-300">{V11.probeTotals}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Probe</th>
                <th className={cell}>Expected</th>
                <th className={cell}>Result</th>
                <th className={cell}>Reasons</th>
              </tr>
            </thead>
            <tbody>
              {V11.probes.map((probe) => (
                <tr key={probe.id} className="border-t border-zinc-800" data-v11-probe={probe.id}>
                  <td className={cell}>{probe.id}</td>
                  <td className={cell}>{probe.expect}</td>
                  <td className={cell}>{probe.result}</td>
                  <td className={num}>{probe.reasons}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm text-zinc-400" data-v11-parity>{V11.parity}</p>
      <div className="space-y-1 text-sm" data-v11-roadmap>
        {V11_ROADMAP.map((item) => (
          <p key={item.code} className="text-zinc-300"><span className="font-mono">{item.code}</span> {item.name} — {item.mark}. {item.note}</p>
        ))}
      </div>
      <p className="text-sm text-amber-100" data-v11-boundaries>
        {SCP_STUB_LABEL} 4D-SCP stays unwired. Power needs real board. The acquisition gate stays LOCKED, 0 of 5. Software simulation only. No PHI. No clinical claims.
      </p>
      <p className="font-mono text-xs text-zinc-500">npm run virtual-silicon:v1.1-benchmark · npm run check:virtual-silicon-v1.1</p>
    </section>
  );
}
