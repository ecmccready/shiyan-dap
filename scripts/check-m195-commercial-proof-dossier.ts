/**
 * M195 Live Commercial Proof & Acceptance Dossier verification suite (D1-D8)
 * (aethel.commercial-proof-dossier/1).
 *
 *   npx tsx scripts/check-m195-commercial-proof-dossier.ts
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  BOUNDARY_STRIP,
  COMMERCIAL_PROOF_DOSSIER_CONTRACT,
  CommercialProofDossierService,
  DossierError,
  createCommercialProofDossierRuntime,
  renderDossierMarkdown,
  setActiveCommercialProofDossierRuntime,
  type CommercialProofDossier,
} from "../src/lib/commercial-proof-dossier";
import { GET, POST } from "../src/app/api/v1/orchestrator/dossier/export/route";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const repoRoot = path.resolve(__dirname, "..");
const SECRET = "aethel-m195-controlled-dossier-secret";
const TENANT_A = "tenant-alpha";
const TENANT_B = "tenant-beta";
const BASE = "http://localhost/api/v1/orchestrator/dossier/export";

interface Gate {
  readonly id: string;
  readonly name: string;
  pass: boolean;
  detail: string;
}

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error(message);
}

const EXPECTED_FILES = [
  "src/lib/commercial-proof-dossier/contract.ts",
  "src/lib/commercial-proof-dossier/generator.ts",
  "src/lib/commercial-proof-dossier/http.ts",
  "src/lib/commercial-proof-dossier/index.ts",
  "src/app/api/v1/orchestrator/dossier/export/route.ts",
  "scripts/check-m195-commercial-proof-dossier.ts",
  "docs/m195-commercial-proof-dossier.md",
];

async function main(): Promise<void> {
  const gates: Gate[] = [];
  const summary: string[] = [];
  const svc = new CommercialProofDossierService();
  const runtime = createCommercialProofDossierRuntime({ signingSecret: SECRET });
  setActiveCommercialProofDossierRuntime(runtime);

  try {
    const withVs = await svc.generateDossier({ tenantId: TENANT_A, signingSecret: SECRET, includeVirtualSiliconAnnex: true });
    const d: CommercialProofDossier = withVs.dossier;
    const cpuOnly = await svc.generateDossier({ tenantId: TENANT_A, signingSecret: SECRET, includeVirtualSiliconAnnex: false });
    const c = cpuOnly.dossier;

    // D1
    {
      const m188 = d.interWorkbenchEvidence;
      const m191 = d.progressionEvidence;
      assert(d.schemaVersion === COMMERCIAL_PROOF_DOSSIER_CONTRACT, "schema version");
      assert(d.liveSubsystems.join("+") === "M188+M189+M190+M191", "live subsystems");
      assert(m188.mode === "LIVE_M188_COORDINATOR" && m188.familiesBitExactVerified === 5, "M188 5/5 families bit-exact");
      assert(m188.committedLoops === 10 && m188.eightStageLoops === 10 && m188.auditValid === true, "M188 8-stage loops + audit");
      assert(m188.workbenches.length === 4, "M188 four Workbenches");
      assert(d.onboardingEvidence.mode === "LIVE_M189_SERVICE" && d.onboardingEvidence.honestCandidateBitExact, "M189 live sandbox bit-exact");
      assert(d.onboardingEvidence.admittedState === "ADMITTED_ACTIVE", "M189 human-approved admission");
      assert(d.acquisitionEvidence.mode === "LIVE_M190_SERVICE" && d.acquisitionEvidence.round1BitExactPromoted === 5, "M190 live promotions");
      assert(m191.mode === "LIVE_M191_SERVICE", "M191 live service");
      assert(m191.familiesCompletedSevenStages === 5, "M191 7-stage pipeline completed for 5/5 families");
      assert(m191.families.every((f) => f.finalStage === "WORKSPACE_A_ACTIVE_LOOP" && f.bitExact && f.proofSealVerified), "M191 final stage + proofs");
      assert(m191.recursiveCycleStage === "PROOF_EVIDENCE" && m191.recursiveOptimizationCycles === 1, "M191 recursive cycle");
      gates.push({
        id: "D1",
        name: "Live M188 + M189 + M190 + M191 full-stack execution",
        pass: true,
        detail:
          "M188 " + String(m188.familiesBitExactVerified) + "/5 families bit-exact (" + String(m188.eightStageLoops) + "/" +
          String(m188.committedLoops) + " 8-stage loops); M189 Agent B sandbox " + d.onboardingEvidence.honestCandidateSandboxState +
          " -> " + d.onboardingEvidence.admittedState + "; M190 " + String(d.acquisitionEvidence.round1BitExactPromoted) +
          "/5 promoted; LIVE M191 " + String(m191.familiesCompletedSevenStages) + "/5 families completed 7 stages to WORKSPACE_A_ACTIVE_LOOP",
      });
    }

    // D2
    {
      const s = d.reconciledSummary;
      const outcomes = s.components.reduce((a, x) => a + x.verifiedUsefulOutcomes, 0);
      const cost = Math.round(s.components.reduce((a, x) => a + x.totalComputeCostCpuMs, 0) * 1e3) / 1e3;
      assert(outcomes === s.verifiedUsefulOutcomes && cost === s.totalComputeCostCpuMs, "reconciled sums");
      const rate = Math.round((outcomes / (cost / 1000)) * 1e6) / 1e6;
      assert(rate === s.outcomesPerSec, "reconciled outcomes/s");
      assert(s.unverifiedAdmissions === 0 && s.nonCommittedCharges === 0 && s.unauthorizedExternalActions === 0, "zero bad accounting");
      assert(s.acquisitionGate.gateState === "LOCKED" && s.acquisitionGate.verifiedExternalCustomerProofs === 0 && s.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)", "gate locked");
      assert(d.workloadKind === "CONTROLLED_INTERNAL" && d.vertical === "COMPUTE_SILICON", "workload kind + vertical");
      let extRejected = "SUCCEEDED";
      try {
        await svc.generateDossier({ tenantId: TENANT_A, signingSecret: SECRET, workloadKind: "EXTERNAL_CUSTOMER" });
      } catch (e) {
        extRejected = e instanceof DossierError ? e.code : "THROWN";
      }
      assert(extRejected === "UNSUPPORTED_WORKLOAD_KIND", "EXTERNAL_CUSTOMER dossier refused");
      summary.push(
        "Reconciled portfolio: " + String(s.verifiedUsefulOutcomes) + " verified outcomes / " + String(s.totalComputeCostCpuMs) +
          " CPU ms = " + String(s.outcomesPerSec) + " outcomes/s (" +
          s.components.map((x) => x.milestone + " " + String(x.verifiedUsefulOutcomes) + "/" + String(x.totalComputeCostCpuMs)).join(", ") + ")"
      );
      gates.push({
        id: "D2",
        name: "Reconciled portfolio accounting",
        pass: true,
        detail:
          String(s.verifiedUsefulOutcomes) + " / " + String(s.totalComputeCostCpuMs) + " CPU ms = " + String(s.outcomesPerSec) +
          " outcomes/s; unverified admissions 0, non-committed charges 0, unauthorized external actions 0; " + s.acquisitionGate.note +
          "; EXTERNAL_CUSTOMER request -> " + extRejected,
      });
    }

    // D3
    {
      const vs = d.progressionEvidence.virtualSiliconAnnex;
      assert(vs.included && vs.attachments.length === 5, "VS annex attached for 5 families");
      assert(
        vs.attachments.every(
          (a) =>
            a.substrate === "SIMULATION_ONLY" &&
            a.evidenceOnly === true &&
            (a.attachedAtStage === "PROOF_EVIDENCE" || a.attachedAtStage === "ACCEPTANCE_REVIEW") &&
            a.substitutesForCpuLiveProof === false &&
            a.sealVerified &&
            d.progressionEvidence.families.some((f) => f.cpuLiveProofSha256 === a.boundCpuLiveProofSha256)
        ),
        "VS annex rows isolated and bound to CPU_LIVE proofs"
      );
      assert(vs.earlyAttachmentRejected === "VIRTUAL_SILICON_EVIDENCE_REJECTED", "VS early attach rejected");
      assert(vs.spoofedSubstrateRejected === "VIRTUAL_SILICON_EVIDENCE_REJECTED", "VS CPU_LIVE spoof rejected");
      const cvs = c.progressionEvidence.virtualSiliconAnnex;
      assert(!cvs.included && cvs.attachments.length === 0, "CPU-only dossier has no VS annex");
      assert(svc.verifyDossier(c, SECRET).valid, "CPU-only dossier verifies");
      assert(c.progressionEvidence.familiesCompletedSevenStages === 5 && c.progressionEvidence.families.every((f) => f.bitExact), "CPU-only dossier keeps CPU_LIVE proof");
      assert(!JSON.stringify(c).includes("\"attachedAtStage\":\""), "CPU-only dossier carries no VS attachment");
      const cpuOutcomes = c.progressionEvidence.families.reduce((a, f) => a + f.verifiedOutcomes, 0);
      const vsOutcomes = d.progressionEvidence.families.reduce((a, f) => a + f.verifiedOutcomes, 0);
      assert(cpuOutcomes === vsOutcomes && cpuOutcomes === 15, "VS annex adds no outcomes");
      summary.push(
        "CPU_LIVE-only dossier (annex off): " + String(c.reconciledSummary.verifiedUsefulOutcomes) + " verified outcomes / " +
          String(c.reconciledSummary.totalComputeCostCpuMs) + " CPU ms = " + String(c.reconciledSummary.outcomesPerSec) + " outcomes/s"
      );
      gates.push({
        id: "D3",
        name: "Virtual Silicon annex isolated to Proof/Acceptance",
        pass: true,
        detail:
          "annex on: " + String(vs.attachments.length) + " SIMULATION_ONLY evidenceOnly attachments bound to CPU_LIVE proofs; early attach " +
          vs.earlyAttachmentRejected + "; spoof " + vs.spoofedSubstrateRejected + "; annex off: valid CPU_LIVE-only dossier, M191 outcomes " +
          String(cpuOutcomes) + " = " + String(vsOutcomes),
      });
    }

    // D4
    {
      const m189 = d.onboardingEvidence;
      const m190 = d.acquisitionEvidence;
      const m191 = d.progressionEvidence;
      assert(m189.admissionWithoutApproval === "HUMAN_APPROVAL_REQUIRED" && m189.wrongScopeApprovalBlocked, "M189 admission gate");
      assert(m189.faultyCandidatesContained === 4 && m189.faultyCandidatesAdmitted === 0, "M189 faulty containment");
      assert(m189.externalCommunicationsExecuted === 0 && m189.externalCommitmentsExecuted === 0, "M189 zero external");
      assert(m190.outreachWithoutApproval === "HUMAN_APPROVAL_REQUIRED" && m190.outreachWithForgedApproval === "INVALID_APPROVAL", "M190 outreach gate");
      assert(m190.outreachWithValidApproval === "AUTHORIZED_RECORDED_NOT_EXECUTED" && m190.outreachExecuted === false && m190.outboundNetworkCalls === 0, "M190 recorded not executed");
      assert(m190.zeroPriorInflationOnFaults && m190.topRankedFamily.length > 0, "M190 priors");
      assert(m191.commitmentWithoutApproval === "BLOCKED_HUMAN_APPROVAL_REQUIRED", "M191 commitment gate");
      assert(m191.conversionWithoutApproval === "HUMAN_APPROVAL_REQUIRED" && m191.conversionWithForgedApproval === "INVALID_APPROVAL", "M191 conversion gate");
      assert(m191.families.every((f) => f.humanApprovalSealVerified && f.acceptanceDecision === "ACCEPTED_WITH_HUMAN_APPROVAL"), "M191 signed approvals");
      assert(m191.commitmentExecuted === false && m191.outboundMessagesSent === 0 && m191.billingWrites === 0 && m191.stripeCalls === 0, "M191 zero external");
      gates.push({
        id: "D4",
        name: "Human-approval fail-closed checks across M189, M190, M191",
        pass: true,
        detail:
          "M189 admission without approval " + m189.admissionWithoutApproval + ", faulty contained " + String(m189.faultyCandidatesContained) +
          "/4; M190 outreach none " + m190.outreachWithoutApproval + " / forged " + m190.outreachWithForgedApproval + " / approved " +
          m190.outreachWithValidApproval + "; M191 commitment " + m191.commitmentWithoutApproval + ", conversion " + m191.conversionWithoutApproval +
          " / forged " + m191.conversionWithForgedApproval + "; executed: false, 0 outbound comms, 0 billing writes, 0 Stripe calls",
      });
    }

    // D5
    {
      assert(svc.verifyDossier(d, SECRET).code === "VERIFIED", "valid dossier verifies");
      const tamperedOutcomes = JSON.parse(JSON.stringify(d)) as CommercialProofDossier;
      (tamperedOutcomes.reconciledSummary as { verifiedUsefulOutcomes: number }).verifiedUsefulOutcomes += 1;
      const t1 = svc.verifyDossier(tamperedOutcomes, SECRET);
      const tamperedText = JSON.parse(JSON.stringify(d)) as CommercialProofDossier;
      (tamperedText as { tenantId: string }).tenantId = TENANT_B;
      const t2 = svc.verifyDossier(tamperedText, SECRET);
      const reSealed = JSON.parse(JSON.stringify(d)) as Record<string, unknown>;
      const sig = String(reSealed.signature);
      reSealed.signature = sig.slice(0, -1) + (sig.endsWith("0") ? "1" : "0");
      const t3 = svc.verifyDossier(reSealed, SECRET);
      const t4 = svc.verifyDossier(d, "a-different-signing-secret-value");
      assert(t1.code === "DOSSIER_TAMPER_DETECTED" && t2.code === "DOSSIER_TAMPER_DETECTED", "1-change tamper detected");
      assert(t3.code === "INVALID_DOSSIER_SIGNATURE" && t4.code === "INVALID_DOSSIER_SIGNATURE", "bad signature detected");
      assert(d.interWorkbenchEvidence.storeTamperRejected && d.onboardingEvidence.storeTamperRejected && d.acquisitionEvidence.storeTamperRejected && d.progressionEvidence.storeTamperRejected, "subsystem store tamper rejected");
      gates.push({
        id: "D5",
        name: "Cryptographic verification & tamper rejection",
        pass: true,
        detail:
          "valid -> VERIFIED; outcome +1 -> " + t1.code + "; tenant edit -> " + t2.code + "; 1-hex signature flip -> " + t3.code +
          "; wrong key -> " + t4.code + "; M188/M189/M190/M191 store 1-byte tamper rejected: yes",
      });
    }

    // D6
    {
      const md = withVs.markdown;
      assert(md === renderDossierMarkdown(d), "markdown deterministic for a dossier");
      const s = d.reconciledSummary;
      assert(md.includes(String(s.verifiedUsefulOutcomes) + " verified outcomes / " + String(s.totalComputeCostCpuMs) + " CPU ms = " + String(s.outcomesPerSec) + " outcomes/s"), "markdown reconciled numbers");
      assert(md.includes(BOUNDARY_STRIP) && md.includes('Physical board remains "needs real board"'), "markdown boundaries");
      assert(md.includes("Acquisition gate LOCKED (0 of 5)") && md.includes(d.dossierSha256) && md.includes(d.signature), "markdown gate + integrity");
      assert(md.includes("M191 Commercial Progression (live)") && md.includes("WORKSPACE_A_ACTIVE_LOOP"), "markdown live M191");
      assert(cpuOnly.markdown.includes("Included: no. This dossier rests entirely on CPU_LIVE proof"), "markdown CPU-only note");
      const banned = [new RegExp("\\b" + "lay" + "er\\b", "i"), new RegExp("diag" + "nos", "i")];
      assert(banned.every((re) => !re.test(md) && !re.test(cpuOnly.markdown)), "markdown banned terms");
      gates.push({
        id: "D6",
        name: "Deterministic Markdown dossier rendering",
        pass: true,
        detail: "renderDossierMarkdown deterministic (" + String(md.length) + " chars), exact reconciled numbers, honest boundaries, integrity block, 0 banned terms",
      });
    }

    // D7
    {
      const alphaOp = runtime.identity.issueToken({ agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const betaAdmin = runtime.identity.issueToken({ agentId: "beta-admin", tenantId: TENANT_B, role: "ADMIN", ttlSeconds: 3600 }).token;
      const req = (method: string, token: string | null, body?: unknown, query = ""): Request => {
        const headers: Record<string, string> = { "content-type": "application/json" };
        if (token) headers.authorization = "Bearer " + token;
        return new Request(BASE + query, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      };
      const unauthGet = await GET(req("GET", null));
      const unauthPost = await POST(req("POST", null, {}));
      assert(unauthGet.status === 401 && unauthPost.status === 401, "unauthenticated 401");
      const badTok = await GET(req("GET", "not-a-token"));
      assert(badTok.status === 401, "invalid token 401");
      const crossGet = await GET(req("GET", betaAdmin, undefined, "?tenantId=" + TENANT_A));
      const crossPost = await POST(req("POST", betaAdmin, { tenantId: TENANT_A }));
      assert(crossGet.status === 403 && crossPost.status === 403, "cross-tenant 403");
      const getOk = await GET(req("GET", alphaOp));
      const getBody = (await getOk.json()) as Record<string, unknown>;
      assert(getOk.status === 200 && getBody.contract === COMMERCIAL_PROOF_DOSSIER_CONTRACT, "GET 200 contract");
      const postJson = await POST(req("POST", alphaOp, { format: "json" }));
      const pj = (await postJson.json()) as { dossier: CommercialProofDossier; markdown: string; verification: { code: string } };
      assert(postJson.status === 200 && pj.verification.code === "VERIFIED" && svc.verifyDossier(pj.dossier, SECRET).valid, "POST json 200 signed");
      assert(pj.dossier.tenantId === TENANT_A && pj.dossier.progressionEvidence.mode === "LIVE_M191_SERVICE", "POST json tenant + live M191");
      const postMd = await POST(req("POST", alphaOp, { format: "markdown", includeVirtualSiliconAnnex: false }));
      const mdText = await postMd.text();
      assert(postMd.status === 200 && (postMd.headers.get("content-type") ?? "").includes("text/markdown"), "POST markdown 200");
      assert(mdText.includes("Included: no.") && mdText.includes(String(postMd.headers.get("x-aethel-dossier-sha256"))), "markdown body + digest header");
      const badFmt = await POST(req("POST", alphaOp, { format: "pdf" }));
      assert(badFmt.status === 422, "bad format 422");
      const ext = await POST(req("POST", alphaOp, { workloadKind: "EXTERNAL_CUSTOMER" }));
      assert(ext.status === 422, "external workload kind 422");
      const noSecret = createCommercialProofDossierRuntime({ signingSecret: null });
      setActiveCommercialProofDossierRuntime(noSecret);
      const unconfigured = await GET(req("GET", alphaOp));
      assert(unconfigured.status === 401 || unconfigured.status === 503, "unconfigured secret fails closed");
      setActiveCommercialProofDossierRuntime(runtime);
      gates.push({
        id: "D7",
        name: "Additive HTTP route /api/v1/orchestrator/dossier/export",
        pass: true,
        detail:
          "GET/POST unauthenticated " + String(unauthGet.status) + "/" + String(unauthPost.status) + "; cross-tenant GET/POST " +
          String(crossGet.status) + "/" + String(crossPost.status) + "; GET " + String(getOk.status) + "; POST json " + String(postJson.status) +
          " (" + pj.verification.code + "); POST markdown " + String(postMd.status) + "; bad format " + String(badFmt.status) +
          "; EXTERNAL_CUSTOMER " + String(ext.status) + "; unconfigured secret " + String(unconfigured.status),
      });
    }

    // D8
    {
      const bannedLayer = new RegExp("\\b" + "lay" + "er\\b", "i");
      const bannedDiag = new RegExp("diag" + "nos", "i");
      const tsAny = new RegExp("(\\bas\\s+any\\b|:\\s*any\\b|<\\s*any\\s*>)");
      let bannedHits = 0;
      let anyHits = 0;
      for (const rel of EXPECTED_FILES) {
        const abs = path.join(repoRoot, rel);
        assert(fs.existsSync(abs), "Expected M195 file missing: " + rel);
        const content = fs.readFileSync(abs, "utf8");
        if (bannedLayer.test(content) || bannedDiag.test(content)) bannedHits += 1;
        if (rel.endsWith(".ts") && tsAny.test(content)) anyHits += 1;
      }
      if (!isMilestoneRegressionMode()) {
        const status = execSync("git status --porcelain", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        const modifiedTracked = status.filter((l) => !l.startsWith("??") && !l.startsWith("A ") && !l.endsWith("tsconfig.tsbuildinfo"));
        assert(modifiedTracked.length === 0, "Strictly additive PR must modify 0 tracked files: " + modifiedTracked.join(", "));
        const untracked = status.filter((l) => l.startsWith("??")).map((l) => l.slice(3));
        for (const u of untracked) {
          const allowed =
            u.startsWith("src/lib/commercial-proof-dossier/") || u.startsWith("src/app/api/v1/orchestrator/dossier/") || EXPECTED_FILES.includes(u);
          assert(allowed, "Unexpected untracked path: " + u);
        }
        const diffNames = execSync("git diff --name-status origin/main", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        assert(diffNames.filter((l) => !l.endsWith("tsconfig.tsbuildinfo")).every((l) => l.startsWith("A")), "Diff vs origin/main must contain only added files: " + diffNames.join(", "));
      }
      assert(bannedHits === 0, "Banned terms found in M195 files");
      assert(anyHits === 0, "TypeScript any found in M195 files");
      const hb = d.honestBoundaries;
      assert(
        hb.liveCustomerExecutionSubstrate === "CPU_LIVE" && hb.gpuTpu === "NOT_AVAILABLE" && hb.virtualSilicon === "SIMULATION_ONLY" &&
          hb.scp4d === "STUB_ONLY" && hb.physicalChip === "NOT_ESTABLISHED" && hb.physicalBoard === "needs real board",
        "honest boundaries"
      );
      gates.push({
        id: "D8",
        name: "Sealed-path, banned-term, TS any & honest-scope self-check",
        pass: true,
        detail: "0 modified/deleted tracked files, only additive files, 0 banned terms, 0 TS any across " + String(EXPECTED_FILES.length) + " M195 files; honest boundaries intact",
      });
    }

    console.log("=== M195 Live Commercial Proof & Acceptance Dossier (D1-D8) ===");
    for (const g of gates) console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    for (const s of summary) console.log(s);
    const passed = gates.filter((g) => g.pass).length;
    console.log("RESULT: " + String(passed) + "/8 PASS");
    if (passed !== 8 || gates.length !== 8) process.exitCode = 1;
  } finally {
    setActiveCommercialProofDossierRuntime(null);
  }
}

main().catch((err) => {
  console.error("M195 VERIFICATION FAILED:", err);
  process.exit(1);
});
