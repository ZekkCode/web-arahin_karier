import { NextResponse } from "next/server";
import { answer, Problem, serviceClient, session } from "@/lib/server";
import { uuid } from "@/lib/model";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = uuid.parse((await params).id);
    const { db, user } = await session();
    const index = new URL(request.url).searchParams.get("delivery");
    let path: string | undefined;
    if (index !== null && /^[01]$/.test(index)) {
      const result = await db
        .from("orders")
        .select("delivery")
        .eq("id", id)
        .eq("user_id", user.id)
        .eq("status", "done")
        .maybeSingle();
      if (result.error) throw result.error;
      path = result.data?.delivery?.[Number(index)];
    } else if (index === null) {
      const result = await db
        .from("exports")
        .select("path")
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (result.error) throw result.error;
      path = result.data?.path;
    }
    if (path?.startsWith("client-print/"))
      throw new Problem(409, "CLIENT_PRINT_EXPORT");
    if (!path || !path.startsWith(`${user.id}/`))
      throw new Problem(404, "NOT_FOUND");
    const result = await serviceClient()
      .storage.from("documents")
      .download(path);
    if (result.error) throw new Problem(404, "NOT_FOUND");
    return new NextResponse(result.data, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Arahin-Karier-${id}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return answer(error);
  }
}
