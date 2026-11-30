"use client";

import { useEffect, useState } from "react";
import { Users, TrendingUp, TrendingDown } from "lucide-react";

type Calc = { ratio: number | null; working: number; trip: number; parked: number; office: number; rest: number; none: number };
type Row = { id: number; name: string; has_account: boolean; on_leave: boolean; cur: Calc; prevRatio: number | null; streak: number };
type Data = { target: number; label: string; drivers: Row[] };

// Ranks the drivers against the company target for the month and says in plain words who needs a push.
export default function DriverPerformance({ year, month }: { year: number; month: number }) {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setD(null); setFailed(false);
    fetch(`/api/admin/drivers/performance?year=${year}&month=${month}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setD).catch(() => setFailed(true));
  }, [year, month]);

  if (failed || (d && d.drivers.length === 0)) return null;
  if (!d) return <div className="h-48 rounded-2xl bg-ink/5 animate-pulse" />;

  const rows = [...d.drivers].sort((a, b) => (b.cur.ratio ?? -1) - (a.cur.ratio ?? -1));
  const below = rows.filter((r) => r.cur.ratio !== null && r.cur.ratio < d.target);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div>
          <h2 className="font-display text-2xl font-medium flex items-center gap-2"><Users className="w-5 h-5 text-gold" /> Driver performance</h2>
          <p className="text-sm text-muted">{d.label}. The share of days each driver was on a trip or parked looking for customers. Target {d.target}%.</p>
        </div>
        <span className={`rounded-full px-4 py-2 text-sm font-medium ${below.length ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"}`}>
          {below.length ? `${below.length} below target` : "Everyone is on target"}
        </span>
      </div>

      <div className="rounded-2xl border border-ink/10 bg-paper divide-y divide-ink/5">
        {rows.map((r, i) => {
          const c = r.cur;
          const ok = c.ratio !== null && c.ratio >= d.target;
          const delta = c.ratio !== null && r.prevRatio !== null ? c.ratio - r.prevRatio : null;
          const miss = c.none;
          return (
            <div key={r.id} className="p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="font-semibold">{i + 1}. {r.name}</div>
                <div className="flex items-center gap-2 text-sm">
                  {delta !== null && delta !== 0 && (
                    <span className={`flex items-center gap-1 ${delta > 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {delta > 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}{Math.abs(Math.round(delta))} pts
                    </span>
                  )}
                  <span className={`font-display text-xl ${c.ratio === null ? "text-muted" : ok ? "text-emerald-700" : "text-red-700"}`}>{c.ratio === null ? "—" : `${c.ratio}%`}</span>
                </div>
              </div>
              <div className="relative h-2.5 rounded-full bg-ink/10 mt-2">
                <div className={`absolute inset-y-0 left-0 rounded-full ${ok ? "bg-emerald-600" : "bg-gold"}`} style={{ width: `${c.ratio ?? 0}%`, transition: "width .8s cubic-bezier(.2,.7,.2,1)" }} />
                <div className="absolute -top-1 -bottom-1 w-0.5 bg-ink/70" style={{ left: `${d.target}%` }} />
              </div>
              <div className="text-xs text-muted mt-2">
                {c.trip} trip days · {c.parked} parked · {c.office} at the office · {c.rest} rest · {miss} not reported
                {r.prevRatio !== null ? ` · last month ${r.prevRatio}%` : ""}
              </div>
              {c.ratio !== null && !ok && (
                <div className="text-sm text-red-700 mt-1.5">
                  {r.name.split(" ")[0]} is {Math.round(d.target - c.ratio)} points under target.{" "}
                  {miss > 0 ? `${miss} day${miss === 1 ? "" : "s"} had no report, and those count against. ` : ""}
                  {r.streak >= 2 ? `The car has sat at the office ${r.streak} days in a row.` : ""}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
