import { createFileRoute } from "@tanstack/react-router";
import { grantForToken } from "@/lib/eden-host.server";
import { searchSavedKnowledge } from "@/lib/xps-knowledge.server";

export const Route = createFileRoute("/api/public-routes/eden-read/knowledge")({
  server: { handlers: { GET: async ({ request, context }) => {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const base44 = context.getBase44();
    if (!(await grantForToken(base44, token, "search_knowledge"))) return Response.json({ error: "unauthorized" }, { status: 401 });
    const url = new URL(request.url);
    const query = url.searchParams.get("query") || "";
    const limit = Number(url.searchParams.get("limit") || 4);
    if (url.searchParams.getAll("query").length !== 1 || url.searchParams.getAll("limit").length > 1 ||
        [...url.searchParams.keys()].some((key) => !["query", "limit"].includes(key)) ||
        query.trim().length < 2 || query.length > 240 || !Number.isInteger(limit) || limit < 1 || limit > 4) {
      return Response.json({ error: "invalid_query" }, { status: 400 });
    }
    try {
      const result = await searchSavedKnowledge(base44.asServiceRole, { query, limit });
      if (!(await grantForToken(base44, token, "search_knowledge"))) return Response.json({ error: "unauthorized" }, { status: 401 });
      return Response.json(result, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      const code = error.knowledgeCode || (error instanceof TypeError || error instanceof RangeError ? "KNOWLEDGE_INPUT_OR_INDEX_INVALID" : "KNOWLEDGE_TEMPORARILY_UNAVAILABLE");
      return Response.json({ error: code }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  } } },
});
