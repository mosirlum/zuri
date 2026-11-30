"use client";

import { useDriver, type DTrip } from "../driver-context";

const MON = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ago", "Sep", "Okt", "Nov", "Des"];
const fmt = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`;
const span = (t: DTrip) => (t.from === t.to ? fmt(t.from) : `${Number(t.from.slice(8, 10))}–${fmt(t.to)}`);

function Trip({ t }: { t: DTrip }) {
  return (
    <div className="zd-trip">
      <div className="r">{t.route}</div>
      <div className="d">{span(t)}{t.customer ? ` · ${t.customer}` : ""}</div>
      <span className={`zd-pill${t.outside ? " g" : ""}`}>{t.outside ? "Nje ya Dar" : "Dar es Salaam"}</span><span className="zd-pill">Siku {t.days}</span>
    </div>
  );
}

export default function DriverTrips() {
  const { data } = useDriver();
  if (!data) return null;
  return (
    <>
      <div className="zd-top"><div className="zd-hi">Safari zangu<small>{data.period.label} · safari {data.trips.length}</small></div></div>
      {data.trips.length ? data.trips.map((t) => <Trip key={t.ref + t.from} t={t} />) : <div className="zd-card" style={{ color: "var(--muted)" }}>Hujafanya safari mwezi huu bado.</div>}
      <div className="zd-card" style={{ marginTop: 14 }}>
        <div className="zd-lbl">Safari zijazo</div>
        {data.upcoming.length
          ? <div style={{ marginTop: 10 }}>{data.upcoming.map((t) => <Trip key={t.ref + t.from} t={t} />)}</div>
          : <div style={{ fontSize: ".95rem", color: "var(--muted)", marginTop: 8, lineHeight: 1.5 }}>Hakuna safari iliyopangwa bado. Ukipaki vizuri, wateja watakupigia.</div>}
      </div>
    </>
  );
}
