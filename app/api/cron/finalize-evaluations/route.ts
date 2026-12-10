import { NextResponse } from "next/server";
import { finalizeExpiredEvaluations } from "@/lib/evaluation-finalization";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  }

  const result = await finalizeExpiredEvaluations();
  if (result.failures.length) {
    console.error("evaluation-finalization-failed", result.failures);
    return NextResponse.json({ ok: false, ...result }, { status: 500 });
  }
  return NextResponse.json({ ok: true, ...result });
}
