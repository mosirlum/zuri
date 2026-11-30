import { NextRequest, NextResponse } from "next/server";
import sql from "@/lib/db";
import { requireDriver, isGuardFailure } from "@/lib/guards";
import { logError } from "@/lib/error-log";
import { toText } from "@/lib/validate";
import {
  MONTHS_SW, MONTHS_SW_SHORT, WEEKDAYS_SW, calcMonth, daysIn, driverDocs, eatToday, eatTime, ensureDriverTables,
  getDriverSettings, idleStreak, loadLogs, loadTrips, nudgeFor, tripDaySet, type DayState,
} from "@/lib/driver-perf";

export const dynamic = "force-dynamic";

// Everything a driver sees, in one call. It never carries money: only days,
// places and the percentage that says how hard they worked.
async function myDriverId(session: any): Promise<number | null> {
  const r = await sql`SELECT id FROM drivers WHERE user_id = ${Number(session.user.id)} LIMIT 1`;
  return (r[0] as any)?.id ?? null;
}

const addDays = (s: string, n: number) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000);
const isOutside = (region: string | null) => !!region && !/dar es salaam/i.test(region);

export async function GET() {
  const g = await requireDriver();
  if (isGuardFailure(g)) return g.response;
  try {
    const id = await myDriverId(g.session);
    if (!id) return NextResponse.json({ error: "not_linked" }, { status: 404 });

    const today = eatToday();
    const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1, dayNo = Number(today.slice(8, 10));
    const hist0 = new Date(Date.UTC(y, m - 5, 1)).toISOString().slice(0, 10);
    const [info, set, trips, logs, upcoming, docs] = await Promise.all([
      sql`SELECT full_name FROM drivers WHERE id = ${id}`,
      getDriverSettings(),
      loadTrips(hist0, today, id),
      loadLogs(hist0, today, id),
      loadTrips(addDays(today, 1), addDays(today, 90), id),
      driverDocs(id, today),
    ]);
    const tDays = tripDaySet(trips);
    const byDay = new Map(logs.map((l) => [l.day, l]));

    // six months, oldest first
    const history = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - i, 1));
      const c = calcMonth(d.getUTCFullYear(), d.getUTCMonth(), today, tDays, logs);
      history.push({ label: MONTHS_SW_SHORT[d.getUTCMonth()], ratio: c.ratio, now: i === 0 });
    }
    const cur = calcMonth(y, m, today, tDays, logs);
    const todayState = cur.days[dayNo - 1] as DayState;
    const todayLog = byDay.get(today);
    const tripToday = trips.find((t) => t.d0 <= today && t.d1 >= today) || null;
    const streak = idleStreak(today, tDays, byDay);
    const monthFrom = `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const thisMonthTrips = trips.filter((t) => t.d1 >= monthFrom).reverse();
    const ratios = history.filter((h) => h.ratio !== null);
    const wd = new Date(`${today}T00:00:00Z`).getUTCDay();

    const mapTrip = (t: (typeof trips)[number]) => ({
      ref: t.ref, route: `${t.from || "?"} → ${t.to || "?"}`, from: t.d0, to: t.d1, customer: t.customer,
      outside: isOutside(t.pickup_region) || isOutside(t.dropoff_region), days: daysBetween(t.d0, t.d1) + 1,
    });

    return NextResponse.json({
      driver: { id, name: (info[0] as any)?.full_name || "", first: String((info[0] as any)?.full_name || "").split(" ")[0] },
      target: set.target, spots: set.spots,
      period: { label: `${MONTHS_SW[m]} ${y}`, day: dayNo, days: daysIn(y, m) },
      today: {
        iso: today, label: `${WEEKDAYS_SW[wd]}, ${dayNo} ${MONTHS_SW[m]}`,
        state: todayState, spot: todayLog?.spot ?? null, hasPhoto: !!todayLog?.has_photo, at: eatTime(todayLog?.updated_at), tripRef: tripToday?.ref ?? null,
      },
      month: { ratio: cur.ratio, working: cur.working, trip: cur.trip, parked: cur.parked, office: cur.office + cur.none, rest: cur.rest, days: cur.days },
      nudge: nudgeFor({ today: todayState, spot: todayLog?.spot ?? null, streak, tripRef: tripToday?.ref ?? null }),
      streak,
      trips: thisMonthTrips.map(mapTrip),
      upcoming: upcoming.map(mapTrip),
      history,
      progress: ratios.length >= 2 ? { from: ratios[0].ratio, to: ratios[ratios.length - 1].ratio } : null,
      docs,
    });
  } catch (err) {
    await logError("api/driver/status GET", err);
    return NextResponse.json({ error: "Could not load. Try again." }, { status: 500 });
  }
}

const OK_PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export async function POST(req: NextRequest) {
  const g = await requireDriver();
  if (isGuardFailure(g)) return g.response;
  const body = await req.json().catch(() => ({}));
  const status = body.status;
  if (status !== "parked" && status !== "office" && status !== "rest") {
    return NextResponse.json({ error: "Chagua hali yako: Nimepaki, Nipo ofisini au Pumziko." }, { status: 400 });
  }
  try {
    const id = await myDriverId(g.session);
    if (!id) return NextResponse.json({ error: "Akaunti yako haijaunganishwa na dereva. Mwambie ofisi." }, { status: 404 });
    await ensureDriverTables();
    const today = eatToday();

    const trip = await loadTrips(today, today, id);
    if (trip.length) return NextResponse.json({ error: `Una safari leo (${trip[0].ref}). Hakuna haja ya kutuma hali.` }, { status: 409 });

    let spot: string | null = null;
    let photo: string | null = null;
    if (status === "parked") {
      spot = toText(body.spot, 60);
      if (!spot) return NextResponse.json({ error: "Andika au chagua mahali ulipopaki." }, { status: 400 });
      photo = typeof body.photo === "string" ? body.photo : null;
      if (photo && (photo.length > 350000 || !OK_PHOTO.test(photo))) return NextResponse.json({ error: "Picha haikubaliki. Piga tena." }, { status: 400 });
      if (!photo) {
        // a second send on the same day may keep the photo already sent
        const had = await sql`SELECT (photo_data IS NOT NULL) AS p FROM driver_status_log WHERE driver_id = ${id} AND day = ${today}::date`;
        if (!(had[0] as any)?.p) return NextResponse.json({ error: "Piga picha ya gari ulipopaki. Ni lazima." }, { status: 400 });
      }
    }

    await sql`
      INSERT INTO driver_status_log (driver_id, day, status, spot, photo_data, set_by)
      VALUES (${id}, ${today}::date, ${status}, ${spot}, ${photo}, 'driver')
      ON CONFLICT (driver_id, day) DO UPDATE SET
        status = EXCLUDED.status, spot = EXCLUDED.spot,
        photo_data = CASE WHEN EXCLUDED.status = 'parked' THEN COALESCE(EXCLUDED.photo_data, driver_status_log.photo_data) ELSE NULL END,
        set_by = 'driver', updated_at = NOW()`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    await logError("api/driver/status POST", err);
    return NextResponse.json({ error: "Haikutumwa. Jaribu tena." }, { status: 500 });
  }
}
