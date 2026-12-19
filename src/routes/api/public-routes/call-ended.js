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
        const { verifyBridgeRequest, matchesBridgeSecret, verifyTavusSignature, conversationIsReal } = await import("@/lib/tavus.server");

        // Tavus signs the exact body bytes, so the body is read before it is parsed.
        const raw = await request.text();
        const fromQuery = new URL(request.url).searchParams.get("key") ?? "";
        const signed = await verifyTavusSignature(raw, request.headers.get("x-tavus-signature") ?? "");
        const keyed = matchesBridgeSecret(fromQuery) || Boolean(await verifyBridgeRequest({ request }));

        let body;
        try {
          body = JSON.parse(raw || "{}");
        } catch {
          return Response.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
        }

        const { readCall, runFollowUp } = await import("@/lib/post-call.server");
        const call = readCall(body);

        const verified = signed || keyed || (call.call_id ? await conversationIsReal(call.call_id) : false);
        if (!verified) return unauthorized();
        // A callback with no transcript — the room opening, a shutdown notice — is
        // not a failure: answer 200 so the sender does not retry it.
        const result = await runFollowUp(context.getBase44().asServiceRole, call);
        return Response.json(result);
      },
    },
  },
});