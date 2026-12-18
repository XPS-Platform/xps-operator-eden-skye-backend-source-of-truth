import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";

const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    category: { type: "string" },
    description: { type: "string" },
    body: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
  },
  required: ["name", "description", "body"],
};

export const Route = createFileRoute("/api/mcp/draft-template")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ request, context }) => {
        const body = await request.json().catch(() => ({}));
        const brief = typeof body?.brief === "string" ? body.brief.trim().slice(0, 2000) : "";
        const category = typeof body?.category === "string" ? body.category.trim().slice(0, 80) : "";
        if (brief.length < 3) {
          return Response.json({ error: "Describe what the template is for in `brief`." }, { status: 400 });
        }

        const prompt = [
          "You write reusable business templates for an independent operator's workspace.",
          "Return a single template the operator can reuse many times, in clear, plain professional English.",
          "The body must be the actual template text with [square bracket] placeholders where specifics get filled in.",
          category ? `Category: ${category}.` : "",
          "Voice: direct, warm, no filler. Keep the body under 320 words. Suggest 2-4 short lowercase tags.",
          `Brief: ${brief}`,
        ]
          .filter(Boolean)
          .join("\n");

        const draft = await context.getBase44().asServiceRole.integrations.Core.InvokeLLM({
          prompt,
          response_json_schema: DRAFT_SCHEMA,
        });

        return Response.json({
          name: String(draft?.name ?? "").slice(0, 200),
          category: String(draft?.category ?? category ?? "General").slice(0, 80),
          description: String(draft?.description ?? "").slice(0, 500),
          body: String(draft?.body ?? "").slice(0, 8000),
          tags: Array.isArray(draft?.tags) ? draft.tags.map((tag) => String(tag).slice(0, 40)).slice(0, 6) : [],
          note: "A draft only. Save it through the app, or call create_template with these fields.",
        });
      },
    },
  },
});