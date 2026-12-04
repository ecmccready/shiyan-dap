/**
 * Virtual Silicon V0.9 — Adaptive multiscale execution.
 * Presentational section. Every number is copied from fixtures/capability/virtual-silicon-v0.9.json,
 * and the V0.9 check script compares each one to the recorded fixture. No engine import.
 * Software simulation only. Not a physical chip.
 */
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";

const V09 = {
  hash: "0a1f8cf7bf62d12e9654de131844321280041aa11b0c333b7de798caba86c528",
  body: "a6ed90bb75073b7ede7258fbcfb64cece0e1803aca87716c28481a8f090c43b2",
  seeds: "10593203, 10593209, 10593217, 10593241, 10593253, 10593259, 10593271, 10593283, 10593301, 10593311, 10593323",
  verdict: "MET",
  beatsFlatTest: "23762664 < 27013824",
  beatsV08Test: "23762664 < 29766528",
  tasks: "72",
  arms: [
    { id: "flat", label: "Flat 16-cell reference (V0.8 flat driver)", totalOps: "375192", per: "5211", verified: "72/72", interOps: "72216", interMessages: "24408", l0: "335232", l1: "31968", l2: "7992", proxy: "5435" },
    { id: "hierarchical-v0.8", label: "Hierarchical V0.8 (unchanged)", totalOps: "413424", per: "5742", verified: "72/72", interOps: "106488", interMessages: "41544", l0: "335232", l1: "57024", l2: "21168", proxy: "5966" },
    { id: "hierarchical-v0.9", label: "Hierarchical V0.9 (commit in place + verified reuse + autonomy)", totalOps: "330037", per: "4583.847222222223", verified: "72/72", interOps: "65064", interMessages: "24912", l0: "203232", l1: "107467", l2: "19338", proxy: "6923.041666666667" },
  ],
  ablation: [
    { id: "reduction-only", label: "Overhead reduction alone", totalOps: "397944", per: "5527", verified: "72/72", interOps: "91008", interMessages: "33984", l0: "335232", l1: "44640", l2: "18072", proxy: "5751" },
    { id: "memory-only", label: "Memory and autonomy alone (V0.8 publish ledger)", totalOps: "345517", per: "4798.847222222223", verified: "72/72", interOps: "80544", interMessages: "32472", l0: "203232", l1: "119851", l2: "22434", proxy: "7138.041666666667" },
    { id: "no-autonomy", label: "Reduction and memory, no autonomy", totalOps: "334483", per: "4645.597222222223", verified: "72/72", interOps: "64248", interMessages: "24504", l0: "203232", l1: "113179", l2: "18072", proxy: "7143.458333333333" },
  ],
  overhead: {
    v08Overhead: "38232",
    reducedOverhead: "22752",
    removed: "15480",
    fraction: "0.404896421846",
    perTask: "215",
    beatsFlat: "no",
    test: "28651968 < 27013824",
    statement: "The overhead reduction alone does not beat flat. Level 0 work is identical on every computed task, and the hierarchy still pays Level 1 and Level 2 feature crossings that flat does not.",
  },
  reuse: { fraction: "120/240", rate: "0.5", liveRejections: "0", probes: "15/15" },
  workloads: [
    { id: "repeat-cycle", kind: "repeat-heavy", tasks: "24", distinct: "4", flatPer: "5211", v08Per: "5742", v09Per: "3197.625", reductionPer: "5527", memoryPer: "3412.625", noAutonomyPer: "3177.708333333334", reuse: "80/96", beatsFlat: "yes", beatsV08: "yes", flatTest: "1841832 < 3001536", v08Test: "1841832 < 3307392", epochs: [{ epoch: "0", per: "6016.5", action: "REUSE_AND_RECORD", hits: "0" }, { epoch: "1", per: "3172.75", action: "REUSE_AND_RECORD", hits: "16" }, { epoch: "2", per: "2500.5", action: "REUSE_AND_RECORD", hits: "16" }, { epoch: "3", per: "2500.5", action: "REUSE_AND_RECORD", hits: "16" }, { epoch: "4", per: "2500.5", action: "REUSE_AND_RECORD", hits: "16" }, { epoch: "5", per: "2495", action: "REUSE_AND_RECORD", hits: "16" }] },
    { id: "hot-cold", kind: "mixed", tasks: "24", distinct: "14", flatPer: "5211", v08Per: "5742", v09Per: "4663.625", reductionPer: "5527", memoryPer: "4878.625", noAutonomyPer: "4645.375", reuse: "40/96", beatsFlat: "yes", beatsV08: "yes", flatTest: "2686248 < 3001536", v08Test: "2686248 < 3307392", epochs: [{ epoch: "0", per: "6016.5", action: "REUSE_AND_RECORD", hits: "0" }, { epoch: "1", per: "4930.75", action: "REUSE_AND_RECORD", hits: "8" }, { epoch: "2", per: "4258.5", action: "REUSE_AND_RECORD", hits: "8" }, { epoch: "3", per: "4260.5", action: "REUSE_AND_RECORD", hits: "8" }, { epoch: "4", per: "4260.5", action: "REUSE_AND_RECORD", hits: "8" }, { epoch: "5", per: "4255", action: "REUSE_AND_RECORD", hits: "8" }] },
    { id: "no-repeat", kind: "no-repeat", tasks: "24", distinct: "24", flatPer: "5211", v08Per: "5742", v09Per: "5890.291666666667", reductionPer: "5527", memoryPer: "6105.291666666667", noAutonomyPer: "6113.708333333333", reuse: "0/48", beatsFlat: "no", beatsV08: "no", flatTest: "3392808 < 3001536", v08Test: "3392808 < 3307392", epochs: [{ epoch: "0", per: "6016.5", action: "REUSE_AND_RECORD", hits: "0" }, { epoch: "1", per: "6688.75", action: "REUSE_AND_RECORD", hits: "0" }, { epoch: "2", per: "5540.5", action: "COMPUTE_ONLY", hits: "0" }, { epoch: "3", per: "5540.5", action: "COMPUTE_ONLY", hits: "0" }, { epoch: "4", per: "6020.5", action: "REUSE_AND_RECORD", hits: "0" }, { epoch: "5", per: "5535", action: "COMPUTE_ONLY", hits: "0" }] },
  ],
  decisions: [
    { epoch: "0", action: "REUSE_AND_RECORD", lookups: "16", hits: "0", next: "REUSE_AND_RECORD", reason: "warm-up" },
    { epoch: "1", action: "REUSE_AND_RECORD", lookups: "16", hits: "0", next: "COMPUTE_ONLY", reason: "verified hit rate below 1/4" },
    { epoch: "2", action: "COMPUTE_ONLY", lookups: "0", hits: "0", next: "COMPUTE_ONLY", reason: "compute-only hold" },
    { epoch: "3", action: "COMPUTE_ONLY", lookups: "0", hits: "0", next: "REUSE_AND_RECORD", reason: "re-probe after 2 compute-only epochs" },
    { epoch: "4", action: "REUSE_AND_RECORD", lookups: "16", hits: "0", next: "COMPUTE_ONLY", reason: "verified hit rate below 1/4" },
  ],
  probeCases: [
    { id: "poisoned-output", expect: "rejected", result: "rejected", reasons: "witness" },
    { id: "poisoned-consistent", expect: "rejected", result: "rejected", reasons: "witness" },
    { id: "stale-generation", expect: "rejected", result: "rejected", reasons: "stale" },
    { id: "mismatched-condition", expect: "rejected", result: "rejected", reasons: "condition" },
    { id: "mismatched-identity", expect: "rejected", result: "rejected", reasons: "identity" },
    { id: "valid-control", expect: "accepted", result: "accepted", reasons: "-" },
  ],
  proxy: {
    flat: "5435",
    v08: "5966",
    v09: "6923.041666666667",
    vsFlat: "-0.273788715118",
    opsVsFlat: "0.120351713256",
    opsVsV08: "0.201698498394",
    statement: "Counted operations per verified outcome are lower than flat on the pooled workload mix. Under the frozen economic proxy the cost per verified outcome is higher than flat, because the proxy weights every memory operation at 2 and V0.9 counts each witness-chain verification, record write, and lookup as a memory operation. On this proxy V0.9 shows no customer saving. The no-repeat workload costs more than flat on both measures. No live customer billing is claimed.",
  },
} as const;

const V09_ROADMAP = [
  { code: "V0.9", name: "Adaptive multiscale execution", mark: "CURRENT", note: "Includes a small bounded `.self()` memory: capacity 8 per Level 1 child, verified before every reuse." },
  { code: "V1.0", name: "Recursive verified memory", mark: "PROPOSED", note: "Would extend the V0.9 bounded memory. Not built." },
  { code: "V1.1", name: "Hardware correspondence", mark: "PROPOSED", note: "Not built. No RTL is generated by V0.9." },
] as const;

const cell = "px-3 py-2";
const head = "px-3 py-2 font-medium";

function Badge({ verdict }: { verdict: string }) {
  const tone = verdict === "MET"
    ? "border-emerald-700 bg-emerald-950 text-emerald-100"
    : verdict === "NOT MET"
      ? "border-rose-700 bg-rose-950 text-rose-100"
      : "border-amber-700 bg-amber-950 text-amber-100";
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${tone}`} data-v09-verdict={verdict}>
      {verdict}
    </span>
  );
}

function pct(fraction: string): string {
  return `${(Math.round(Number(fraction) * 1000) / 10).toString()}%`;
}

export function VirtualSiliconV09Section() {
  return (
    <section id="v09-adaptive" className="scroll-mt-8 space-y-4" aria-labelledby="v09-heading" data-v09-adaptive>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="v09-heading" className="text-xl font-semibold">V0.9 — Adaptive multiscale execution</h2>
        <Badge verdict={V09.verdict} />
      </div>
      <p className="text-sm text-zinc-300">
        Same V0.8 Level 2 supercluster: one parent, four Level 1 clusters, 16 Level 0 cells. No architectural level is added.
        Three arms ran the same {V09.tasks} pre-registered tasks: the V0.8 flat reference, the V0.8 hierarchy unchanged, and the V0.9 hierarchy with one
        overhead reduction (commit in place), a bounded verified `.self()` record in each Level 1 child, and a Level 2 parent that picks the next action from measured evidence.
        Primary test, pre-registered: V0.9 operations per verified outcome strictly below both flat ({V09.beatsFlatTest}) and V0.8 ({V09.beatsV08Test}), bit-exact, every probe rejected, every cost counted.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <caption className="sr-only">V0.9 three-arm comparison</caption>
          <thead className="text-zinc-400">
            <tr>
              <th className={head}>Arm</th>
              <th className={head}>Total ops</th>
              <th className={head}>Ops / verified outcome</th>
              <th className={head}>Verified</th>
              <th className={head}>Inter-level ops</th>
              <th className={head}>Inter-level messages</th>
            </tr>
          </thead>
          <tbody>
            {V09.arms.map((arm) => (
              <tr key={arm.id} className="border-t border-zinc-800" data-v09-arm={arm.id}>
                <td className={cell}>{arm.label}</td>
                <td className={`${cell} font-mono`}>{arm.totalOps}</td>
                <td className={`${cell} font-mono`}>{arm.per}</td>
                <td className={`${cell} font-mono`}>{arm.verified}</td>
                <td className={`${cell} font-mono`}>{arm.interOps}</td>
                <td className={`${cell} font-mono`}>{arm.interMessages}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">V0.9 cost by scale</caption>
          <thead className="text-zinc-400">
            <tr>
              <th className={head}>Arm</th>
              <th className={head}>Level 0 ops</th>
              <th className={head}>Level 1 ops (incl. memory)</th>
              <th className={head}>Level 2 ops (incl. control and decisions)</th>
            </tr>
          </thead>
          <tbody>
            {[...V09.arms, ...V09.ablation].map((arm) => (
              <tr key={arm.id} className="border-t border-zinc-800" data-v09-scale={arm.id}>
                <td className={cell}>{arm.id}</td>
                <td className={`${cell} font-mono`}>{arm.l0}</td>
                <td className={`${cell} font-mono`}>{arm.l1}</td>
                <td className={`${cell} font-mono`}>{arm.l2}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 rounded-xl border border-zinc-700 p-4" data-v09-overhead>
        <h3 className="text-base font-semibold text-zinc-100">Overhead reduction: commit in place</h3>
        <p className="text-sm text-zinc-300">
          V0.8 copied each 11-word Level 1 and Level 2 result into a published register and the parent read every word back with a range check.
          The aggregation already wrote and masked those words, so V0.9 commits them in place with a 1-operation flag. Same words, same values.
          Coordination overhead over flat fell from {V09.overhead.v08Overhead} to {V09.overhead.reducedOverhead} operations: {V09.overhead.removed} removed ({pct(V09.overhead.fraction)}, {V09.overhead.perTask} per task).
        </p>
        <p className="text-sm font-medium text-amber-100" data-v09-reduction-beats-flat={V09.overhead.beatsFlat}>
          Does the overhead reduction alone beat flat? {V09.overhead.beatsFlat === "no" ? "No" : "Yes"} ({V09.overhead.test}). {V09.overhead.statement}
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">V0.9 ablation</caption>
          <thead className="text-zinc-400">
            <tr>
              <th className={head}>Ablation</th>
              <th className={head}>Total ops</th>
              <th className={head}>Ops / verified outcome</th>
            </tr>
          </thead>
          <tbody>
            {V09.ablation.map((arm) => (
              <tr key={arm.id} className="border-t border-zinc-800" data-v09-ablation={arm.id}>
                <td className={cell}>{arm.label}</td>
                <td className={`${cell} font-mono`}>{arm.totalOps}</td>
                <td className={`${cell} font-mono`}>{arm.per}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 rounded-xl border border-zinc-700 p-4" data-v09-memory>
        <h3 className="text-base font-semibold text-zinc-100">Bounded verified memory</h3>
        <p className="text-sm text-zinc-300">
          Each Level 1 child owns a `.self()` record store: capacity 8, least recently used eviction. An entry holds the 16 inbound words (identity), a 4-word execution-condition key,
          a generation word, the committed cell and cluster words, and a face-sum witness. Reuse needs identity, conditions, generation, and an independent witness chain that recomputes every stored word
          from the inbound features: a closed form of the V0 vertex loop, the edge residues, the V0.2 face-sum identity, the outcome, the bond fold, and the cluster aggregate. The record never certifies itself.
          The chain is cheaper than recomputation because it uses closed forms of the V0 loops; those closed forms could shorten fresh computation in every arm too, and V0.9 does not use them that way.
        </p>
        <p className="text-sm text-zinc-200" data-v09-reuse-rate={V09.reuse.fraction}>
          Reuse rate (verified hits / eligible lookups): {V09.reuse.fraction} = {V09.reuse.rate}. Live rejections: {V09.reuse.liveRejections}. Adversarial memory probes rejected: {V09.reuse.probes}.
        </p>
        <ul className="grid gap-1 font-mono text-xs text-zinc-300 sm:grid-cols-2">
          {V09.probeCases.map((probe) => (
            <li key={probe.id} data-v09-probe={probe.id}>
              {probe.id}: expected {probe.expect}, got {probe.result} ({probe.reasons})
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2 rounded-xl border border-zinc-700 p-4" data-v09-autonomy>
        <h3 className="text-base font-semibold text-zinc-100">Parent autonomy: S_t+1 = F(S_t, A_t, E_t)</h3>
        <p className="text-sm text-zinc-300">
          Actions: REUSE_AND_RECORD or COMPUTE_ONLY. Two warm-up epochs, then COMPUTE_ONLY when verified hits are below 1/4 of lookups, with a one-epoch re-probe after two compute-only epochs.
          Every decision, evidence read, counter, and control word is counted. Decisions on the no-repeat workload:
        </p>
        <ul className="font-mono text-xs text-zinc-300">
          {V09.decisions.map((item) => (
            <li key={item.epoch} data-v09-decision={item.epoch}>
              after epoch {item.epoch}: {item.action}, hits {item.hits}/{item.lookups} → {item.next} ({item.reason})
            </li>
          ))}
        </ul>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <caption className="sr-only">V0.9 per-workload results</caption>
          <thead className="text-zinc-400">
            <tr>
              <th className={head}>Workload</th>
              <th className={head}>Flat</th>
              <th className={head}>V0.8</th>
              <th className={head}>V0.9</th>
              <th className={head}>Reduction only</th>
              <th className={head}>Memory only</th>
              <th className={head}>No autonomy</th>
              <th className={head}>Reuse</th>
              <th className={head}>V0.9 beats flat / V0.8</th>
            </tr>
          </thead>
          <tbody>
            {V09.workloads.map((item) => (
              <tr key={item.id} className="border-t border-zinc-800" data-v09-workload={item.id}>
                <td className={cell}>{item.id} ({item.kind}, {item.distinct} distinct of {item.tasks})</td>
                <td className={`${cell} font-mono`}>{item.flatPer}</td>
                <td className={`${cell} font-mono`}>{item.v08Per}</td>
                <td className={`${cell} font-mono`}>{item.v09Per}</td>
                <td className={`${cell} font-mono`}>{item.reductionPer}</td>
                <td className={`${cell} font-mono`}>{item.memoryPer}</td>
                <td className={`${cell} font-mono`}>{item.noAutonomyPer}</td>
                <td className={`${cell} font-mono`}>{item.reuse}</td>
                <td className={`${cell} font-mono`}>{item.beatsFlat} / {item.beatsV08}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">Values are operations per verified outcome.</p>

      <div className="overflow-x-auto" data-v09-epoch-curve>
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">V0.9 epoch curve</caption>
          <thead className="text-zinc-400">
            <tr>
              <th className={head}>Workload</th>
              {V09.workloads[0]!.epochs.map((epoch) => (
                <th key={epoch.epoch} className={head}>Epoch {epoch.epoch}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {V09.workloads.map((item) => (
              <tr key={item.id} className="border-t border-zinc-800" data-v09-epochs={item.id}>
                <td className={cell}>{item.id}</td>
                {item.epochs.map((epoch) => (
                  <td key={epoch.epoch} className={`${cell} font-mono text-xs`} data-v09-epoch={`${item.id}-${epoch.epoch}`}>
                    {epoch.per}
                    <span className="block text-zinc-500">{epoch.action === "COMPUTE_ONLY" ? "compute only" : "reuse"} · hits {epoch.hits}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">
        V0.9 operations per verified outcome in each epoch, measured. Flat stays at {V09.arms[0].per} and V0.8 at {V09.arms[1].per} in every epoch.
        On repeat-cycle, the demonstration task, the same four tasks get cheaper once their records are verified and reused.
      </p>

      <div className="space-y-2 rounded-xl border border-amber-900/80 bg-amber-950/30 p-4" data-v09-proxy>
        <h3 className="text-base font-semibold text-amber-100">Customer framing (proxy, not market price)</h3>
        <p className="text-sm text-zinc-200">
          Counted operations per verified outcome: V0.9 is {pct(V09.proxy.opsVsFlat)} below flat and {pct(V09.proxy.opsVsV08)} below V0.8.
          Frozen V0.3 economic proxy (1 per software operation, 2 per memory operation): flat {V09.proxy.flat}, V0.8 {V09.proxy.v08}, V0.9 {V09.proxy.v09} per verified outcome ({pct(V09.proxy.vsFlat)} against flat).
        </p>
        <p className="text-sm text-zinc-300">{V09.proxy.statement}</p>
        <p className="text-sm text-zinc-300">
          Flat has no memory. A V0.9 win over flat on a repeat workload is a reuse advantage that the hierarchy enables, not an advantage of the hierarchy alone. No revenue is claimed.
        </p>
      </div>

      <div className="space-y-2" data-v09-roadmap>
        <h3 className="text-base font-semibold text-zinc-100">Sequence</h3>
        <ul className="space-y-1 text-sm text-zinc-300">
          {V09_ROADMAP.map((item) => (
            <li key={item.code} data-v09-roadmap-item={item.code} data-v09-roadmap-mark={item.mark}>
              <span className="font-mono">{item.code}</span> {item.name}: {item.mark}. {item.note}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2 rounded-xl border border-sky-900/70 bg-sky-950/30 p-4" data-v09-boundaries>
        <p className="text-sm text-zinc-200">{SCP_STUB_LABEL}</p>
        <p className="text-sm text-zinc-300">
          The stub is not called in V0.9; its operation count is 0. The face-sum identity in the witness chain is recomputed in software. 4D-SCP stays unwired.
          Software simulation only. Not a physical chip. Power: needs real board. Acquisition gate: LOCKED, 0 of 5. No PHI. No clinical claims. Level 4 is not written.
        </p>
      </div>

      <dl className="grid gap-2 font-mono text-xs text-zinc-300" data-v09-hashes>
        <div><dt className="inline text-zinc-500">Preregistration hash: </dt><dd className="inline break-all">{V09.hash}</dd></div>
        <div><dt className="inline text-zinc-500">Fixture body hash: </dt><dd className="inline break-all">{V09.body}</dd></div>
        <div><dt className="inline text-zinc-500">Fresh seeds: </dt><dd className="inline">{V09.seeds}</dd></div>
        <div><dt className="inline text-zinc-500">Replay: </dt><dd className="inline">npm run virtual-silicon:v0.9-benchmark</dd></div>
        <div><dt className="inline text-zinc-500">Check: </dt><dd className="inline">npm run check:virtual-silicon-v0.9</dd></div>
      </dl>
    </section>
  );
}
