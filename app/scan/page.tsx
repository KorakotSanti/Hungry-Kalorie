"use client";
// SCAN: barcode → your library → USDA → "Needs label" (then Claude reads the label photo).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, fmt } from "@/lib/api";
import type { Food, FoodInput } from "@/lib/types";
import LogSheet, { type Loggable } from "@/components/LogSheet";
import { NutriGrid } from "@/components/Nutrition";

type Result =
  | { status: "library"; food: Food }
  | { status: "usda"; food: FoodInput }
  | { status: "missing"; barcode: string; error?: string };

export default function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const [scanning, setScanning] = useState(true);
  const [camErr, setCamErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState<Loggable | null>(null);

  // Start the camera while `scanning` is true
  useEffect(() => {
    if (!scanning) return;
    let stop = () => {};
    let cancelled = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          video.current!,
          (res) => {
            const text = res?.getText();
            if (text && /^\d{8,14}$/.test(text)) {
              controls.stop();
              if (navigator.vibrate) navigator.vibrate(60);
              lookup(text);
            }
          },
        );
        stop = () => controls.stop();
        if (cancelled) stop();
      } catch (e: any) {
        setCamErr(
          e?.name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access for this site, or type the barcode below."
            : "Couldn't start the camera. Type the barcode below instead.",
        );
      }
    })();
    return () => { cancelled = true; stop(); };
  }, [scanning]);

  async function lookup(raw: string) {
    setScanning(false); setBusy(true); setErr(""); setResult(null); setCode(raw);
    try { setResult(await api<Result>(`/api/barcode/${encodeURIComponent(raw)}`)); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  }

  function again() {
    setResult(null); setErr(""); setCode(""); setCamErr(""); setScanning(true);
  }

  async function wrongData(barcode: string) {
    await api("/api/pending", { body: { barcode } });
    setResult({ status: "missing", barcode });
  }

  return (
    <>
      <h1>Scan</h1>

      {scanning && !camErr && (
        <div className="scanner">
          <video ref={video} muted playsInline />
          <div className="frame" />
        </div>
      )}
      {camErr && <div className="notice">{camErr}</div>}

      {scanning && (
        <form className="row" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); if (code) lookup(code); }}>
          <input inputMode="numeric" placeholder="…or type barcode digits" value={code} onChange={(e) => setCode(e.target.value)} />
          <button disabled={!code}>Look up</button>
        </form>
      )}

      {busy && <div className="card muted">Looking up {code}…</div>}
      {err && <div className="notice">{err} <button className="btn-ghost" onClick={again}>Try again</button></div>}

      {result && result.status !== "missing" && (
        <div className="card stack">
          <div className="row between">
            <span className={`pill`}>{result.status === "library" ? "In your library" : "Found in USDA"}</span>
            <span className="muted small">{result.food.barcode}</span>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>{result.food.name}</div>
            <div className="muted small">{result.food.brand ? `${result.food.brand} · ` : ""}per {result.food.serving_desc}</div>
          </div>
          <NutriGrid m={result.food} />
          {result.status === "usda" && (
            <div className="muted small">Check it against the package. If it's wrong, send the label to Claude instead.</div>
          )}
          <button className="btn-block" onClick={() =>
            setPick(result.status === "library"
              ? { kind: "food", id: result.food.id, name: result.food.name, brand: result.food.brand, serving_desc: result.food.serving_desc, macros: result.food }
              : { kind: "new-food", food: result.food, name: result.food.name, brand: result.food.brand, serving_desc: result.food.serving_desc, macros: result.food })}>
            Log it
          </button>
          <div className="grid2">
            <button className="btn-ghost" onClick={again}>Scan another</button>
            {result.status === "usda" ? (
              <button className="btn-danger" onClick={() => wrongData(result.food.barcode!)}>Data looks wrong</button>
            ) : (
              <Link className="btn btn-ghost" href={`/foods/${result.food.id}`}>Edit</Link>
            )}
          </div>
        </div>
      )}

      {result?.status === "missing" && (
        <div className="stack">
          <div className="notice">
            <b>Not found. Saved to “Needs label”.</b>
            <div className="small" style={{ marginTop: 6 }}>
              Barcode {result.barcode}{result.error ? ` · ${result.error}` : ""}
            </div>
          </div>
          <div className="card stack">
            <div style={{ fontWeight: 700 }}>Let Claude read the label</div>
            <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>Open the Claude app (Hungry Kalorie connector turned on).</li>
              <li>Take a photo of the <b>Nutrition Facts</b> panel. Include the barcode if you can.</li>
              <li>Say: <i>“Save this to Hungry Kalorie.”</i></li>
            </ol>
            <div className="muted small">Next time you scan it, it will be in your library.</div>
          </div>
          <div className="grid2">
            <button className="btn-ghost" onClick={again}>Scan another</button>
            <Link className="btn btn-ghost" href={`/foods/new?barcode=${result.barcode}`}>Type it in</Link>
          </div>
        </div>
      )}

      {pick && <LogSheet item={pick} onClose={() => setPick(null)} />}
    </>
  );
}
