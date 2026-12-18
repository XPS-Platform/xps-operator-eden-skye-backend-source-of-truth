// What Twilio calls when someone texts or rings a business number.
// Public by nature, so the request has to prove itself with Twilio's signature.
import { createFileRoute } from "@tanstack/react-router";
import { verifyTwilioSignature } from "@/lib/twilio.server";

const twiml = (inner) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`, {
    headers: { "Content-Type": "text/xml" },
  });

export const Route = createFileRoute("/api/public-routes/twilio-inbound")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        const params = Object.fromEntries(new URLSearchParams(await request.text()));
        const signature = request.headers.get("x-twilio-signature") ?? "";
        if (!verifyTwilioSignature({ signature, url: request.url, params })) {
          return Response.json({ error: "Invalid signature" }, { status: 401 });
        }

        const db = context.getBase44().asServiceRole;
        const isVoice = Boolean(params.CallSid) && !params.MessageSid;

        const media = [];
        const pictureCount = Number(params.NumMedia ?? 0);
        for (let index = 0; index < pictureCount; index += 1) {
          const url = params[`MediaUrl${index}`];
          if (url) media.push(url);
        }

        await db.entities.Message.create({
          channel: isVoice ? "voice" : media.length ? "mms" : "sms",
          direction: "inbound",
          from_number: params.From ?? "",
          to_number: params.To ?? "",
          body: isVoice ? "Incoming call" : String(params.Body ?? "").slice(0, 4000),
          media,
          provider_sid: params.MessageSid ?? params.CallSid ?? "",
          status: "received",
          handled: false,
        }).catch(() => null);

        if (isVoice) {
          return twiml('<Say voice="Polly.Joanna">You have reached the office. A message will follow shortly. Goodbye.</Say>');
        }
        return twiml("");
      },
    },
  },
});