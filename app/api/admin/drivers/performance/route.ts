import { NextRequest, NextResponse } from "next/server";
import { requireBoss, isGuardFailure } from "@/lib/guards";
import { logError } from "@/lib/error-log";
import { eatToday, teamMonth } from "@/lib/driver-perf";

export const dynamic = "force-dynamic";

// Driver performance for the month: boss only, it feeds the Business Growth page.
export async function GET(req: NextRequest) {
  const g = await requireBoss();
  if (isGuardFailure(g)) return g.response;
  const sp = new URL(req.url).searchParams;
  const t = eatToday();
  const y = parseInt(sp.get("year") || "");
  const m = parseInt(sp.get("month") || "");
  const ok = Number.isInteger(y) && y >= 2020 && y <= 2100 && Number.isInteger(m) && m >= 0 && m <= 11;
  try {
    return NextResponse.json(await teamMonth(ok ? y : Number(t.slice(0, 4)), ok ? m : Number(t.slice(5, 7)) - 1));
  } catch (err) {
    await logError("api/admin/drivers/performance", err);
    return NextResponse.json({ error: "Could not load driver performance" }, { status: 500 });
  }
}
