import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { syncCalendarMeetings } from "@/lib/meetings.server";

export const Route = createFileRoute("/api/public-routes/eden-sync/calendar")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });
        const result = await syncCalendarMeetings(context.getBase44().asServiceRole, 14);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});