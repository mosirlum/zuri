"use client";

import "./driver.css";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

import { Ctx, type DriverData } from "./driver-context";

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
