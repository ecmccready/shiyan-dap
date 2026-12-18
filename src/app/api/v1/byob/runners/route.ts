import { handleByobRunnerList, handleByobRunnerRegister } from "../../../../../lib/customer-execution-byob/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return handleByobRunnerRegister(request);
}

export async function GET(request: Request) {
  return handleByobRunnerList(request);
}
