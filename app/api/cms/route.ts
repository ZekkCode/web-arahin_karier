import { NextResponse } from "next/server";
import { getPublicCmsData } from "@/lib/server";

export async function GET() {
  const cms = await getPublicCmsData();
  return NextResponse.json(cms, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
