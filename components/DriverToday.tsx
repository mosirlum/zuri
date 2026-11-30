"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Camera, MapPin, Building2, Moon, Route, Clock, UserX, X } from "lucide-react";

type Row = {
  driver_id: number; name: string; has_account: boolean; on_leave: boolean;
  state: "trip" | "parked" | "office" | "rest" | "none" | "pending" | "future";
  spot: string | null; log_id: number | null; has_photo: boolean; at: string | null; set_by: string | null;
  trip_ref: string | null; ratio: number | null; streak: number;
  reason: string | null; since: string | null; lat: number | null; lng: number | null; trip_confirmed_at: string | null;
};
type Board = { target: number; day: string; rows: Row[] };

const LOOK: Record<Row["state"], { label: string; cls: string; Icon: any }> = {
  trip: { label: "On a trip", cls: "bg-emerald-100 text-emerald-800", Icon: Route },
  parked: { label: "Parked, looking for customers", cls: "bg-gold/20 text-gold-deep", Icon: MapPin },
  office: { label: "At the office", cls: "bg-red-100 text-red-700", Icon: Building2 },
  rest: { label: "Resting (allowed)", cls: "bg-blue-100 text-blue-700", Icon: Moon },
  none: { label: "Did not report", cls: "bg-red-100 text-red-700", Icon: Clock },
  pending: { label: "Has not reported yet", cls: "bg-amber-100 text-amber-800", Icon: Clock },
  future: { label: "", cls: "", Icon: Clock },
};

// Where every driver is today, with the proof photo, and how each is doing against the company target.
// It reads the same facts the drivers' own screens write, so the office and the driver never disagree.
export default function DriverToday() {
  const { data: session } = useSession();
  const isBoss = (session?.user as any)?.role === "super_admin";
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState<{ id: number; name: string } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/drivers/today", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setBoard(await res.json());
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const override = async (id: number, status: string) => {
    if (!status) return;
    setError(""); setBusy(id);
    try {
      const res = await fetch("/api/admin/drivers/today", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ driver_id: id, status }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setError(j.error || "Could not save");
      await load();
    } finally { setBusy(null); }
  };

  if (failed) return null;
  if (!board) return <div className="mb-6 h-28 rounded-2xl bg-paper border border-ink/10 animate-pulse" />;
  if (!board.rows.length) return null;

  const idle = board.rows.filter((r) => r.streak >= 2 && r.state !== "trip" && !r.on_leave);
  return (
    <section className="mb-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="font-display text-2xl font-medium">Where the drivers are today</h2>
        <span className="text-sm text-muted">Company target: <b className="text-ink">{board.target}%</b> of days working or parked</span>
      </div>

      {idle.length > 0 && (
        <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 text-sm leading-relaxed">
          <b>{idle.map((r) => r.name).join(", ")}</b> {idle.length === 1 ? "has" : "have"} not been out earning or parked for 2 days or more. Their cars are sitting at the office, where no customers find them.
        </div>
      )}
      {error && <div className="mb-3 rounded-xl border border-red-300 bg-red-50 text-red-700 px-4 py-2 text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {board.rows.map((r) => {
          const look = LOOK[r.state];
          const good = r.ratio !== null && r.ratio >= board.target;
          return (
            <div key={r.driver_id} className="bg-paper rounded-2xl border border-ink/10 p-4 flex flex-col gap-3">
              <div className="flex items-start gap-3">
                {r.has_photo && r.log_id ? (
                  <button onClick={() => setPhoto({ id: r.log_id!, name: r.name })} className="relative w-20 h-20 rounded-xl overflow-hidden border border-ink/10 flex-shrink-0 group" title="Open the photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/admin/drivers/photo?id=${r.log_id}`} alt={`${r.name} parked`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    <Camera className="absolute bottom-1 right-1 w-4 h-4 text-white drop-shadow" />
                  </button>
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-paper-soft border border-ink/10 grid place-items-center flex-shrink-0 text-muted"><look.Icon className="w-7 h-7" /></div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-lg leading-tight truncate">{r.name}</div>
                  {r.on_leave ? (
                    <span className="inline-block mt-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">On leave</span>
                  ) : (
                    <span className={`inline-block mt-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${look.cls}`}>{look.label}</span>
                  )}
                  <div className="text-sm text-muted mt-1.5">
                    {r.state === "trip" && r.trip_ref ? `Booking ${r.trip_ref}` : null}
                    {r.state === "parked" ? `${r.spot || "Place not given"}${r.since ? ` · parked since ${r.since}` : ""}${r.set_by === "office" ? " · set by the office" : r.at ? ` · sent ${r.at}` : ""}` : null}
                    {r.state === "office" ? `${r.reason ? `Reason: ${r.reason}` : "No reason given"}${r.set_by === "office" ? " · set by the office" : r.at ? ` · sent ${r.at}` : ""}` : null}
                    {r.state === "rest" && r.at ? `Sent at ${r.at}${r.set_by === "office" ? " · set by the office" : ""}` : null}
                    {r.state === "trip" ? <div className={r.trip_confirmed_at ? "text-emerald-700" : "text-amber-700"}>{r.trip_confirmed_at ? `✓ Driver confirmed the trip at ${r.trip_confirmed_at}` : "Driver has not confirmed the trip today"}</div> : null}
                    {r.state === "parked" && r.lat !== null && r.lng !== null ? (
                      <a href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noopener noreferrer" className="text-gold-deep underline block mt-0.5">Open the location on the map</a>
                    ) : r.state === "parked" ? <div className="text-amber-700">Location was not shared</div> : null}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-muted mb-1">
                  <span>This month</span>
                  <span className={r.ratio === null ? "" : good ? "text-emerald-700 font-semibold" : "text-red-700 font-semibold"}>{r.ratio === null ? "no days yet" : `${r.ratio}%`}</span>
                </div>
                <div className="relative h-2.5 rounded-full bg-ink/10">
                  <div className={`absolute inset-y-0 left-0 rounded-full transition-all duration-700 ${good ? "bg-emerald-600" : "bg-gold"}`} style={{ width: `${r.ratio ?? 0}%` }} />
                  <div className="absolute -top-1 -bottom-1 w-0.5 bg-ink/70" style={{ left: `${board.target}%` }} title={`Target ${board.target}%`} />
                </div>
              </div>

              {r.streak >= 2 && r.state !== "trip" && !r.on_leave && (
                <div className="text-sm text-red-700 font-medium">Not out for {r.streak} days in a row</div>
              )}
              {!r.has_account && (
                <div className="text-xs text-muted flex items-center gap-1.5"><UserX className="w-3.5 h-3.5" />No portal login yet. Create one in Users (role Driver) and pick this driver.</div>
              )}

              {isBoss && r.state !== "trip" && !r.on_leave && (
                <select disabled={busy === r.driver_id} value="" onChange={(e) => override(r.driver_id, e.target.value)}
                  className="w-full border border-ink/15 bg-paper text-ink px-3 py-2 rounded-lg text-sm outline-none focus:border-gold">
                  <option value="">Correct today…</option>
                  <option value="parked">Mark as parked</option>
                  <option value="office">Mark as at the office</option>
                  <option value="rest">Mark as resting (allowed)</option>
                  {(r.state === "parked" || r.state === "office" || r.state === "rest") && <option value="clear">Clear (not reported)</option>}
                </select>
              )}
            </div>
          );
        })}
      </div>

      {photo && (
        <div className="fixed inset-0 z-[60] bg-ink/80 grid place-items-center p-4" onClick={() => setPhoto(null)}>
          <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setPhoto(null)} className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-paper text-ink grid place-items-center shadow" aria-label="Close"><X className="w-5 h-5" /></button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/admin/drivers/photo?id=${photo.id}`} alt={`${photo.name} parked`} className="w-full max-h-[80vh] object-contain rounded-2xl bg-black" />
            <div className="text-paper text-sm mt-2 text-center">{photo.name}</div>
          </div>
        </div>
      )}
    </section>
  );
}
