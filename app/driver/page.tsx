"use client";

import { useDriver } from "./driver-context";

export default function DriverHome() {
  const { data } = useDriver();
  if (!data) return null;
  const { month, target, nudge, period, driver } = data;
  const r = month.ratio;
  const good = r !== null && r >= target;
  const perf = month.trip + month.parked;
  return (
    <>
      <div className="zd-top">
        <div className="zd-hi">Mambo, {driver.first}<small>{period.label} · siku ya {period.day} kati ya {period.days}</small></div>
        <div className="zd-av" aria-hidden="true">{driver.first.charAt(0).toUpperCase()}</div>
      </div>

      <div className={`zd-alert ${nudge.tone}`}>
        <div className="ic" aria-hidden="true">{nudge.tone === "good" ? "✅" : nudge.tone === "info" ? "😴" : "🚗"}</div>
        <div>{nudge.text}</div>
      </div>

      <div className="zd-hero">
        <div className="zd-lbl">Performance yako mwezi huu</div>
        <div className="zd-ratio">{r === null ? "—" : r}{r === null ? null : <small>%</small>}</div>
        <div className="zd-say">
          {r === null
            ? "Bado hakuna siku za kupima mwezi huu."
            : <>Siku <b>{perf} kati ya {month.working}</b> umekuwa kazini au umepaki kutafuta wateja. {good ? "Uko vizuri." : "Uko chini ya lengo. Usipokuwa na safari, paki kila siku."}</>}
        </div>
        {r !== null ? <div className={`zd-badge ${good ? "good" : "low"}`}>{good ? "🔥 Safi, endelea hivyo" : "💪 Unaweza kupanda"}</div> : null}
        <div className="zd-meter" role="img" aria-label={`Performance ${r ?? 0} asilimia, lengo ${target}`}>
          <i style={{ width: `${r ?? 0}%` }} /><b style={{ left: `${target}%` }} />
        </div>
        <div className="zd-mlab"><span>0%</span><span>Lengo la kampuni: {target}%</span><span>100%</span></div>
      </div>

      <div className="zd-three">
        <div className="zd-mini"><div className="v" style={{ color: "var(--green)" }}>{month.trip}</div><div className="n">siku za safari</div></div>
        <div className="zd-mini"><div className="v" style={{ color: "var(--gold-deep)" }}>{month.parked}</div><div className="n">siku za kupaki</div></div>
        <div className="zd-mini"><div className="v" style={{ color: "var(--red)" }}>{month.office}</div><div className="n">siku za ofisini</div></div>
      </div>

      <div className="zd-card">
        <div className="zd-lbl">Siku zangu mwezi huu</div>
        <div className="zd-cal">{month.days.map((s, i) => <div key={i} className={s}>{i + 1}</div>)}</div>
        <div className="zd-leg">
          <span style={{ "--c": "var(--green)" } as React.CSSProperties}>Safari</span>
          <span style={{ "--c": "var(--gold)" } as React.CSSProperties}>Nimepaki</span>
          <span style={{ "--c": "#dfe7f1" } as React.CSSProperties}>Pumziko</span>
          <span style={{ "--c": "#efc9c1" } as React.CSSProperties}>Ofisini / haijatumwa</span>
        </div>
      </div>
    </>
  );
}
