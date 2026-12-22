import {
  getActiveExternalWorkbenchOnboardingRuntime,
  peekActiveExternalWorkbenchOnboardingRuntime,
} from "../../../../../../lib/external-workbench-onboarding";
import {
  handleUnifiedOnboardingAdmitDelete,
  handleUnifiedOnboardingAdmitPatch,
  handleUnifiedOnboardingAdmitPost,
} from "../../../../../../lib/unified-workspace-a";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (peekActiveExternalWorkbenchOnboardingRuntime()) {
    return getActiveExternalWorkbenchOnboardingRuntime().handleAdmitPost(request);
  }
  return handleUnifiedOnboardingAdmitPost(request);
}

export async function PATCH(request: Request) {
  if (peekActiveExternalWorkbenchOnboardingRuntime()) {
    return getActiveExternalWorkbenchOnboardingRuntime().handleAdmitPatch(request);
  }
  return handleUnifiedOnboardingAdmitPatch(request);
}

export async function DELETE(request: Request) {
  if (peekActiveExternalWorkbenchOnboardingRuntime()) {
    return getActiveExternalWorkbenchOnboardingRuntime().handleAdmitDelete(request);
  }
  return handleUnifiedOnboardingAdmitDelete(request);
}
