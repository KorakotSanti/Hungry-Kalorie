import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import Tabs from "@/components/Tabs";

export const metadata: Metadata = {
  title: "Hungry Kalorie",
  description: "My personal calorie and macro tracker",
  appleWebApp: { capable: true, title: "Hungry Kalorie", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#141412" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
        <Suspense><Tabs /></Suspense>
      </body>
    </html>
  );
}
