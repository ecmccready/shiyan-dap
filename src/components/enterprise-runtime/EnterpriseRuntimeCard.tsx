import {
  buildM635EnterprisePayload,
  buildM635EnterpriseResponse,
} from "@/lib/enterprise-runtime/m635-enterprise-runtime-payload";

/**
 * M636 - Enterprise Runtime Studio card and static /enterprise route.
 * Pass 3, PR 3 of 5 in the M624-M638 Durable Tenant-Isolated Experience Storage & Enterprise Runtime sequence.
 *
 * Calm, executive dark-studio card in the /frontiers and /material-z visual language. It presents the
 * five priorities (durable tenant storage with zero /tmp, Autonomous Agent Runtime, Multiscale Virtual
 * Silicon SIMULATION_ONLY, Independent Benchmarking, Enterprise Governance), the four proprietary
 * advantages (A-D) with VERIFIED_NOW vs GATED_ON_CUSTOMER_RUN pills, the five standing development
 * rules, and the verbatim honesty footer. Server-rendered, no client state.
 */

export const M636_MILESTONE = "M636" as const;
export const M636_CONTRACT = "aethel.enterprise-runtime.m636-enterprise-studio/1" as const;

export interface EnterpriseRuntimeCardView {
  readonly payloadSha256: string;
  readonly priorities: readonly { readonly priority: number; readonly name: string; readonly status: string; readonly readiness: string }[];
  readonly storage: {
    readonly weakness: string;
    readonly requirement: string;
    readonly status: string;
    readonly observations: readonly { readonly observationId: string; readonly environment: string; readonly rootKind: string; readonly durable: boolean }[];
  };
  readonly runtime: { readonly status: string; readonly requirement: string };
  readonly blackwell: { readonly strategy: string; readonly evidenceMode: string; readonly claimBoundary: string; readonly physicalPath: string };
  readonly benchmark: {
    readonly protocolVerdict: string;
    readonly evidenceClass: string;
    readonly workloadCount: number;
    readonly allOracleExact: boolean;
    readonly n1Verdict: string;
    readonly n10Verdict: string;
    readonly tamperProbesRejected: number;
    readonly externalStatus: string;
  };
  readonly governance: {
    readonly verdict: string;
    readonly allowedCount: number;
    readonly deniedCount: number;
    readonly auditDigestSha256: string;
    readonly probesRejected: number;
    readonly probeCount: number;
    readonly guardrails: readonly { readonly guardrailId: string; readonly rule: string }[];
  };
  readonly advantages: readonly {
    readonly advantageId: string;
    readonly name: string;
    readonly basis: string;
    readonly engineeringEvidence: string;
    readonly customerOutcome: string;
  }[];
  readonly rules: readonly { readonly ruleId: string; readonly rule: string; readonly enforcement: string }[];
}

function rec(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) throw new Error("M636: expected object");
  return value as Record<string, unknown>;
}
function num(value: unknown): number {
  if (typeof value !== "number") throw new Error("M636: expected number");
  return value;
}
function str(value: unknown): string {
  if (typeof value !== "string") throw new Error("M636: expected string");
  return value;
}
function list(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error("M636: expected array");
  return value;
}

let cachedView: EnterpriseRuntimeCardView | null = null;

export function buildEnterpriseRuntimeCardView(): EnterpriseRuntimeCardView {
  if (cachedView !== null) return cachedView;
  const p = buildM635EnterprisePayload();
  const summary = rec(p.summary);
  const storage = rec(p.storage);
  const runtime = rec(p.runtime);
  const blackwell = rec(p.blackwell);
  const benchmark = rec(p.benchmark);
  const governance = rec(p.governance);
  const honesty = rec(p.honesty);
  cachedView = {
    payloadSha256: str(buildM635EnterpriseResponse("full").payloadSha256),
    priorities: list(summary.priorities).map((x) => {
      const r = rec(x);
      return { priority: num(r.priority), name: str(r.name), status: str(r.statusOnThisSurface), readiness: str(r.readiness) };
    }),
    storage: {
      weakness: str(storage.weakness),
      requirement: str(storage.zeroTmpRequirement),
      status: str(storage.durableTenantStorageOnThisSurface),
      observations: list(storage.observations).map((x) => {
        const r = rec(x);
        return {
          observationId: str(r.observationId),
          environment: str(r.environment),
          rootKind: str(r.resolvedRootKind),
          durable: r.durableByLandedResolver === true,
        };
      }),
    },
    runtime: { status: str(runtime.statusOnThisSurface), requirement: str(runtime.requirement) },
    blackwell: {
      strategy: str(blackwell.strategy),
      evidenceMode: str(blackwell.evidenceMode),
      claimBoundary: str(blackwell.claimBoundary),
      physicalPath: str(blackwell.physicalPath),
    },
    benchmark: {
      protocolVerdict: str(benchmark.protocolVerdict),
      evidenceClass: str(benchmark.evidenceClass),
      workloadCount: num(benchmark.workloadCount),
      allOracleExact: benchmark.allOutputsMatchEvaluatorOracle === true,
      n1Verdict: str(benchmark.n1Verdict),
      n10Verdict: str(benchmark.n10Verdict),
      tamperProbesRejected: num(benchmark.tamperProbesRejected),
      externalStatus: str(benchmark.externalRealWorldValidationStatus),
    },
    governance: {
      verdict: str(governance.verdict),
      allowedCount: num(governance.allowedCount),
      deniedCount: num(governance.deniedCount),
      auditDigestSha256: str(governance.auditDigestSha256),
      probesRejected: num(governance.probesRejected),
      probeCount: num(governance.probeCount),
      guardrails: list(governance.slaGuardrails).map((x) => {
        const r = rec(x);
        return { guardrailId: str(r.guardrailId), rule: str(r.rule) };
      }),
    },
    advantages: list(governance.proprietaryAdvantages).map((x) => {
      const r = rec(x);
      return {
        advantageId: str(r.advantageId),
        name: str(r.name),
        basis: str(r.basis),
        engineeringEvidence: str(r.engineeringEvidence),
        customerOutcome: str(r.customerOutcome),
      };
    }),
    rules: list(honesty.standingDevelopmentRules).map((x) => {
      const r = rec(x);
      return { ruleId: str(r.ruleId), rule: str(r.rule), enforcement: str(r.enforcementOnThisSurface) };
    }),
  };
  return cachedView;
}

function shortHash(hash: string): string {
  return hash.slice(0, 12) + "…" + hash.slice(-6);
}
function label(s: string): string {
  return s.replace(/_/g, " ");
}

const PILL = "rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.06em]";
const PILL_LIVE = PILL + " border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
const PILL_SIM = PILL + " border-sky-400/30 bg-sky-400/10 text-sky-300";
const PILL_NOT = PILL + " border-white/[0.14] bg-white/[0.03] text-[#b6c0ce]";
const PILL_VERIFIED = PILL + " border-emerald-400/30 bg-emerald-400/10 text-emerald-300";
const PILL_GATED = PILL + " border-amber-400/30 bg-amber-400/10 text-amber-300";
const PANEL = "rounded-xl border border-white/[0.08] bg-[#090b0e]/60 p-5";

function readinessPill(state: string): string {
  if (state === "VERIFIED_NOW") return PILL_VERIFIED;
  if (state === "GATED_ON_CUSTOMER_RUN") return PILL_GATED;
  return PILL_NOT;
}

export interface EnterpriseRuntimeCardProps {
  readonly view?: EnterpriseRuntimeCardView;
}

export function EnterpriseRuntimeCard({ view }: EnterpriseRuntimeCardProps) {
  const v = view ?? buildEnterpriseRuntimeCardView();
  return (
    <section
      aria-label="Enterprise Runtime card"
      data-enterprise-card={M636_MILESTONE}
      data-enterprise-payload-sha256={v.payloadSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">Aethel Node · Enterprise Runtime</p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Five priorities for a production enterprise runtime, shown with what is verified and what is still gated.
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Durable tenant-isolated experience storage comes first and is release-blocking. Governance, the read-only
            evidence API, and this Studio report each priority with its honest boundary.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={PILL_VERIFIED} data-enterprise-acv2-preserved>
            SEALED ACV-2 PRESERVED · AC-2 NOT_MET
          </span>
          <span className={PILL_GATED} data-enterprise-storage-status={v.storage.status}>
            DURABLE STORAGE · RELEASE-BLOCKING
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2" data-enterprise-profile-pills>
        <span className={PILL_LIVE}>CPU_LIVE · sole live substrate</span>
        <span className={PILL_SIM}>Virtual Silicon · SIMULATION_ONLY</span>
        <span className={PILL_NOT}>Physical chip · NOT_ESTABLISHED</span>
      </div>

      <ol className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-5" data-enterprise-priorities>
        {v.priorities.map((p) => (
          <li key={p.priority} className={PANEL} data-enterprise-priority={p.priority}>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Priority {p.priority}</p>
            <h3 className="mt-2 text-sm font-semibold leading-snug text-[#f3f5f8]">{p.name}</h3>
            <p className="mt-3 font-mono text-[11px] leading-relaxed text-[#b6c0ce]">{label(p.status)}</p>
            <span className={"mt-3 inline-block " + readinessPill(p.readiness)}>{label(p.readiness)}</span>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className={PANEL} data-enterprise-storage>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Release-blocking · Durable tenant storage</p>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{v.storage.weakness}</p>
          <p className="mt-2 text-sm leading-relaxed text-[#f3f5f8]">{v.storage.requirement}</p>
          <ul className="mt-3 space-y-1 font-mono text-[11px] text-[#7b8798]">
            {v.storage.observations.map((o) => (
              <li key={o.observationId}>
                {o.environment}: {label(o.rootKind)} · durable {o.durable ? "yes" : "no"}
              </li>
            ))}
          </ul>
          <p className="mt-3 font-mono text-[11px] text-amber-300">{label(v.storage.status)}</p>
        </div>

        <div className={PANEL} data-enterprise-governance>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Enterprise governance · SLA guardrails</p>
          <p className="mt-2 font-mono text-[11px] text-[#2dd4bf]">{label(v.governance.verdict)}</p>
          <dl className="mt-3 space-y-1 font-mono text-[11px] text-[#b6c0ce]">
            <div>
              Reference requests: {v.governance.allowedCount} allowed · {v.governance.deniedCount} denied fail-closed
            </div>
            <div>
              SLA and overclaim probes rejected {v.governance.probesRejected}/{v.governance.probeCount}
            </div>
            <div>Audit digest {shortHash(v.governance.auditDigestSha256)}</div>
            <div>billingWritesEnabled: false</div>
          </dl>
          <ul className="mt-3 space-y-1 text-xs leading-relaxed text-[#7b8798]">
            {v.governance.guardrails.map((g) => (
              <li key={g.guardrailId}>{g.rule}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className={PANEL} data-enterprise-runtime>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Autonomous Agent Runtime</p>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{v.runtime.requirement}</p>
          <p className="mt-3 font-mono text-[11px] text-[#b6c0ce]">{label(v.runtime.status)}</p>
        </div>
        <div className={PANEL} data-enterprise-blackwell>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Blackwell challenge strategy</p>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{v.blackwell.strategy}</p>
          <p className="mt-2 text-xs leading-relaxed text-[#7b8798]">{v.blackwell.claimBoundary}</p>
          <p className="mt-3 font-mono text-[11px] text-sky-300">
            {v.blackwell.evidenceMode} · {label(v.blackwell.physicalPath)}
          </p>
        </div>
        <div className={PANEL} data-enterprise-benchmark>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Independent benchmarking</p>
          <dl className="mt-2 space-y-1 font-mono text-[11px] text-[#b6c0ce]">
            <div>Protocol {label(v.benchmark.protocolVerdict)}</div>
            <div>
              {v.benchmark.workloadCount} workloads · evaluator oracle exact {v.benchmark.allOracleExact ? "yes" : "no"}
            </div>
            <div>
              N = 1 {label(v.benchmark.n1Verdict)} · N = 10 {label(v.benchmark.n10Verdict)}
            </div>
            <div>Tamper probes rejected {v.benchmark.tamperProbesRejected}/8</div>
            <div>{v.benchmark.evidenceClass}</div>
          </dl>
          <p className="mt-3 font-mono text-[11px] text-[#2dd4bf]">{label(v.benchmark.externalStatus)}</p>
          <p className="mt-1 font-mono text-[11px] text-amber-300">customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN</p>
        </div>
      </div>

      <div className="mt-6" data-enterprise-advantages>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#7b8798]">Four proprietary advantages</p>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {v.advantages.map((a) => (
            <li key={a.advantageId} className={PANEL} data-enterprise-advantage={a.advantageId}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#f3f5f8]">
                  {a.advantageId}. {a.name}
                </h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{a.basis}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className={readinessPill(a.engineeringEvidence)}>Engineering · {label(a.engineeringEvidence)}</span>
                <span className={readinessPill(a.customerOutcome)}>Customer outcome · {label(a.customerOutcome)}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6" data-enterprise-standing-rules>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#7b8798]">Standing development and positioning rules</p>
        <ol className="mt-3 space-y-2">
          {v.rules.map((r, i) => (
            <li key={r.ruleId} className="rounded-xl border border-white/[0.06] bg-[#090b0e]/40 px-4 py-3" data-enterprise-rule={r.ruleId}>
              <p className="text-sm text-[#f3f5f8]">
                {i + 1}. {r.rule}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#7b8798]">{r.enforcement}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3" data-enterprise-positioning>
        <div className={PANEL} data-enterprise-competitive-advantage>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Positioning</p>
          <h3 className="mt-2 text-sm font-semibold text-[#f3f5f8]">Competitive advantage, not competitive conformity.</h3>
          <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Aethel Node challenges incumbent definitions of computational advantage, including NVIDIA&apos;s, on its own
            terms: computational efficiency, recursive optimization, autonomous workload adaptation, multiscale Virtual
            Silicon, full-system economics, and verified performance improvement.
          </p>
          <p className="mt-2 font-mono text-[11px] text-sky-300">Virtual Silicon · SIMULATION_ONLY · no live GPU comparison claimed</p>
        </div>
        <div className={PANEL} data-enterprise-persistence-rule>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Persistence through optimization</p>
          <p className="mt-2 font-mono text-sm text-[#f3f5f8]">A_(n+1) = A_n + Δ_frontier</p>
          <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Every iteration must contribute new capability, improve existing capability, or remove a constraint on the
            trajectory. Iterations that do none of these are not promoted.
          </p>
        </div>
        <div className={PANEL} data-enterprise-trajectory>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Strategic trajectory</p>
          <p className="mt-2 text-sm leading-relaxed text-[#f3f5f8]">
            Frontier → Autonomous → Computational advantage → Proprietary infrastructure → Enterprise scale
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Compute/Silicon remains the first vertical, not the architectural limit. No new vertical is added until
            Compute/Silicon has a mature, reusable operating core.
          </p>
        </div>
      </div>

      <p className="mt-6 font-mono text-[11px] text-[#7b8798]" data-enterprise-api-digest>
        Read-only API GET /api/v1/orchestrator/enterprise-runtime · payloadSha256 {shortHash(v.payloadSha256)}
      </p>
    </section>
  );
}

export default EnterpriseRuntimeCard;
