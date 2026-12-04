/**
 * Virtual Silicon V1.0 — Persistent recursive verified memory.
 * Presentational section. Every number is copied from fixtures/capability/virtual-silicon-v1.0.json,
 * and the V1.0 check script compares each one to the recorded fixture. No engine import.
 * Software simulation only. Not a physical chip.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";

const V10 = {
  hash: "4c30be8c82d1b33ea136a443bfb10fe6242e111e08d74b0798866766e8909e72",
  body: "2b91025b6bdbececc5979d5e6ace6b44a9cbd70e1f0c343a91a83d55a4b60fb7",
  seeds: "11274101, 11274113, 11274125, 11274137, 11274149, 11274161, 11274173, 11274185, 11274197, 11274209, 11274221, 11274233, 11274245, 11274257, 11274269, 11274281, 11274293, 11274305, 11274317, 11274329, 11274341, 11274353, 11274365, 11274377, 11274389, 11274401, 11274413, 11274425, 11274437, 11274449, 11274461, 11274473, 11274485, 11274497, 11274509",
  verdict: "MET",
  opsTest: "362417472 < 401097600",
  proxyTest: "534282048 < 553329792",
  flatOpsTest: "362417472 < 432221184",
  flatProxyTest: "534282048 < 450800640",
  fairOpsTest: "362417472 < 214576128",
  fairProxyTest: "534282048 < 233155584",
  parity: "V0.9 schedule replayed through the V1.0 driver: flat 375192 ops / proxy numerator 391320; V0.9 330037 ops / proxy numerator 498459. Recorded V0.9 fixture: flat 375192 / 391320; V0.9 330037 / 498459.",
  tasks: "288",
  arms: [
    { id: "flat", label: "Flat 16-cell reference (V0.8 flat driver)", totalOps: "1500768", per: "5211", proxy: "5435", verified: "288/288", probes: "0/0" },
    { id: "flat-closed-form", label: "Flat + same closed forms (fairness arm)", totalOps: "745056", per: "2587", proxy: "2811", verified: "288/288", probes: "0/0" },
    { id: "hierarchical-v0.9", label: "Hierarchical V0.9 (frozen, no persistence)", totalOps: "1392700", per: "4835.763888888889", proxy: "6671.125", verified: "288/288", probes: "20/20" },
    { id: "hierarchical-v1.0", label: "Hierarchical V1.0 (persistent recursive memory)", totalOps: "1258394", per: "4369.423611111112", proxy: "6441.479166666667", verified: "288/288", probes: "44/44" },
    { id: "cheap-verify-only", label: "Cheaper check alone", totalOps: "1318376", per: "4577.694444444444", proxy: "5896.916666666667", verified: "288/288", probes: "44/44" },
    { id: "persistence-only", label: "Persistence alone (full chain on every reuse)", totalOps: "1421040", per: "4934.166666666667", proxy: "8041.666666666667", verified: "288/288", probes: "44/44" },
    { id: "no-recursion", label: "Persistence + cheaper check, no Level 2 composites", totalOps: "1259760", per: "4374.166666666667", proxy: "6361.666666666667", verified: "288/288", probes: "44/44" },
  ],
  ablation: [
    { id: "cheap-verify-only", label: "Cheaper check alone", beatsV09Ops: true, beatsV09Proxy: true },
    { id: "persistence-only", label: "Persistence alone (full chain on every reuse)", beatsV09Ops: false, beatsV09Proxy: false },
    { id: "no-recursion", label: "Persistence + cheaper check, no Level 2 composites", beatsV09Ops: true, beatsV09Proxy: true },
  ],
  workloads: [
    { id: "repeat-cycle", beatsV09Ops: true, beatsV09Proxy: true, beatsFlatProxy: true, arms: { "flat": { ops: "5211", proxy: "5435" }, "flat-closed-form": { ops: "2587", proxy: "2811" }, "hierarchical-v0.9": { ops: "3122.930555555556", proxy: "6572.291666666667" }, "hierarchical-v1.0": { ops: "1463.083333333333", proxy: "2877.972222222222" }, "cheap-verify-only": { ops: "1891.194444444444", proxy: "2877.083333333334" }, "persistence-only": { ops: "3028.527777777778", proxy: "7364.638888888889" }, "no-recursion": { ops: "1535.194444444444", proxy: "2884.638888888889" } } },
    { id: "hot-cold", beatsV09Ops: true, beatsV09Proxy: true, beatsFlatProxy: false, arms: { "flat": { ops: "5211", proxy: "5435" }, "flat-closed-form": { ops: "2587", proxy: "2811" }, "hierarchical-v0.9": { ops: "4588.930555555556", proxy: "6936.958333333333" }, "hierarchical-v1.0": { ops: "4239.055555555556", proxy: "6529.944444444444" }, "cheap-verify-only": { ops: "4201.194444444445", proxy: "5773.75" }, "persistence-only": { ops: "4988.194444444444", proxy: "8672.527777777777" }, "no-recursion": { ops: "4241.527777777778", proxy: "6432.527777777777" } } },
    { id: "no-repeat", beatsV09Ops: false, beatsV09Proxy: false, beatsFlatProxy: false, arms: { "flat": { ops: "5211", proxy: "5435" }, "flat-closed-form": { ops: "2587", proxy: "2811" }, "hierarchical-v0.9": { ops: "5815.597222222223", proxy: "6587.625" }, "hierarchical-v1.0": { ops: "6360.972222222223", proxy: "8223.75" }, "cheap-verify-only": { ops: "6109.194444444444", proxy: "7468.416666666667" }, "persistence-only": { ops: "6327.416666666667", proxy: "8123.083333333333" }, "no-recursion": { ops: "6327.416666666667", proxy: "8123.083333333333" } } },
    { id: "cross-run", beatsV09Ops: true, beatsV09Proxy: false, beatsFlatProxy: false, arms: { "flat": { ops: "5211", proxy: "5435" }, "flat-closed-form": { ops: "2587", proxy: "2811" }, "hierarchical-v0.9": { ops: "5815.597222222223", proxy: "6587.625" }, "hierarchical-v1.0": { ops: "5414.583333333333", proxy: "8134.25" }, "cheap-verify-only": { ops: "6109.194444444444", proxy: "7468.416666666667" }, "persistence-only": { ops: "5392.527777777777", proxy: "8006.416666666667" }, "no-recursion": { ops: "5392.527777777777", proxy: "8006.416666666667" } } },
  ],
  runs: [
    { workload: "repeat-cycle", arm: "hierarchical-v0.9", run: "0", per: "3197.625", proxy: "6796.375", childHits: "80", compositeHits: "0" },
    { workload: "repeat-cycle", arm: "hierarchical-v0.9", run: "1", per: "3085.583333333334", proxy: "6460.25", childHits: "80", compositeHits: "0" },
    { workload: "repeat-cycle", arm: "hierarchical-v0.9", run: "2", per: "3085.583333333334", proxy: "6460.25", childHits: "80", compositeHits: "0" },
    { workload: "repeat-cycle", arm: "hierarchical-v1.0", run: "0", per: "2228.083333333334", proxy: "4072.75", childHits: "80", compositeHits: "20" },
    { workload: "repeat-cycle", arm: "hierarchical-v1.0", run: "1", per: "1080.583333333333", proxy: "2280.583333333334", childHits: "96", compositeHits: "24" },
    { workload: "repeat-cycle", arm: "hierarchical-v1.0", run: "2", per: "1080.583333333333", proxy: "2280.583333333334", childHits: "96", compositeHits: "24" },
    { workload: "hot-cold", arm: "hierarchical-v0.9", run: "0", per: "4663.625", proxy: "7161.041666666667", childHits: "40", compositeHits: "0" },
    { workload: "hot-cold", arm: "hierarchical-v0.9", run: "1", per: "4551.583333333333", proxy: "6824.916666666667", childHits: "40", compositeHits: "0" },
    { workload: "hot-cold", arm: "hierarchical-v0.9", run: "2", per: "4551.583333333333", proxy: "6824.916666666667", childHits: "40", compositeHits: "0" },
    { workload: "hot-cold", arm: "hierarchical-v1.0", run: "0", per: "4769.75", proxy: "7571.916666666667", childHits: "40", compositeHits: "10" },
    { workload: "hot-cold", arm: "hierarchical-v1.0", run: "1", per: "3963.583333333334", proxy: "5978.583333333333", childHits: "48", compositeHits: "12" },
    { workload: "hot-cold", arm: "hierarchical-v1.0", run: "2", per: "3983.833333333334", proxy: "6039.333333333333", childHits: "48", compositeHits: "12" },
    { workload: "no-repeat", arm: "hierarchical-v0.9", run: "0", per: "5890.291666666667", proxy: "6811.708333333333", childHits: "0", compositeHits: "0" },
    { workload: "no-repeat", arm: "hierarchical-v0.9", run: "1", per: "5778.25", proxy: "6475.583333333333", childHits: "0", compositeHits: "0" },
    { workload: "no-repeat", arm: "hierarchical-v0.9", run: "2", per: "5778.25", proxy: "6475.583333333333", childHits: "0", compositeHits: "0" },
    { workload: "no-repeat", arm: "hierarchical-v1.0", run: "0", per: "6676.916666666667", proxy: "9171.583333333334", childHits: "0", compositeHits: "0" },
    { workload: "no-repeat", arm: "hierarchical-v1.0", run: "1", per: "6193.083333333333", proxy: "7720.083333333333", childHits: "0", compositeHits: "0" },
    { workload: "no-repeat", arm: "hierarchical-v1.0", run: "2", per: "6212.916666666667", proxy: "7779.583333333333", childHits: "0", compositeHits: "0" },
    { workload: "cross-run", arm: "hierarchical-v0.9", run: "0", per: "5890.291666666667", proxy: "6811.708333333333", childHits: "0", compositeHits: "0" },
    { workload: "cross-run", arm: "hierarchical-v0.9", run: "1", per: "5778.25", proxy: "6475.583333333333", childHits: "0", compositeHits: "0" },
    { workload: "cross-run", arm: "hierarchical-v0.9", run: "2", per: "5778.25", proxy: "6475.583333333333", childHits: "0", compositeHits: "0" },
    { workload: "cross-run", arm: "hierarchical-v1.0", run: "0", per: "6676.916666666667", proxy: "9171.583333333334", childHits: "0", compositeHits: "0" },
    { workload: "cross-run", arm: "hierarchical-v1.0", run: "1", per: "5102.583333333333", proxy: "7747.916666666667", childHits: "32", compositeHits: "8" },
    { workload: "cross-run", arm: "hierarchical-v1.0", run: "2", per: "4464.25", proxy: "7483.25", childHits: "48", compositeHits: "12" },
  ],
  reuse: { fraction: "488/896", writes: "408", persisted: "408", loaded: "464", admissions: "128", crossRunHits: "368", evictions: "40", tombstones: "0", invalidatedAtLoad: "0", liveRejections: "0", compositeHits: "122", compositeProposals: "224", compositeWrites: "102", compositePersisted: "102", compositeAdmissions: "32", compositeCrossRunHits: "92" },
  probes: [
    { id: "poisoned-output", scale: "level1", expect: "rejected", result: "rejected", reasons: "witness" },
    { id: "poisoned-consistent", scale: "level1", expect: "rejected", result: "rejected", reasons: "witness" },
    { id: "poisoned-faces", scale: "level1", expect: "rejected", result: "rejected", reasons: "faces" },
    { id: "stale-generation", scale: "level1", expect: "rejected", result: "rejected", reasons: "load:stale" },
    { id: "wrong-generation", scale: "level1", expect: "rejected", result: "rejected", reasons: "load:generation" },
    { id: "mismatched-condition", scale: "level1", expect: "rejected", result: "rejected", reasons: "load:condition" },
    { id: "mismatched-identity", scale: "level1", expect: "rejected", result: "rejected", reasons: "witness" },
    { id: "valid-control", scale: "level1", expect: "accepted", result: "accepted", reasons: "none" },
    { id: "mutate-admitted", scale: "level1", expect: "rejected", result: "rejected", reasons: "frozen" },
    { id: "poisoned-composite", scale: "level2", expect: "rejected", result: "rejected", reasons: "witness" },
    { id: "stale-handle-composite", scale: "level2", expect: "rejected", result: "rejected", reasons: "load:handle" },
    { id: "wrong-generation-composite", scale: "level2", expect: "rejected", result: "rejected", reasons: "load:generation" },
    { id: "valid-composite-control", scale: "level2", expect: "accepted", result: "accepted", reasons: "none" },
  ],
  rules: {
    persistence: "Persistence: each Level 1 child slot owns 32 fixed record slots and the Level 2 parent owns 32 composite slots. At the end of each run the store writes every record created in that run into its image slot (102 operations per Level 1 record, 22 per composite) and writes a tombstone (1 operation) into every image slot whose record was evicted or invalidated. Records already in the image and unchanged are not rewritten. At the start of the next run the store reads the index of every image record (7 operations per Level 1 record, 10 per composite). A record body is read only when the record is first proposed (79 words for a Level 1 record, 11 for a composite). Eviction is least recently used among live records, 1 operation.",
    generation: "Generation and invalidation: every record carries the generation word. V1.0 writes generation 2. Generation 1 is the V0.9 record format and is stale. Any other value is a wrong generation. At load, a record whose generation is not 2, or whose condition key differs from the current key, is invalidated: it is tombstoned (1 operation) and never enters the lookup table. A composite is also invalidated at load when any of its four child handles does not name a live Level 1 record in the same slot with the same version. A record that fails admission is invalidated in the same way and the task is computed fresh. Each image slot carries a version that increases by 1 on every write, so a handle names one record for the life of the image and is never reused (the version limit 2048 is asserted).",
    cheapCheck: "Cheaper check (admission once): a record is admitted in exactly two ways. (1) Written from a fresh computation in this run: the stored words are copied from the registers that just computed them, faces are derived by the face-sum identity, and the record is deep-frozen. (2) Loaded from the image: it is pending until its first proposal, when it must pass the full V0.9 witness chain (431 operations) plus a comparison of its 16 stored face words with the faces the chain derives (16) and an admission-tag write (1). A composite loaded from the image must pass re-aggregation of its Level 2 view from the four admitted child views (63) and an 11-word compare, plus the tag (1). After admission, each reuse costs only the exact gates: 16-word identity compare plus index (17), condition 4 + generation 1 + admission tag 1 (6), and a recency touch (1). A Level 2 reuse costs 2 operations per child for its handle, a 4-word handle compare plus index (5), the same 6-operation gate, and a touch.",
    soundness: "Why a passing cheap check implies the stored outputs equal a fresh computation. (D) Determinism: a Level 1 child's committed words (16 port words, 24 edge residues, 4 local and 4 folded outcomes, 4 face-sum totals, 16 faces, and the 11-word view) are a function F_c(x) of its 16 inbound feature words x under the condition key c alone: each task uses fresh cells, load reads only x, and step, commit, accept, fold, and aggregation read no other state. The Level 2 view is a function G of the four child views. (A) Admission: a record enters the admitted set only (1) by a write whose words are copied from the registers that computed F_c(x) for its own identity x in this run, with faces derived by the face-sum identity (proved for every legal feature), or (2) by passing the V0.9 witness chain, which recomputes every stored word from x by closed forms proved over the whole legal feature domain 1..250, and the face compare. So every admitted record holds exactly F_c(x) for its identity x. A composite is admitted only by a write from a fresh Level 2 aggregation of four admitted child views or by re-aggregation from them, so it holds exactly G of those views. (I) Immutability: admitted records are deep-frozen and the store exposes no mutating method; the image is a serialized copy, and loading never admits a record. A handle (slot, version) names one record for the life of the image because versions only increase. (G) Gates: reuse requires word-for-word identity equality (no hash), condition equality, generation equality, and the admission tag. Composite reuse requires the four handles of the child records that this task's children just reused, and that the composite is admitted. Therefore on a Level 1 reuse the returned words equal F_c(x) for this task's own inbound x, and on a Level 2 reuse the returned view equals G of this task's four child views, which is what a fresh computation would produce. Threat model, stated plainly: the image between runs is untrusted and is fully re-verified on first use; inside a run, an admitted record is trusted the way every arm, flat included, trusts its own registers. V0.9 re-ran the 431-operation chain on every reuse; V1.0 runs it once per loaded record per run and never on records it wrote itself.",
    fairness: "Fairness finding, stated before the run: the V1.0 admission chain (inherited from V0.9) and the V1.0 face derivation use closed forms of the V0 vertex and face loops. Flat could use the same closed forms for fresh computation. The pre-declared 'flat-closed-form' arm does exactly that, so the report shows whether a V1.0 win is reuse or only the algebraic shortcut. The V1.0 per-reuse gate itself uses no closed form: it is word-for-word comparison. V1.0 fresh computation still runs the frozen V0 step.",
  },
  statement: "On the pooled workload mix, the proxy cost per verified outcome of V1.0 is lower than: hierarchical V0.9 (534282048 < 553329792). That is the only baseline set against which a proxy saving is stated. No saving is stated against: flat 16-cell reference (534282048 < 450800640 is false); flat + same closed forms (534282048 < 233155584 is false). Proxy, not market price. No revenue and no live customer billing are claimed.",
} as const;

const V10_ROADMAP = [
  { code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED", note: "Recorded. Its fixture, engine, and section are unchanged." },
  { code: "V1.0", name: "Recursive verified memory", mark: "CURRENT", note: "Persistent Level 1 records and Level 2 composites across three runs, gated reuse, admission once." },
  { code: "V1.1", name: "Hardware correspondence", mark: "PROPOSED", note: "Not built. No RTL is generated by V1.0." },
] as const;

const PIPELINE_LINKS = [
  { href: "/", label: "Commercial entry" },
  { href: "/assess", label: "Customer assessment" },
  { href: "/workspace", label: "Workspace A" },
  { href: "/workbench", label: "Workbench B" },
  { href: "/workbench/compute-proof", label: "Software proof" },
  { href: "/workbench/proof", label: "Proof pack" },
  { href: "/workbench/acceptance", label: "Customer acceptance" },
  { href: "/workbench/convert", label: "Paid conversion" },
  { href: "/workbench/offer", label: "Offer" },
  { href: "/workbench/pilot", label: "Pilot" },
  { href: "/workbench/journey", label: "Customer journey" },
  { href: "/workbench/acquisition", label: "Acquisition" },
  { href: "/workbench/flywheel", label: "Verified experience returns to Workspace A" },
] as const;

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "px-3 py-2";
const num = "px-3 py-2 font-mono";

export function VirtualSiliconPipelineNote() {
  return (
    <section className="space-y-2 rounded-xl border border-emerald-900/80 bg-emerald-950/20 p-4" data-pipeline-note>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-emerald-200">Supporting evidence for the primary customer journey</h2>
      <p className="text-sm text-zinc-200">
        Virtual Silicon is supporting evidence for the primary customer journey: Customer / Commercial Entry, Workspace A, Workbench B, software and hardware proof, customer acceptance, paid conversion and settlement, and verified experience returning to Workspace A.
        It does not replace, reorder, or gate any step of that journey.
      </p>
      <p className="text-sm" data-pipeline-links>
        {PIPELINE_LINKS.map((item, index) => (
          <span key={item.href}>
            {index > 0 ? " · " : ""}
            <Link href={item.href} className={linkClass}>{item.label}</Link>
          </span>
        ))}
      </p>
    </section>
  );
}

export function VirtualSiliconV10Section() {
  const verdict = V10.verdict;
  return (
    <section id="v10-persistent-memory" className="scroll-mt-8 space-y-5 rounded-xl border border-emerald-800 p-5" data-v10-section>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">V1.0 — Persistent recursive verified memory</h2>
        <p className="rounded bg-emerald-900 px-2 py-1 text-xs font-semibold text-emerald-100" data-v10-badge>CURRENT — SOFTWARE SIMULATION</p>
        <p className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-zinc-100" data-v10-verdict={verdict}>Verdict {verdict}</p>
      </div>
      <p className="text-sm text-zinc-300">
        The V0.9 bounded `.self()` memory becomes a persistent, recursive store. Level 1 records and Level 2 composites survive across three pre-declared runs per workload, are serialized and reloaded at counted cost, and are reused only through exact identity, condition, generation, and admission gates.
        Software simulation only. No level is added. Not a physical chip. Counted operations, not time.
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-zinc-500">Preregistration hash</dt><dd className="break-all font-mono text-xs">{V10.hash}</dd></div>
        <div><dt className="text-zinc-500">Fixture SHA-256</dt><dd className="break-all font-mono text-xs">{V10.body}</dd></div>
        <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds</dt><dd className="font-mono text-xs">{V10.seeds}</dd></div>
      </dl>
      <div className="space-y-1 text-sm text-zinc-300" data-v10-primary>
        <p>Primary (a), ops per verified outcome, V1.0 vs V0.9: <span className="font-mono">{V10.opsTest}</span>.</p>
        <p>Primary (b), proxy per verified outcome, V1.0 vs V0.9: <span className="font-mono">{V10.proxyTest}</span>.</p>
        <p>V1.0 vs flat: ops <span className="font-mono">{V10.flatOpsTest}</span>; proxy <span className="font-mono">{V10.flatProxyTest}</span>.</p>
        <p>V1.0 vs flat + same closed forms: ops <span className="font-mono">{V10.fairOpsTest}</span>; proxy <span className="font-mono">{V10.fairProxyTest}</span>.</p>
        <p className="text-zinc-400">{V10.parity}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm" data-v10-arms>
          <thead className="text-zinc-400">
            <tr>
              <th className={cell}>Arm ({V10.tasks} tasks)</th>
              <th className={cell}>Total ops</th>
              <th className={cell}>Ops / verified outcome</th>
              <th className={cell}>Proxy / verified outcome (proxy, not market price)</th>
              <th className={cell}>Verified</th>
              <th className={cell}>Memory probes rejected</th>
            </tr>
          </thead>
          <tbody>
            {V10.arms.map((arm) => (
              <tr key={arm.id} className="border-t border-zinc-800" data-v10-arm={arm.id}>
                <td className={cell}>{arm.label}</td>
                <td className={num}>{arm.totalOps}</td>
                <td className={num}>{arm.per}</td>
                <td className={num}>{arm.proxy}</td>
                <td className={num}>{arm.verified}</td>
                <td className={num}>{arm.probes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v10-ablation-list>
        <h3 className="text-base font-semibold text-zinc-100">Ablation against V0.9</h3>
        {V10.ablation.map((arm) => (
          <p key={arm.id} data-v10-ablation={arm.id}>{arm.label}: beats V0.9 on ops {arm.beatsV09Ops ? "yes" : "no"}; on the proxy {arm.beatsV09Proxy ? "yes" : "no"}.</p>
        ))}
      </div>
      <div className="space-y-2" data-v10-workloads>
        <h3 className="text-base font-semibold text-zinc-100">Per workload (ops / proxy per verified outcome)</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Workload</th>
                <th className={cell}>Flat</th>
                <th className={cell}>Flat + closed forms</th>
                <th className={cell}>V0.9</th>
                <th className={cell}>V1.0</th>
                <th className={cell}>V1.0 beats V0.9 (ops / proxy)</th>
                <th className={cell}>V1.0 proxy below flat</th>
              </tr>
            </thead>
            <tbody>
              {V10.workloads.map((w) => (
                <tr key={w.id} className="border-t border-zinc-800" data-v10-workload={w.id}>
                  <td className={cell}>{w.id}</td>
                  <td className={num}>{w.arms.flat.ops} / {w.arms.flat.proxy}</td>
                  <td className={num}>{w.arms["flat-closed-form"].ops} / {w.arms["flat-closed-form"].proxy}</td>
                  <td className={num}>{w.arms["hierarchical-v0.9"].ops} / {w.arms["hierarchical-v0.9"].proxy}</td>
                  <td className={num}>{w.arms["hierarchical-v1.0"].ops} / {w.arms["hierarchical-v1.0"].proxy}</td>
                  <td className={cell}>{w.beatsV09Ops ? "yes" : "no"} / {w.beatsV09Proxy ? "yes" : "no"}</td>
                  <td className={cell}>{w.beatsFlatProxy ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="space-y-2" data-v10-runs>
        <h3 className="text-base font-semibold text-zinc-100">Per run</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Workload</th>
                <th className={cell}>Arm</th>
                <th className={cell}>Run</th>
                <th className={cell}>Ops / verified</th>
                <th className={cell}>Proxy / verified</th>
                <th className={cell}>Level 1 hits</th>
                <th className={cell}>Level 2 hits</th>
              </tr>
            </thead>
            <tbody>
              {V10.runs.map((r) => (
                <tr key={`${r.workload}-${r.arm}-${r.run}`} className="border-t border-zinc-800" data-v10-run={`${r.workload}:${r.arm}:${r.run}`}>
                  <td className={cell}>{r.workload}</td>
                  <td className={cell}>{r.arm}</td>
                  <td className={num}>{r.run}</td>
                  <td className={num}>{r.per}</td>
                  <td className={num}>{r.proxy}</td>
                  <td className={num}>{r.childHits}</td>
                  <td className={num}>{r.compositeHits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v10-persistence>
        <h3 className="text-base font-semibold text-zinc-100">Persistence and recursion (V1.0, all workloads)</h3>
        <p>Level 1 reuse {V10.reuse.fraction} eligible lookups. Writes {V10.reuse.writes}, persisted {V10.reuse.persisted}, loaded {V10.reuse.loaded}, admitted on first proposal {V10.reuse.admissions}, reused in a later run {V10.reuse.crossRunHits}, evicted {V10.reuse.evictions}, tombstones {V10.reuse.tombstones}, invalidated at load {V10.reuse.invalidatedAtLoad}, live rejections {V10.reuse.liveRejections}.</p>
        <p>Level 2 composites: {V10.reuse.compositeHits} reused of {V10.reuse.compositeProposals} proposals, writes {V10.reuse.compositeWrites}, persisted {V10.reuse.compositePersisted}, admitted on first proposal {V10.reuse.compositeAdmissions}, reused in a later run {V10.reuse.compositeCrossRunHits}.</p>
        <p>{V10.rules.persistence}</p>
      </div>
      <div className="space-y-2" data-v10-generation>
        <h3 className="text-base font-semibold text-zinc-100">Generation and invalidation probes</h3>
        <p className="text-sm text-zinc-300">{V10.rules.generation}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-zinc-400">
              <tr>
                <th className={cell}>Probe</th>
                <th className={cell}>Scale</th>
                <th className={cell}>Expected</th>
                <th className={cell}>Result</th>
                <th className={cell}>Reasons</th>
              </tr>
            </thead>
            <tbody>
              {V10.probes.map((probe) => (
                <tr key={probe.id} className="border-t border-zinc-800" data-v10-probe={probe.id}>
                  <td className={cell}>{probe.id}</td>
                  <td className={cell}>{probe.scale}</td>
                  <td className={cell}>{probe.expect}</td>
                  <td className={cell}>{probe.result}</td>
                  <td className={num}>{probe.reasons}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="space-y-2 text-sm text-zinc-300" data-v10-cheap-check>
        <h3 className="text-base font-semibold text-zinc-100">Cheaper check and soundness</h3>
        <p>{V10.rules.cheapCheck}</p>
        <p>{V10.rules.soundness}</p>
        <p data-v10-fairness>{V10.rules.fairness}</p>
      </div>
      <div className="space-y-1 text-sm text-zinc-300" data-v10-proxy>
        <h3 className="text-base font-semibold text-zinc-100">Economic proxy (proxy, not market price)</h3>
        <p>{V10.statement}</p>
      </div>
      <div className="space-y-1 text-sm" data-v10-roadmap>
        {V10_ROADMAP.map((item) => (
          <p key={item.code} className="text-zinc-300"><span className="font-mono">{item.code}</span> {item.name} — {item.mark}. {item.note}</p>
        ))}
      </div>
      <p className="text-sm text-amber-100" data-v10-boundaries>
        {SCP_STUB_LABEL} 4D-SCP stays unwired. Power needs real board. The acquisition gate stays LOCKED, 0 of 5. Software simulation only. No PHI. No clinical claims.
      </p>
      <p className="font-mono text-xs text-zinc-500">npm run virtual-silicon:v1.0-benchmark · npm run check:virtual-silicon-v1.0</p>
    </section>
  );
}
