import { NextRequest, NextResponse } from "next/server";
import sql from "@/lib/db";
import { requireSession, isGuardFailure } from "@/lib/guards";
import { toId } from "@/lib/validate";

export const dynamic = "force-dynamic";

// The proof photo a driver sent, served as a normal image so it can sit in an <img>.
export async function GET(req: NextRequest) {
  const g = await requireSession();
  if (isGuardFailure(g)) return g.response;
  const id = toId(new URL(req.url).searchParams.get("id"));
  if (!id) return new NextResponse("Missing id", { status: 400 });
  try {
    const r = await sql`SELECT photo_data FROM driver_status_log WHERE id = ${id}`;
    const data = (r[0] as any)?.photo_data as string | undefined;
    const m = data ? /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(data) : null;
    if (!m) return new NextResponse("No photo", { status: 404 });
    return new NextResponse(Buffer.from(m[2], "base64"), { headers: { "Content-Type": m[1], "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new NextResponse("Error", { status: 500 });
  }
}
