// Tiny single-user login: one password, stored as a hashed cookie.
export const COOKIE = "hk_session";

export async function sessionToken(): Promise<string | null> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return null; // no password set → app is open (fine on your own computer, not online)
  const data = new TextEncoder().encode(`${pw}:hungry-kalorie-session`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
