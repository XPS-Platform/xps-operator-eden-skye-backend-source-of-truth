import { createFileRoute } from "@tanstack/react-router";
import { grantForToken } from "@/lib/eden-host.server";

const matches = (template, needle) =>
  `${template.name ?? ""} ${template.description ?? ""} ${template.category ?? ""} ${(template.tags ?? []).join(" ")}`
    .toLowerCase()
    .includes(needle);

export const Route = createFileRoute("/api/public-routes/eden-read/templates")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        const base44 = context.getBase44();
        const grant = await grantForToken(base44, token, "list_templates");
        if (!grant) return Response.json({ error: "unauthorized" }, { status: 401 });

        const url = new URL(request.url);
        const query = (url.searchParams.get("q") || "").trim().toLowerCase();
        const category = (url.searchParams.get("category") || "").trim().toLowerCase();
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 10, 1), 20);

        const page = await base44.asServiceRole.entities.Template.filter({}, { sort: "-updated_date", limit: 200 });
        let items = page.items ?? [];
        if (category) items = items.filter((entry) => (entry.category || "").toLowerCase() === category);
        if (query) items = items.filter((entry) => matches(entry, query));

        if (!(await grantForToken(base44, token, "list_templates"))) return Response.json({error:"unauthorized"},{status:401});
        return Response.json({
          count: items.length,
          templates: items.slice(0, limit).map((entry) => ({
            id: entry.id,
            name: entry.name,
            category: entry.category,
            description: entry.description,
            tags: entry.tags ?? [],
            status: entry.status,
          })),
        }, {headers:{"Cache-Control":"no-store"}});
      },
    },
  },
});
