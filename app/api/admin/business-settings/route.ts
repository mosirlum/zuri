import { NextRequest, NextResponse } from "next/server";
import sql from "@/lib/db";
import { requireBoss, isGuardFailure } from "@/lib/guards";
import { getTargetMargin } from "@/lib/insights";
import { getDriverSettings } from "@/lib/driver-perf";
import { toPercent } from "@/lib/validate";
import { logActivity } from "@/lib/activity";

export async function GET() {
  const g = await requireBoss();
  if (isGuardFailure(g)) return g.response;
  const ds = await getDriverSettings();
  return NextResponse.json({ target_margin: await getTargetMargin(), driver_target: ds.target, parking_spots: ds.spots.join(", ") });
}

export async function PUT(req: NextRequest) {
  const g = await requireBoss();
  if (isGuardFailure(g)) return g.response;
  const body = await req.json().catch(() => ({}));
  const v = toPercent(body.target_margin);
  if (v <= 0 || v >= 100) {
    return NextResponse.json({ error: "Target margin must be between 1 and 99" }, { status: 400 });
  }
  const dt = body.driver_target === undefined ? null : toPercent(body.driver_target);
  if (dt !== null && (dt < 1 || dt > 100)) {
    return NextResponse.json({ error: "Driver target must be between 1 and 100" }, { status: 400 });
  }
  const spots = body.parking_spots === undefined ? null
    : String(body.parking_spots).split(",").map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 12);
  try {
    await sql`CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW())`;
    await sql`INSERT INTO app_settings (key, value) VALUES ('target_margin', ${String(v)})
              ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
    if (dt !== null) {
      await sql`INSERT INTO app_settings (key, value) VALUES ('driver_target', ${String(dt)})
                ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
    }
    if (spots !== null) {
      await sql`INSERT INTO app_settings (key, value) VALUES ('parking_spots', ${spots.join(",")})
                ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
    }
    await logActivity(g.session, "Settings", `Target margin ${v}%${dt !== null ? `, driver target ${dt}%` : ""}`);
    return NextResponse.json({ target_margin: v, driver_target: dt, parking_spots: spots?.join(", ") ?? null });
  } catch {
    return NextResponse.json({ error: "Could not save. Nothing was changed." }, { status: 500 });
  }
}
