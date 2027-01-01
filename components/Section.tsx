"use client";
// A card that opens and closes. Your phone remembers how you left each one.
import { useEffect, useState, type ReactNode } from "react";

export default function Section({ id, title, defaultOpen = true, children }: {
  id: string; title: string; defaultOpen?: boolean; children: ReactNode;
}) {
  const key = `section-${id}`;
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setOpen(saved === "open");
    } catch { /* storage unavailable: use the default */ }
  }, [key]);

  function toggle() {
    setOpen(!open);
    try { localStorage.setItem(key, open ? "closed" : "open"); } catch { /* storage unavailable */ }
  }

  return (
    <section className="card fold">
      <h2><button type="button" aria-expanded={open} aria-controls={`${key}-body`} onClick={toggle}>
        <span>{title}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button></h2>
      {open ? <div id={`${key}-body`} className="fold-body">{children}</div> : null}
    </section>
  );
}
