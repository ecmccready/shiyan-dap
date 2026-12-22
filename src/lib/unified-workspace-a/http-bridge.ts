/**
 * Production HTTP bridge: M189/M190 routes persist through the shared M185
 * Workspace A store and M189 admission registers into M188 coordination.
 */
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  createAcquisitionIntelligenceRuntime,
  type AcquisitionIntelligenceRuntime,
} from "../acquisition-intelligence";
import {
  createExternalWorkbenchOnboardingRuntime,
  type ExternalWorkbenchOnboardingRuntime,
} from "../external-workbench-onboarding";
import { CANONICAL_WORKSPACE_ID } from "./contract";
import { defaultOfflineWorkspaceAStoreDir, readJsonFileIfPresent, writeJsonFileAtomic } from "./persistence";
import { getActiveUnifiedWorkspaceARuntime, type UnifiedWorkspaceARuntime } from "./runtime";

function tenantFromRequest(request: Request): string {
  try {
    const url = new URL(request.url);
    const q = url.searchParams.get("tenantId")?.trim();
    if (q) return q;
  } catch {
    // Fall through to the default tenant when the URL cannot be parsed.
  }
  return "tenant-alpha";
}

async function tenantFromBodyOrQuery(request: Request): Promise<{ tenantId: string; request: Request }> {
  const clone = request.clone();
  let tenantId = tenantFromRequest(request);
  if (request.method !== "GET" && request.method !== "HEAD") {
    try {
      const body: unknown = await clone.json();
      if (typeof body === "object" && body !== null && !Array.isArray(body)) {
        const rec = body as Record<string, unknown>;
        if (typeof rec.tenantId === "string" && rec.tenantId.trim()) tenantId = rec.tenantId.trim();
      }
    } catch {
      // Keep query/default tenant when the body is absent or not JSON.
    }
  }
  return { tenantId, request };
}

async function hydrateModuleFile(
  unified: UnifiedWorkspaceARuntime,
  moduleKind: "ONBOARDING" | "ACQUISITION",
  filePath: string
): Promise<void> {
  const loaded = await unified.cloudStore.loadModuleStore(unified.tenantId, moduleKind);
  if (!loaded) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return;
  }
  writeJsonFileAtomic(filePath, loaded.storeJson);
}

async function flushModuleFile(
  unified: UnifiedWorkspaceARuntime,
  moduleKind: "ONBOARDING" | "ACQUISITION",
  filePath: string
): Promise<void> {
  const storeJson = readJsonFileIfPresent(filePath);
  if (!storeJson) return;
  const loaded = await unified.cloudStore.loadModuleStore(unified.tenantId, moduleKind);
  const expected = loaded ? loaded.epoch : 0;
  const currentSha =
    typeof storeJson === "object" && storeJson !== null && "storeSha256" in storeJson
      ? String((storeJson as { storeSha256: unknown }).storeSha256)
      : "";
  if (loaded && loaded.storeSha256 === currentSha) return;
  await unified.cloudStore.commitModuleStore({
    tenantId: unified.tenantId,
    moduleKind,
    expectedEpoch: expected,
    storeJson,
  });
}

function onboardingStorePath(tenantId: string): string {
  return path.join(defaultOfflineWorkspaceAStoreDir(), "http", tenantId, "onboarding-store.json");
}

function acquisitionStorePath(tenantId: string): string {
  return path.join(defaultOfflineWorkspaceAStoreDir(), "http", tenantId, "acquisition-store.json");
}

async function onboardingRuntimeFor(tenantId: string): Promise<{
  unified: UnifiedWorkspaceARuntime;
  runtime: ExternalWorkbenchOnboardingRuntime;
  storePath: string;
}> {
  const unified = await getActiveUnifiedWorkspaceARuntime(tenantId);
  const storePath = onboardingStorePath(tenantId);
  await hydrateModuleFile(unified, "ONBOARDING", storePath);
  const runtime = createExternalWorkbenchOnboardingRuntime({
    storePath,
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return { unified, runtime, storePath };
}

async function acquisitionRuntimeFor(tenantId: string): Promise<{
  unified: UnifiedWorkspaceARuntime;
  runtime: AcquisitionIntelligenceRuntime;
  storePath: string;
}> {
  const unified = await getActiveUnifiedWorkspaceARuntime(tenantId);
  const storePath = acquisitionStorePath(tenantId);
  await hydrateModuleFile(unified, "ACQUISITION", storePath);
  const runtime = createAcquisitionIntelligenceRuntime({
    storePath,
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
  });
  return { unified, runtime, storePath };
}

export async function handleUnifiedOnboardingRegisterPost(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await onboardingRuntimeFor(tenantId);
  const response = await runtime.handleRegisterPost(request);
  if (response.status < 400) await flushModuleFile(unified, "ONBOARDING", storePath);
  return response;
}

export async function handleUnifiedOnboardingRegisterGet(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { runtime } = await onboardingRuntimeFor(tenantId);
  return runtime.handleRegisterGet(request);
}

export async function handleUnifiedOnboardingValidatePost(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await onboardingRuntimeFor(tenantId);
  const response = await runtime.handleValidatePost(request);
  if (response.status < 400) await flushModuleFile(unified, "ONBOARDING", storePath);
  return response;
}

export async function handleUnifiedOnboardingAdmitPost(request: Request): Promise<NextResponse> {
  const cloned = request.clone();
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await onboardingRuntimeFor(tenantId);
  const response = await runtime.handleAdmitPost(request);
  if (response.status < 400) {
    await flushModuleFile(unified, "ONBOARDING", storePath);
    try {
      const body: unknown = await cloned.json();
      if (typeof body === "object" && body !== null && !Array.isArray(body)) {
        const rec = body as Record<string, unknown>;
        const action = typeof rec.action === "string" ? rec.action : "DECIDE_ADMISSION";
        const workbenchId = typeof rec.workbenchId === "string" ? rec.workbenchId : "";
        if (action === "DECIDE_ADMISSION" && workbenchId) {
          const payload: unknown = await response.clone().json();
          if (typeof payload === "object" && payload !== null && "candidate" in payload) {
            const candidate = (payload as { candidate?: { state?: string; tenantId?: string } }).candidate;
            if (candidate?.state === "ADMITTED_ACTIVE") {
              await unified.hydrateAll(false);
              unified.coordinator.registerAdmittedExternalWorkbench({
                workbenchId,
                displayName: "Admitted external Workbench " + workbenchId,
                tenantId: candidate.tenantId ?? tenantId,
              });
              unified.coordinator.persistIfConfigured();
              const coordPath = path.join(
                unified.localCacheDir,
                unified.tenantId,
                "coordination",
                "coordination-state.json"
              );
              const coordJson = readJsonFileIfPresent(coordPath);
              if (coordJson) {
                const loaded = await unified.cloudStore.loadModuleStore(unified.tenantId, "COORDINATION");
                await unified.cloudStore.commitModuleStore({
                  tenantId: unified.tenantId,
                  moduleKind: "COORDINATION",
                  expectedEpoch: loaded ? loaded.epoch : 0,
                  storeJson: coordJson,
                });
              }
              await unified.cloudStore.registerIdentity({
                tenantId: candidate.tenantId ?? tenantId,
                identityKind: "WORKBENCH",
                identityId: workbenchId,
                sourceModule: "M188",
              });
              await unified.cloudStore.appendEvent({
                tenantId: candidate.tenantId ?? tenantId,
                eventKind: "WORKBENCH_ADMITTED",
                sourceModule: "M189",
                workbenchId,
                detail: "HTTP admission registered Workbench into M188 coordination fabric.",
              });
            }
          }
        }
      }
    } catch {
      // Admission already committed; coordination registration is retried on the next hydrate.
    }
  }
  return response;
}

export async function handleUnifiedOnboardingAdmitPatch(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await onboardingRuntimeFor(tenantId);
  const response = await runtime.handleAdmitPatch(request);
  if (response.status < 400) await flushModuleFile(unified, "ONBOARDING", storePath);
  return response;
}

export async function handleUnifiedOnboardingAdmitDelete(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await onboardingRuntimeFor(tenantId);
  const response = await runtime.handleAdmitDelete(request);
  if (response.status < 400) await flushModuleFile(unified, "ONBOARDING", storePath);
  return response;
}

export async function handleUnifiedAcquisitionOpportunitiesPost(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await acquisitionRuntimeFor(tenantId);
  const response = await runtime.handleOpportunitiesPost(request);
  if (response.status < 400) await flushModuleFile(unified, "ACQUISITION", storePath);
  return response;
}

export async function handleUnifiedAcquisitionOpportunitiesGet(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { runtime } = await acquisitionRuntimeFor(tenantId);
  return runtime.handleOpportunitiesGet(request);
}

export async function handleUnifiedAcquisitionValidatePost(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await acquisitionRuntimeFor(tenantId);
  const response = await runtime.handleValidatePost(request);
  if (response.status < 400) await flushModuleFile(unified, "ACQUISITION", storePath);
  return response;
}

export async function handleUnifiedAcquisitionOutreachPost(request: Request): Promise<NextResponse> {
  const { tenantId } = await tenantFromBodyOrQuery(request);
  const { unified, runtime, storePath } = await acquisitionRuntimeFor(tenantId);
  const response = await runtime.handleOutreachPost(request);
  if (response.status < 400) await flushModuleFile(unified, "ACQUISITION", storePath);
  return response;
}

export { CANONICAL_WORKSPACE_ID };
