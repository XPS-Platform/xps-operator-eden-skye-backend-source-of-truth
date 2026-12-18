import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";

const matches = (template, needle) =>
  `${template.name ?? ""} ${template.description ?? ""} ${template.category ?? ""} ${(template.tags ?? []).join(" ")}`
    .toLowerCase()
    .includes(needle);

export const Route = createFileRoute("/api/mcp/list-templates")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ request, context }) => {
        const url = new URL(request.url);
        const query = (url.searchParams.get("q") || "").trim().toLowerCase();
        const category = (url.searchParams.get("category") || "").trim().toLowerCase();
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 20, 1), 100);

        const page = await context
          .getBase44()
          .entities.Template.filter({}, { sort: "-updated_date", limit: 200 });

        let items = page.items ?? [];
        if (category) items = items.filter((entry) => (entry.category || "").toLowerCase() === category);
        if (query) items = items.filter((entry) => matches(entry, query));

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
        });
      },
    },
  },
});