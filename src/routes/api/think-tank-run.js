import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { runThinkTank } from "@/lib/think-tank.server";

// Called by the daily Think Tank workflow, which acts as an app admin.
export const Route = createFileRoute("/api/think-tank-run")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });
        try {
          return Response.json(await runThinkTank(context.getBase44(), "scheduled"));
        } catch (error) {
          return Response.json({ error: String(error?.message ?? "Run failed") }, { status: 502 });
        }
      },
    },
  },
});