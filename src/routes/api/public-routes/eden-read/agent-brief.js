import { createFileRoute } from "@tanstack/react-router";
import { grantForToken } from "@/lib/eden-host.server";

// Token-gated read for the Eden worker. No browser session, no owner contact details.
export const Route = createFileRoute("/api/public-routes/eden-read/agent-brief")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        const base44 = context.getBase44();
        const grant = await grantForToken(base44, token, "agent_brief");
        if (!grant) return Response.json({ error: "unauthorized" }, { status: 401 });

        const [profilePage, templateCount, appCount] = await Promise.all([
          base44.asServiceRole.entities.AgentProfile.filter({}, { sort: "-created_date", limit: 1 }),
          base44.asServiceRole.entities.Template.count({}),
          base44.asServiceRole.entities.AppCatalog.count({}),
        ]);
        const profile = profilePage.items?.[0] ?? null;

        return Response.json({
          name: profile?.name ?? "Operator",
          role: profile?.role ?? "",
          greeting: profile?.greeting ?? "",
          workspace: { templates: templateCount, apps: appCount },
        });
      },
    },
  },
});