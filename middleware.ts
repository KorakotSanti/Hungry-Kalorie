// Runs before every page/API request: sends you to /login unless you have the session cookie.
// (The MCP endpoint is excluded here because it checks its own secret.)
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, sessionToken } from "./lib/auth";

export async function middleware(req: NextRequest) {
  const token = await sessionToken();
  if (!token) return NextResponse.next();
  if (req.cookies.get(COOKIE)?.value === token) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/|api/mcp|api/login|login|manifest.webmanifest|icon|apple-icon|favicon).*)"],
};
