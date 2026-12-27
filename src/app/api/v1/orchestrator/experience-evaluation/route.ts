import {
  handleM489ExperienceEvaluationGet,
  handleM489ExperienceEvaluationPost,
} from "@/lib/aethel-asset/m489-experience-evaluation-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  return handleM489ExperienceEvaluationGet();
}

export async function POST(request: Request) {
  return handleM489ExperienceEvaluationPost(request);
}
