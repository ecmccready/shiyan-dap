import {
  getActiveExternalWorkbenchOnboardingRuntime,
  peekActiveExternalWorkbenchOnboardingRuntime,
} from "../../../../../../lib/external-workbench-onboarding";
import { handleUnifiedOnboardingValidatePost } from "../../../../../../lib/unified-workspace-a";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (peekActiveExternalWorkbenchOnboardingRuntime()) {
    return getActiveExternalWorkbenchOnboardingRuntime().handleValidatePost(request);
  }
  return handleUnifiedOnboardingValidatePost(request);
}
