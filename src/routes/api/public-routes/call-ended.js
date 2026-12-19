import { createFileRoute } from "@tanstack/react-router";

const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });

// Every call that ends posts here, whichever system took it: a Tavus
// conversation, a Twilio call, or a LiveKit room. One routine, one place.
// The passphrase is accepted as a header or as ?key= because some webhook
// senders cannot set custom headers.
export const Route = createFileRoute("/api/public-routes/call-ended")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        const { verifyBridgeRequest, matchesBridgeSecret } = await import("@/lib/tavus.server");
        const fromQuery = new URL(request.url).searchParams.get("key") ?? "";
        const verified = (await verifyBridgeRequest({ request: request.clone() })) || matchesBridgeSecret(fromQuery);
        if (!verified) return unauthorized();

        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") {
          return Response.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
        }

        const { readCall, runFollowUp } = await import("@/lib/post-call.server");
        const call = readCall(body);
        const result = await runFollowUp(context.getBase44().asServiceRole, call);
        return Response.json(result, { status: result.ok ? 200 : 400 });
      },
    },
  },
});