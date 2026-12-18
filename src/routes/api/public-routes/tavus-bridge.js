import { createFileRoute } from "@tanstack/react-router";
import { BRIDGE_TOOLS } from "@/lib/bridge-tools";

const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });

// Tavus calls this endpoint as a tool. It answers anyone holding the shared
// passphrase, so it lives under the public-routes prefix and checks the
// passphrase before doing anything. Server-only modules are imported inside
// the handlers so they never reach a client bundle.
export const Route = createFileRoute("/api/public-routes/tavus-bridge")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const { verifyBridgeRequest } = await import("@/lib/tavus.server");
        if (!(await verifyBridgeRequest({ request: request.clone(), context }))) return unauthorized();
        return Response.json({
          ok: true,
          tools: BRIDGE_TOOLS.map(({ name, description, parameters }) => ({ name, description, parameters })),
        });
      },
      POST: async ({ request, context }) => {
        const { verifyBridgeRequest } = await import("@/lib/tavus.server");
        if (!(await verifyBridgeRequest({ request: request.clone(), context }))) return unauthorized();

        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") {
          return Response.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
        }

        const tool = body.tool ?? body.name ?? body.tool_name ?? body.function ?? "";
        if (!tool) return Response.json({ ok: false, error: "No tool named in the request" }, { status: 400 });

        const rawArgs = body.arguments ?? body.args ?? body.parameters ?? body.input ?? body.params ?? null;
        // Tavus api-delivery sends the tool's parameters flat in the body, so when no
        // arguments object is present the remaining keys are the arguments.
        const args = rawArgs && typeof rawArgs === "object"
          ? rawArgs
          : Object.fromEntries(
              Object.entries(body).filter(([key]) => !["tool", "name", "tool_name", "function"].includes(key)),
            );

        const { runBridgeTool } = await import("@/lib/bridge.server");
        const result = await runBridgeTool({
          db: context.getBase44().asServiceRole,
          tool: String(tool).slice(0, 60),
          args,
        });
        return Response.json(result);
      },
    },
  },
});