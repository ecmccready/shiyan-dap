import { getActiveExternalWorkbenchOnboardingRuntime } from "../../../../../../lib/external-workbench-onboarding";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveExternalWorkbenchOnboardingRuntime().handleAdmitPost(request);
}

export async function PATCH(request: Request) {
  return getActiveExternalWorkbenchOnboardingRuntime().handleAdmitPatch(request);
}

export async function DELETE(request: Request) {
  return getActiveExternalWorkbenchOnboardingRuntime().handleAdmitDelete(request);
}
