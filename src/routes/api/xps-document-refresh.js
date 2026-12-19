import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { runDocumentRefresh, SYNC_SCOPE } from "@/lib/xps-document-sync.server";

const headers = { "Cache-Control": "no-store" };

export const Route = createFileRoute("/api/xps-document-refresh")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403, headers });
        const entities = context.getBase44().entities;
        const [control, recent, documents] = await Promise.all([
          entities.XpsDocumentSyncControl.filter({ scope: SYNC_SCOPE }, { limit: 2 }),
          entities.XpsDocumentSyncRun.filter({}, { sort: "-created_date", limit: 5 }),
          entities.XpsDocument.count({ source_status: "active" }),
        ]);
        return Response.json({
          enabled: control.items.length === 1 && control.items[0].enabled === true,
          documents, runs: recent.items, scope: SYNC_SCOPE,
        }, { headers });
      },
      POST: async ({ request, context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403, headers });
        const raw = await request.text();
        if (raw.length > 256) return Response.json({ error: "Request too large" }, { status: 413, headers });
        let input;
        try { input = raw ? JSON.parse(raw) : {}; } catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers }); }
        if (!input || Array.isArray(input) || typeof input !== "object") return Response.json({ error: "Invalid refresh options" }, { status: 400, headers });
        const mode = input.mode ?? "auto";
        if (!["auto", "reconcile", "verify"].includes(mode) || Object.keys(input).some((key) => key !== "mode")) {
          return Response.json({ error: "Invalid refresh options" }, { status: 400, headers });
        }
        try {
          const result = await runDocumentRefresh(context.getBase44(), mode);
          return Response.json(result, { status: result.status === "failed" ? 502 : result.status === "partial" ? 409 : 200, headers });
        } catch {
          return Response.json({ error: "Document refresh could not be completed" }, { status: 502, headers });
        }
      },
    },
  },
});
