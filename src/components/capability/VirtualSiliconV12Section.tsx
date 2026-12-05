/**
 * Virtual Silicon V1.2 — Probabilistic multiscale autonomy.
 * Presentational section. The V12 object is copied from fixtures/capability/virtual-silicon-v1.2.json,
 * and the V1.2 check script regenerates it from the recorded fixture and compares it byte for byte. No engine import.
 * The V12A object is copied from fixtures/capability/virtual-silicon-v1.2-amendment-a.json; the amendment check compares it.
 * Software simulation only. Not a physical chip.
 */
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";

const V12 = {
  "hash": "37bffe93588382802390344bc6f11d1eb8610bad00ee2b3403a41bec216d2f0a",
  "body": "66f64570f59fb5c192eafa1066264889f313ed90d0d5064a798bf019e5b8e16f",
  "verdict": "NOT MET",
  "seeds": "13627019 to 13627511, step 12 (42 seeds; 2 learning, 40 held out)",
  "statement": "V1.2 verdict NOT MET. Adaptive aggregate proxy numerator 2124221 (learning 907871, policy 1998, executed 1214352) against the best fixed arm, flat-closed-form, at 1214352; difference +909869. Without the one-time learning cost the adaptive arm totals 1216350. Per workload, the adaptive arm beat the best fixed arm on 0 of 6 (reported only). Proxy, not market price. No revenue and no live customer billing are claimed.",
  "learning": "Learning cost (one-time, booked to the adaptive arm): proxy numerator 907871 (654973 ops, 126449 memory ops).",
  "workloads": [
    {
      "id": "repeat-cycle",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "why": "Chose L0-execute (flat-closed-form) because its estimate 202392 was the lowest: L0-execute 202392, L0-recompute 391320, delegate-L1-L2 414648, reuse-L1 207430, reuse-L1-L2 206950; allocate-resources unavailable.",
      "estimated": "202392",
      "actual": "202392",
      "adaptive": "202725",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 207214; hierarchical-no-memory 414648",
      "best": "flat-closed-form 202392",
      "beat": false
    },
    {
      "id": "repeat-spread",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "why": "Chose L0-execute (flat-closed-form) because its estimate 202392 was the lowest: L0-execute 202392, L0-recompute 391320, delegate-L1-L2 414648, reuse-L1 207430, reuse-L1-L2 206950; allocate-resources unavailable.",
      "estimated": "202392",
      "actual": "202392",
      "adaptive": "202725",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 207214; hierarchical-no-memory 414648",
      "best": "flat-closed-form 202392",
      "beat": false
    },
    {
      "id": "hot-cold",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "why": "Chose L0-execute (flat-closed-form) because its estimate 202392 was the lowest: L0-execute 202392, L0-recompute 391320, delegate-L1-L2 414648, reuse-L1 418331, reuse-L1-L2 422003; allocate-resources unavailable.",
      "estimated": "202392",
      "actual": "202392",
      "adaptive": "202725",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 470156; hierarchical-no-memory 414648",
      "best": "flat-closed-form 202392",
      "beat": false
    },
    {
      "id": "hot-cold-replay",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "why": "Chose L0-execute (flat-closed-form) because its estimate 202392 was the lowest: L0-execute 202392, L0-recompute 391320, delegate-L1-L2 414648, reuse-L1 405275, reuse-L1-L2 412115; allocate-resources unavailable.",
      "estimated": "202392",
      "actual": "202392",
      "adaptive": "202725",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 425114; hierarchical-no-memory 414648",
      "best": "flat-closed-form 202392",
      "beat": false
    },
    {
      "id": "no-repeat",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "why": "Chose L0-execute (flat-closed-form) because its estimate 202392 was the lowest: L0-execute 202392, L0-recompute 391320, delegate-L1-L2 414648, reuse-L1 629232, reuse-L1-L2 637056; allocate-resources unavailable.",
      "estimated": "202392",
      "actual": "202392",
      "adaptive": "202725",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 592110; hierarchical-no-memory 414648",
      "best": "flat-closed-form 202392",
      "beat": false
    },
    {
      "id": "cross-run",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "why": "Chose L0-execute (flat-closed-form) because its estimate 202392 was the lowest: L0-execute 202392, L0-recompute 391320, delegate-L1-L2 414648, reuse-L1 603120, reuse-L1-L2 617280; allocate-resources unavailable.",
      "estimated": "202392",
      "actual": "202392",
      "adaptive": "202725",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 585666; hierarchical-no-memory 414648",
      "best": "flat-closed-form 202392",
      "beat": false
    }
  ],
  "aggregate": [
    {
      "arm": "flat-closed-form",
      "numerator": "1214352"
    },
    {
      "arm": "flat",
      "numerator": "2347920"
    },
    {
      "arm": "hierarchical-v1.0",
      "numerator": "2487474"
    },
    {
      "arm": "hierarchical-no-memory",
      "numerator": "2487888"
    },
    {
      "arm": "adaptive (learning + policy + executed)",
      "numerator": "2124221"
    }
  ],
  "test": "C_adaptive * V_best < C_best * V_adaptive: 2124221 * 432 = 917663472 vs 1214352 * 432 = 524600064 (not strictly lower)",
  "probes": "9/9 experience probes rejected; control accepted"
} as const;

const V12A = {
  "hash": "652db08e8e2d1fb47906684758f702937d0a121fe9b15db570f96af4a3bf8264",
  "body": "2efe11a0c964e63549e8b360dfb0d9bfd0bd8e91a3990536e60efb28a2321f72",
  "verdict": "MET",
  "amends": "37bffe93588382802390344bc6f11d1eb8610bad00ee2b3403a41bec216d2f0a (NOT MET, unchanged)",
  "seeds": "13631017 to 13631509, step 12 (42 seeds; 2 learning, 40 held out)",
  "statement": "Amendment A verdict MET. The original sealed V1.2 verdict stays NOT MET. Frozen choices: repeat-cycle L0-execute; repeat-spread L0-execute; hot-cold L0-execute; hot-cold-replay L0-execute; no-repeat L0-execute; cross-run L0-execute. C_adaptive <= min(C_flat, C_hierarchical) on 6 of 6 held-out workloads. Held-out policy charges: zero. Amortized ledger: proxy numerator 909869 (amortized, not part of the per-workload success condition). By construction the adaptive arm equals the chosen arm; this is not a strict win. Proxy, not market price. No revenue and no live customer billing are claimed.",
  "workloads": [
    {
      "id": "repeat-cycle",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "adaptive": "202392",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 207214; hierarchical-no-memory 414648",
      "best": "flat-closed-form",
      "test": "202392 * 72 <= 202392 * 72 passed"
    },
    {
      "id": "repeat-spread",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "adaptive": "202392",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 207214; hierarchical-no-memory 414648",
      "best": "flat-closed-form",
      "test": "202392 * 72 <= 202392 * 72 passed"
    },
    {
      "id": "hot-cold",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "adaptive": "202392",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 470156; hierarchical-no-memory 414648",
      "best": "flat-closed-form",
      "test": "202392 * 72 <= 202392 * 72 passed"
    },
    {
      "id": "hot-cold-replay",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "adaptive": "202392",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 425114; hierarchical-no-memory 414648",
      "best": "flat-closed-form",
      "test": "202392 * 72 <= 202392 * 72 passed"
    },
    {
      "id": "no-repeat",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "adaptive": "202392",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 592110; hierarchical-no-memory 414648",
      "best": "flat-closed-form",
      "test": "202392 * 72 <= 202392 * 72 passed"
    },
    {
      "id": "cross-run",
      "chosen": "L0-execute at L0 (flat-closed-form)",
      "adaptive": "202392",
      "fixed": "flat-closed-form 202392; flat 391320; hierarchical-v1.0 585666; hierarchical-no-memory 414648",
      "best": "flat-closed-form",
      "test": "202392 * 72 <= 202392 * 72 passed"
    }
  ],
  "amortized": "909869 (amortized, not part of the per-workload success condition): learning runs 906448, table writes 450, probe harness 973, consult 1560, decision 312, freeze 18, offline write-back 108",
  "totals": "adaptive held-out 1214352; with amortized ledger 2124221; fixed arms held-out flat 2347920, flat-closed-form 1214352, hierarchical-no-memory 2487888, hierarchical-v1.0 2487474 (432 verified outcomes)",
  "breakEven": [
    "flat-closed-form: never (per workload repeat-cycle never, repeat-spread never, hot-cold never, hot-cold-replay never, no-repeat never, cross-run never)",
    "flat: 1 passes of the six-workload mix (per workload repeat-cycle 5, repeat-spread 5, hot-cold 5, hot-cold-replay 5, no-repeat 5, cross-run 5)",
    "hierarchical-v1.0: 1 passes of the six-workload mix (per workload repeat-cycle 189, repeat-spread 189, hot-cold 4, hot-cold-replay 5, no-repeat 3, cross-run 3)",
    "hierarchical-no-memory: 1 passes of the six-workload mix (per workload repeat-cycle 5, repeat-spread 5, hot-cold 5, hot-cold-replay 5, no-repeat 5, cross-run 5)"
  ],
  "probes": "9/9 experience probes rejected; control accepted; memory probes rejected on every arm"
} as const;

const RULE =
  "A* = argmin over a of E[C(a) | X, E]: X is the declared workload signature, E is prior verified experience only (learned entries that pass every gate). Proposed, not a performance theorem.";

const ACTIONS = [
  "L0-execute: execute locally at Level 0 with the V1.0 closed-form formulas (flat-closed-form).",
  "L0-recompute: recompute every cell at Level 0 (plain flat).",
  "delegate-L1-L2: delegate to Level 1 clusters composed at Level 2, no memory (hierarchical-no-memory).",
  "reuse-L1: reuse verified Level 1 experience, no Level 2 composites (no-recursion).",
  "reuse-L1-L2: reuse verified Level 1 and Level 2 experience (hierarchical-v1.0).",
  "allocate-resources: declared unavailable; the engine has no path for it without new geometry or a new level, so it is never chosen.",
] as const;

const V12_ROADMAP = [
  { code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "RECORDED", note: "Kept as history with amendment A." },
  { code: "V1.2", name: "Probabilistic multiscale autonomy", mark: "CURRENT", note: "This section." },
  { code: "V1.3", name: "Hardware correspondence", mark: "PROPOSED", note: "Renumbered from V1.2. Power needs real board." },
] as const;

export function VirtualSiliconV12Section() {
  const verdict = V12.verdict;
  return (
    <section id="v12-probabilistic-autonomy" className="scroll-mt-8 space-y-5 rounded-xl border border-emerald-800 p-5" data-v12-section>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">V1.2 — Probabilistic multiscale autonomy</h2>
        <p className="rounded bg-emerald-900 px-2 py-1 text-xs font-semibold text-emerald-100" data-v12-badge>CURRENT — SOFTWARE SIMULATION</p>
        <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v12-verdict={verdict}>Verdict {verdict}</p>
      </div>
      <p className="text-sm text-zinc-300">
        Each level consults an information reference, a learned and verification-gated table of measured costs, and picks the action with the lowest expected cost. Same Level 0 cell, Level 1 cluster and Level 2 supercluster as V0.7 to V1.1; no new geometry and no new level.
        Every learning, consult, decision, freeze and write-back operation is charged to the adaptive arm. Software simulation only. Not a physical chip. Counted operations, not time.
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all font-mono text-xs">{V12.hash}</dd></div>
        <div><dt className="text-zinc-500">Fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V12.body}</dd></div>
        <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V12.seeds}</dd></div>
      </dl>
      <div className="space-y-1 text-sm text-zinc-300" data-v12-rules>
        <p>{RULE}</p>
        {ACTIONS.map((line) => <p key={line} className="text-zinc-400">{line}</p>)}
        <p>Success iff aggregate C_adaptive, including all learning, is strictly lower than the best of four fixed arms: flat + V1.0 formulas, plain flat, hierarchical V1.0 with memory, hierarchical without memory. Proxy numerator = software ops + 2 x memory ops (proxy, not market price).</p>
      </div>
      <p className="text-sm font-semibold text-zinc-100" data-v12-statement>{V12.statement}</p>
      <p className="text-sm text-amber-100" data-v12-learning>{V12.learning}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-left text-sm" data-v12-choices>
          <thead className="text-zinc-500">
            <tr><th className="py-1 pr-3">Workload</th><th className="pr-3">Choice</th><th className="pr-3">Estimated</th><th className="pr-3">Actual</th><th className="pr-3">Adaptive (with policy)</th><th className="pr-3">Best fixed</th><th>Beat best fixed</th></tr>
          </thead>
          <tbody>
            {V12.workloads.map((w) => (
              <tr key={w.id} className="border-t border-zinc-800" data-v12-workload={w.id}>
                <td className="py-1 pr-3 font-mono">{w.id}</td>
                <td className="pr-3">{w.chosen}</td>
                <td className="pr-3 font-mono">{w.estimated}</td>
                <td className="pr-3 font-mono">{w.actual}</td>
                <td className="pr-3 font-mono">{w.adaptive}</td>
                <td className="pr-3 font-mono">{w.best}</td>
                <td>{w.beat ? "yes" : "no"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v12-why>
        {V12.workloads.map((w) => (
          <p key={w.id} data-v12-why-row={w.id}><span className="font-mono">{w.id}</span>: {w.why} Fixed arms: <span className="font-mono">{w.fixed}</span>.</p>
        ))}
      </div>
      <div className="space-y-2" data-v12-aggregate>
        <h3 className="text-lg font-semibold">Aggregate over six held-out workloads (proxy numerator, proxy, not market price)</h3>
        <table className="w-full text-left text-sm">
          <tbody>
            {V12.aggregate.map((row) => (
              <tr key={row.arm} className="border-t border-zinc-800" data-v12-aggregate-row={row.arm}>
                <td className="py-1 pr-3">{row.arm}</td>
                <td className="font-mono">{row.numerator}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="font-mono text-xs text-zinc-300" data-v12-test>{V12.test}</p>
        <p className="text-sm text-zinc-300" data-v12-probes>{V12.probes}</p>
      </div>
      <div className="space-y-4 rounded-lg border border-emerald-700 p-4" data-v12a-section>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold">V1.2 amendment A — offline frozen choice</h3>
          <p className="rounded bg-emerald-900 px-2 py-1 text-xs font-semibold text-emerald-100" data-v12a-badge={V12A.verdict}>Amendment A: {V12A.verdict}</p>
          <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v12a-original>Original sealed V1.2: {verdict} (kept as history)</p>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-zinc-500">Amendment preregistration hash</dt><dd className="break-all font-mono text-xs">{V12A.hash}</dd></div>
          <div><dt className="text-zinc-500">Amendment fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V12A.body}</dd></div>
          <div><dt className="text-zinc-500">Amends</dt><dd className="break-all font-mono text-xs">{V12A.amends}</dd></div>
          <div><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V12A.seeds}</dd></div>
        </dl>
        <p className="text-sm text-zinc-300">The same estimator over the same actions learns once, offline, on its own fresh seeds and freezes one choice per workload family. Held-out workloads run only the frozen choice; zero decision, consult, learning, or write-back operations are charged to them. Success: on every held-out workload, C_adaptive is at most the cheaper of the flat arms (flat + formulas, plain flat) and the hierarchical arms (V1.0 with memory, without memory).</p>
        <p className="text-sm text-amber-100" data-v12a-construction>With a free frozen choice, the adaptive arm equals the chosen arm by construction. The amendment shows that the offline choice selects the cheapest verified path and transfers to fresh seeds; it is not a strict win.</p>
        <p className="text-sm font-semibold text-zinc-100" data-v12a-statement>{V12A.statement}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm" data-v12a-held-out>
            <thead className="text-zinc-500">
              <tr><th className="py-1 pr-3">Workload</th><th className="pr-3">Frozen choice</th><th className="pr-3">Adaptive</th><th className="pr-3">Fixed arms</th><th className="pr-3">Best</th><th>Test</th></tr>
            </thead>
            <tbody>
              {V12A.workloads.map((w) => (
                <tr key={w.id} className="border-t border-zinc-800" data-v12a-workload={w.id}>
                  <td className="py-1 pr-3 font-mono">{w.id}</td>
                  <td className="pr-3">{w.chosen}</td>
                  <td className="pr-3 font-mono">{w.adaptive}</td>
                  <td className="pr-3 font-mono text-xs">{w.fixed}</td>
                  <td className="pr-3">{w.best}</td>
                  <td className="font-mono text-xs">{w.test}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-1 text-sm text-zinc-300" data-v12a-amortized>
          <p>Learning and policy ledger, amortized, not part of the per-workload success condition: <span className="font-mono">{V12A.amortized}</span>.</p>
          <p className="font-mono text-xs">{V12A.totals}</p>
          {V12A.breakEven.map((line) => (
            <p key={line} data-v12a-break-even>Break-even against {line}.</p>
          ))}
          <p data-v12a-probes>{V12A.probes}</p>
        </div>
        <p className="font-mono text-xs text-zinc-500">npm run virtual-silicon:v1.2a-benchmark · npm run check:virtual-silicon-v1.2a</p>
      </div>
      <div className="space-y-1 text-sm" data-v12-roadmap>
        {V12_ROADMAP.map((item) => (
          <p key={item.code} className="text-zinc-300"><span className="font-mono">{item.code}</span> {item.name} — {item.mark}. {item.note}</p>
        ))}
      </div>
      <p className="text-sm text-amber-100" data-v12-boundaries>
        {SCP_STUB_LABEL} 4D-SCP stays unwired. Power needs real board. The acquisition gate stays LOCKED, 0 of 5. Software simulation only. No PHI. No clinical claims.
      </p>
      <p className="font-mono text-xs text-zinc-500">npm run virtual-silicon:v1.2-benchmark · npm run check:virtual-silicon-v1.2</p>
    </section>
  );
}
