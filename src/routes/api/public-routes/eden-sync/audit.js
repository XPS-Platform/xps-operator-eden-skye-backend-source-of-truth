import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { runDailyAudit } from "@/lib/audit.server";

export const Route = createFileRoute("/api/public-routes/eden-sync/audit")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });
        const result = await runDailyAudit(context.getBase44().asServiceRole);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});