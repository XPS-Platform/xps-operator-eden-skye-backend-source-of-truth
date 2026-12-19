import { createFileRoute } from "@tanstack/react-router";
import { grantForToken } from "@/lib/eden-host.server";
import { loadMemoryPack } from "@/lib/memory.server";

// Token-gated read for the Eden worker: the memory pack it loads before the first turn.
// Owner contact details stay out of this payload — matching happens on the bridge.
export const Route = createFileRoute("/api/public-routes/eden-read/agent-brief")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        const base44 = context.getBase44();
        const grant = await grantForToken(base44, token, "agent_brief");
        if (!grant) return Response.json({ error: "unauthorized" }, { status: 401 });

        const [profilePage, pack, templateCount, appCount] = await Promise.all([
          base44.asServiceRole.entities.AgentProfile.filter({}, { sort: "-created_date", limit: 1 }),
          loadMemoryPack(base44.asServiceRole),
          base44.asServiceRole.entities.Template.count({}),
          base44.asServiceRole.entities.AppCatalog.count({}),
        ]);
        const profile = profilePage.items?.[0] ?? null;

        return Response.json({
          name: profile?.name ?? "Operator",
          role: profile?.role ?? "",
          greeting: profile?.greeting ?? "",
          instructions: profile?.system_instructions ?? "",
          owners: pack.owners,
          companies: pack.companies,
          company_knowledge: pack.company_knowledge,
          industry: pack.industry,
          benchmark: pack.benchmark,
          memory_rules: pack.memory_rules,
          memory: pack.rendered,
          workspace: { templates: templateCount, apps: appCount },
        });
      },
    },
  },
});