/**
 * Agent Runtime milestone (AR-1), the software milestone after V1.4: the loop, the dispatch permissions, both agents'
 * scale choices against the frozen V1.4 policy, the full cost ledger, and the verdict.
 * Every number comes from src/components/capability/agent-runtime-ar1-data.ts, generated from
 * fixtures/agent-runtime/agent-runtime-ar1.json; npm run check:agent-runtime regenerates and compares it.
 * Software simulation only. Not a physical chip. Not a customer-facing agent product.
 */
import Link from "next/link";
import { SCP_STUB_LABEL } from "@/lib/capability/engine/virtual-silicon/skip-recovery";
import { AR1_VIEW } from "./agent-runtime-ar1-data";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const cell = "border-b border-zinc-800 px-2 py-1 align-top";

function verdictClass(verdict: string): string {
  if (verdict === "MET") return "border-emerald-600 bg-emerald-950 text-emerald-100";
  if (verdict === "NOT MET") return "border-rose-600 bg-rose-950 text-rose-100";
  return "border-amber-600 bg-amber-950 text-amber-100";
}

function yes(value: boolean): string {
  return value ? "yes" : "no";
}

export function AgentRuntimeLoop() {
  const loop = AR1_VIEW.loop;
  return (
    <section className="space-y-3" id="loop" data-ar1-loop>
      <h2 className="text-2xl font-semibold">The loop</h2>
      <ol className="grid gap-3 sm:grid-cols-4">
        {loop.map((stage, index) => (
          <li key={stage.id} className="rounded-lg border border-zinc-700 p-3 text-sm">
            <p className="font-mono text-xs text-zinc-500">{index + 1} · {stage.id}</p>
            <p className="font-semibold text-zinc-100">{stage.name}</p>
            <p className="text-zinc-300">{stage.steps.join(" · ")}</p>
            <p className="mt-1 text-xs text-zinc-500">{index < loop.length - 1 ? `→ ${loop[index + 1]!.name}` : "→ next agent action (back to Workspace A)"}</p>
          </li>
        ))}
      </ol>
      <p className="text-sm text-zinc-400">
        In this demonstration: Workspace A verifies the V1.4 evidence and plans two orders; the Agent Runtime dispatches them with explicit permissions; each agent picks its scale from the frozen V1.4 policy and executes on the unchanged Virtual Multiscale Silicon driver; the measured, bit-exact outcomes are returned to the existing <code>.self()</code> memory; and the next agent action reads them back.
      </p>
    </section>
  );
}

export function AgentRuntimeSection() {
  const v = AR1_VIEW;
  return (
    <div className="space-y-10" data-agent-runtime-ar1={v.verdict}>
      <section className="space-y-3" id="verdict">
        <p className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.18em] ${verdictClass(v.verdict)}`} data-ar1-verdict-badge>
          AR-1 demonstration verdict: {v.verdict}
        </p>
        <p className="text-zinc-200" data-ar1-statement>{v.statement}</p>
        <p className="rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100" data-ar1-caveat>{v.rules.caveat}</p>
        <dl className="grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
          <div><dt className="text-zinc-500">Preregistration hash (sealed before any run)</dt><dd className="break-all font-mono">{v.preregistrationHash}</dd></div>
          <div><dt className="text-zinc-500">Fixture sha256</dt><dd className="break-all font-mono">{v.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">V1.4 evidence consulted (fixture sha256, verified {yes(v.v14.verified)})</dt><dd className="break-all font-mono">{v.v14.fixtureSha256}</dd></div>
          <div><dt className="text-zinc-500">V1.4 frozenChoicesSha256</dt><dd className="break-all font-mono">{v.v14.frozenChoicesSha256}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Fresh seeds used by the two families (never used in V0-V1.4)</dt><dd className="font-mono">{Object.entries(v.demoSeeds).map(([family, seeds]) => `${family}: ${[...seeds.pool, ...seeds.fresh].join(", ")}`).join(" · ")}</dd></div>
          <div className="sm:col-span-2"><dt className="text-zinc-500">Replay</dt><dd className="font-mono">{v.commands.demo} · {v.commands.check}</dd></div>
        </dl>
      </section>

      <AgentRuntimeLoop />

      <section className="space-y-3" id="dispatch" data-ar1-dispatch>
        <h2 className="text-2xl font-semibold">Dispatch permissions and scale choices</h2>
        <p className="text-sm text-zinc-400">{v.rules.dispatch}</p>
        <p className="text-sm text-zinc-400">{v.rules.policy}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-400">
              <tr><th className={cell}>Agent</th><th className={cell}>Family</th><th className={cell}>Allowed scales</th><th className={cell}>Op budget</th><th className={cell}>Namespaces</th><th className={cell}>Frozen V1.4 choice</th><th className={cell}>Agent&apos;s choice</th><th className={cell}>Matches</th></tr>
            </thead>
            <tbody>
              {v.agents.map((agent) => (
                <tr key={agent.agentId} data-ar1-agent={agent.agentId}>
                  <td className={cell}>{agent.agentId}</td>
                  <td className={cell}>{agent.family} ({agent.tasks} tasks, {agent.shape.runs} runs x {agent.shape.epochsPerRun} epochs x {agent.shape.tasksPerEpoch})</td>
                  <td className={cell}>{agent.permissions.allowedActions.join(", ")}</td>
                  <td className={cell}>{agent.permissions.opBudget}</td>
                  <td className={cell}>{agent.permissions.memoryNamespaces.join(", ")}</td>
                  <td className={cell}>{agent.frozenChoice}</td>
                  <td className={cell}>{agent.action} at {agent.level} ({agent.arm})</td>
                  <td className={cell}>{yes(agent.matchesPolicy)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          {v.agents.map((agent) => (
            <li key={agent.agentId}>
              {agent.agentId}: V1.4 recorded evidence for {agent.family}: optimized L0 {agent.evidence.recordedOptimizedL0}, L1-reuse {agent.evidence.recordedL1Reuse}, L2-reuse {agent.evidence.recordedL2Reuse} (proxy numerators). Scaled L1 family of condition (a): {agent.evidence.scaledL1Family}; L2-benefit families of condition (b): {agent.evidence.l2BenefitFamilies.join(", ")}.
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3" id="outcomes" data-ar1-outcomes>
        <h2 className="text-2xl font-semibold">Verifiable outcomes</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-400">
              <tr><th className={cell}>Agent</th><th className={cell}>Verified</th><th className={cell}>Cells bit-exact</th><th className={cell}>Face mismatches</th><th className={cell}>V0 probes rejected</th><th className={cell}>Memory probes rejected</th><th className={cell}>Private reads refused</th><th className={cell}>Child computations avoided</th><th className={cell}>Execution numerator</th><th className={cell}>Within budget</th></tr>
            </thead>
            <tbody>
              {v.agents.map((agent) => (
                <tr key={agent.agentId}>
                  <td className={cell}>{agent.agentId}</td>
                  <td className={cell}>{agent.verified}</td>
                  <td className={cell}>{agent.cellsBitExact}</td>
                  <td className={cell}>{agent.faceMismatches}</td>
                  <td className={cell}>{agent.v0Probes}</td>
                  <td className={cell}>{agent.memoryProbes}</td>
                  <td className={cell}>{agent.privateReads}</td>
                  <td className={cell}>{agent.childComputationsAvoided}</td>
                  <td className={cell}>{agent.executionNumerator}</td>
                  <td className={cell}>{yes(agent.withinBudget)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-400">
          Bit-exactness is checked against a plain flat recomputation of every task (reference numerators {v.agents.map((agent) => `${agent.agentId} ${agent.referenceNumerator}`).join(", ")}). That reference is charged to verification below. It is the price of a full bit-exact audit in this demonstration, not a production verification design.
        </p>
      </section>

      <section className="space-y-3" id="coordination" data-ar1-coordination>
        <h2 className="text-2xl font-semibold">Coordination through the tetrahedral interface</h2>
        <p className="text-sm text-zinc-400">{v.rules.coordination}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          {v.exchanges.map((item) => (
            <li key={`${item.from}-${item.to}`}>
              {item.from} → {item.to}: committed views match {yes(item.viewsMatch)}, receipt decoded intact {yes(item.decodedMatches)}, private read refused {yes(item.privateReadRefused)}, decoded spend {item.spend}, {item.ops} coordination ops.
            </li>
          ))}
          <li>Shared budget {v.budgets.shared}; left for agent-2 after agent-1&apos;s receipt: {v.sharedLeft}.</li>
        </ul>
      </section>

      <section className="space-y-3" id="memory" data-ar1-memory>
        <h2 className="text-2xl font-semibold">Verified recursive memory and the next agent action</h2>
        <p className="text-sm text-zinc-400">{v.rules.memory}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-400">
              <tr><th className={cell}>Namespace</th><th className={cell}>Retained</th><th className={cell}>Records</th><th className={cell}>Writes</th><th className={cell}>Audited before persist</th><th className={cell}>Image sha256</th></tr>
            </thead>
            <tbody>
              {v.retention.map((item) => {
                const ns = v.namespaces.find((entry) => entry.name === item.namespace);
                return (
                  <tr key={item.namespace}>
                    <td className={cell}>{item.namespace}</td>
                    <td className={cell}>{yes(item.retained)}</td>
                    <td className={cell}>{item.records}</td>
                    <td className={cell}>{item.writes}</td>
                    <td className={cell}>{item.audited}</td>
                    <td className={`${cell} break-all font-mono text-xs`}>{ns ? ns.imageSha256 : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300" data-ar1-recall>
          {v.recalls.map((item) => (
            <li key={item.orderId}>
              Next action {item.orderId} ({item.agentId} reads {item.namespace}): {item.served} child outcomes served, {item.hits} verified hits, {item.crossRunHits} from the persisted image, {item.misses} misses, {item.rejections} rejections, {item.writes} writes, {item.bitExact} of {item.served} bit-exact against the pure V0 reference.
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3" id="probes" data-ar1-probes>
        <h2 className="text-2xl font-semibold">Refusal probes</h2>
        <p className="text-sm text-zinc-400">{v.rules.probes}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
          {v.probes.map((item) => (
            <li key={item.id}>{item.id}: refused {yes(item.refused)}. {item.reason}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-3" id="ledger" data-ar1-ledger>
        <h2 className="text-2xl font-semibold">Cost ledger</h2>
        <p className="text-sm text-zinc-400">{v.rules.cost}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-400">
              <tr><th className={cell}>Component</th><th className={cell}>Counted ops</th><th className={cell}>of which memory ops</th><th className={cell}>Proxy numerator</th></tr>
            </thead>
            <tbody>
              {v.ledgerByComponent.map((item) => (
                <tr key={item.component}><td className={cell}>{item.component}</td><td className={cell}>{item.totalOps}</td><td className={cell}>{item.memoryOps}</td><td className={cell}>{item.numerator}</td></tr>
              ))}
              <tr className="font-semibold"><td className={cell}>Total</td><td className={cell}>{v.ledgerTotal.totalOps}</td><td className={cell}>{v.ledgerTotal.memoryOps}</td><td className={cell}>{v.ledgerTotal.numerator}</td></tr>
              <tr className="text-zinc-400"><td className={cell}>Independent running tally</td><td className={cell}>{v.tally.totalOps}</td><td className={cell}>{v.tally.memoryOps}</td><td className={cell}>{v.tally.numerator}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-300">By actor: {v.ledgerByActor.map((item) => `${item.actor} ${item.numerator}`).join(" · ")} (proxy, not market price).</p>
        <details className="rounded-lg border border-zinc-800 p-3 text-xs text-zinc-400">
          <summary className="cursor-pointer text-zinc-300">Every ledger entry ({v.ledgerEntries.length})</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {v.ledgerEntries.map((item, index) => (
              <li key={index}>{item.component} · {item.actor} · {item.label}: {item.totalOps} ops ({item.memoryOps} memory) = {item.numerator}</li>
            ))}
          </ol>
        </details>
      </section>

      <section className="space-y-3" id="criteria" data-ar1-criteria>
        <h2 className="text-2xl font-semibold">Pre-registered success condition</h2>
        <p className="text-sm text-zinc-300">{v.rules.success}</p>
        <p className="text-sm text-zinc-300">{v.rules.verdict}</p>
        <p className="text-sm text-zinc-200">
          {Object.entries(v.criteria).map(([id, passed]) => `${id} ${passed ? "held" : "failed"}`).join(" · ")} · V1.4 evidence verified {yes(v.evidenceOk)} · two full runs identical {yes(v.repeatIdentical)}
        </p>
        <p className="text-sm text-zinc-400">{v.rules.smoke}</p>
      </section>

      <section className="space-y-2 rounded-lg border border-zinc-700 p-4 text-sm text-zinc-300" id="boundaries" data-ar1-boundaries>
        <p className="font-semibold text-sky-100">{SCP_STUB_LABEL}</p>
        <p>{v.rules.boundaries}</p>
        <p>V1.5 Hardware correspondence stays PROPOSED and unchanged. AR-1 adds no geometry, level, or cost reduction.</p>
        <p>
          Back into the pipeline: <Link href="/workspace" className={linkClass}>Workspace A</Link> · <Link href="/workbench" className={linkClass}>Workbench B</Link> · <Link href="/workbench/proof" className={linkClass}>Proof</Link> · <Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link> · <Link href="/workbench/virtual-silicon" className={linkClass}>Aethel Virtual Silicon</Link> · <Link href="/workbench/virtual-silicon#v14-scaled-l1-genuine-l2" className={linkClass}>V1.4 record</Link>
        </p>
      </section>
    </div>
  );
}
