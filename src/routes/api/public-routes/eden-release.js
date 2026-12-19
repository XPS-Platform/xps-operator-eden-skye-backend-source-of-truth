import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { assertHostToken, releaseGrantRecord } from "@/lib/eden-host.server";

const input = z.object({ jti: z.string().uuid(), jobId: z.string().min(1).max(120) }).strict();
export const Route = createFileRoute("/api/public-routes/eden-release")({
  server: { handlers: { POST: async ({ request, context }) => {
    const headers = { "Cache-Control": "no-store" };
    if (!assertHostToken(request)) return Response.json({ error: "unauthorized" }, { status: 401, headers });
    if (Number(request.headers.get("content-length")) > 2048) return Response.json({ error: "invalid_request" }, { status: 400, headers });
    const body = input.safeParse(await request.json().catch(() => null));
    if (!body.success) return Response.json({ error: "invalid_request" }, { status: 400, headers });
    try {
      const released = await releaseGrantRecord(context.getBase44(), body.data);
      return Response.json({ released }, { status: released ? 200 : 404, headers });
    } catch {
      return Response.json({ error: "release_incomplete" }, { status: 503, headers });
    }
  } } },
});
