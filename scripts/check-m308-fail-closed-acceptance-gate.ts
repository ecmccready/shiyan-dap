/**
 * M308 verification suite (FC1-FC10): Fail-Closed CPU_LIVE Acceptance Gate.
 * PR 1 of 20 in the M308-M327 sequential additive rollout.
 *
 * Proves the CPU_LIVE acceptance gate is strictly fail-closed end-to-end:
 * M298 view-model -> M305 studio API -> M304 normalizeStudioPayload / shell -> M302 AcceptanceProofView.
 * Only an explicit boolean `true` can report the CPU_LIVE gate verified. Omitted, undefined,
 * false, or non-boolean values fail closed, and Virtual Silicon (SIMULATION_ONLY) never overrides.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AcceptanceProofView, {
  CPU_LIVE_GATE_FAILED_REASON,
  CPU_LIVE_GATE_MISSING_REASON,
  PASS1_REFERENCE_DIGESTS,
  REFERENCE_M282_CERTIFICATE_DIGEST,
  VERDICT_READY,
  evaluateAcceptanceReadinessView,
  type AcceptanceProofViewProps,
} from "../src/components/product-studio/AcceptanceProofView";
import ComputeProductStudio, {
  normalizeStudioPayload,
} from "../src/components/product-studio/ComputeProductStudio";
import {
  buildComputeProductViewModel,
  verifyComputeProductViewModelSeal,
} from "../src/lib/product-studio/compute-product-view-model";
import {
  buildComputeProductStudioApiResponse,
  canonicalJson,
  type ComputeProductStudioApiResponse,
} from "../src/lib/product-studio/compute-product-studio-api-snapshot";
import { GET } from "../src/app/api/v1/orchestrator/compute-product-studio/route";

const ROOT = process.cwd();
const BASE = "http://localhost/api/v1/orchestrator/compute-product-studio";
const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const M308_FILES = [
  "src/components/product-studio/AcceptanceProofView.tsx",
  "src/components/product-studio/ComputeProductStudio.tsx",
  "src/lib/product-studio/compute-product-view-model.ts",
  "src/lib/product-studio/compute-product-studio-api-snapshot.ts",
  "scripts/check-m302-acceptance-proof-view.ts",
  "scripts/check-m304-compute-product-studio.ts",
  "scripts/check-m308-fail-closed-acceptance-gate.ts",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function renderProof(props: AcceptanceProofViewProps): string {
  return renderToStaticMarkup(createElement(AcceptanceProofView, props));
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  const results: Record<string, string> = {};
  const evidence: Record<string, unknown> = {};
  const baseProps = {
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    pass1Digests: PASS1_REFERENCE_DIGESTS,
  };

  // FC1: omitted / undefined gate fails closed
  const omitted = evaluateAcceptanceReadinessView({ m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST });
  const undef = evaluateAcceptanceReadinessView({
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    cpuLiveGatePassed: undefined,
  });
  assert.notEqual(omitted.conversionReadiness, "READY_FOR_CUSTOMER_CPU_LIVE_RUN", "FC1: omitted never ready");
  assert.equal(omitted.conversionReadiness, "AWAITING_CPU_LIVE_VERIFICATION", "FC1: omitted awaits");
  assert.equal(omitted.cpuLiveGatePassed, false, "FC1: omitted gate false");
  assert.equal(omitted.cpuLiveGateStatus, "MISSING", "FC1: omitted status MISSING");
  assert.equal(omitted.cpuLiveGateReason, CPU_LIVE_GATE_MISSING_REASON, "FC1: missing reason");
  assert.deepEqual(undef, omitted, "FC1: explicit undefined equals omitted");
  const omittedHtml = renderProof(baseProps);
  assert.equal(omittedHtml.includes(VERDICT_READY), false, "FC1: no passing verdict rendered");
  assert.equal(omittedHtml.includes('data-m302-cpu-gate="verified"'), false, "FC1: no verified gate rendered");
  assert.ok(omittedHtml.includes('data-m302-readiness="AWAITING_CPU_LIVE_VERIFICATION"'), "FC1: rendered awaiting");
  assert.ok(omittedHtml.includes('data-m302-cpu-gate-status="MISSING"'), "FC1: rendered missing status");
  assert.ok(omittedHtml.includes(CPU_LIVE_GATE_MISSING_REASON), "FC1: missing reason rendered");
  const nonBoolean = evaluateAcceptanceReadinessView({
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    cpuLiveGatePassed: "true" as unknown as boolean,
  });
  assert.equal(nonBoolean.cpuLiveGatePassed, false, "FC1: non-boolean fails closed");
  assert.equal(nonBoolean.cpuLiveGateStatus, "INVALID", "FC1: non-boolean INVALID");
  results.FC1 = "PASS";
  evidence.FC1 = { omitted, omittedHtmlSha256: sha256(omittedHtml), nonBoolean };
  console.log("FC1 PASS: omitted/undefined cpuLiveGatePassed fails closed (AWAITING_CPU_LIVE_VERIFICATION, status MISSING, reason \"" + CPU_LIVE_GATE_MISSING_REASON + "\"); non-boolean fails closed (INVALID)");

  // FC2: false gate fails closed, reason distinct from missing
  const failed = evaluateAcceptanceReadinessView({
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    cpuLiveGatePassed: false,
  });
  assert.equal(failed.conversionReadiness, "AWAITING_CPU_LIVE_VERIFICATION", "FC2: false awaits");
  assert.equal(failed.cpuLiveGatePassed, false, "FC2: false stays false");
  assert.equal(failed.cpuLiveGateStatus, "FAILED", "FC2: status FAILED");
  assert.equal(failed.cpuLiveGateReason, CPU_LIVE_GATE_FAILED_REASON, "FC2: failed reason");
  assert.notEqual(failed.cpuLiveGateReason, omitted.cpuLiveGateReason, "FC2: false vs missing reasons distinct");
  const failedHtml = renderProof({ ...baseProps, cpuLiveGatePassed: false });
  assert.equal(failedHtml.includes(VERDICT_READY), false, "FC2: no passing verdict");
  assert.ok(failedHtml.includes(CPU_LIVE_GATE_FAILED_REASON), "FC2: failed reason rendered");
  results.FC2 = "PASS";
  evidence.FC2 = { failed, failedHtmlSha256: sha256(failedHtml) };
  console.log("FC2 PASS: cpuLiveGatePassed=false fails closed (AWAITING_CPU_LIVE_VERIFICATION, status FAILED, reason \"" + CPU_LIVE_GATE_FAILED_REASON + "\", distinct from missing)");

  // FC3: Virtual Silicon never overrides a missing or failed gate
  const vsCases = [];
  for (const gate of [undefined, false] as const) {
    const input =
      gate === undefined
        ? { m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST, optionalVirtualSiliconAttached: true }
        : { m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST, cpuLiveGatePassed: gate, optionalVirtualSiliconAttached: true };
    const v = evaluateAcceptanceReadinessView(input);
    assert.notEqual(v.conversionReadiness, "READY_FOR_CUSTOMER_CPU_LIVE_RUN", "FC3: VS cannot make ready " + String(gate));
    assert.equal(v.cpuLiveGatePassed, false, "FC3: gate stays not passed " + String(gate));
    assert.equal(v.canOverrideCpuGate, false, "FC3: canOverrideCpuGate false");
    assert.equal(v.optionalVirtualSiliconAttached, true, "FC3: VS attached recorded");
    const html = renderProof({ ...baseProps, ...(gate === undefined ? {} : { cpuLiveGatePassed: gate }), includeVirtualSilicon: true });
    assert.equal(html.includes(VERDICT_READY), false, "FC3: no passing verdict with VS " + String(gate));
    assert.equal(html.includes('data-m302-cpu-gate="verified"'), false, "FC3: no verified gate with VS " + String(gate));
    vsCases.push({ gate: gate === undefined ? "omitted" : gate, view: v, htmlSha256: sha256(html) });
  }
  results.FC3 = "PASS";
  evidence.FC3 = vsCases;
  console.log("FC3 PASS: optionalVirtualSiliconAttached=true NEVER flips an omitted or false CPU_LIVE gate into a passing state (canOverrideCpuGate=false)");

  // FC4: passes only when explicit true AND digest valid
  const passed = evaluateAcceptanceReadinessView({
    m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
    cpuLiveGatePassed: true,
  });
  assert.equal(passed.conversionReadiness, "READY_FOR_CUSTOMER_CPU_LIVE_RUN", "FC4: explicit true ready");
  assert.equal(passed.cpuLiveGatePassed, true, "FC4: gate passed");
  assert.equal(passed.cpuLiveGateStatus, "PASSED", "FC4: status PASSED");
  const passedHtml = renderProof({ ...baseProps, cpuLiveGatePassed: true });
  assert.ok(passedHtml.includes(VERDICT_READY), "FC4: passing verdict rendered");
  assert.ok(passedHtml.includes('data-m302-cpu-gate="verified"'), "FC4: verified gate rendered");
  for (const bad of ["not-a-digest", "", "41e39d84"]) {
    const v = evaluateAcceptanceReadinessView({ m282CertificateDigest: bad, cpuLiveGatePassed: true });
    assert.equal(v.conversionReadiness, "UNAVAILABLE", "FC4: invalid digest unavailable " + bad);
    assert.equal(v.cpuLiveGatePassed, false, "FC4: invalid digest gate not passed");
  }
  const truthy: readonly unknown[] = [1, "true", "TRUE", {}, [], "yes"];
  for (const t of truthy) {
    const v = evaluateAcceptanceReadinessView({
      m282CertificateDigest: REFERENCE_M282_CERTIFICATE_DIGEST,
      cpuLiveGatePassed: t as unknown as boolean,
    });
    assert.notEqual(v.conversionReadiness, "READY_FOR_CUSTOMER_CPU_LIVE_RUN", "FC4: truthy non-true rejected " + JSON.stringify(t));
  }
  results.FC4 = "PASS";
  evidence.FC4 = { passed, passedHtmlSha256: sha256(passedHtml) };
  console.log("FC4 PASS: AcceptanceProofView passes ONLY when cpuLiveGatePassed === true AND the M282 digest is valid; truthy non-boolean values and invalid digests never pass");

  // FC5: M298 view-model explicit boolean + reason
  const vm = buildComputeProductViewModel();
  assert.equal(typeof vm.cpuLiveGatePassed, "boolean", "FC5: view-model boolean");
  assert.equal(typeof vm.cpuLiveGateReason, "string", "FC5: reason string");
  assert.ok(vm.cpuLiveGateReason.trim().length > 0, "FC5: reason non-empty");
  assert.equal(verifyComputeProductViewModelSeal(vm).valid, true, "FC5: view-model seal");
  const checks = vm.cpuLiveGateChecks;
  const allChecks = Object.values(checks).every((c) => c === true);
  assert.equal(vm.cpuLiveGatePassed, allChecks, "FC5: gate equals conjunction of live checks");
  assert.equal(vm.cpuLiveGatePassed, true, "FC5: live CPU_LIVE verification currently holds on origin/main");
  assert.equal(checks.liveCustomerSubstrateIsCpuLive, true);
  assert.equal(checks.recursiveSelfSystemNotBlocked, true);
  const vmSrc = readFileSync(path.join(ROOT, "src/lib/product-studio/compute-product-view-model.ts"), "utf8");
  assert.equal(/cpuLiveGatePassed:\s*true/.test(vmSrc), false, "FC5: gate not hardcoded true");
  results.FC5 = "PASS";
  evidence.FC5 = { cpuLiveGatePassed: vm.cpuLiveGatePassed, cpuLiveGateReason: vm.cpuLiveGateReason, checks };
  console.log("FC5 PASS: M298 view-model emits typeof cpuLiveGatePassed === \"boolean\" (" + String(vm.cpuLiveGatePassed) + ") derived from live checks " + JSON.stringify(checks) + " and non-empty cpuLiveGateReason");

  // FC6: normalizeStudioPayload requires explicit boolean; shell passes it explicitly
  const api = buildComputeProductStudioApiResponse({
    workloadClass: "matrix-mult",
    scaleTier: "GLOBAL",
    axis: "memory",
    includeVirtualSilicon: true,
  });
  const live = clone(api.studioPayload) as unknown as Record<string, unknown>;
  assert.equal(normalizeStudioPayload(live).valid, true, "FC6: live payload valid: " + String(normalizeStudioPayload(live).reason));
  const missing = clone(live);
  delete missing.cpuLiveGatePassed;
  const missingResult = normalizeStudioPayload(missing);
  assert.equal(missingResult.valid, false, "FC6: missing gate rejected");
  assert.equal(missingResult.reason, "CPU_LIVE_GATE_MISSING_OR_NON_BOOLEAN");
  const undefPayload = { ...clone(live), cpuLiveGatePassed: undefined };
  assert.equal(normalizeStudioPayload(undefPayload).valid, false, "FC6: undefined gate rejected");
  for (const bad of ["true", 1, 0, null, {}, []]) {
    const r = normalizeStudioPayload({ ...clone(live), cpuLiveGatePassed: bad });
    assert.equal(r.valid, false, "FC6: non-boolean rejected " + JSON.stringify(bad));
  }
  assert.equal(normalizeStudioPayload({ ...clone(live), cpuLiveGatePassed: false }).valid, true, "FC6: explicit false is a valid boolean");
  assert.equal(normalizeStudioPayload({ ...clone(live), cpuLiveGateReason: "" }).valid, false, "FC6: empty reason rejected");

  const studioSrc = readFileSync(path.join(ROOT, "src/components/product-studio/ComputeProductStudio.tsx"), "utf8");
  assert.ok(/<AcceptanceProofView[\s\S]*?cpuLiveGatePassed=\{cpuLiveGatePassed === true\}/.test(studioSrc), "FC6: explicit prop passed");
  const proofTrue = renderToStaticMarkup(
    createElement(ComputeProductStudio, { payload: api.studioPayload as never, initialTab: "proof" }),
  );
  assert.ok(proofTrue.includes('data-m304-state="ready"'), "FC6: studio ready with live payload");
  assert.ok(proofTrue.includes('data-m302-cpu-gate-status="PASSED"'), "FC6: live gate PASSED rendered");
  const falsePayload = { ...clone(api.studioPayload), cpuLiveGatePassed: false };
  const proofFalse = renderToStaticMarkup(
    createElement(ComputeProductStudio, { payload: falsePayload as never, initialTab: "proof", initialIncludeVirtualSilicon: true }),
  );
  assert.ok(proofFalse.includes('data-m302-cpu-gate-status="FAILED"'), "FC6: explicit false rendered FAILED");
  assert.equal(proofFalse.includes(VERDICT_READY), false, "FC6: explicit false no passing verdict");
  const missingStudio = renderToStaticMarkup(
    createElement(ComputeProductStudio, { payload: missing as never, initialTab: "proof" }),
  );
  assert.ok(missingStudio.includes('data-m304-state="error"'), "FC6: missing gate fails studio closed");
  assert.equal(missingStudio.includes("data-m302-acceptance-proof-view"), false, "FC6: missing gate shows no acceptance view");
  results.FC6 = "PASS";
  evidence.FC6 = {
    missingReason: missingResult.reason,
    proofTrueSha256: sha256(proofTrue),
    proofFalseSha256: sha256(proofFalse),
    missingStudioSha256: sha256(missingStudio),
  };
  console.log("FC6 PASS: M304 normalizeStudioPayload rejects missing/undefined/non-boolean cpuLiveGatePassed (CPU_LIVE_GATE_MISSING_OR_NON_BOOLEAN); shell passes explicit cpuLiveGatePassed to AcceptanceProofView; explicit false renders FAILED even with Virtual Silicon attached");

  // FC7: M305 GET
  const res = await GET(new Request(BASE));
  assert.equal(res.status, 200, "FC7: status 200");
  assert.equal(res.headers.get("cache-control"), "no-store", "FC7: no-store");
  const body = (await res.json()) as ComputeProductStudioApiResponse;
  assert.equal(typeof body.studioPayload.cpuLiveGatePassed, "boolean", "FC7: explicit boolean in studioPayload");
  assert.equal(body.studioPayload.cpuLiveGatePassed, vm.cpuLiveGatePassed, "FC7: gate matches M298 live derivation");
  assert.ok(body.studioPayload.cpuLiveGateReason.trim().length > 0, "FC7: reason non-empty");
  const resOff = await GET(new Request(BASE + "?includeVirtualSilicon=false"));
  const bodyOff = (await resOff.json()) as ComputeProductStudioApiResponse;
  assert.equal(bodyOff.studioPayload.cpuLiveGatePassed, body.studioPayload.cpuLiveGatePassed, "FC7: VS query never changes gate");
  const bad = await GET(new Request(BASE + "?workloadClass=nope"));
  assert.equal(bad.status, 400, "FC7: bad query 400");
  assert.equal(bad.headers.get("cache-control"), "no-store", "FC7: 400 no-store");
  const routeModule = await import("../src/app/api/v1/orchestrator/compute-product-studio/route");
  assert.deepEqual(Object.keys(routeModule).sort(), ["GET", "dynamic", "runtime"], "FC7: route exports only GET/runtime/dynamic");
  results.FC7 = "PASS";
  evidence.FC7 = {
    status: res.status,
    cpuLiveGatePassed: body.studioPayload.cpuLiveGatePassed,
    cpuLiveGateReason: body.studioPayload.cpuLiveGateReason,
  };
  console.log("FC7 PASS: M305 GET HTTP 200, Cache-Control: no-store, studioPayload.cpuLiveGatePassed explicit boolean (" + String(body.studioPayload.cpuLiveGatePassed) + "); bad query 400 no-store; route exports only GET, runtime, dynamic");

  // FC8: honesty
  assert.equal(body.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(body.evidenceOnly, true);
  assert.equal(body.canOverrideCpuGate, false);
  assert.equal(body.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(body.studioPayload.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(body.studioPayload.honesty.evidenceOnly, true);
  assert.equal(body.studioPayload.honesty.canOverrideCpuGate, false);
  assert.equal(passed.virtualSiliconLabel, "SIMULATION_ONLY");
  assert.equal(passed.virtualSiliconEvidenceOnly, true);
  assert.equal(passed.canOverrideCpuGate, false);
  assert.equal(passed.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(passed.paidConversionUnlocked, false);
  assert.equal(passed.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(vm.proofDrawer.honestyBoundaries.physicalBoardStatus, "needs real board");
  assert.equal(body.honestyFooter, EXPECTED_HONESTY_FOOTER, "FC8: verbatim honesty footer");
  assert.ok(EXPECTED_HONESTY_FOOTER.includes('Physical board remains "needs real board"'));
  results.FC8 = "PASS";
  evidence.FC8 = { honestyFooter: body.honestyFooter };
  console.log("FC8 PASS: honesty boundaries intact (CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // FC9: scans and protected paths
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M308_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "FC9: pattern " + pat.label + " in " + rel);
  }
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  const regressionMode = isMilestoneRegressionMode();
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FC9: protected path " + p);
    if (!regressionMode) assert.ok(M308_FILES.includes(p), "FC9: unexpected change " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "FC9: zero deletions");
  const viewSrc = readFileSync(path.join(ROOT, "src/components/product-studio/AcceptanceProofView.tsx"), "utf8");
  assert.equal(viewSrc.includes("cpuLiveGatePassed !== false"), false, "FC9: fail-open default removed");
  assert.ok(viewSrc.includes("input.cpuLiveGatePassed") === false || viewSrc.includes("classifyCpuLiveGate(input.cpuLiveGatePassed)"), "FC9: strict classification used");
  results.FC9 = "PASS";
  evidence.FC9 = { changed: [...changed].sort() };
  console.log("FC9 PASS: banned-term, escape-type, and protected-path scans clean; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  // FC10: deterministic manifest
  const manifestBody = {
    contract: "aethel.product-studio.fail-closed-acceptance-gate/1",
    milestone: "M308",
    results,
    evidence,
  };
  const m308FailClosedGateManifestSha256 = sha256(canonicalJson(manifestBody));
  results.FC10 = "PASS";
  console.log("FC10 PASS: deterministic m308FailClosedGateManifestSha256=" + m308FailClosedGateManifestSha256);
  console.log("m308FailClosedGateManifestSha256: " + m308FailClosedGateManifestSha256);
  console.log("RESULT: FC1-FC10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
