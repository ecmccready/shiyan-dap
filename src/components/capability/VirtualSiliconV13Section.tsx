/**
 * Virtual Silicon V1.3 — Hierarchy advantage test.
 * Presentational section. The V13 object is copied from fixtures/capability/virtual-silicon-v1.3.json,
 * and the V1.3 check script regenerates it from the recorded fixture and compares it byte for byte. No engine import.
 * Software simulation only. Not a physical chip.
 */
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";

const V13 = {
  "hash": "a799b9e69ed96b18ad57bc3ddb9686804a6f0c8dfe76a3da68ab8ca099b3ed12",
  "body": "87d57e0e577dd56e69a4efc0f510946ed42d7313ad74d7cf6fdf9ab75c9ff2d2",
  "verdict": "NOT MET",
  "seeds": "13741001 to 13742405, step 12 (118 seeds; 2 calibration, 116 held out, disjoint)",
  "scale": "7 families x 192 tasks = 1344 held-out supercluster tasks (21504 cell evaluations per arm), plus 32 calibration tasks",
  "statement": "Hard requirement (a) met on shared-clusters: the frozen choice was hierarchical and beat the optimized L0 baseline strictly, even after its even share of the calibration ledger. Condition (b) failed on recurring-superclusters. Verdict: NOT MET.",
  "ledger": "Calibration and planning ledger (one-time): 781268 proxy numerator = calibration runs 768208 + signature planning 12255 + estimator 329 + consult 455 + freeze 21; amortized evenly as 781268/7 per held-out family.",
  "reductions": [
    "R1 closed-form compute on the hierarchical compute path: Yes, already: the optimized L0 baseline (flat-closed-form) uses the same closed forms on every cell. Plain flat stays as the no-formula reference. Flat therefore gets no further gain from R1 in V1.3; its numbers are the V1.0 construction unchanged.",
    "R2 direct port delivery at Level 2: Not applicable: flat has no forwarding hop. Its single feature crossing per word into the cells is kept unchanged."
  ],
  "families": [
    {
      "id": "shared-clusters",
      "suitability": "suited-L1",
      "chosen": "L1-reuse at L1 (hierarchical-v1.3-l1)",
      "estimated": "351999",
      "actual": "355338",
      "optimizedL0": "539712",
      "amortized": "7 x 355338 + 781268 = 3268634 vs 7 x 539712 = 3777984",
      "best": "hierarchical-v1.3-l1 355338",
      "a": "witness",
      "b": "not required (witness)",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 424554; hierarchical-no-memory 1105728; hierarchical-v1.3 384234; hierarchical-v1.3-l1 355338; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 / 539712; L0-recompute-loops 1043520 / 1043520; L2-delegate-recompute 577344 / 577344; L1-reuse 351999 / 355338; L2-reuse 372423 / 384234",
      "reductions": "V1.0 to V1.3 with memory: R1 15744 + R2 24576 = 40320; without memory: R1 503808 + R2 24576 = 528384",
      "rationale": "Compositional inputs: each of the four cluster positions draws its whole 4-cell input from a recurring pool of 6, and the 192 whole tasks are distinct combinations (the affine schedule is a permutation of 0..1295). Engine cost model: a flat task always pays 16 cell computations, 24 intra-cluster bond deliveries, and 4 cluster folds and aggregations, because flat has no unit boundary at which a verified record could be keyed. A Level 1 child keys its record on exactly its 16 inbound feature words and, on a verified hit, returns its committed 11-word view for the exact gates (lookup 17, gate 6, touch 1 operations) and skips its four cells, its 12 bond deliveries, its fold, and its aggregation. Level 2 still recomputes the inter-cluster routing and aggregation, which is cheap. Whole tasks never recur, so Level 2 composites cannot help; Level 1 reuse is the predicted winner."
    },
    {
      "id": "shared-clusters-wide",
      "suitability": "suited-L1",
      "chosen": "L1-reuse at L1 (hierarchical-v1.3-l1)",
      "estimated": "427704.625",
      "actual": "438564",
      "optimizedL0": "539712",
      "amortized": "7 x 438564 + 781268 = 3851216 vs 7 x 539712 = 3777984",
      "best": "hierarchical-v1.3-l1 438564",
      "a": "hierarchical choice; execution beats L0; amortized does not beat L0",
      "b": "held",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 523524; hierarchical-no-memory 1105728; hierarchical-v1.3 467460; hierarchical-v1.3-l1 438564; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 / 539712; L0-recompute-loops 1043520 / 1043520; L2-delegate-recompute 577344 / 577344; L1-reuse 427704.625 / 438564; L2-reuse 448128.625 / 467460",
      "reductions": "V1.0 to V1.3 with memory: R1 31488 + R2 24576 = 56064; without memory: R1 503808 + R2 24576 = 528384",
      "rationale": "The same compositional structure with a pool of 12 per position (still under the 32-record Level 1 capacity) on the spread residue profile, so more first sights and cross-run admissions are paid. Same cost-model reason as shared-clusters: cluster-scale recurrence is only capturable at a cluster boundary."
    },
    {
      "id": "recurring-superclusters",
      "suitability": "suited-L2",
      "chosen": "L2-reuse at L2 (hierarchical-v1.3)",
      "estimated": "454218",
      "actual": "496930",
      "optimizedL0": "539712",
      "amortized": "7 x 496930 + 781268 = 4259778 vs 7 x 539712 = 3777984",
      "best": "hierarchical-v1.3-l1 496330",
      "a": "hierarchical choice; execution beats L0; amortized does not beat L0",
      "b": "failed",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 594978; hierarchical-no-memory 1105728; hierarchical-v1.3 496930; hierarchical-v1.3-l1 496330; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 / 539712; L0-recompute-loops 1043520 / 1043520; L2-delegate-recompute 577344 / 577344; L1-reuse 454962 / 496330; L2-reuse 454218 / 496930",
      "reductions": "V1.0 to V1.3 with memory: R1 73472 + R2 24576 = 98048; without memory: R1 503808 + R2 24576 = 528384",
      "rationale": "Twelve whole supercluster tasks recur with period 12 tasks (3 epochs), across runs. Engine cost model: on top of the Level 1 savings, a Level 2 composite keyed by the four child record handles returns the 11-word Level 2 view and skips the 8 inter-cluster bond deliveries and the Level 2 aggregation. Twelve composites fit the 32-slot composite store, so Level 2 reuse is the predicted winner. Unlike the V1.1 and V1.2 repeat families (4 tasks repeating inside every epoch), the period spans epochs and the pool is three times larger."
    },
    {
      "id": "half-shared",
      "suitability": "borderline",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781268 = 4559252 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "held",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1070378; hierarchical-no-memory 1105728; hierarchical-v1.3 788650; hierarchical-v1.3-l1 759754; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 / 539712; L0-recompute-loops 1043520 / 1043520; L2-delegate-recompute 577344 / 577344; L1-reuse 699373 / 759754; L2-reuse 719797 / 788650",
      "reductions": "V1.0 to V1.3 with memory: R1 257152 + R2 24576 = 281728; without memory: R1 503808 + R2 24576 = 528384",
      "rationale": "Two cluster positions draw from a pool of 4; the other two are new on every task. About half of all child lookups can hit, near the break-even point implied by the V1.2 measurements (a miss costs a record write and lookup on top of compute). Declared borderline: the estimator decides, and no direction is claimed."
    },
    {
      "id": "capacity-thrash",
      "suitability": "not-suited",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781268 = 4559252 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "held",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1281838; hierarchical-no-memory 1105728; hierarchical-v1.3 910894; hierarchical-v1.3-l1 895066; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 / 539712; L0-recompute-loops 1043520 / 1043520; L2-delegate-recompute 577344 / 577344; L1-reuse 1081068 / 895066; L2-reuse 1101492 / 910894",
      "reductions": "V1.0 to V1.3 with memory: R1 346368 + R2 24576 = 370944; without memory: R1 503808 + R2 24576 = 528384",
      "rationale": "Each position cycles through 40 inputs in a fixed order. The Level 1 store holds 32 records per child slot with least-recently-used eviction, so every input is evicted before it returns and every lookup misses (and the 40 whole-task composites overflow the 32-slot composite store the same way). Hierarchy should not help: memory pays lookups and writes for nothing."
    },
    {
      "id": "local-repeat",
      "suitability": "not-suited",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781268 = 4559252 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "held",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1423434; hierarchical-no-memory 1105728; hierarchical-v1.3 895050; hierarchical-v1.3-l1 880938; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 / 539712; L0-recompute-loops 1043520 / 1043520; L2-delegate-recompute 577344 / 577344; L1-reuse 1081068 / 880938; L2-reuse 1101492 / 895050",
      "reductions": "V1.0 to V1.3 with memory: R1 503808 + R2 24576 = 528384; without memory: R1 503808 + R2 24576 = 528384",
      "rationale": "Purely local recurrence: individual cells recur (each cell slot draws from a pool of 4 inputs), but the 4-cell combination inside a cluster never repeats (each cluster position's schedule is a permutation of 0..255). A Level 1 record is keyed on all 16 inbound words of its cluster, so no Level 1 or Level 2 lookup can hit. Hierarchy should not help."
    },
    {
      "id": "no-repeat",
      "suitability": "not-suited",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781268 = 4559252 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "held",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1423434; hierarchical-no-memory 1105728; hierarchical-v1.3 895050; hierarchical-v1.3-l1 880938; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 / 539712; L0-recompute-loops 1043520 / 1043520; L2-delegate-recompute 577344 / 577344; L1-reuse 1081068 / 880938; L2-reuse 1101492 / 895050",
      "reductions": "V1.0 to V1.3 with memory: R1 503808 + R2 24576 = 528384; without memory: R1 503808 + R2 24576 = 528384",
      "rationale": "All 192 tasks and all 768 cluster inputs are new. Memory has nothing to hit; hierarchy should not help."
    }
  ],
  "requirementA": "MET on shared-clusters (amortized view); execution view: shared-clusters, shared-clusters-wide, recurring-superclusters",
  "conditionB": "NOT MET (execution view); amortized view NOT MET",
  "aggregate": "adaptive 3449680 (with calibration 4230948); flat 7304640, flat-closed-form 3777984, hierarchical-no-memory 7740096, hierarchical-v1.0 6742140, hierarchical-v1.3 4838268, hierarchical-v1.3-l1 4706928, hierarchical-v1.3-no-memory 4041408 (1344 verified outcomes each)",
  "gates": "adaptiveIdenticalToFixedRun pass; bitExactEveryArm pass; calibrationCounted pass; everyFamilyAdmitted pass; noPrivateChildReads pass; probesRejected100 pass; reductionsAccounted pass; repeatRunsIdentical pass; v10Parity pass"
} as const;

/** V1.3 amendment A, copied from fixtures/capability/virtual-silicon-v1.3-amendment-a.json; the amendment check regenerates and compares it. */
const V13A = {
  "hash": "20d3ba4642af29afcf0070e6e87481812ac1d85a80fd3d3b7cae95308b141271",
  "body": "86d6c8d1a39f6935ff3a7e31ecf0c11347b24eb2265a5509a528fc4b03c353b9",
  "verdict": "MET",
  "originalVerdict": "NOT MET",
  "original": "The original V1.3 (preregistration a799b9e69ed96b18ad57bc3ddb9686804a6f0c8dfe76a3da68ab8ca099b3ed12, fixture 87d57e0e577dd56e69a4efc0f510946ed42d7313ad74d7cf6fdf9ab75c9ff2d2, commit 7975707c69ed877925041cbc4e5b63b67a398520) is NOT MET and stays so as history: condition (b) failed on recurring-superclusters, where the frozen L2-reuse cost 496930 against the best fixed arm hierarchical-v1.3-l1 at 496330, a miss of 600.",
  "seeds": "13851001 to 13852405, step 12 (118 seeds; 2 calibration, 116 held out, disjoint, never used before)",
  "statement": "Requirement (a) met on shared-clusters (amortized view, strict). Condition (b) held on every family (execution view). On recurring-superclusters the sharper estimate separated L1 from L2 by 600 (tau 0) and froze L1-reuse; the fresh-seed overhead D_actual was 600 against the measured 600 (separation confirmed). Verdict: MET. The original V1.3 stays NOT MET.",
  "ledger": "Calibration and planning ledger (one-time): 781555 proxy numerator = calibration runs 768208 + signature planning 12255 + D_f derivation 231 + estimator 357 + consult 483 + freeze 21; amortized evenly as 781555/7 per held-out family.",
  "constants": "Measured constants D_f (Level 2 overhead of composites over Level 1 reuse, from the original V1.3 fixture): shared-clusters 28896; shared-clusters-wide 28896; recurring-superclusters 600; half-shared 28896; capacity-thrash 15828; local-repeat 14112; no-repeat 14112. These come from V1.3's held-out results; the amendment's own evidence is the fresh-seed run.",
  "tolerance": "Tolerance tau = 0. Tolerance tau = 0 proxy units, the largest L1-vs-L2 overhead discrepancy the original V1.3 run recorded between instances that share a declared schedule but not seeds: calibrate-compact vs calibrate-spread (same declared schedule, different seeds and residue profile): 1224 vs 1224, discrepancy 0; local-repeat vs no-repeat (same store behaviour: every Level 1 and Level 2 proposal is a first sight; different seeds, rules and residue profile): 14112 vs 14112, discrepancy 0. The sharper estimate's only error source on fresh seeds is seed dependence of the per-family overhead D_f, and that is what these pairs measure. Not used, and stated so a reader can weigh it: capacity-thrash vs local-repeat (same workload signature, different schedules) differ by 1716 (15828 vs 14112), which is why D_f is per family rather than per signature; and the original calibration-based composite term erred by 8472 on shared-clusters, 8472 on shared-clusters-wide, 1344 on recurring-superclusters, 8472 on half-shared, 4596 on capacity-thrash, 6312 on local-repeat, 6312 on no-repeat in the L1-vs-L2 difference, the error this amendment replaces (it is the error of the old estimator, not of the sharper one). No extra margin is added, because any margin not measured would be a free parameter.",
  "separation": "recurring-superclusters: estimated L1-vs-L2 gap 600 against tau 0; measured D_f 600, fresh-seed D_actual 600; separation confirmed.",
  "families": [
    {
      "id": "shared-clusters",
      "suitability": "suited-L1",
      "chosen": "L1-reuse at L1 (hierarchical-v1.3-l1)",
      "estimated": "351999",
      "actual": "355338",
      "optimizedL0": "539712",
      "amortized": "7 x 355338 + 781555 = 3268921 vs 7 x 539712 = 3777984",
      "best": "hierarchical-v1.3-l1 355338",
      "a": "witness",
      "b": "execution held; amortized failed",
      "separation": "D_f 28896, D_actual 28896, gap 28896, confirmed",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 424554; hierarchical-no-memory 1105728; hierarchical-v1.3 384234; hierarchical-v1.3-l1 355338; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 (V1.3 rule 539712) / 539712; L0-recompute-loops 1043520 (V1.3 rule 1043520) / 1043520; L2-delegate-recompute 577344 (V1.3 rule 577344) / 577344; L1-reuse 351999 (V1.3 rule 351999) / 355338; L2-reuse 380895 (V1.3 rule 372423) / 384234"
    },
    {
      "id": "shared-clusters-wide",
      "suitability": "suited-L1",
      "chosen": "L1-reuse at L1 (hierarchical-v1.3-l1)",
      "estimated": "427704.625",
      "actual": "438564",
      "optimizedL0": "539712",
      "amortized": "7 x 438564 + 781555 = 3851503 vs 7 x 539712 = 3777984",
      "best": "hierarchical-v1.3-l1 438564",
      "a": "hierarchical choice; execution beats L0; amortized does not beat L0",
      "b": "execution held; amortized failed",
      "separation": "D_f 28896, D_actual 28896, gap 28896, confirmed",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 523524; hierarchical-no-memory 1105728; hierarchical-v1.3 467460; hierarchical-v1.3-l1 438564; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 (V1.3 rule 539712) / 539712; L0-recompute-loops 1043520 (V1.3 rule 1043520) / 1043520; L2-delegate-recompute 577344 (V1.3 rule 577344) / 577344; L1-reuse 427704.625 (V1.3 rule 427704.625) / 438564; L2-reuse 456600.625 (V1.3 rule 448128.625) / 467460"
    },
    {
      "id": "recurring-superclusters",
      "suitability": "suited-L2",
      "chosen": "L1-reuse at L1 (hierarchical-v1.3-l1)",
      "estimated": "454962",
      "actual": "496330",
      "optimizedL0": "539712",
      "amortized": "7 x 496330 + 781555 = 4255865 vs 7 x 539712 = 3777984",
      "best": "hierarchical-v1.3-l1 496330",
      "a": "hierarchical choice; execution beats L0; amortized does not beat L0",
      "b": "execution held; amortized failed",
      "separation": "D_f 600, D_actual 600, gap 600, confirmed",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 594978; hierarchical-no-memory 1105728; hierarchical-v1.3 496930; hierarchical-v1.3-l1 496330; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 (V1.3 rule 539712) / 539712; L0-recompute-loops 1043520 (V1.3 rule 1043520) / 1043520; L2-delegate-recompute 577344 (V1.3 rule 577344) / 577344; L1-reuse 454962 (V1.3 rule 454962) / 496330; L2-reuse 455562 (V1.3 rule 454218) / 496930"
    },
    {
      "id": "half-shared",
      "suitability": "borderline",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781555 = 4559539 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "execution held; amortized failed",
      "separation": "D_f 28896, D_actual 28896, gap 28896, pair not deciding",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1070378; hierarchical-no-memory 1105728; hierarchical-v1.3 788650; hierarchical-v1.3-l1 759754; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 (V1.3 rule 539712) / 539712; L0-recompute-loops 1043520 (V1.3 rule 1043520) / 1043520; L2-delegate-recompute 577344 (V1.3 rule 577344) / 577344; L1-reuse 699373 (V1.3 rule 699373) / 759754; L2-reuse 728269 (V1.3 rule 719797) / 788650"
    },
    {
      "id": "capacity-thrash",
      "suitability": "not-suited",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781555 = 4559539 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "execution held; amortized failed",
      "separation": "D_f 15828, D_actual 15828, gap 15828, pair not deciding",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1281838; hierarchical-no-memory 1105728; hierarchical-v1.3 910894; hierarchical-v1.3-l1 895066; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 (V1.3 rule 539712) / 539712; L0-recompute-loops 1043520 (V1.3 rule 1043520) / 1043520; L2-delegate-recompute 577344 (V1.3 rule 577344) / 577344; L1-reuse 1081068 (V1.3 rule 1081068) / 895066; L2-reuse 1096896 (V1.3 rule 1101492) / 910894"
    },
    {
      "id": "local-repeat",
      "suitability": "not-suited",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781555 = 4559539 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "execution held; amortized failed",
      "separation": "D_f 14112, D_actual 14112, gap 14112, pair not deciding",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1423434; hierarchical-no-memory 1105728; hierarchical-v1.3 895050; hierarchical-v1.3-l1 880938; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 (V1.3 rule 539712) / 539712; L0-recompute-loops 1043520 (V1.3 rule 1043520) / 1043520; L2-delegate-recompute 577344 (V1.3 rule 577344) / 577344; L1-reuse 1081068 (V1.3 rule 1081068) / 880938; L2-reuse 1095180 (V1.3 rule 1101492) / 895050"
    },
    {
      "id": "no-repeat",
      "suitability": "not-suited",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "amortized": "7 x 539712 + 781555 = 4559539 vs 7 x 539712 = 3777984",
      "best": "flat-closed-form 539712",
      "a": "L0 choice; execution does not beat L0; amortized does not beat L0",
      "b": "execution held; amortized failed",
      "separation": "D_f 14112, D_actual 14112, gap 14112, pair not deciding",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1423434; hierarchical-no-memory 1105728; hierarchical-v1.3 895050; hierarchical-v1.3-l1 880938; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute 539712 (V1.3 rule 539712) / 539712; L0-recompute-loops 1043520 (V1.3 rule 1043520) / 1043520; L2-delegate-recompute 577344 (V1.3 rule 577344) / 577344; L1-reuse 1081068 (V1.3 rule 1081068) / 880938; L2-reuse 1095180 (V1.3 rule 1101492) / 895050"
    }
  ],
  "requirementA": "MET on shared-clusters (amortized view); execution view: shared-clusters, shared-clusters-wide, recurring-superclusters",
  "conditionB": "MET on every family (execution view); amortized view NOT MET",
  "aggregate": "adaptive 3449080 (with calibration 4230635); flat 7304640, flat-closed-form 3777984, hierarchical-no-memory 7740096, hierarchical-v1.0 6742140, hierarchical-v1.3 4838268, hierarchical-v1.3-l1 4706928, hierarchical-v1.3-no-memory 4041408 (1344 verified outcomes each)",
  "gates": "adaptiveIdenticalToFixedRun pass; bitExactEveryArm pass; calibrationCounted pass; everyFamilyAdmitted pass; noPrivateChildReads pass; originalV13Unchanged pass; probesRejected100 pass; reductionsAccounted pass; repeatRunsIdentical pass; v10Parity pass"
} as const;

const ACTIONS = [
  "L0-recompute: execute at Level 0 with the V1.0 closed-form formulas (flat-closed-form, the optimized L0 baseline).",
  "L0-recompute-loops: execute at Level 0 with the original loops (plain flat).",
  "L2-delegate-recompute: delegate through Level 2 and Level 1 and recompute every cell, no memory, with R1 and R2 (hierarchical-v1.3-no-memory).",
  "L1-reuse: reuse verified Level 1 records, no composites, with R1 and R2 (hierarchical-v1.3-l1).",
  "L2-reuse: reuse verified Level 1 records and Level 2 composites, with R1 and R2 (hierarchical-v1.3).",
] as const;

const V13_ROADMAP = [
  { code: "V1.2", name: "Probabilistic multiscale autonomy", mark: "RECORDED", note: "Kept as history with amendment A." },
  { code: "V1.3", name: "Hierarchy advantage test", mark: "CURRENT", note: "This section." },
  { code: "V1.4", name: "Hardware correspondence", mark: "PROPOSED", note: "Renumbered from V1.3. Power needs real board." },
] as const;

export function VirtualSiliconV13Section() {
  const verdict = V13.verdict;
  return (
    <section id="v13-hierarchy-advantage" className="scroll-mt-8 space-y-5 rounded-xl border border-emerald-800 p-5" data-v13-section>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">V1.3 — Hierarchy advantage test</h2>
        <p className="rounded bg-emerald-900 px-2 py-1 text-xs font-semibold text-emerald-100" data-v13-badge>CURRENT — SOFTWARE SIMULATION</p>
        <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v13-verdict={verdict}>Verdict {verdict}</p>
      </div>
      <p className="text-sm text-zinc-300">
        Can the existing hierarchy beat the optimized Level 0 baseline (flat + V1.0 closed-form formulas) where its structure has an advantage? Same Level 0 cell, Level 1 cluster and Level 2 supercluster as V0.7 to V1.2; no new geometry and no new level.
        Two declared cost reductions run inside the hierarchy, a frozen scale-selection policy picks one action per family from calibration and a workload signature, and every calibration and planning operation is counted. Software simulation only. Not a physical chip. Counted operations, not time.
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all font-mono text-xs">{V13.hash}</dd></div>
        <div><dt className="text-zinc-500">Fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V13.body}</dd></div>
        <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V13.seeds}</dd></div>
        <div className="sm:col-span-2"><dt className="text-zinc-500">Scale</dt><dd className="text-xs">{V13.scale}</dd></div>
      </dl>
      <div className="space-y-1 text-sm text-zinc-300" data-v13-reductions>
        <p className="font-semibold text-zinc-100">Cost reductions and the optimized L0 baseline</p>
        {V13.reductions.map((line) => <p key={line} className="text-zinc-400">{line}</p>)}
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v13-rules>
        {ACTIONS.map((line) => <p key={line} className="text-zinc-400">{line}</p>)}
        <p>(a) At least one family where the frozen choice is hierarchical and C_adaptive is strictly below the optimized L0 baseline, including the even share for that family of the calibration ledger. (b) On every other family, C_adaptive is at most the best of seven fixed arms. Proxy numerator = software ops + 2 x memory ops (proxy, not market price).</p>
      </div>
      <p className="text-sm font-semibold text-zinc-100" data-v13-statement>{V13.statement}</p>
      <p className="text-sm text-amber-100" data-v13-ledger>{V13.ledger}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-left text-sm" data-v13-choices>
          <thead className="text-zinc-500">
            <tr><th className="py-1 pr-3">Family</th><th className="pr-3">Declared</th><th className="pr-3">Frozen choice</th><th className="pr-3">Estimated</th><th className="pr-3">Actual</th><th className="pr-3">Optimized L0</th><th className="pr-3">Best fixed</th><th className="pr-3">(a)</th><th>(b)</th></tr>
          </thead>
          <tbody>
            {V13.families.map((w) => (
              <tr key={w.id} className="border-t border-zinc-800" data-v13-family={w.id}>
                <td className="py-1 pr-3 font-mono">{w.id}</td>
                <td className="pr-3">{w.suitability}</td>
                <td className="pr-3">{w.chosen}</td>
                <td className="pr-3 font-mono">{w.estimated}</td>
                <td className="pr-3 font-mono">{w.actual}</td>
                <td className="pr-3 font-mono">{w.optimizedL0}</td>
                <td className="pr-3 font-mono">{w.best}</td>
                <td className="pr-3">{w.a}</td>
                <td>{w.b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-2 text-sm text-zinc-300" data-v13-detail>
        {V13.families.map((w) => (
          <div key={w.id} className="space-y-1 rounded border border-zinc-800 p-2" data-v13-detail-row={w.id}>
            <p><span className="font-mono">{w.id}</span>: {w.rationale}</p>
            <p className="font-mono text-xs text-zinc-400">All arms: {w.arms}</p>
            <p className="font-mono text-xs text-zinc-400">Estimated / actual per action: {w.estimates}</p>
            <p className="font-mono text-xs text-zinc-400">Amortized view: {w.amortized}</p>
            <p className="font-mono text-xs text-zinc-400">{w.reductions}</p>
          </div>
        ))}
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v13-aggregate>
        <p data-v13-requirement-a>Hard requirement (a): {V13.requirementA}</p>
        <p data-v13-condition-b>Condition (b): {V13.conditionB}</p>
        <p className="font-mono text-xs" data-v13-totals>{V13.aggregate}</p>
        <p className="font-mono text-xs" data-v13-gates>{V13.gates}</p>
      </div>
      <div className="space-y-3 rounded-lg border border-sky-800 p-4" id="v13a-measured-separation" data-v13a-block>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xl font-semibold">V1.3 amendment A — measured L1-vs-L2 separation</h3>
          <p className="rounded bg-sky-900 px-2 py-1 text-xs font-semibold text-sky-100" data-v13a-verdict={V13A.verdict}>Amendment verdict {V13A.verdict}</p>
          <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v13a-original-verdict={V13A.originalVerdict}>Original V1.3 stays {V13A.originalVerdict}</p>
        </div>
        <p className="text-sm text-zinc-300" data-v13a-original>{V13A.original}</p>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-zinc-500">Amendment preregistration hash</dt><dd className="break-all font-mono text-xs">{V13A.hash}</dd></div>
          <div><dt className="text-zinc-500">Amendment fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V13A.body}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V13A.seeds}</dd></div>
        </dl>
        <p className="text-sm text-amber-100" data-v13a-constants>{V13A.constants}</p>
        <p className="text-xs text-zinc-400" data-v13a-tolerance>{V13A.tolerance}</p>
        <p className="text-sm text-zinc-300" data-v13a-replication>Same R1 and R2, same seven families and rationales, same scale and arms, same calibration charging; only the Level 2 composite term of the estimate changed. Because the costs are operation counts of the declared schedule, the fresh-seed numbers can reproduce the original ones; where they do, this is a replication that the measured separation carries to new data, not a new workload discovery.</p>
        <p className="text-sm font-semibold text-zinc-100" data-v13a-statement>{V13A.statement}</p>
        <p className="text-sm text-zinc-300" data-v13a-separation>Separation: {V13A.separation}</p>
        <p className="text-sm text-amber-100" data-v13a-ledger>{V13A.ledger}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm" data-v13a-choices>
            <thead className="text-zinc-500">
              <tr><th className="py-1 pr-3">Family</th><th className="pr-3">Frozen choice</th><th className="pr-3">Estimated</th><th className="pr-3">Actual</th><th className="pr-3">Optimized L0</th><th className="pr-3">Best fixed</th><th className="pr-3">(a)</th><th className="pr-3">(b)</th><th>L1 vs L2</th></tr>
            </thead>
            <tbody>
              {V13A.families.map((w) => (
                <tr key={w.id} className="border-t border-zinc-800" data-v13a-family={w.id}>
                  <td className="py-1 pr-3 font-mono">{w.id}</td>
                  <td className="pr-3">{w.chosen}</td>
                  <td className="pr-3 font-mono">{w.estimated}</td>
                  <td className="pr-3 font-mono">{w.actual}</td>
                  <td className="pr-3 font-mono">{w.optimizedL0}</td>
                  <td className="pr-3 font-mono">{w.best}</td>
                  <td className="pr-3">{w.a}</td>
                  <td className="pr-3">{w.b}</td>
                  <td className="font-mono text-xs">{w.separation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-2 text-sm text-zinc-300" data-v13a-detail>
          {V13A.families.map((w) => (
            <div key={w.id} className="space-y-1 rounded border border-zinc-800 p-2" data-v13a-detail-row={w.id}>
              <p className="font-mono text-xs text-zinc-400">{w.id} all arms: {w.arms}</p>
              <p className="font-mono text-xs text-zinc-400">Estimated / actual per action: {w.estimates}</p>
              <p className="font-mono text-xs text-zinc-400">Amortized view: {w.amortized}</p>
            </div>
          ))}
        </div>
        <div className="space-y-1 text-sm text-zinc-300" data-v13a-aggregate>
          <p>Requirement (a): {V13A.requirementA}</p>
          <p>Condition (b): {V13A.conditionB}</p>
          <p className="font-mono text-xs">{V13A.aggregate}</p>
          <p className="font-mono text-xs">{V13A.gates}</p>
        </div>
      </div>
      <div className="space-y-1 text-sm" data-v13-roadmap>
        {V13_ROADMAP.map((item) => (
          <p key={item.code}><span className="font-mono">{item.code}</span> {item.name} — <span className="font-semibold">{item.mark}</span>. {item.note}</p>
        ))}
      </div>
      <p className="text-sm text-amber-100" data-v13-boundaries>
        {SCP_STUB_LABEL} Power: needs real board. Acquisition gate: LOCKED, 0 of 5. No PHI. No clinical claims. Level 4 is not written. Proxy, not market price.
      </p>
    </section>
  );
}
