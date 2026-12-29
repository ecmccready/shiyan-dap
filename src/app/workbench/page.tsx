import Link from "next/link";
import { githubConnectionStatus } from "@/core/github-reference";
import { isTenantAuthConfigured } from "@/core/tenant-auth";
import { evaluateAcquisitionGate } from "@/lib/trajectory/acquisition-gate";
import { ISAACLAB_FIXTURE_LABEL } from "@/lib/trajectory/labels";
import { loadIsaacView } from "@/lib/trajectory/isaaclab-load";
import { CustomerWorkloadRunner } from "@/components/customer-execution/CustomerWorkloadRunner";
import WorkbenchEmergentCockpitPanel from "@/components/WorkbenchEmergentCockpitPanel";
import ComputeSiliconCockpitBanner from "@/components/ComputeSiliconCockpitBanner";
import ProductionExecutionStackPanel from "@/components/ProductionExecutionStackPanel";
import VirtualCompetitivenessProofPanel from "@/components/VirtualCompetitivenessProofPanel";
import ComputeLoopWorkbenchMount from "@/components/ComputeLoopWorkbenchMount";
import ComputeProductWorkbenchMount from "@/components/product-studio/ComputeProductWorkbenchMount";
import AgentNativeProductLoopMount from "@/components/product-studio/AgentNativeProductLoopMount";
import DistributedFabricStudioMount from "@/components/distributed-fabric/DistributedFabricStudioMount";
import AgentWorkloadLoopStudioMount from "@/components/agent-workload-loop/AgentWorkloadLoopStudioMount";
import NonlinearComputeDynamicsStudioMount from "@/components/nonlinear-compute-dynamics/NonlinearComputeDynamicsStudioMount";
import NonlinearFoundryStudioMount from "@/components/nonlinear-foundry/NonlinearFoundryStudioMount";
import VirtualGpuTrajectoryStudioMount from "@/components/virtual-gpu-trajectory/VirtualGpuTrajectoryStudioMount";

import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import { ProvenResultsSection } from "@/components/commercial/ProvenResultsSection";

export const dynamic = 'force-dynamic';

const CUSTOMER_WORKFLOW_STEPS = [
  ["1. Bring a workload", "Choose a workload and its correctness check."],
  ["2. See its baseline", "Measure current CPU cost before changing anything."],
  ["3. Try improvements", "Run bounded candidate strategies on live CPU."],
  ["4. Check the proof", "Inspect the verified receipt and full cost accounting."],
  ["5. Keep or revert", "Keep the improved result or keep your original baseline."],
] as const;

export default function WorkbenchDashboardPage() {
  const github = githubConnectionStatus();
  const tenants = isTenantAuthConfigured();
  const gate = evaluateAcquisitionGate();
  const isaac = loadIsaacView();
  return (
    <main className="mx-auto max-w-5xl space-y-10 px-4 py-10 text-zinc-300 sm:px-6 sm:py-14">
      <header
        data-workbench-product-hero
        className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
      >
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#2dd4bf]">
            Aethel Node // Workbench
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Optimize a workload and check the proof
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#b6c0ce]">
            Bring a workload, see its baseline, try improvements on live CPU, check the proof
            receipt, and keep the result or keep the original. You only pay after verified value on
            your own run.
          </p>
        </div>

        <ol className="grid list-none gap-3 p-0 sm:grid-cols-5">
          {CUSTOMER_WORKFLOW_STEPS.map(([stepTitle, stepBody]) => (
            <li
              key={stepTitle}
              className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-3.5"
            >
              <p className="text-xs font-medium text-[#f3f5f8]">{stepTitle}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#9aa6b8]">{stepBody}</p>
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <a
            href="#run-your-workload"
            className="inline-flex items-center justify-center rounded-xl border border-[#2dd4bf]/50 bg-[#2dd4bf]/15 px-5 py-2.5 text-sm font-medium text-[#f3f5f8] transition-colors hover:bg-[#2dd4bf]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
          >
            Run your workload
          </a>
          <a
            href="#proven-results"
            className="inline-flex items-center justify-center text-sm text-[#b6c0ce] underline underline-offset-4 transition-colors hover:text-white"
          >
            See what we&apos;ve proven
          </a>
        </div>
      </header>

      <CustomerWorkloadRunner />

      <ProvenResultsSection />

      <section
        aria-label="Compute / Silicon commercial launch navigation"
        data-workbench-commercial-flow
        className="mb-6 space-y-3 rounded-xl border border-white/[0.08] bg-[#11151c] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8b96a6]">
              Compute / Silicon · Commercial Flow
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#d1d8e3]">
              <span className="rounded-md border border-white/[0.08] bg-[#0c0f14] px-2 py-0.5">
                Assessment
              </span>
              <span className="text-[#64748b]">→</span>
              <span className="rounded-md border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-2 py-0.5 font-medium text-[#5eead4]">
                Proof
              </span>
              <span className="text-[#64748b]">→</span>
              <span className="rounded-md border border-white/[0.08] bg-[#0c0f14] px-2 py-0.5">
                Acceptance
              </span>
              <span className="text-[#64748b]">→</span>
              <span className="rounded-md border border-white/[0.08] bg-[#0c0f14] px-2 py-0.5">
                Pilot / License
              </span>
            </div>
          </div>

          <nav aria-label="Workbench commercial links" className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/"
              className="rounded-lg border border-white/[0.08] bg-[#0c0f14] px-2.5 py-1.5 text-[#b6c0ce] transition hover:border-white/[0.18] hover:text-white"
            >
              Entry
            </Link>
            <Link
              href="/launch"
              className="rounded-lg border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-2.5 py-1.5 font-medium text-[#5eead4] transition hover:border-[#2dd4bf]/60 hover:bg-[#2dd4bf]/15"
            >
              Commercial Launch Brief
            </Link>
            <Link
              href="/workbench/equivalent-linear"
              className="rounded-lg border border-white/[0.12] bg-[#0c0f14] px-2.5 py-1.5 text-[#e2e8f0] transition hover:border-[#2dd4bf]/40 hover:text-[#5eead4]"
            >
              Equivalent-Linear Virtual Material
            </Link>
          </nav>
        </div>

        <details className="rounded-lg border border-white/[0.06] bg-[#0c0f14] px-3 py-2 text-xs text-[#8b96a6]">
          <summary className="cursor-pointer list-none font-mono text-[11px] text-[#b6c0ce] hover:text-white">
            Evidence &amp; commercial boundaries (click to expand)
          </summary>
          <p className="mt-2 leading-relaxed">
            CPU_LIVE is the sole live customer execution substrate. Virtual Silicon, Virtual GPU
            metrics, and Equivalent-Linear models are strictly SIMULATION_ONLY (evidenceOnly: true,
            canOverrideCpuGate: false). Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
            Acquisition gate LOCKED (0 of 5). Physical board: needs real board.
          </p>
        </details>
      </section>

      
      <CalmDisclosure
        title="Research and technical detail"
        meta="Engineering telemetry, internal studios, and reference mounts"
        defaultOpen={false}
      >
        <div className="space-y-6">
          <ComputeSiliconCockpitBanner />
      <p className="text-sm text-zinc-400 mb-6">
        Live middleware: POST /api/v1/telemetry with predicted and observed. Non-converged runs return review_flag: &quot;DRIFT_EXCEEDED&quot;. Optional auto_proof stores the result.
      </p>
      <div className="border border-zinc-800 rounded-xl p-5 bg-zinc-950 text-sm">
        Routes are force-dynamic. Suspense boundary is in the workbench layout.
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Production persistence</div>
        <div className="text-sm text-zinc-400">
          Active. Experience records are append-only and integrity-checked: each write stores a sha256 of the record, and every read recomputes it and rejects a mismatch. Records persist across restarts on the local file store; on Vercel they live in /tmp and do not outlast the instance unless AETHEL_HF_MEMORY_ROOT points at durable storage.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Deterministic proof</div>
        <div className="text-sm text-zinc-400">
          Active. With an integer seed, /api/v1/telemetry runs 8 seeded drift transformations and checks two expected relations (anchor held, Φ stable within 0.05). The same seed and inputs reproduce the same PASS or FAIL verdict. No seed or non-evaluable inputs return INCONCLUSIVE. With auto_proof, the seed, transformations, relations and verdict are stored in the integrity-checked experience record.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Platform contract</div>
        <div className="text-sm text-zinc-400">
          Executable (aethel.run/1). A third-party Workbench can POST a standard run to /api/v1/runs and verify it at GET /api/v1/runs/&#123;experience_id&#125;. The server computes the verdict from seed and inputs, rejects caller-supplied verdicts, and re-checks the stored record hash on verify. Verification is a deterministic metamorphic check, not an independent replay. On Vercel, runs are stored per instance unless durable storage is configured.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">GitHub connection and tenant boundary</div>
        <div className="text-sm text-zinc-400">
          {github.configured
            ? `GitHub connection authorized: read-only, ${github.allowlisted_repos} allowlisted repo(s), each readable only by its owning tenant.`
            : "GitHub connection not configured on this deployment: reference reads are refused until a read-only token and repo allowlist are set."}{" "}
          {tenants
            ? "Tenant boundary enforced: the tenant comes from the server-checked API key, and each tenant can only read, verify and list its own runs and references."
            : "Tenant keys are not configured, so run submission, verification, proof storage and references are blocked (fail closed)."}{" "}
          The founder repo snapshot in fixtures/references was read with authorized access and lists commit, file and contract hashes.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Stream harness</div>
        <div className="text-sm text-zinc-400">
          scripts/stream-test-telemetry.ts posts two frames to /api/v1/telemetry. Start the dev server, then run npx tsx scripts/stream-test-telemetry.ts.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Auto proof</div>
        <div className="text-sm text-zinc-400">
          Include auto_proof: true in the telemetry POST. The route hashes and stores the result as an experience record and returns experience_id and hash.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Live middleware</div>
        <div className="text-sm text-zinc-400">
          /api/v1/telemetry accepts predicted and observed values. The metamorphic engine evaluates Φ under drift. Non-converged runs return review_flag: &quot;DRIFT_EXCEEDED&quot;. /api/v1/proof hashes and stores the result as an experience record.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Drift review</div>
        <div className="text-sm text-zinc-400">
          When Φ does not converge, the telemetry response includes review_flag: &quot;DRIFT_EXCEEDED&quot;. Flag the runtime for human review.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Automated proof</div>
        <div className="text-sm text-zinc-400">
          POST /api/v1/proof hashes the telemetry result and stores it as an experience record. The proof is content-hashed and available for inspection.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Five evidence conditions</div>
        <div className="text-sm text-zinc-400">
          Non-synthetic source observations. Reproducible improvement against a declared baseline. Independent review. Measured customer outcome. Owner authorization.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Platform contract</div>
        <div className="text-sm text-zinc-400">
          Aethel Node Extension Architecture v1.1. A third-party Workbench produces ExperienceRecord, VerificationResult, MetamorphicResult, and NextActionProposal without modifying the core engine.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Recursive improvement</div>
        <div className="text-sm text-zinc-400">
          Shiyan DAP → Aethel executes → Verifies → Hugging Face remembers → ROE improves next action. Run 1 must influence Run 2.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Commercial offer</div>
        <div className="text-sm text-zinc-400">
          Prove the outcome. Then decide. The offer page directs visitors into the proof journey first.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Acquisition gate</div>
        <div className="text-sm text-zinc-400">
          Acquisition remains locked until the five evidence conditions are met. The agent prepares an opportunity and requests approval before contacting anyone.
        </div>
      </div>
      <section className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950" data-acquisition-gate={gate.status_line}>
        <div className="text-xs uppercase tracking-widest text-amber-300 mb-2">Acquisition gate evidence</div>
        <p className="text-2xl font-semibold text-white mb-2">{gate.locked ? "LOCKED" : "OPEN"}</p>
        <p className="text-sm text-zinc-300 mb-4">
          {gate.met_count} of {gate.condition_count} conditions met from committed evidence. The gate stays locked until every condition is met by committed non-synthetic evidence. Synthetic examples do not meet Non-synthetic source observations.
        </p>
        <ol className="space-y-4">
          {gate.conditions.map((condition) => (
            <li key={condition.key} className="min-w-0 border border-zinc-800 rounded-lg p-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <p className="font-medium text-white">{condition.id}. {condition.label}</p>
                <p className={condition.met ? "text-emerald-300" : "text-zinc-400"}>{condition.met ? "Met" : "Not met"}</p>
              </div>
              <p className="mt-2 text-sm text-zinc-300">
                {condition.satisfiableWithRealTelemetry ? "Can be satisfied with real telemetry." : "Not supplied by robot telemetry."}
              </p>
              <p className="mt-1 text-sm text-zinc-500">{condition.telemetryNote}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-amber-200">{ISAACLAB_FIXTURE_LABEL}</p>
        <p className="mt-2 text-sm text-zinc-300">
          The fixture verdict is {isaac.verdict}. Seed {isaac.seed}, disturbance profile {isaac.disturbance_profile}. It does not meet any of the five conditions. Non-synthetic source observations rejects synthetic data. Reproducible improvement against a declared baseline requires a real committed log, so the paired fixture run stays unmet and is fixture-only. Independent review, measured customer outcome, and owner authorization are not supplied by this rollout. The gate stays locked.
        </p>
        <p className="mt-4 text-sm text-zinc-400">{gate.discrepancy}</p>
        <p className="mt-4 text-sm">
          <Link href="/workbench/conditions" className="text-emerald-400 underline underline-offset-2">Five evidence conditions</Link>
          {" · "}
          <Link href="/workbench/journey" className="text-emerald-400 underline underline-offset-2">Evidence pack</Link>
        </p>
      </section>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Proof journey</div>
        <div className="text-sm text-zinc-400">
          /workbench/journey is the front door. One guided experience: objective, paired experiment, measurement, verification, disposition, acquisition readiness.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Domains</div>
        <div className="text-sm text-zinc-400">
          The Do group in the Domains dropdown links to Live telemetry, Drift review, Live middleware, Auto proof, Stream harness, and Automated proof.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Hugging Face memory</div>
        <div className="text-sm text-zinc-400">
          Append-only founder experience archive. Level 4 is authoritative. Hugging Face stores versioned records. ROE retrieves and qualifies.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">ROE next-action</div>
        <div className="text-sm text-zinc-400">
          ROE retrieves prior eligible experiences, excludes failed or synthetic runs, and proposes the next action. Run 1 must influence Run 2.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Metamorphic verification</div>
        <div className="text-sm text-zinc-400">
          Same seed and inputs reproduce the verdict. Controlled transformations test whether expected behavior survives. Deterministic replay.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Founder flywheel</div>
        <div className="text-sm text-zinc-400">
          Founder Reference Flywheel v1.1. Real memory. Real verification. Real recursive improvement. Live, inspectable presentation of the cycle.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Extension architecture</div>
        <div className="text-sm text-zinc-400">
          Aethel Node Core: Execution, Verification, Memory, ROE. Workbench SDK for external extensions. Independent builders produce records without modifying the core engine.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Neocloud connector</div>
        <div className="text-sm text-zinc-400">
          Live middleware for hyper-scale AI workloads. Telemetry ingestion, realtime Φ drift evaluation, automated cryptographic proof publishing, and force-dynamic rendering.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Audit vault</div>
        <div className="text-sm text-zinc-400">
          Automated cryptographic proof publisher. Telemetry results are hashed and stored as experience records. Content-hashed and available for inspection.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Force-dynamic</div>
        <div className="text-sm text-zinc-400">
          /api/v1/telemetry and /api/v1/proof export dynamic = &quot;force-dynamic&quot;. Workbench layout wraps children in Suspense. Vercel build is stable.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Stream test</div>
        <div className="text-sm text-zinc-400">
          scripts/stream-test-telemetry.ts posts two frames. Frame 1 converges. Frame 2 returns review_flag: &quot;DRIFT_EXCEEDED&quot;. Both can include auto_proof.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Level 4 boundary</div>
        <div className="text-sm text-zinc-400">
          Level 4 remains the authoritative execution and verification plant. The live middleware connector is additive and does not modify it.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Commercial loop</div>
        <div className="text-sm text-zinc-400">
          Eight-step commercial loop: acquisition, objective, execution, verification, measurement, evidence, disposition, offer. Prove the outcome. Then decide.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Recursive dynamics</div>
        <div className="text-sm text-zinc-400">
          Aethel Node ↔ Shiyan DAP. The repository is the living reference implementation, the accumulated memory, the proof of capability, and the first commercial case.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Three commercial capabilities</div>
        <div className="text-sm text-zinc-400">
          Global: domain-specific intelligence. Developer: evidence-backed TDD. Autonomous: agents that discover opportunities and coordinate verified execution.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Commercial model</div>
        <div className="text-sm text-zinc-400">
          Enterprise subscription + usage-based execution + agreed outcome-based pilot fees. Customers inspect the evidence before deciding to pay.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Differentiator</div>
        <div className="text-sm text-zinc-400">
          Customers can inspect the evidence behind the result before deciding to pay for the demonstrated outcome.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Trust boundary</div>
        <div className="text-sm text-zinc-400">
          Acquisition finds the customer. Execution solves against a defined objective. Verification proves what happened and measures value.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Proof-to-payment</div>
        <div className="text-sm text-zinc-400">
          Lock the front door. Persist the customer opportunity. Build the acquisition agent. Agree the proof contract. Connect Workbench execution. Make evidence authoritative.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Five evidence conditions gate</div>
        <div className="text-sm text-zinc-400">
          Non-synthetic source observations. Reproducible improvement against a declared baseline. Independent review. Measured customer outcome. Owner authorization. Acquisition stays locked until all five are met.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Founder reference flywheel</div>
        <div className="text-sm text-zinc-400">
          Founder Reference Flywheel v1.1. Append-only verified memory. ROE-driven next action. Run 1 must influence Run 2. The repository is the living reference implementation.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Platform contract</div>
        <div className="text-sm text-zinc-400">
          PLATFORM_CONTRACT_VERSION = &quot;1.1&quot;. Four stable interfaces: ExperienceRecord, VerificationResult, MetamorphicResult, NextActionProposal. A third-party Workbench produces these without modifying the core engine.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Neocloud live path</div>
        <div className="text-sm text-zinc-400">
          Live AI workload → /api/v1/telemetry → metamorphic Φ evaluation → auto-generated JSON proof pack → /workbench/journey for enterprise review.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Stream harness result</div>
        <div className="text-sm text-zinc-400">
          scripts/stream-test-telemetry.ts posts two frames. Frame 1 converges (Φ stable). Frame 2 returns review_flag: &quot;DRIFT_EXCEEDED&quot;. Both can include auto_proof: true.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Force-dynamic and Suspense</div>
        <div className="text-sm text-zinc-400">
          /api/v1/telemetry and /api/v1/proof export dynamic = &quot;force-dynamic&quot;. The workbench layout wraps children in Suspense. Vercel build is stable.
        </div>
      </div>
      <div className="mt-6 border border-zinc-800 rounded-xl p-5 bg-zinc-950">
        <div className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Stream test result</div>
        <div className="text-sm text-zinc-400">
          scripts/stream-test-telemetry.ts posts two frames. Frame 1 converges. Frame 2 returns review_flag: &quot;DRIFT_EXCEEDED&quot;. Both can include auto_proof.
        </div>
      </div>
      
          

      <WorkbenchEmergentCockpitPanel />

      <ProductionExecutionStackPanel />

      <VirtualCompetitivenessProofPanel />

      <ComputeLoopWorkbenchMount />

      <ComputeProductWorkbenchMount />

      <AgentNativeProductLoopMount />

      <DistributedFabricStudioMount />

      <AgentWorkloadLoopStudioMount />

      <NonlinearComputeDynamicsStudioMount />

      <NonlinearFoundryStudioMount />

      <VirtualGpuTrajectoryStudioMount />
    
        </div>
      </CalmDisclosure>
    </main>
  );
}
