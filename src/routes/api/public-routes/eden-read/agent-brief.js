import { createFileRoute } from "@tanstack/react-router";
import { grantForToken } from "@/lib/eden-host.server";
import { approvedProfile } from "@/lib/approved-profile";

// Deliberately bounded. Saved knowledge has its own scoped search endpoint.
export const Route = createFileRoute("/api/public-routes/eden-read/agent-brief")({
  server: { handlers: { GET: async ({ request, context }) => {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const base44 = context.getBase44();
    if (!(await grantForToken(base44, token, "agent_brief"))) return Response.json({error:"unauthorized"},{status:401});
    const [profile, templates, apps] = await Promise.all([
      approvedProfile(base44.asServiceRole),
      base44.asServiceRole.entities.Template.count({}),
      base44.asServiceRole.entities.AppCatalog.count({}),
    ]);
    if (!(await grantForToken(base44, token, "agent_brief"))) return Response.json({error:"unauthorized"},{status:401});
    return Response.json({name:String(profile.name||"Eden").slice(0,100),role:String(profile.role||"").slice(0,300),
      greeting:String(profile.greeting||"").slice(0,500),workspace:{templates,apps}}, {headers:{"Cache-Control":"no-store"}});
  } } },
});
