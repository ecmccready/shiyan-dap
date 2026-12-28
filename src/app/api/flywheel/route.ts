import { NextResponse } from "next/server";
import { retrieveEligible } from "@/core/hf-memory";
import { recommendNextAction } from "@/core/roe-next-action";
import { openExperienceMemory } from "@/lib/enterprise-runtime/m639-vercel-durable-experience-bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const opened = await openExperienceMemory();
    if (!opened.ok) {
      return NextResponse.json({ ok: false, code: opened.code, error: opened.error },
        { status: opened.status, headers: { "Cache-Control": "no-store" } });
    }
    const memory = opened.memory;
    const latest = retrieveEligible(memory)[0] ?? null;
    const proposal = recommendNextAction(memory);
    return NextResponse.json({ latest, proposal }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Flywheel memory retrieval failed", error);
    return NextResponse.json({ error: "Verified memory could not be read. No recommendation was made." },
      { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
