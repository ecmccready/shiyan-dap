/**
 * Virtual Silicon V1.4 — scaled L1 advantage and genuine L2 test.
 * Every number is copied from fixtures/capability/virtual-silicon-v1.4.json; the V1.4 check compares them.
 * Software simulation only. Not a physical chip. Counted operations, not time.
 */
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";

const V14 = {
  "hash": "b1d68088766d8903ce1d4230843e1552a62ec9f353675a198c3e567887a5f419",
  "body": "381a7a9315da9c2e293dbe4c863d49523831ffbf3d2d1106aaefbf622194af72",
  "verdict": "MET",
  "seeds": "14071001 to 14072525, step 12 (128 seeds; 2 calibration, 126 held out, disjoint, never used before)",
  "scale": "8 families, 2496 held-out tasks; run shapes (runs x epochs of 4 tasks): shared-clusters-scaled 4 x 48 = 768; recurring-superclusters-long-runs 3 x 32 = 384; recurring-superclusters-interleaved 2 x 48 = 384; recurring-superclusters-short-runs 12 x 4 = 192; sliding-window 3 x 16 = 192; mixed-recurrence 3 x 16 = 192; capacity-thrash-48 3 x 16 = 192; no-repeat-long 2 x 24 = 192",
  "statement": "(a) MET: shared-clusters-scaled chose L1-reuse, 1020740 vs optimized L0 2158848 (amortized 8 x 1020740 + 835322 = 9001242 vs 17270784). (b) MET on recurring-superclusters-long-runs, recurring-superclusters-interleaved: recurring-superclusters-long-runs chose L2-reuse, L2 696130 vs L1 705322 vs optimized L0 1079424; recurring-superclusters-interleaved chose L2-reuse, L2 550120 vs L1 565216 vs optimized L0 1079424. (c) MET on the 5 other families (execution view; on all 8 families: held). Verdict: MET.",
  "ledger": "Calibration and planning ledger (one-time): 835322 proxy numerator = calibration runs 768208 + plan replays 65568 + price derivation 266 + estimator 496 + consult 760 + freeze 24; amortized evenly as 835322/8 per held-out family.",
  "v13Loss": "V1.3 recurring-superclusters (12 whole tasks, period 3 epochs, 3 runs x 16 epochs): L2 minus L1 = 12 x 105 + 24 x 207 + 12 x 66 + 24 x 30 + 140 x -51 = 600 (composite first sights (miss), cross-run composite admissions, composite persistence writes, composite image loads, within-run composite hits). The two arms pay identical Level 1 costs (children are looked up either way). A cross-run admission (207) costs more than a first sight (105), so with only 16 epochs per run each composite earned 3.9 within-run hits per paid sight, at 51 saved per hit, which did not cover the per-run costs. Separately, 16 tasks ran in compute-only mode in both arms because a 12-task period across 3 epochs puts the first-epoch hit rate below the controller's one-quarter threshold.",
  "tolerance": "Tolerance tau = 0 proxy units, measured as the estimator's largest L2-minus-L1 gap error on the seven recorded V1.3 families. Largest estimate error on any action of any V1.4 family: 0.",
  "families": [
    {
      "id": "shared-clusters-scaled",
      "suitability": "suited-L1",
      "role": "scaled Level 1 family (success condition a)",
      "shape": "4 x 48 (768 tasks)",
      "chosen": "L1-reuse at L1 (hierarchical-v1.3-l1)",
      "predicted": "L1-reuse",
      "estimated": "1020740",
      "actual": "1020740",
      "optimizedL0": "2158848",
      "l1": "1020740",
      "l2": "1114916",
      "best": "hierarchical-v1.3-l1 1020740",
      "gap": "L2 - L1 estimated 94176, actual 94176 (confirmed)",
      "amortized": "8 x 1020740 + 835322 = 9001242 vs 8 x 2158848 = 17270784",
      "condition": "(a) witness",
      "views": "vs optimized L0: execution beats, amortized beats; L2 vs L1 L2 not cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "V1.3's shared-clusters, scaled: 768 tasks instead of 192 (4 runs instead of 3, 48 epochs per run instead of 16), same pool of 6 whole 4-cell inputs per cluster position, same affine schedule (a permutation of 0..1295, so all 768 whole tasks are distinct). What scales is the number of verified Level 1 hits per first sight: each of the 24 cluster inputs is computed once and then reused by up to 127 later tasks per run, and the one-time costs (probe harness, first sights, persistence, cross-run admissions) are spread over 4x the work. Level 2 cannot help: whole tasks never recur, so every composite is a miss that costs a handle read, lookup and write. Prediction: L1-reuse < flat-closed-form.",
      "arms": "flat-closed-form 2158848; flat 4174080; hierarchical-v1.0 1228964; hierarchical-no-memory 4422912; hierarchical-v1.3 1114916; hierarchical-v1.3-l1 1020740; hierarchical-v1.3-no-memory 2309376",
      "estimates": "L0-recompute predicted 2158848 / estimated 2158848 / actual 2158848; L0-recompute-loops predicted 4174080 / estimated 4174080 / actual 4174080; L2-delegate-recompute predicted 2309376 / estimated 2309376 / actual 2309376; L1-reuse predicted 1020740 / estimated 1020740 / actual 1020740; L2-reuse predicted 1114916 / estimated 1114916 / actual 1114916"
    },
    {
      "id": "recurring-superclusters-long-runs",
      "suitability": "suited-L2",
      "role": "Level 2 family 1: the V1.3 composite pool with twice the run length",
      "shape": "3 x 32 (384 tasks)",
      "chosen": "L2-reuse at L2 (hierarchical-v1.3)",
      "predicted": "L2-reuse",
      "estimated": "696130",
      "actual": "696130",
      "optimizedL0": "1079424",
      "l1": "705322",
      "l2": "696130",
      "best": "hierarchical-v1.3 696130",
      "gap": "L2 - L1 estimated -9192, actual -9192 (confirmed)",
      "amortized": "8 x 696130 + 835322 = 6404362 vs 8 x 1079424 = 8635392",
      "condition": "(b) witness; c held",
      "views": "vs optimized L0: execution beats, amortized beats; L2 vs L1 L2 cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "The same twelve whole tasks with the same period (12 tasks, 3 epochs) as V1.3's recurring-superclusters, but each run is 32 epochs instead of 16. Structural reason from the engine cost model: the inter-cluster bond deliveries (48 operations) and the Level 2 aggregation (63) depend jointly on all four cluster views, so Level 1 reuse must redo them on every task; a composite hit skips them at a memory price of 60, a net saving of 51 per hit. Against that, each composite pays per run: a miss (105) or a cross-run admission (207, worse than a miss), plus persistence (66) and load (30). V1.3 ran 16 epochs per run, so each composite earned only about 4 within-run hits per run, not enough. Doubling the run length doubles the within-run hits while the per-run composite costs stay fixed.",
      "arms": "flat-closed-form 1079424; flat 2087040; hierarchical-v1.0 818754; hierarchical-no-memory 2211456; hierarchical-v1.3 696130; hierarchical-v1.3-l1 705322; hierarchical-v1.3-no-memory 1154688",
      "estimates": "L0-recompute predicted 1079424 / estimated 1079424 / actual 1079424; L0-recompute-loops predicted 2087040 / estimated 2087040 / actual 2087040; L2-delegate-recompute predicted 1154688 / estimated 1154688 / actual 1154688; L1-reuse predicted 705322 / estimated 705322 / actual 705322; L2-reuse predicted 696130 / estimated 696130 / actual 696130"
    },
    {
      "id": "recurring-superclusters-interleaved",
      "suitability": "suited-L2",
      "role": "Level 2 family 2: a new order, fewer and longer runs",
      "shape": "2 x 48 (384 tasks)",
      "chosen": "L2-reuse at L2 (hierarchical-v1.3)",
      "predicted": "L2-reuse",
      "estimated": "550120",
      "actual": "550120",
      "optimizedL0": "1079424",
      "l1": "565216",
      "l2": "550120",
      "best": "hierarchical-v1.3 550120",
      "gap": "L2 - L1 estimated -15096, actual -15096 (confirmed)",
      "amortized": "8 x 550120 + 835322 = 5236282 vs 8 x 1079424 = 8635392",
      "condition": "(b) witness; c held",
      "views": "vs optimized L0: execution beats, amortized beats; L2 vs L1 L2 cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "Eight whole tasks visited in the stride-5 order 0, 5, 2, 7, 4, 1, 6, 3 (period 8 tasks, 2 epochs), on the spread profile, in 2 runs of 48 epochs. Same structural reason as long-runs: a whole-task pool small enough to fit the composite store, recurring within the controller's two-epoch warm-up so Level 1 stays in reuse mode, with many within-run composite hits per composite (about 23 per run) against fixed per-run composite costs, and only one cross-run admission per composite.",
      "arms": "flat-closed-form 1079424; flat 2087040; hierarchical-v1.0 641256; hierarchical-no-memory 2211456; hierarchical-v1.3 550120; hierarchical-v1.3-l1 565216; hierarchical-v1.3-no-memory 1154688",
      "estimates": "L0-recompute predicted 1079424 / estimated 1079424 / actual 1079424; L0-recompute-loops predicted 2087040 / estimated 2087040 / actual 2087040; L2-delegate-recompute predicted 1154688 / estimated 1154688 / actual 1154688; L1-reuse predicted 565216 / estimated 565216 / actual 565216; L2-reuse predicted 550120 / estimated 550120 / actual 550120"
    },
    {
      "id": "recurring-superclusters-short-runs",
      "suitability": "not-suited",
      "role": "Level 2 control: same structure, run shape against it",
      "shape": "12 x 4 (192 tasks)",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "predicted": "L0-recompute",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "l1": "701172",
      "l2": "711720",
      "best": "flat-closed-form 539712",
      "gap": "L2 - L1 estimated 10548, actual 10548 (pair not deciding)",
      "amortized": "8 x 539712 + 835322 = 5153018 vs 8 x 539712 = 4317696",
      "condition": "(c) held",
      "views": "vs optimized L0: execution does not beat, amortized does not beat; L2 vs L1 L2 not cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "Six whole tasks recur (period 6), but in 12 short runs of 4 epochs. The same cost model predicts the opposite of the long-run families: each composite earns about 1 to 2 within-run hits per run but pays a cross-run admission, a load, and a persistence share on every one of the 11 later runs, so Level 2 should lose to Level 1. Every run also pays a fresh Level 1 load and controller warm-up, and the memory arms pay the probe harness, so on 192 tasks optimized Level 0 is predicted cheapest overall. Declared before running as the control that Level 2 must lose when its structural condition is absent.",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 752040; hierarchical-no-memory 1105728; hierarchical-v1.3 711720; hierarchical-v1.3-l1 701172; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute predicted 539712 / estimated 539712 / actual 539712; L0-recompute-loops predicted 1043520 / estimated 1043520 / actual 1043520; L2-delegate-recompute predicted 577344 / estimated 577344 / actual 577344; L1-reuse predicted 701172 / estimated 701172 / actual 701172; L2-reuse predicted 711720 / estimated 711720 / actual 711720"
    },
    {
      "id": "sliding-window",
      "suitability": "borderline",
      "role": "new shape: drifting cluster inputs",
      "shape": "3 x 16 (192 tasks)",
      "chosen": "L1-reuse at L1 (hierarchical-v1.3-l1)",
      "predicted": "L1-reuse",
      "estimated": "435498",
      "actual": "435498",
      "optimizedL0": "539712",
      "l1": "435498",
      "l2": "449130",
      "best": "hierarchical-v1.3-l1 435498",
      "gap": "L2 - L1 estimated 13632, actual 13632 (confirmed)",
      "amortized": "8 x 435498 + 835322 = 4319306 vs 8 x 539712 = 4317696",
      "condition": "(c) held",
      "views": "vs optimized L0: execution beats, amortized does not beat; L2 vs L1 L2 not cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "Each cluster position draws from a window of 4 inputs that slides forward by one input every 8 tasks, retiring the oldest; positions are phase-shifted so whole tasks rarely recur. Level 1 sees moderate reuse with a steady stream of first sights; Level 2 composites mostly miss. Declared borderline: the estimator decides.",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 544554; hierarchical-no-memory 1105728; hierarchical-v1.3 449130; hierarchical-v1.3-l1 435498; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute predicted 539712 / estimated 539712 / actual 539712; L0-recompute-loops predicted 1043520 / estimated 1043520 / actual 1043520; L2-delegate-recompute predicted 577344 / estimated 577344 / actual 577344; L1-reuse predicted 435498 / estimated 435498 / actual 435498; L2-reuse predicted 449130 / estimated 449130 / actual 449130"
    },
    {
      "id": "mixed-recurrence",
      "suitability": "borderline",
      "role": "new shape: three kinds of recurrence in one task",
      "shape": "3 x 16 (192 tasks)",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "predicted": "L0-recompute",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "l1": "562138",
      "l2": "591034",
      "best": "flat-closed-form 539712",
      "gap": "L2 - L1 estimated 28896, actual 28896 (pair not deciding)",
      "amortized": "8 x 539712 + 835322 = 5153018 vs 8 x 539712 = 4317696",
      "condition": "(c) held",
      "views": "vs optimized L0: execution does not beat, amortized does not beat; L2 vs L1 L2 not cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "Positions 0 and 1 draw compositionally from pools of 6 (affine schedule over 36 pairs), position 2 cycles through 5 inputs, position 3 is new on every task. Three of four child lookups can hit, one always misses, and whole tasks never recur. Declared borderline: near the Level 1 break-even, the estimator decides between Level 0 and Level 1.",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 752714; hierarchical-no-memory 1105728; hierarchical-v1.3 591034; hierarchical-v1.3-l1 562138; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute predicted 539712 / estimated 539712 / actual 539712; L0-recompute-loops predicted 1043520 / estimated 1043520 / actual 1043520; L2-delegate-recompute predicted 577344 / estimated 577344 / actual 577344; L1-reuse predicted 562138 / estimated 562138 / actual 562138; L2-reuse predicted 591034 / estimated 591034 / actual 591034"
    },
    {
      "id": "capacity-thrash-48",
      "suitability": "not-suited",
      "role": "new shape: cyclic thrash beyond capacity",
      "shape": "3 x 16 (192 tasks)",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "predicted": "L0-recompute",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "l1": "914522",
      "l2": "930350",
      "best": "flat-closed-form 539712",
      "gap": "L2 - L1 estimated 15828, actual 15828 (pair not deciding)",
      "amortized": "8 x 539712 + 835322 = 5153018 vs 8 x 539712 = 4317696",
      "condition": "(c) held",
      "views": "vs optimized L0: execution does not beat, amortized does not beat; L2 vs L1 L2 not cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "Each position cycles through 48 inputs (phase-shifted by 12 per position). The Level 1 store holds 32 records per position with least-recently-used eviction, so every input is evicted before it returns; 48 whole-task composites overflow the 32-slot composite store the same way. Memory pays for nothing; Level 0 is predicted cheapest.",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1406254; hierarchical-no-memory 1105728; hierarchical-v1.3 930350; hierarchical-v1.3-l1 914522; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute predicted 539712 / estimated 539712 / actual 539712; L0-recompute-loops predicted 1043520 / estimated 1043520 / actual 1043520; L2-delegate-recompute predicted 577344 / estimated 577344 / actual 577344; L1-reuse predicted 914522 / estimated 914522 / actual 914522; L2-reuse predicted 930350 / estimated 930350 / actual 930350"
    },
    {
      "id": "no-repeat-long",
      "suitability": "not-suited",
      "role": "new shape: no recurrence, two long runs",
      "shape": "2 x 24 (192 tasks)",
      "chosen": "L0-recompute at L0 (flat-closed-form)",
      "predicted": "L0-recompute",
      "estimated": "539712",
      "actual": "539712",
      "optimizedL0": "539712",
      "l1": "869152",
      "l2": "882016",
      "best": "flat-closed-form 539712",
      "gap": "L2 - L1 estimated 12864, actual 12864 (pair not deciding)",
      "amortized": "8 x 539712 + 835322 = 5153018 vs 8 x 539712 = 4317696",
      "condition": "(c) held",
      "views": "vs optimized L0: execution does not beat, amortized does not beat; L2 vs L1 L2 not cheaper; vs best fixed: execution at most, amortized above",
      "rationale": "All 192 tasks and all 768 cluster inputs are new, in 2 runs of 24 epochs. Nothing can hit at any level; Level 0 is predicted cheapest.",
      "arms": "flat-closed-form 539712; flat 1043520; hierarchical-v1.0 1410400; hierarchical-no-memory 1105728; hierarchical-v1.3 882016; hierarchical-v1.3-l1 869152; hierarchical-v1.3-no-memory 577344",
      "estimates": "L0-recompute predicted 539712 / estimated 539712 / actual 539712; L0-recompute-loops predicted 1043520 / estimated 1043520 / actual 1043520; L2-delegate-recompute predicted 577344 / estimated 577344 / actual 577344; L1-reuse predicted 869152 / estimated 869152 / actual 869152; L2-reuse predicted 882016 / estimated 882016 / actual 882016"
    }
  ],
  "conditionA": "MET (amortized view held; execution view held)",
  "conditionB": "MET on recurring-superclusters-long-runs, recurring-superclusters-interleaved",
  "conditionC": "MET on every other family (execution view); amortized view NOT MET; all families, execution view: held",
  "aggregate": "adaptive 4861336 (with calibration 5696658); flat 13565760, flat-closed-form 7016256, hierarchical-no-memory 14374464, hierarchical-v1.0 7554936, hierarchical-v1.3 5925416, hierarchical-v1.3-l1 5773760, hierarchical-v1.3-no-memory 7505472 (2496 verified outcomes each)",
  "gates": "adaptiveIdenticalToFixedRun pass; bitExactAndProbes pass; everyActionAdmitted pass; privateReadsRefused pass; r1r2Decomposition pass; repeatRunsIdentical pass; v10Parity pass"
} as const;

const V14_ROADMAP = [
  { code: "V1.3", name: "Hierarchy advantage test", mark: "RECORDED", note: "Kept as history with amendment A." },
  { code: "V1.4", name: "Scaled L1 advantage and genuine L2 test", mark: "CURRENT", note: "This section." },
  { code: "V1.5", name: "Hardware correspondence", mark: "PROPOSED", note: "Renumbered from V1.4. Power needs real board." },
] as const;

export function VirtualSiliconV14Section() {
  const verdict = V14.verdict;
  return (
    <section id="v14-scaled-l1-genuine-l2" className="scroll-mt-8 space-y-5 rounded-xl border border-violet-800 p-5" data-v14-section>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">V1.4 — Scaled L1 advantage and genuine L2 test</h2>
        <p className="rounded bg-violet-900 px-2 py-1 text-xs font-semibold text-violet-100" data-v14-badge>CURRENT — SOFTWARE SIMULATION</p>
        <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v14-verdict={verdict}>Verdict {verdict}</p>
      </div>
      <p className="text-sm text-zinc-300">
        Does the Level 1 advantage scale, and is there a pre-declared workload where Level 2 composites beat both Level 1 reuse and the optimized Level 0 baseline (flat + V1.0 closed-form formulas)? Same Level 0 cell, Level 1 cluster and Level 2 supercluster, same R1 and R2, same seven arms; no new geometry, no new level, no new cost reduction.
        An expected-cost estimator replays each family&apos;s declared plan through a mirror of the frozen memory stores and controller, prices the events from fresh calibration, and freezes one action per family before any held-out run. Software simulation only. Not a physical chip. Counted operations, not time.
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all font-mono text-xs">{V14.hash}</dd></div>
        <div><dt className="text-zinc-500">Fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V14.body}</dd></div>
        <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V14.seeds}</dd></div>
        <div className="sm:col-span-2"><dt className="text-zinc-500">Scale</dt><dd className="text-xs">{V14.scale}</dd></div>
      </dl>
      <div className="space-y-1 text-sm text-zinc-300" data-v14-rationale>
        <p className="font-semibold text-zinc-100">Why Level 2 can earn its place (sealed before the run)</p>
        <p className="text-zinc-400">Inter-cluster bonds and the Level 2 aggregation read all four cluster views jointly, so Level 1 reuse redoes them on every task. A composite hit skips them for 60 proxy units instead of 111 (net 51 saved per hit) but pays per run: a first sight 105, a cross-run admission 207, persistence 66, load 30. Level 2 wins with a small recurring whole-task pool in few long runs; many short runs reverse it.</p>
        <p className="text-zinc-400" data-v14-v13-loss>{V14.v13Loss}</p>
        <p className="text-xs text-zinc-400" data-v14-tolerance>{V14.tolerance}</p>
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v14-rules>
        <p>(a) shared-clusters-scaled: frozen choice L1-reuse and C_adaptive strictly below optimized L0, amortized view. (b) At least one pre-declared suited-L2 family where L2-reuse is chosen and C_L2 is strictly below both C_L1 (execution) and optimized L0 (amortized). (c) Every other family: C_adaptive at most the best of seven fixed arms, execution view. If (b) fails the verdict is NOT MET. Proxy numerator = software ops + 2 x memory ops (proxy, not market price).</p>
      </div>
      <p className="text-sm font-semibold text-zinc-100" data-v14-statement>{V14.statement}</p>
      <p className="text-sm text-amber-100" data-v14-ledger>{V14.ledger}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-left text-sm" data-v14-choices>
          <thead className="text-zinc-500">
            <tr><th className="py-1 pr-3">Family</th><th className="pr-3">Declared</th><th className="pr-3">Shape</th><th className="pr-3">Frozen choice</th><th className="pr-3">Estimated</th><th className="pr-3">Actual</th><th className="pr-3">Optimized L0</th><th className="pr-3">L1-reuse</th><th className="pr-3">L2-reuse</th><th className="pr-3">Best fixed</th><th>Condition</th></tr>
          </thead>
          <tbody>
            {V14.families.map((w) => (
              <tr key={w.id} className="border-t border-zinc-800" data-v14-family={w.id}>
                <td className="py-1 pr-3 font-mono">{w.id}</td>
                <td className="pr-3">{w.suitability}</td>
                <td className="pr-3 font-mono text-xs">{w.shape}</td>
                <td className="pr-3">{w.chosen}</td>
                <td className="pr-3 font-mono">{w.estimated}</td>
                <td className="pr-3 font-mono">{w.actual}</td>
                <td className="pr-3 font-mono">{w.optimizedL0}</td>
                <td className="pr-3 font-mono">{w.l1}</td>
                <td className="pr-3 font-mono">{w.l2}</td>
                <td className="pr-3 font-mono">{w.best}</td>
                <td>{w.condition}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-2 text-sm text-zinc-300" data-v14-detail>
        {V14.families.map((w) => (
          <div key={w.id} className="space-y-1 rounded border border-zinc-800 p-2" data-v14-detail-row={w.id}>
            <p><span className="font-mono">{w.id}</span> ({w.role}): {w.rationale}</p>
            <p className="font-mono text-xs text-zinc-400">All arms: {w.arms}</p>
            <p className="font-mono text-xs text-zinc-400">Per action: {w.estimates}</p>
            <p className="font-mono text-xs text-zinc-400">{w.gap}</p>
            <p className="font-mono text-xs text-zinc-400">Amortized view: {w.amortized}</p>
            <p className="font-mono text-xs text-zinc-400">{w.views}</p>
          </div>
        ))}
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v14-aggregate>
        <p data-v14-condition-a>Condition (a): {V14.conditionA}</p>
        <p data-v14-condition-b>Condition (b): {V14.conditionB}</p>
        <p data-v14-condition-c>Condition (c): {V14.conditionC}</p>
        <p className="font-mono text-xs" data-v14-totals>{V14.aggregate}</p>
        <p className="font-mono text-xs" data-v14-gates>{V14.gates}</p>
      </div>
      <p className="text-xs text-zinc-400" data-v14-replication>Costs are operation counts of the declared schedule, so the estimator&apos;s numbers can match the fresh-seed run exactly; where they do, the evidence is that the cost model&apos;s structural prediction holds on new shapes and new data. The amortized view of (c) adds the whole one-time ledger share to the adaptive side only and is reported, not judged.</p>
      <div className="space-y-1 text-sm" data-v14-roadmap>
        {V14_ROADMAP.map((item) => (
          <p key={item.code}><span className="font-mono">{item.code}</span> {item.name} — <span className="font-semibold">{item.mark}</span>. {item.note}</p>
        ))}
      </div>
      <p className="text-sm text-amber-100" data-v14-boundaries>
        {SCP_STUB_LABEL} Power: needs real board. Acquisition gate: LOCKED, 0 of 5. No PHI. No clinical claims. Level 4 is not written. Proxy, not market price.
      </p>
    </section>
  );
}
