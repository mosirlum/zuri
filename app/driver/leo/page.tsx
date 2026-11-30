"use client";

import { useEffect, useRef, useState } from "react";
import { useDriver } from "../driver-context";

type Pick = "parked" | "office" | "rest";

// A phone photo can be several megabytes. Shrink it before sending so it uploads on a weak signal.
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    for (const [max, q] of [[960, 0.6], [800, 0.5], [640, 0.45]] as const) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL("image/jpeg", q);
      if (data.length <= 340000) return data;
    }
    throw new Error("big");
  } finally { URL.revokeObjectURL(url); }
}

export default function DriverToday() {
  const { data, reload } = useDriver();
  const [pick, setPick] = useState<Pick | null>(null);
  const [spot, setSpot] = useState("");
  const [other, setOther] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const seeded = useRef(false);

  useEffect(() => {
    if (!data || seeded.current) return;
    seeded.current = true;
    const s = data.today.state;
    if (s === "parked" || s === "office" || s === "rest") setPick(s);
    if (s === "parked" && data.today.spot) { setSpot(data.today.spot); setOther(!data.spots.includes(data.today.spot)); }
  }, [data]);
  if (!data) return null;
  const onTrip = data.today.state === "trip";
  const already = !onTrip && (data.today.state === "parked" || data.today.state === "office" || data.today.state === "rest");

  const onFile = async (f?: File | null) => {
    if (!f) return;
    setErr("");
    try { setPhoto(await shrink(f)); } catch { setErr("Picha haikusomeka. Piga tena."); }
  };

  const send = async () => {
    setErr("");
    if (!pick) { setErr("Chagua hali yako kwanza."); return; }
    if (pick === "parked" && !spot.trim()) { setErr("Chagua au andika mahali ulipopaki."); return; }
    if (pick === "parked" && !photo && !data.today.hasPhoto) { setErr("Piga picha ya gari ulipopaki. Ni lazima."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/driver/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: pick, spot: spot.trim(), photo }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.error || "Haikutumwa. Jaribu tena."); return; }
      setSent(true); setPhoto(null);
      await reload();
    } catch { setErr("Hakuna mtandao. Jaribu tena."); }
    finally { setBusy(false); }
  };

  const opt = (k: Pick, icon: string, name: string, sub: string) => (
    <button type="button" className={`zd-opt${pick === k ? " sel" : ""}`} disabled={onTrip} onClick={() => { setPick(k); setSent(false); }} aria-pressed={pick === k}>
      <span aria-hidden="true">{icon}</span>{name}<small>{sub}</small>
    </button>
  );

  return (
    <>
      <div className={`zd-alert ${data.nudge.tone}`}>
        <div className="ic" aria-hidden="true">{data.nudge.tone === "good" ? "✅" : data.nudge.tone === "info" ? "😴" : "🔔"}</div>
        <div>{data.nudge.text}</div>
      </div>

      <div className="zd-card zd-today">
        <div className="zd-lbl">{data.today.label}</div>
        <div className="zd-q">Leo upo wapi?</div>
        <div className="zd-s">{onTrip ? `Una safari leo (${data.today.tripRef}). Inahesabiwa yenyewe, hutume chochote.` : "Chagua hali yako ya leo. Inachukua sekunde 5."}</div>
        <div className="zd-opts">
          <button type="button" className={`zd-opt${onTrip ? " sel" : ""}`} disabled style={onTrip ? undefined : { opacity: 0.55 }}><span aria-hidden="true">🧳</span>Safarini<small>{onTrip ? "una booking leo" : "inatoka kwenye booking"}</small></button>
          {opt("parked", "📍", "Nimepaki", "natafuta wateja")}
          {opt("office", "🏢", "Nipo ofisini", "sina kazi")}
          {opt("rest", "😴", "Pumziko", "nimeruhusiwa")}
        </div>
      </div>

      {!onTrip && pick === "parked" ? (
        <div className="zd-card">
          <div className="zd-lbl">Umepaki wapi?</div>
          <div className="zd-spots">
            {data.spots.map((s) => <button type="button" key={s} className={!other && spot === s ? "sel" : ""} onClick={() => { setSpot(s); setOther(false); }}>{s}</button>)}
            <button type="button" className={other ? "sel" : ""} onClick={() => { setOther(true); setSpot(""); }}>Nyingine…</button>
          </div>
          {other ? <input className="zd-in" placeholder="Andika mahali ulipopaki" value={spot} maxLength={60} onChange={(e) => setSpot(e.target.value)} /> : null}
          <label className="zd-photo">
            {photo ? <img src={photo} alt="Picha ya gari ulipopaki" /> : null}
            {photo ? "Piga tena" : data.today.hasPhoto ? "📸 Picha ya leo imetumwa. Piga nyingine kuibadilisha" : "📸 Piga picha ya gari ulipopaki"}
            <input type="file" accept="image/*" capture="environment" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
      ) : null}

      {!onTrip ? (
        <>
          <button type="button" className="zd-btn" onClick={send} disabled={busy || !pick}>{busy ? "Inatuma…" : already && !sent ? "Tuma tena" : "Tuma"}</button>
          {err ? <div className="zd-err" role="alert">{err}</div> : null}
          {sent || (already && !err) ? <div className="zd-ok">✓ Imetumwa{data.today.at ? ` saa ${data.today.at}` : ""}. Asante.</div> : null}
        </>
      ) : null}
    </>
  );
}
