import { getActiveExternalWorkbenchOnboardingRuntime } from "../../../../../../lib/external-workbench-onboarding";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return getActiveExternalWorkbenchOnboardingRuntime().handleRegisterPost(request);
}

export async function GET(request: Request) {
  return getActiveExternalWorkbenchOnboardingRuntime().handleRegisterGet(request);
}
