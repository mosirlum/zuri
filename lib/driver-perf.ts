// How hard each driver is working, worked out from facts rather than kept by hand.
//
// A day counts for a driver when they were on a trip (taken from the bookings,
// nobody types it) or when they parked the car where customers pass and sent a
// photo to prove it. Days spent at the office, or days they never reported, do
// not count. Rest days that the office allowed are taken out of the sum.
// Only what a person decides is stored (driver_status_log); everything else is
// worked out each time, so it can never drift from the bookings.
import sql from "@/lib/db";

const TZ = "Africa/Dar_es_Salaam";
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const eatToday = () => iso(new Date(Date.now() + 3 * 3600 * 1000));
export const eatTime = (v: unknown) => (v ? new Date(v as string).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) : null);
const addDays = (s: string, n: number) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000);
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const monthStartISO = (y: number, m: number) => iso(new Date(Date.UTC(y, m, 1)));

export const MONTHS_SW = ["Januari", "Februari", "Machi", "Aprili", "Mei", "Juni", "Julai", "Agosti", "Septemba", "Oktoba", "Novemba", "Desemba"];
export const MONTHS_SW_SHORT = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ago", "Sep", "Okt", "Nov", "Des"];
export const WEEKDAYS_SW = ["Jumapili", "Jumatatu", "Jumanne", "Jumatano", "Alhamisi", "Ijumaa", "Jumamosi"];

export const DEFAULT_SPOTS = ["Posta", "Uwanja wa Ndege", "Serena", "Kariakoo", "Masaki", "Mlimani City"];

let ensured: Promise<void> | null = null;
/** Creates the two small tables the first time they are needed, so no one has to run SQL by hand. */
export function ensureDriverTables(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS driver_status_log (
        id SERIAL PRIMARY KEY,
        driver_id INTEGER NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
        day DATE NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('parked', 'office', 'rest')),
        spot TEXT,
        photo_data TEXT,
        set_by TEXT NOT NULL DEFAULT 'driver',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (driver_id, day)
      )`;
      await sql`ALTER TABLE driver_status_log ADD COLUMN IF NOT EXISTS reason TEXT`;
      await sql`ALTER TABLE driver_status_log ADD COLUMN IF NOT EXISTS since_time TEXT`;
      await sql`ALTER TABLE driver_status_log ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION`;
      await sql`ALTER TABLE driver_status_log ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION`;
      await sql`CREATE TABLE IF NOT EXISTS driver_trip_checkin (
        id SERIAL PRIMARY KEY,
        driver_id INTEGER NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
        day DATE NOT NULL,
        booking_ref TEXT NOT NULL,
        at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (driver_id, day)
      )`;
      await sql`CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW())`;
    })().catch((e) => { ensured = null; throw e; });
  }
  return ensured;
}

export async function getDriverSettings(): Promise<{ target: number; spots: string[] }> {
  try {
    const r = await sql`SELECT key, value FROM app_settings WHERE key IN ('driver_target', 'parking_spots')`;
    const map = Object.fromEntries((r as any[]).map((x) => [x.key, x.value]));
    const t = parseFloat(map.driver_target);
    const spots = String(map.parking_spots || "").split(",").map((s) => s.trim()).filter(Boolean);
    return { target: t > 0 && t <= 100 ? t : 70, spots: spots.length ? spots : DEFAULT_SPOTS };
  } catch {
    return { target: 70, spots: DEFAULT_SPOTS };
  }
}

/* ------------------------------------------------------------------ loading the facts */

export type TripRow = { driver_id: number; booking_id: number; ref: string; from: string; to: string; d0: string; d1: string; customer: string | null; pickup_region: string | null; dropoff_region: string | null };
export type LogRow = { id: number; driver_id: number; day: string; status: "parked" | "office" | "rest"; spot: string | null; has_photo: boolean; set_by: string; updated_at: string; reason: string | null; since_time: string | null; lat: number | null; lng: number | null };

export async function loadTrips(from: string, to: string, driverId?: number): Promise<TripRow[]> {
  const rows = await sql`
    SELECT bv.driver_id, b.id AS booking_id, b.booking_ref AS ref, b.pickup_location, b.dropoff_location, b.pickup_region, b.dropoff_region, c.full_name AS customer,
      to_char((b.pickup_datetime AT TIME ZONE 'Africa/Dar_es_Salaam')::date, 'YYYY-MM-DD') AS d0,
      to_char((COALESCE(b.return_datetime, b.dropoff_datetime, b.pickup_datetime) AT TIME ZONE 'Africa/Dar_es_Salaam')::date, 'YYYY-MM-DD') AS d1
    FROM booking_vehicles bv
    JOIN bookings b ON b.id = bv.booking_id
    LEFT JOIN customers c ON c.id = b.customer_id
    WHERE bv.driver_id IS NOT NULL AND b.status <> 'cancelled' AND b.pickup_datetime IS NOT NULL
      AND (${driverId ?? null}::int IS NULL OR bv.driver_id = ${driverId ?? null}::int)
      AND (b.pickup_datetime AT TIME ZONE 'Africa/Dar_es_Salaam')::date <= ${to}::date
      AND (COALESCE(b.return_datetime, b.dropoff_datetime, b.pickup_datetime) AT TIME ZONE 'Africa/Dar_es_Salaam')::date >= ${from}::date
    ORDER BY b.pickup_datetime`;
  return (rows as any[]).map((r) => ({
    driver_id: r.driver_id, booking_id: r.booking_id, ref: r.ref, customer: r.customer,
    from: r.pickup_location || r.pickup_region || "", to: r.dropoff_location || r.dropoff_region || "",
    pickup_region: r.pickup_region, dropoff_region: r.dropoff_region,
    d0: r.d0, d1: r.d1 < r.d0 ? r.d0 : r.d1,
  }));
}

export async function loadLogs(from: string, to: string, driverId?: number): Promise<LogRow[]> {
  await ensureDriverTables();
  const rows = await sql`
    SELECT id, driver_id, to_char(day, 'YYYY-MM-DD') AS day, status, spot, (photo_data IS NOT NULL) AS has_photo, set_by, updated_at, reason, since_time, lat, lng
    FROM driver_status_log
    WHERE day BETWEEN ${from}::date AND ${to}::date
      AND (${driverId ?? null}::int IS NULL OR driver_id = ${driverId ?? null}::int)`;
  return rows as any[];
}

/* ------------------------------------------------------------------ the sums */

export type DayState = "trip" | "parked" | "office" | "rest" | "none" | "pending" | "future";
export type MonthCalc = {
  year: number; month: number; label: string; days: DayState[];
  trip: number; parked: number; office: number; rest: number; none: number;
  /** days that count: every day so far, minus allowed rest days and today if nothing was sent yet */
  working: number;
  ratio: number | null;
};

export function tripDaySet(trips: TripRow[]): Set<string> {
  const s = new Set<string>();
  for (const t of trips) for (let d = t.d0; d <= t.d1 && daysBetween(t.d0, d) < 60; d = addDays(d, 1)) s.add(d);
  return s;
}

export function calcMonth(y: number, m: number, today: string, tripDays: Set<string>, logs: LogRow[]): MonthCalc {
  const byDay = new Map(logs.map((l) => [l.day, l]));
  const n = daysIn(y, m);
  const out: MonthCalc = { year: y, month: m, label: `${MONTHS_SW[m]} ${y}`, days: [], trip: 0, parked: 0, office: 0, rest: 0, none: 0, working: 0, ratio: null };
  for (let d = 1; d <= n; d++) {
    const day = `${y}-${pad(m + 1)}-${pad(d)}`;
    let st: DayState;
    if (day > today) st = "future";
    else if (tripDays.has(day)) st = "trip";
    else if (byDay.get(day)) st = byDay.get(day)!.status;
    else st = day === today ? "pending" : "none";
    out.days.push(st);
    if (st === "trip" || st === "parked" || st === "office" || st === "rest" || st === "none") out[st] += 1;
  }
  out.working = out.trip + out.parked + out.office + out.none;
  out.ratio = out.working > 0 ? Math.round(((out.trip + out.parked) / out.working) * 100) : null;
  return out;
}

/** How many days in a row (up to today) the car was not out earning or looking for customers. */
export function idleStreak(today: string, tripDays: Set<string>, byDay: Map<string, LogRow>): number {
  let n = 0;
  let d = today;
  const log = (x: string) => byDay.get(x)?.status;
  if (!tripDays.has(d) && !log(d)) d = addDays(d, -1); // today has not been reported yet: judge by the days before
  for (let i = 0; i < 60; i++, d = addDays(d, -1)) {
    if (tripDays.has(d) || log(d) === "parked" || log(d) === "rest") break;
    n += 1;
  }
  return n;
}

export type Doc = { label: string; date: string | null; days: number | null; state: "ok" | "soon" | "expired" | "missing" };
export function docState(label: string, date: string | null, today: string): Doc {
  if (!date) return { label, date: null, days: null, state: "missing" };
  const days = daysBetween(today, date);
  return { label, date, days, state: days < 0 ? "expired" : days <= 60 ? "soon" : "ok" };
}

export async function driverDocs(driverId: number, today: string): Promise<Doc[]> {
  const r = await sql`SELECT to_char(license_expiry, 'YYYY-MM-DD') AS l, to_char(psv_badge_expiry, 'YYYY-MM-DD') AS p, to_char(good_conduct_expiry, 'YYYY-MM-DD') AS g FROM drivers WHERE id = ${driverId}`;
  const x = (r[0] || {}) as any;
  return [docState("Leseni ya udereva", x.l || null, today), docState("PSV badge", x.p || null, today), docState("Good conduct", x.g || null, today)];
}

/** What to tell the driver right now, in plain Swahili. */
export function nudgeFor(opts: { today: DayState; spot: string | null; streak: number; tripRef: string | null }): { tone: "good" | "warn" | "info"; text: string } {
  const { today, spot, streak, tripRef } = opts;
  if (today === "trip") return { tone: "good", text: `Una safari leo${tripRef ? ` (${tripRef})` : ""}. Safari njema na uendeshe salama.` };
  if (today === "parked") return { tone: "good", text: `Umepaki${spot ? ` ${spot}` : ""}. Safi, wateja wanakuona. Piga simu ofisini ukipata mteja.` };
  if (today === "rest") return { tone: "info", text: "Leo ni siku ya pumziko. Starehe, kesho tunaendelea." };
  if (streak >= 2) return { tone: "warn", text: `Gari lako limekaa ofisini siku ${streak}. Nenda kapaki mahali wateja wanapopita, kama Posta, hoteli au uwanja wa ndege. Ukikaa ofisini hatupati wateja.` };
  if (today === "office") return { tone: "warn", text: "Umesema upo ofisini leo. Kama huna kazi, ni bora kupaki mahali wateja wanapopita." };
  return { tone: "warn", text: "Bado hujatuma hali yako ya leo. Gusa Leo chini, chagua uko wapi, inachukua sekunde 5." };
}

/* ------------------------------------------------------------------ for the owner */

export type DriverLite = { id: number; full_name: string; user_id: number | null; status: string };

export async function listDrivers(): Promise<DriverLite[]> {
  const r = await sql`SELECT id, full_name, user_id, status FROM drivers ORDER BY full_name`;
  return r as any[];
}

export async function teamMonth(year: number, month: number) {
  const today = eatToday();
  const [drivers, set] = await Promise.all([listDrivers(), getDriverSettings()]);
  const prevY = month === 0 ? year - 1 : year;
  const prevM = month === 0 ? 11 : month - 1;
  const from = monthStartISO(prevY, prevM);
  const to = iso(new Date(Date.UTC(year, month, daysIn(year, month))));
  const [trips, logs] = await Promise.all([loadTrips(from, to), loadLogs(from, to)]);
  const rows = drivers.map((d) => {
    const tDays = tripDaySet(trips.filter((t) => t.driver_id === d.id));
    const dl = logs.filter((l) => l.driver_id === d.id);
    const cur = calcMonth(year, month, today, tDays, dl);
    const prev = calcMonth(prevY, prevM, today, tDays, dl);
    const streak = idleStreak(today, tDays, new Map(dl.map((l) => [l.day, l])));
    return { id: d.id, name: d.full_name, has_account: !!d.user_id, on_leave: d.status === "leave", cur, prevRatio: prev.ratio, streak };
  });
  return { target: set.target, label: `${MONTHS_SW[month]} ${year}`, drivers: rows };
}

export type TodayRow = {
  driver_id: number; name: string; has_account: boolean; on_leave: boolean;
  state: DayState; spot: string | null; log_id: number | null; has_photo: boolean; at: string | null; set_by: string | null;
  trip_ref: string | null; ratio: number | null; streak: number;
  reason: string | null; since: string | null; lat: number | null; lng: number | null; trip_confirmed_at: string | null;
};

export async function todayBoard(): Promise<{ target: number; day: string; rows: TodayRow[] }> {
  const today = eatToday();
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
  const from = monthStartISO(m === 0 ? y - 1 : y, m === 0 ? 11 : m - 1);
  const [drivers, set, trips, logs] = await Promise.all([listDrivers(), getDriverSettings(), loadTrips(from, today), loadLogs(from, today)]);
  const checks = (await sql`SELECT driver_id, at FROM driver_trip_checkin WHERE day = ${today}::date`) as any[];
  const rows: TodayRow[] = drivers.map((d) => {
    const dt = trips.filter((t) => t.driver_id === d.id);
    const tDays = tripDaySet(dt);
    const dl = logs.filter((l) => l.driver_id === d.id);
    const byDay = new Map(dl.map((l) => [l.day, l]));
    const cur = calcMonth(y, m, today, tDays, dl);
    const st = cur.days[Number(today.slice(8, 10)) - 1] as DayState;
    const log = byDay.get(today);
    const tripToday = dt.find((t) => t.d0 <= today && t.d1 >= today);
    return {
      driver_id: d.id, name: d.full_name, has_account: !!d.user_id, on_leave: d.status === "leave",
      state: st, spot: st === "trip" ? null : log?.spot ?? null, log_id: st === "trip" ? null : log?.id ?? null, has_photo: st === "trip" ? false : !!log?.has_photo,
      at: st === "trip" ? null : eatTime(log?.updated_at), set_by: st === "trip" ? null : log?.set_by ?? null,
      trip_ref: tripToday?.ref ?? null, ratio: cur.ratio, streak: idleStreak(today, tDays, byDay),
      reason: st === "trip" ? null : log?.reason ?? null, since: st === "parked" ? log?.since_time ?? null : null,
      lat: st === "parked" ? log?.lat ?? null : null, lng: st === "parked" ? log?.lng ?? null : null,
      trip_confirmed_at: st === "trip" ? eatTime(checks.find((c) => c.driver_id === d.id)?.at) : null,
    };
  });
  return { target: set.target, day: today, rows };
}
