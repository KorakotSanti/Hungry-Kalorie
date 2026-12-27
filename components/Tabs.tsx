"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const I = {
  today: <path d="M4 5h16v15H4zM4 9h16M8 3v4M16 3v4" />,
  add: <path d="M12 5v14M5 12h14" />,
  foods: <path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h3" />,
  recipes: <path d="M5 11h14a7 7 0 0 1-14 0zM9 7c0-1 1-1.5 1-3M14 7c0-1 1-1.5 1-3" />,
  settings: <path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />,
};

const tabs = [
  { href: "/", label: "Today", icon: I.today },
  { href: "/foods", label: "Foods", icon: I.foods },
  { href: "/add", label: "Add food", icon: I.add, cls: "add" },
  { href: "/recipes", label: "Recipes", icon: I.recipes },
  { href: "/settings", label: "Settings", icon: I.settings },
];

export default function Tabs() {
  const path = usePathname();
  const date = useSearchParams().get("date");
  if (path === "/login") return null;
  return (
    <nav className="tabs">
      {tabs.map((t) => {
        const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
        // Adding from another day's diary logs to that day, not today
        const href = t.href === "/add" && path === "/" && date ? `/add?date=${date}` : t.href;
        return (
          <Link key={t.href} href={href} aria-label={t.label} className={`${on ? "on" : ""} ${t.cls ?? ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              {t.icon}
            </svg>
            {t.cls ? null : t.label}
          </Link>
        );
      })}
    </nav>
  );
}
