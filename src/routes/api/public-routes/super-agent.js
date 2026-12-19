// The other agent's way in. It presents the shared bearer token, sends what
// someone asked, and gets her answer back. Nothing here can change her records.
import { createFileRoute } from "@tanstack/react-router";
import { assertHostToken } from "@/lib/eden-host.server";
import { answerAsEden } from "@/lib/super-agent.server";

export const Route = createFileRoute("/api/public-routes/super-agent")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!assertHostToken(request)) return Response.json({ error: "unauthorized" }, { status: 401 });

        const body = await request.json().catch(() => ({}));
        const message = String(body.message ?? "").trim().slice(0, 2000);
        const from = String(body.from ?? "").trim().slice(0, 80);
        if (message.length < 2) return Response.json({ error: "invalid_message" }, { status: 400 });

        const service = context.getBase44().asServiceRole;

        let reply = "";
        try {
          reply = await answerAsEden(service, { message, from });
        } catch {
          return Response.json({ error: "unavailable" }, { status: 503 });
        }

        await service.entities.AgentAction.create({
          tool: "super_agent_message",
          summary: `Answered the other agent: ${message.slice(0, 140)}`,
          status: "success",
          source: "mcp",
          detail: `from: ${from || "unknown"}`,
        }).catch(() => null);

        return Response.json({ reply }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});