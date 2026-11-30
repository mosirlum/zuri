"use client";

import { useDriver } from "../driver-context";

const MON = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ago", "Sep", "Okt", "Nov", "Des"];
const when = (iso: string) => `${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export default function DriverMonths() {
  const { data } = useDriver();
  if (!data) return null;
  const H = 110;
  const { progress, target } = data;
  return (
    <>
      <div className="zd-top"><div className="zd-hi">Maendeleo yangu<small>Miezi 6 iliyopita</small></div></div>

      <div className="zd-card">
        <div className="zd-lbl">Performance yangu kila mwezi</div>
        <div className="zd-bars">
          {data.history.map((h) => (
            <div key={h.label} className={`b${h.now ? " now" : ""}`}>
              <em>{h.ratio === null ? "—" : `${h.ratio}%`}</em>
              <i style={{ height: ((h.ratio ?? 0) / 100) * H }} />{h.label}
            </div>
          ))}
        </div>
        <div style={{ fontSize: ".85rem", color: "var(--muted)", marginTop: 10, lineHeight: 1.5 }}>
          Hii ni asilimia ya siku ulizokuwa safarini au umepaki kutafuta wateja. Ukiwa juu ya <b>{target}%</b> umefikia lengo.
        </div>
      </div>

      {progress && progress.from !== null && progress.to !== null ? (
        <div className="zd-card">
          <div className="zd-lbl">Nilivyoenda</div>
          <div className="zd-sec" style={{ fontSize: "1.3rem" }}>Kutoka {progress.from}% hadi {progress.to}%</div>
          <div style={{ fontSize: ".95rem", color: "var(--muted)", lineHeight: 1.5 }}>
            {progress.to > progress.from ? "Umepanda. Hongera, endelea hivyo." : progress.to === progress.from ? "Uko palepale. Jaribu kupaki mara nyingi zaidi." : "Umeshuka kidogo. Usipokuwa na safari, paki mahali wateja wanapopita."}
          </div>
        </div>
      ) : null}

      <div className="zd-card">
        <div className="zd-lbl" style={{ marginBottom: 4 }}>Hati zangu</div>
        {data.docs.map((d) => (
          <div className="zd-doc" key={d.label}>
            <span>{d.label}</span>
            {d.state === "missing" ? <span className="warn">Haijajazwa</span>
              : d.state === "expired" ? <span className="bad">Imeisha</span>
              : d.state === "soon" ? <span className="warn">Inaisha siku {d.days}</span>
              : <span className="ok">Poa · {when(d.date!)}</span>}
          </div>
        ))}
      </div>
    </>
  );
}
