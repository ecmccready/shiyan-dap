import { getActiveExternalWorkbenchOnboardingRuntime } from "../../../../../../lib/external-workbench-onboarding";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveExternalWorkbenchOnboardingRuntime().handleValidatePost(request);
}
