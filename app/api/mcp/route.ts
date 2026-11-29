// The MCP endpoint Claude connects to: https://YOUR-APP.vercel.app/api/mcp
import { createMcpHandler } from "mcp-handler";
import { INSTRUCTIONS, registerTools } from "@/lib/mcp-tools";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const mcp = createMcpHandler((server) => registerTools(server), {
  serverInfo: { name: "hungry-kalorie", version: "1.0.0" },
  instructions: INSTRUCTIONS,
} as any);

// Only requests carrying your secret get through. In Claude's connector settings you add
// the header:  Authorization: Bearer <MCP_SECRET>
function authorized(req: Request): boolean {
  const secret = process.env.MCP_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  return bearer === secret || req.headers.get("x-api-key") === secret;
}

async function handler(req: Request) {
  if (!process.env.MCP_SECRET) {
    return Response.json({ error: "MCP_SECRET is not set on the server" }, { status: 503 });
  }
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  return mcp(req);
}

export { handler as GET, handler as POST, handler as DELETE };
