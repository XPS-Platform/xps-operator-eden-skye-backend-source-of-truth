import { createFileRoute } from "@tanstack/react-router";
import { assertHostToken, claimGrantRecord } from "@/lib/eden-host.server";

// Called by the Eden LiveKit worker's admission adapter. Shared secret only.
export const Route = createFileRoute("/api/public-routes/eden-claim")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!assertHostToken(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
        const body = await request.json().catch(() => ({}));
        const claimed = await claimGrantRecord(context.getBase44(), {
          jti: String(body.jti ?? "").slice(0, 60),
          jobId: String(body.jobId ?? "").slice(0, 120),
        });
        return Response.json({ claimed });
      },
    },
  },
});