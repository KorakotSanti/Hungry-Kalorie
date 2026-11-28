// Helper so every API route returns JSON and turns errors into a readable message.
export function route<C = unknown>(fn: (req: Request, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    try {
      const data = await fn(req, ctx);
      return Response.json(data ?? { ok: true });
    } catch (e: any) {
      console.error(e);
      return Response.json({ error: e?.message ?? "Something went wrong" }, { status: 400 });
    }
  };
}

export type IdCtx = { params: Promise<{ id: string }> };
export const idOf = async (ctx: IdCtx) => Number((await ctx.params).id);
