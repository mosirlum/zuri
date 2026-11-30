"use client";

import { useEffect, useRef, useState } from "react";
import { useDriver } from "../driver-context";

type Pick = "trip" | "parked" | "office";

const OFFICE_REASONS = ["Gari iko garage / service", "Nasubiri maelekezo ya ofisi", "Naumwa", "Gari haina mafuta / pesa ya mafuta"];

// A phone photo can be several megabytes. Shrink it before sending so it uploads on a weak signal.
// The place and the time are printed onto the picture itself, so the photo is its own proof, even if it is forwarded elsewhere.
async function shrink(file: File, stamp: string[]): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    for (const [max, q] of [[960, 0.6], [800, 0.5], [640, 0.45]] as const) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const fs = Math.max(13, Math.round(c.width / 34));
      const pad = Math.round(fs * 0.6);
      const bandH = pad * 2 + stamp.length * Math.round(fs * 1.3);
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.fillRect(0, c.height - bandH, c.width, bandH);
      ctx.fillStyle = "#fff";
      ctx.font = `600 ${fs}px sans-serif`;
      ctx.textBaseline = "top";
      stamp.forEach((line, i) => ctx.fillText(line, pad, c.height - bandH + pad + i * Math.round(fs * 1.3), c.width - pad * 2));
      const data = c.toDataURL("image/jpeg", q);
      if (data.length <= 340000) return data;
    }
    throw new Error("big");
  } finally { URL.revokeObjectURL(url); }
}

function getPosition(): Promise<{ lat: number; lng: number; acc: number } | null> {
  return new Promise((ok) => {
    if (!("geolocation" in navigator)) return ok(null);
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      () => ok(null),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 },
    );
  });
}

const stampTime = () => {
  const d = new Date();
  const mon = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ago", "Sep", "Okt", "Nov", "Des"][d.getMonth()];
  return `${d.getDate()} ${mon} ${d.getFullYear()} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export default function DriverToday() {
  const { data, reload } = useDriver();
  const [pick, setPick] = useState<Pick | null>(null);
  const [spot, setSpot] = useState("");
  const [otherSpot, setOtherSpot] = useState(false);
  const [since, setSince] = useState(nowHHMM());
  const [photo, setPhoto] = useState<string | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsNote, setGpsNote] = useState("");
  const [reason, setReason] = useState("");
  const [otherReason, setOtherReason] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const seeded = useRef(false);

  useEffect(() => {
    if (!data || seeded.current) return;
    seeded.current = true;
    const t = data.today;
    if (t.state === "trip") setPick("trip");
    if (t.state === "parked") { setPick("parked"); if (t.spot) { setSpot(t.spot); setOtherSpot(!data.spots.includes(t.spot)); } if (t.since) setSince(t.since); }
    if (t.state === "office") { setPick("office"); if (t.reason) { setReason(t.reason); setOtherReason(!OFFICE_REASONS.includes(t.reason)); } }
  }, [data]);
  if (!data) return null;
  const t = data.today;
  const hasTrips = t.trips.length > 0;

  const post = async (payload: any) => {
    setErr(""); setBusy(true);
    try {
      const res = await fetch("/api/driver/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.error || "Haikutumwa. Jaribu tena."); return false; }
      setSent(true); await reload(); return true;
    } catch { setErr("Hakuna mtandao. Jaribu tena."); return false; }
    finally { setBusy(false); }
  };

  const onFile = async (f?: File | null) => {
    if (!f) return;
    setErr(""); setGpsNote("Inatafuta eneo lako…");
    const pos = await getPosition();
    setGps(pos ? { lat: pos.lat, lng: pos.lng } : null);
    setGpsNote(pos ? "📍 Eneo limeandikwa kwenye picha." : "Eneo halikupatikana. Washa Location kwenye simu, kisha piga tena ili ofisi ione ulipo.");
    const lines = [pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)} (±${Math.round(pos.acc)}m)` : "Eneo halijapatikana", stampTime()];
    try { setPhoto(await shrink(f, lines)); } catch { setErr("Picha haikusomeka. Piga tena."); }
  };

  const sendOther = async () => {
    if (pick === "parked") {
      if (!spot.trim()) { setErr("Chagua au andika mahali ulipopaki."); return; }
      if (!since) { setErr("Chagua saa ulipoanza kupaki."); return; }
      if (!photo && !t.hasPhoto) { setErr("Piga picha ya gari ulipopaki. Ni lazima."); return; }
      await post({ status: "parked", spot: spot.trim(), since, photo, lat: gps?.lat ?? null, lng: gps?.lng ?? null });
    } else if (pick === "office") {
      if (!reason.trim()) { setErr("Andika sababu kwa nini upo ofisini."); return; }
      await post({ status: "office", reason: reason.trim() });
    }
  };

  const opt = (k: Pick, icon: string, name: string, sub: string, disabled = false) => (
    <button type="button" className={`zd-opt${pick === k ? " sel" : ""}`} disabled={disabled} style={disabled ? { opacity: 0.55 } : undefined}
      onClick={() => { setPick(k); setSent(false); setErr(""); }} aria-pressed={pick === k}>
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
        <div className="zd-lbl">{t.label}</div>
        <div className="zd-q">Leo upo wapi?</div>
        <div className="zd-s">Jibu hili kila asubuhi. Inachukua sekunde 5.</div>
        <div className="zd-opts">
          {opt("trip", "🧳", "Safarini", hasTrips ? "nina booking leo" : "sina booking leo", !hasTrips)}
          {opt("parked", "📍", "Nimepaki", "natafuta wateja", hasTrips)}
          {opt("office", "🏢", "Nipo ofisini", "toa sababu", hasTrips)}
        </div>
        {!hasTrips ? <div className="zd-s" style={{ marginTop: 10 }}>Huna booking uliyopewa leo. Kama una safari, mwambie ofisi ikupe booking.</div> : null}
      </div>

      {pick === "trip" && hasTrips ? (
        <div className="zd-card">
          <div className="zd-lbl">Niko kwenye safari ipi?</div>
          {t.confirmedRef ? <div className="zd-ok" style={{ marginTop: 10 }}>✓ Umethibitisha {t.confirmedRef}{t.confirmedAt ? ` saa ${t.confirmedAt}` : ""}. Kesho bonyeza tena hadi safari iishe.</div> : null}
          <div style={{ marginTop: 10 }}>
            {t.trips.map((x) => (
              <button type="button" key={x.ref} className="zd-trip" style={{ width: "100%", textAlign: "left", cursor: "pointer", border: t.confirmedRef === x.ref ? "2px solid var(--green)" : undefined }}
                disabled={busy} onClick={() => post({ status: "trip", booking_ref: x.ref })}>
                <div className="r">{x.route}</div>
                <div className="d">{x.ref}{x.customer ? ` · ${x.customer}` : ""} · siku {x.days}</div>
                <span className="zd-pill g">{t.confirmedRef === x.ref ? "✓ Nimethibitisha" : "Bonyeza kuthibitisha"}</span>
              </button>
            ))}
          </div>
          {err ? <div className="zd-err" role="alert">{err}</div> : null}
        </div>
      ) : null}

      {pick === "parked" && !hasTrips ? (
        <div className="zd-card">
          <div className="zd-lbl">Umepaki wapi?</div>
          <div className="zd-spots">
            {data.spots.map((s) => <button type="button" key={s} className={!otherSpot && spot === s ? "sel" : ""} onClick={() => { setSpot(s); setOtherSpot(false); }}>{s}</button>)}
            <button type="button" className={otherSpot ? "sel" : ""} onClick={() => { setOtherSpot(true); setSpot(""); }}>Nyingine…</button>
          </div>
          {otherSpot ? <input className="zd-in" placeholder="Andika mahali ulipopaki" value={spot} maxLength={60} onChange={(e) => setSpot(e.target.value)} /> : null}
          <div className="zd-lbl" style={{ marginTop: 14 }}>Umepaki tangu saa ngapi?</div>
          <input className="zd-in" type="time" value={since} onChange={(e) => setSince(e.target.value)} />
          <label className="zd-photo">
            {photo ? <img src={photo} alt="Picha ya gari ulipopaki" /> : null}
            {photo ? "Piga tena" : t.hasPhoto ? "📸 Picha ya leo imetumwa. Piga nyingine kuibadilisha" : "📸 Piga picha ya gari ulipopaki"}
            <input type="file" accept="image/*" capture="environment" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {gpsNote ? <div className="zd-s" style={{ marginTop: 8 }}>{gpsNote}</div> : <div className="zd-s" style={{ marginTop: 8 }}>Ukipiga picha, simu itaomba ruhusa ya Location. Ruhusu ili ofisi ione ramani ya ulipopaki.</div>}
        </div>
      ) : null}

      {pick === "office" && !hasTrips ? (
        <div className="zd-card">
          <div className="zd-lbl">Kwa nini upo ofisini?</div>
          <div className="zd-spots">
            {OFFICE_REASONS.map((r) => <button type="button" key={r} className={!otherReason && reason === r ? "sel" : ""} onClick={() => { setReason(r); setOtherReason(false); }}>{r}</button>)}
            <button type="button" className={otherReason ? "sel" : ""} onClick={() => { setOtherReason(true); setReason(""); }}>Nyingine…</button>
          </div>
          {otherReason ? <input className="zd-in" placeholder="Andika sababu" value={reason} maxLength={80} onChange={(e) => setReason(e.target.value)} /> : null}
          <div className="zd-s" style={{ marginTop: 10 }}>Siku ya ofisini inahesabiwa dhidi yako, isipokuwa boss akiikubali kama pumziko.</div>
        </div>
      ) : null}

      {!hasTrips && (pick === "parked" || pick === "office") ? (
        <>
          <button type="button" className="zd-btn" onClick={sendOther} disabled={busy}>{busy ? "Inatuma…" : t.state === pick ? "Tuma tena" : "Tuma"}</button>
          {err ? <div className="zd-err" role="alert">{err}</div> : null}
          {sent || (t.state === pick && !err) ? <div className="zd-ok">✓ Imetumwa{t.at ? ` saa ${t.at}` : ""}. Asante.</div> : null}
        </>
      ) : null}
    </>
  );
}
