import {
  getActiveExternalWorkbenchOnboardingRuntime,
  peekActiveExternalWorkbenchOnboardingRuntime,
} from "../../../../../../lib/external-workbench-onboarding";
import {
  handleUnifiedOnboardingRegisterGet,
  handleUnifiedOnboardingRegisterPost,
} from "../../../../../../lib/unified-workspace-a";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (peekActiveExternalWorkbenchOnboardingRuntime()) {
    return getActiveExternalWorkbenchOnboardingRuntime().handleRegisterPost(request);
  }
  return handleUnifiedOnboardingRegisterPost(request);
}

export async function GET(request: Request) {
  if (peekActiveExternalWorkbenchOnboardingRuntime()) {
    return getActiveExternalWorkbenchOnboardingRuntime().handleRegisterGet(request);
  }
  return handleUnifiedOnboardingRegisterGet(request);
}
