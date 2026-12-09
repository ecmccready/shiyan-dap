/**
 * AR-6.1 Amendment A (controlled depth-selection experiment), rendered INSIDE the AR-6.1 section: the original AR-6.1
 * verdict and the Amendment A verdict side by side, the investigation of the sealed data (where the Micro bias came
 * from, prediction confidence, where deeper paid off), the five pre-registered conditions, the adaptive chooser and its
 * frozen policy, cost per segment and window, the four gaps with paired bootstrap CIs, accuracy against the measured
 * oracle, confidence calibration, stay-shallow / go-deeper recall, routing, the forced-depth diagnostic, restart
 * survival, probes, noise and caveats. Every number comes from src/components/capability/agent-runtime-ar61a-data.ts,
 * generated from the AR-6.1a fixtures; npm run check:agent-runtime-ar6.1a regenerates and compares it. No GPU is
 * present; no GPU number is shown. General-purpose CPU dispatch, not 4D-SCP hardware.
 */
import { AR61_VIEW } from "./agent-runtime-ar61-data";
import { AR61A_VIEW } from "./agent-runtime-ar61a-data";

const cell = "border-b border-zinc-800 px-2 py-1 align-top";
const f4 = (value: number) => value.toFixed(4);
const LABEL: Record<string, string> = {
  "memory-only": "Memory-only (AR-6.1 definition)",
  current: "Current chooser (AR-6.1 complete arm, frozen reference)",
  adaptive: "Adaptive chooser (new module, frozen before evaluation)",
  inline: "Forced Micro (inline)", w4: "Forced Meso (4 workers)", w8: "Forced Macro (8 workers)",
};
const counts = (o: Record<string, number>) => Object.entries(o).map(([k, n]) => `${k} ${n}`).join(", ");

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

export function AgentRuntimeAR61ASection() {
  const o = AR61_VIEW;
  const v = AR61A_VIEW;
  const mb = v.investigation.microBias as unknown as { completeDecisions: number; chooserScore: { min: number; max: number; median: number; atLeast04: number; atLeast07: number }; initialDepth: Record<string, number>; finalDepth: Record<string, number>; actions: Record<string, number>; contractedFromDeeper: number; withMemory: number; adapterInputRanges: Record<string, { min: number; max: number; median: number }> };
  const pc = v.investigation.prediction as unknown as { adapterArgminMatchesOracle: { agree: number; n: number; rate: number }; expectedCostRelativeError: { median: number; p90: number }; completePickMatchesOracle: { hits: number; n: number }; memoryOnlyPickMatchesOracle: { hits: number; n: number } };
  return (
    <div className="space-y-8 rounded-xl border border-sky-800 bg-zinc-950/60 p-4" id="ar61a" data-agent-runtime-ar61a={v.verdict}>
      <section className="space-y-3" id="ar61a-verdict">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">{v.name}</p>
        <h3 className="text-2xl font-bold tracking-tight">Original AR-6.1 and Amendment A, side by side</h3>
        <div className="grid gap-3 sm:grid-cols-2" data-ar61a-side-by-side>
          <div className="space-y-2 rounded-lg border border-zinc-700 p-3">
            <p className="text-xs text-zinc-500">AR-6.1 (original, kept as history)</p>
            <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(o.verdict)}`} data-ar61a-original-verdict={o.verdict}>AR-6.1: {o.verdict}</p>
            <p className="text-xs text-zinc-300">{o.reason}.</p>
          </div>
          <div className="space-y-2 rounded-lg border border-sky-700 p-3">
            <p className="text-xs text-zinc-500">Amendment A (controlled depth-selection experiment)</p>
            <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar61a-verdict={v.verdict}>Amendment A: {v.verdict}</p>
            <p className="text-xs text-zinc-300">{v.reason}.</p>
          </div>
        </div>
        <p className="text-sm text-zinc-300">{v.question}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Amendment A preregistration hash (sealed before any implementation run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256 (fixtures/capability/ar-6.1a.json)</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">Frozen policy sha256</dt><dd className="break-all font-mono">{v.adaptive.policySha256}</dd></div>
          <div><dt className="text-zinc-500">Addendum 1 hash (sealed before the redo; binds the preregistration above)</dt><dd className="break-all font-mono">{v.addendumHash}</dd></div>
          <div><dt className="text-zinc-500">Redo P0 calibration / P1 fixture sha256</dt><dd className="break-all font-mono">{v.calibrationSha256} / {v.p1FixtureSha256}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Seal / addendum / redo calibration / redo P1 / P2 commits (superseded first-run calibration / P1: {v.commits.supersededCalibration.slice(0, 8)} / {v.commits.supersededP1.slice(0, 8)})</dt><dd className="break-all font-mono">{v.commits.seal} / {v.commits.addendum} / {v.commits.calibration} / {v.commits.p1} / {v.commits.run}</dd></div>
        </dl>
      </section>

      <section className="space-y-2" id="ar61a-addendum" data-ar61a-addendum>
        <h3 className="text-lg font-semibold">Addendum 1: why the run was redone</h3>
        <p className="text-sm text-zinc-300">{v.addendum.reason}</p>
        <p className="text-xs text-zinc-400">Machine fingerprint: first run {v.addendum.firstFingerprint.sha256.slice(0, 12)}… (Node {String(v.addendum.firstFingerprint.node)}, {String(v.addendum.firstFingerprint.os)}); redo {v.addendum.redoFingerprint.sha256.slice(0, 12)}… (Node {String(v.addendum.redoFingerprint.node)}, {String(v.addendum.redoFingerprint.os)}).</p>
        <ul className="list-disc pl-5 text-xs text-zinc-300">{v.addendum.attempts.map((x) => <li key={x.id}><span className="font-mono">{x.id}</span> ({x.started}): {x.outcome}. Seen: {x.seen}.</li>)}</ul>
        <p className="text-xs text-zinc-400">{v.addendum.unchanged}</p>
        <p className="text-xs text-zinc-400">{v.addendum.superseded} {v.addendum.retryRule}</p>
        <p className="text-xs text-zinc-500">{v.addendum.smoke}</p>
      </section>

      <section className="space-y-2" id="ar61a-investigation" data-ar61a-investigation>
        <h4 className="text-lg font-semibold">Investigation first (sealed AR-6.1 / AR-6 / AR-5a fixtures only)</h4>
        <p className="text-sm text-zinc-300">{v.investigation.finding}</p>
        <p className="text-xs text-zinc-400">AR-6.1 complete-arm decisions: {mb.completeDecisions}. Chooser score min {mb.chooserScore.min}, median {mb.chooserScore.median}, max {mb.chooserScore.max}; {mb.chooserScore.atLeast04} at or above 0.4, {mb.chooserScore.atLeast07} at or above 0.7. Initial depth {counts(mb.initialDepth)}; final depth {counts(mb.finalDepth)}; adjustments {counts(mb.actions)} ({mb.contractedFromDeeper} contractions from a deeper start; memory present in {mb.withMemory}). Adapter inputs (min / median / max): {Object.entries(mb.adapterInputRanges).map(([k, r]) => `${k} ${r.min} / ${r.median} / ${r.max}`).join("; ")}.</p>
        <p className="text-xs text-zinc-400">Prediction confidence: the adapter&apos;s expected-cost argmin matched the measured oracle in {pc.adapterArgminMatchesOracle.agree} of {pc.adapterArgminMatchesOracle.n} ({pc.adapterArgminMatchesOracle.rate}); expected-cost relative error median {pc.expectedCostRelativeError.median}, p90 {pc.expectedCostRelativeError.p90}. Actual picks matching the oracle: complete {pc.completePickMatchesOracle.hits} / {pc.completePickMatchesOracle.n}, memory-only {pc.memoryOnlyPickMatchesOracle.hits} / {pc.memoryOnlyPickMatchesOracle.n}.</p>
        <p className="text-xs text-zinc-400">Did deeper pay off? AR-6.1 oracle {counts(v.investigation.ar61Oracle)}; inline minus oracle per job: {Object.entries(v.investigation.ar61Gains).map(([j, g]) => `${j} ${g}`).join(", ")}; totals inline {v.investigation.ar61Sums.inline}, per-instance oracle {v.investigation.ar61Sums.oracle}, best fixed per job {v.investigation.ar61Sums.bestFixedPerJob}. AR-6 oracle {counts(v.investigation.ar6Oracle)}; AR-5a oracle {counts(v.investigation.ar5aOracle)}.</p>
      </section>

      <section className="space-y-2" id="ar61a-conditions">
        <h4 className="text-lg font-semibold">Five pre-registered conditions ({v.rounds.dev} development rounds; {v.rounds.eval} evaluation rounds in E1 and in E2)</h4>
        <ul className="list-disc pl-5 text-xs text-zinc-300">{v.conditions.map((c) => <li key={c.id}><span className="font-mono">{c.id}</span>: {c.definition}</li>)}</ul>
        <p className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">adaptive chooser</span>: {v.adaptive.chooserRule}</p>
        <p className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">cell</span>: {v.adaptive.cellRule} <span className="font-mono text-zinc-500">confidence</span>: {v.adaptive.confidenceRule}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar61a-policy>
            <thead><tr className="text-zinc-500"><th className={cell}>Cell</th><th className={cell}>Frozen pick</th><th className={cell}>Confidence</th><th className={cell}>Samples inline / w4 / w8</th><th className={cell}>Mean cost inline / w4 / w8</th><th className={cell}>Failed selections</th><th className={cell}>Revisions</th></tr></thead>
            <tbody>{v.adaptive.cells.map((c) => <tr key={c.cell}><td className={`${cell} font-mono`}>{c.cell}</td><td className={cell}>{c.pick}</td><td className={cell}>{c.confidence}</td><td className={cell}>{c.n.inline} / {c.n.w4} / {c.n.w8}</td><td className={cell}>{c.mean.inline ?? "–"} / {c.mean.w4 ?? "–"} / {c.mean.w8 ?? "–"}</td><td className={cell}>{c.failures.inline + c.failures.w4 + c.failures.w8}</td><td className={cell}>{c.revisions}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2" id="ar61a-costs" data-ar61a-costs>
        <h4 className="text-lg font-semibold">Cost per segment and window (equal job sets, same 8-core cap, same accounting)</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar61a-totals>
            <thead><tr className="text-zinc-500"><th className={cell}>Condition</th><th className={cell}>Fixed P1</th><th className={cell}>Development</th><th className={cell}>E1</th><th className={cell}>Fixed P2</th><th className={cell}>E2</th><th className={cell}>Overall</th><th className={cell}>After restart (P2 fixed + E2)</th></tr></thead>
            <tbody>{v.arms.map((r) => <tr key={r.arm} className={r.arm === "adaptive" ? "text-emerald-200" : ""}><td className={cell}>{LABEL[r.arm]}</td><td className={cell}>{f4(r.fixedP1)}</td><td className={cell}>{f4(r.dev)}</td><td className={cell}>{f4(r.E1)}</td><td className={cell}>{f4(r.fixedP2)}</td><td className={cell}>{f4(r.E2)}</td><td className={cell}>{f4(r.overall)}</td><td className={cell}>{f4(r.e2Window)}</td></tr>)}
              {v.forced.map((r) => <tr key={r.depth} className="text-zinc-500"><td className={cell}>{LABEL[r.depth]} (oracle only)</td><td className={cell}>–</td><td className={cell}>–</td><td className={cell}>{f4(r.E1)}</td><td className={cell}>–</td><td className={cell}>{f4(r.E2)}</td><td className={cell}>–</td><td className={cell}>–</td></tr>)}
              <tr className="text-zinc-500"><td className={cell}>Per-instance oracle (ex post)</td><td className={cell}>–</td><td className={cell}>–</td><td className={cell}>{f4(v.oracleTotal.E1)}</td><td className={cell}>–</td><td className={cell}>{f4(v.oracleTotal.E2)}</td><td className={cell}>–</td><td className={cell}>–</td></tr></tbody>
          </table>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar61a-ci>
            <thead><tr className="text-zinc-500"><th className={cell}>Rival minus adaptive</th><th className={cell}>Overall gap</th><th className={cell}>Overall CI 95%</th><th className={cell}>After-restart gap</th><th className={cell}>After-restart CI 95%</th><th className={cell}>By segment (fixed P1 / dev / E1 / fixed P2 / E2)</th></tr></thead>
            <tbody>{v.gaps.map((g) => <tr key={g.rival}><td className={cell}>{LABEL[g.rival]}</td><td className={cell}>{f4(g.overall)}</td><td className={cell}>[{f4(g.overallCi[0])}, {f4(g.overallCi[1])}]</td><td className={cell}>{f4(g.e2)}</td><td className={cell}>[{f4(g.e2Ci[0])}, {f4(g.e2Ci[1])}]</td><td className={cell}>{f4(g.bySegment.fixedP1)} / {f4(g.bySegment.dev)} / {f4(g.bySegment.E1)} / {f4(g.bySegment.fixedP2)} / {f4(g.bySegment.E2)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">A positive gap means the adaptive chooser cost less. Development (learning) costs are inside the overall window; no amortization. P0 calibration {f4(v.p0.cost)} is charged in full to each durable arm.</p>
      </section>

      <section className="space-y-2" id="ar61a-accuracy" data-ar61a-accuracy>
        <h4 className="text-lg font-semibold">Accuracy against the measured oracle, calibration, stay-shallow / go-deeper</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead><tr className="text-zinc-500"><th className={cell}>Condition</th><th className={cell}>Accuracy E1 / E2 / all (%)</th><th className={cell}>Stay-shallow recall (%)</th><th className={cell}>Go-deeper recall (%)</th><th className={cell}>Evaluation picks</th></tr></thead>
            <tbody>{v.accuracy.map((a) => <tr key={a.arm} className={a.arm === "adaptive" ? "text-emerald-200" : ""}><td className={cell}>{LABEL[a.arm]}</td><td className={cell}>{a.E1} / {a.E2} / {a.all}</td><td className={cell}>{a.stayShallow}</td><td className={cell}>{a.goDeeper}</td><td className={cell}>{counts(a.picks as Record<string, number>)} (n {a.n})</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300" data-ar61a-shallow-deep>Shallow / deep rule {v.shallowDeep.met ? "met" : "NOT met"}: stay-shallow {v.shallowDeep.stayShallow}%, go-deeper {v.shallowDeep.goDeeper}% (each must be at least {v.thresholds.stayShallowRecallMin * 100}%), balance {v.shallowDeep.balance} points (at most {v.thresholds.recallBalanceMax * 100}), deeper-pick rate minus oracle-deeper rate {v.shallowDeep.deeperBias} points (at most {v.thresholds.deeperBiasMax * 100}).</p>
        <p className="text-sm text-zinc-300" data-ar61a-calibration>Calibration rule {v.calibration.met ? "met" : "NOT met"}: Brier {v.calibration.brier}; ECE {v.calibration.ece} (at most {v.thresholds.eceMax}); high-confidence (at least {v.thresholds.highConfidence}) wrong picks {v.calibration.highConfidenceWrong} = {v.calibration.highConfidenceWrongRate}% of {v.calibration.n} (at most {v.thresholds.highConfidenceWrongRateMax * 100}%); mean confidence {v.calibration.meanConfidence}% vs accuracy {v.calibration.accuracy}%.</p>
        <p className="text-xs text-zinc-400">Reliability bins (confidence → accuracy): {v.calibration.bins.map((b) => `${b.bin}: n ${b.n}, conf ${b.conf}%, acc ${b.acc}%`).join("; ")}.</p>
      </section>

      <section className="space-y-2" id="ar61a-routing" data-ar61a-routing>
        <h4 className="text-lg font-semibold">Routing distribution and the forced-depth diagnostic</h4>
        <ul className="text-xs text-zinc-300">{Object.entries(v.routing).map(([arm, segs]) => <li key={arm}>{LABEL[arm]}: {Object.entries(segs as Record<string, Record<string, number>>).map(([s, c]) => `${s} ${counts(c)}`).join("; ")}</li>)}</ul>
        <p className="text-xs text-zinc-400">Adaptive modes: {Object.entries(v.modes).map(([s, c]) => `${s} ${counts(c as Record<string, number>)}`).join("; ")}. Development learning: {v.devLearning.admitted} admitted samples, {v.devLearning.failedSelections} failed selections, {v.devLearning.unadmitted} unadmitted outcomes.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300" data-ar61a-forced>
            <thead><tr className="text-zinc-500"><th className={cell}>Job (E1 + E2)</th><th className={cell}>Forced Micro / Meso / Macro</th><th className={cell}>Meso / Macro gain vs Micro</th><th className={cell}>Oracle</th><th className={cell}>Adaptive / current / memory-only</th><th className={cell}>Adaptive picks</th></tr></thead>
            <tbody>{v.forcedPerJob.map((r) => <tr key={r.job} className={r.subset ? "text-zinc-100" : "text-zinc-400"}><td className={cell}>{r.job}{r.subset ? " (diagnostic subset)" : ""}</td><td className={cell}>{f4(r.inline)} / {f4(r.w4)} / {f4(r.w8)}</td><td className={cell}>{f4(r.meso)} / {f4(r.macro)}</td><td className={cell}>{counts(r.oracle as Record<string, number>)}</td><td className={cell}>{f4(r.adaptive)} / {f4(r.current)} / {f4(r.memoryOnly)}</td><td className={cell}>{counts(r.adaptivePicks as Record<string, number>)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2" id="ar61a-restart" data-ar61a-restart>
        <h4 className="text-lg font-semibold">Restart survival: {v.restart.survival ? "yes" : "no"}</h4>
        <p className="text-sm text-zinc-300">P2 adaptive picks derived from the loaded frozen policy: {v.restart.derived ? "yes" : "no"}. Policy frozen before evaluation and unchanged through all {v.frozen.evalPersists} evaluation persists: {v.frozen.policyFrozenThroughEval ? "yes" : "no"}; no learning during evaluation: {v.frozen.noLearnInEval ? "yes" : "no"}. Frozen sha256 {v.restart.policy.frozenSha256}; loaded in P2 {v.restart.policy.loadedSha256 === v.restart.policy.frozenSha256 ? "identical" : "different"}.</p>
        <ul className="list-disc pl-5 text-xs text-zinc-300">{v.restart.arms.map((a) => <li key={a.arm}>{LABEL[a.arm]}: P2 file {a.fileAccepted ? "accepted" : "rejected"}, calibration {a.calibrationAccepted ? "accepted" : "rejected"}, sha256 {a.sameAsP1 ? "equals" : "differs from"} P1&apos;s last persist; {a.bytes} bytes, load {a.loadMs} ms.</li>)}</ul>
        <ul className="text-xs text-zinc-400">{v.launches.map((l) => <li key={l.phase} className="font-mono">{l.phase.toUpperCase()} pid {l.pid} exit {l.exit} alive-after {l.alive ? "yes" : "no"} TMPDIR-removed {l.tmpRemoved ? "yes" : "no"} env [{l.env}] {l.spawnedAt} → {l.exitedAt}</li>)}</ul>
      </section>

      <section className="space-y-2" id="ar61a-verification" data-ar61a-probes>
        <h4 className="text-lg font-semibold">Verification, noise, probes, flow log</h4>
        <p className="text-sm text-zinc-300">Every measured trial completed: {v.complete ? "yes" : "no"}; every output bit-exact: {v.allVerified ? "yes" : "no"}; every probe refused: {v.probesRefused ? "yes" : "no"}. Noise rule: mean foreign load {v.noise.mean} cores, max {v.noise.max} ({v.noise.pass ? "pass" : "fail"}).</p>
        <p className="text-xs text-zinc-500" data-ar61a-divergence>div X = 0 stays a design hypothesis (logged only; holds by accounting): {v.divergence.cells} cells, {v.divergence.inflowTotal} work units in, max |inflow − outflow| = {v.divergence.maxAbs}, non-zero in {v.divergence.nonZero} cells.</p>
        <ul className="text-xs text-zinc-300">{v.probes.map((p) => <li key={p.id}><span className="font-mono">{p.id}</span> {p.refused ? "refused as declared" : "FAILED"}: {p.detail}</li>)}</ul>
        <p className="text-xs text-zinc-500">CPU: {v.inventory.cpu}; {v.inventory.logical} logical / {v.inventory.physical} physical cores; Node {v.inventory.node}; GPU {v.inventory.gpuUsable ? "present" : "none usable"}. Redo seeds (prefix {v.seeds.prefix}): {v.seeds.eval} evaluation (odd, from {v.seeds.firstEval}), {v.seeds.dev} development (even, from {v.seeds.firstDev}), {v.seeds.calibration} calibration.</p>
      </section>

      <section className="space-y-2" id="ar61a-caveats">
        <h4 className="text-lg font-semibold">Caveats, post-run notes and pre-registered rules</h4>
        <ul className="list-disc pl-5 text-xs text-zinc-300">{v.caveats.map((x, i) => <li key={i} data-ar61a-caveat>{x}</li>)}</ul>
        <ul className="list-disc pl-5 text-xs text-zinc-300" data-ar61a-notes>{v.postRunNotes.map((n) => <li key={n.id}><span className="font-mono">{n.id}</span> ({n.found}): {n.note}</li>)}</ul>
        {Object.entries(v.rules).map(([k, text]) => <p key={k} className="text-xs text-zinc-400"><span className="font-mono text-zinc-500">{k}</span>: {text}</p>)}
        <p className="text-xs text-zinc-500">4D-SCP STUB: neither called nor integrated. Power needs real board; acquisition gate LOCKED 0 of 5; pipeline-first; customer acquisition is later.</p>
      </section>
    </div>
  );
}
