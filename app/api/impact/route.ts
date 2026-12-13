import { NextResponse } from "next/server";
import { getPublicImpactSummary } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const summary = await getPublicImpactSummary();
  return NextResponse.json(summary, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
