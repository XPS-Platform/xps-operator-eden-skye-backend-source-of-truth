import { createFileRoute } from "@tanstack/react-router";
import { assertHostToken, resolveGrantRecord } from "@/lib/eden-host.server";

// Called by the Eden LiveKit worker on every tool call, so a revoked grant takes effect mid-call.
export const Route = createFileRoute("/api/public-routes/eden-access")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!assertHostToken(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
        const body = await request.json().catch(() => ({}));
        const record = await resolveGrantRecord(context.getBase44(), {
          jti: String(body.jti ?? "").slice(0, 60),
          jobId: String(body.jobId ?? "").slice(0, 120),
        });
        if (!record) return Response.json({ error: "grant unavailable" }, { status: 404 });
        return Response.json(record);
      },
    },
  },
});