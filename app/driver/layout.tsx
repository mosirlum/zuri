"use client";

import "./driver.css";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

export type DayState = "trip" | "parked" | "office" | "rest" | "none" | "pending" | "future";
export type DTrip = { ref: string; route: string; from: string; to: string; customer: string | null; outside: boolean; days: number };
export type DriverData = {
  driver: { id: number; name: string; first: string };
  target: number; spots: string[];
  period: { label: string; day: number; days: number };
  today: { iso: string; label: string; state: DayState; spot: string | null; hasPhoto: boolean; at: string | null; tripRef: string | null };
  month: { ratio: number | null; working: number; trip: number; parked: number; office: number; rest: number; days: DayState[] };
  nudge: { tone: "good" | "warn" | "info"; text: string };
  streak: number;
  trips: DTrip[]; upcoming: DTrip[];
  history: { label: string; ratio: number | null; now: boolean }[];
  progress: { from: number | null; to: number | null } | null;
  docs: { label: string; date: string | null; days: number | null; state: "ok" | "soon" | "expired" | "missing" }[];
};

const Ctx = createContext<{ data: DriverData | null; reload: () => Promise<void> }>({ data: null, reload: async () => {} });
export const useDriver = () => useContext(Ctx);

const NAV = [
  { href: "/driver", icon: "🏠", label: "Nyumbani" },
  { href: "/driver/leo", icon: "📍", label: "Leo" },
  { href: "/driver/safari", icon: "🧳", label: "Safari" },
  { href: "/driver/miezi", icon: "📈", label: "Miezi" },
];

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [data, setData] = useState<DriverData | null>(null);
  const [problem, setProblem] = useState<"loading" | "not_linked" | "error" | null>("loading");

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/driver/status", { cache: "no-store" });
      if (res.status === 404) { setProblem("not_linked"); return; }
      if (!res.ok) { setProblem("error"); return; }
      setData(await res.json());
      setProblem(null);
    } catch { setProblem("error"); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const logout = async () => { await signOut({ redirect: false }); window.location.href = "/login"; };

  return (
    <div className="zd">
      <Ctx.Provider value={{ data, reload }}>
        {problem === "loading" ? <div className="zd-center">Inapakia…</div>
          : problem === "not_linked" ? <div className="zd-center"><div><p style={{ fontWeight: 800, color: "#1c1814", marginBottom: 6 }}>Akaunti yako bado haijaunganishwa na dereva.</p><p>Mwambie ofisi ikuunganishe, kisha ingia tena.</p><button className="zd-out" onClick={logout}>Toka</button></div></div>
          : problem === "error" ? <div className="zd-center"><div><p style={{ fontWeight: 800, color: "#1c1814", marginBottom: 6 }}>Imeshindwa kupakia.</p><button className="zd-btn" onClick={() => { setProblem("loading"); reload(); }}>Jaribu tena</button><button className="zd-out" onClick={logout}>Toka</button></div></div>
          : (
            <>
              <main className="zd-scroll" key={path}>{children}<div style={{ textAlign: "center" }}><button className="zd-out" onClick={logout}>Toka</button></div></main>
              <nav className="zd-nav" aria-label="Menyu ya dereva">
                {NAV.map((n) => <Link key={n.href} href={n.href} className={path === n.href ? "on" : ""}><span aria-hidden="true">{n.icon}</span>{n.label}</Link>)}
              </nav>
            </>
          )}
      </Ctx.Provider>
    </div>
  );
}
