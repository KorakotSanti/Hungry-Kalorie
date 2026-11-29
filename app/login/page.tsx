"use client";
import { useState } from "react";
import { api } from "@/lib/api";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try { await api("/api/login", { body: { password: pw } }); location.href = "/"; }
    catch (e: any) { setErr(e.message); }
  }
  return (
    <form className="stack" onSubmit={submit} style={{ marginTop: "20vh" }}>
      <h1>Hungry Kalorie</h1>
      <input type="password" autoFocus placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <div className="error">{err}</div>}
      <button className="btn-block">Open</button>
    </form>
  );
}
