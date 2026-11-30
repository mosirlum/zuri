import { NextRequest, NextResponse } from "next/server";
import sql from "@/lib/db";
import { requireSession, requireBoss, isGuardFailure } from "@/lib/guards";
import { logError } from "@/lib/error-log";
import { logActivity } from "@/lib/activity";
import { toId, toText } from "@/lib/validate";
import { ensureDriverTables, eatToday, loadTrips, todayBoard } from "@/lib/driver-perf";

export const dynamic = "force-dynamic";

// Where every driver is today, with the proof photo, and how each is doing this
// month. No money in it, so the office staff see it too.
export async function GET() {
  const g = await requireSession();
  if (isGuardFailure(g)) return g.response;
  try {
    await ensureDriverTables();
    return NextResponse.json(await todayBoard());
  } catch (err) {
    await logError("api/admin/drivers/today GET", err);
    return NextResponse.json({ error: "Could not load drivers' status" }, { status: 500 });
  }
}

// The boss can correct a day: a driver forgot, a photo was wrong, rest was approved by phone.
export async function PUT(req: NextRequest) {
  const g = await requireBoss();
  if (isGuardFailure(g)) return g.response;
  const body = await req.json().catch(() => ({}));
  const id = toId(body.driver_id);
  const status = body.status;
  if (!id || !["parked", "office", "rest", "clear"].includes(status)) return NextResponse.json({ error: "Missing driver or status" }, { status: 400 });
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(body.day || "")) ? String(body.day) : eatToday();
  if (day > eatToday()) return NextResponse.json({ error: "You cannot set a day that has not happened yet" }, { status: 400 });
  try {
    await ensureDriverTables();
    const trip = await loadTrips(day, day, id);
    if (trip.length) return NextResponse.json({ error: `That driver was on a trip on ${day} (${trip[0].ref}), which counts automatically.` }, { status: 409 });
    if (status === "clear") {
      await sql`DELETE FROM driver_status_log WHERE driver_id = ${id} AND day = ${day}::date`;
    } else {
      const spot = status === "parked" ? toText(body.spot, 60) : null;
      await sql`
        INSERT INTO driver_status_log (driver_id, day, status, spot, set_by)
        VALUES (${id}, ${day}::date, ${status}, ${spot}, 'office')
        ON CONFLICT (driver_id, day) DO UPDATE SET status = EXCLUDED.status, spot = EXCLUDED.spot,
          photo_data = CASE WHEN EXCLUDED.status = 'parked' THEN driver_status_log.photo_data ELSE NULL END,
          set_by = 'office', updated_at = NOW()`;
    }
    const who = await sql`SELECT full_name FROM drivers WHERE id = ${id}`;
    await logActivity(g.session, "Driver day set", `${(who[0] as any)?.full_name || `Driver #${id}`}: ${status} on ${day}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    await logError("api/admin/drivers/today PUT", err);
    return NextResponse.json({ error: "Could not save. Nothing was changed." }, { status: 500 });
  }
}
