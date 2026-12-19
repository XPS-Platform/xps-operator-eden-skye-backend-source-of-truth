// What Twilio calls when someone texts or rings a business number.
// Public by nature, so the request has to prove itself with Twilio's signature.
//
// On a call this is a loop, not a greeting: Twilio listens, posts what it heard
// back to this same route, she answers out loud, and it listens again.
import { createFileRoute } from "@tanstack/react-router";
import { verifyTwilioSignature } from "@/lib/twilio.server";
import { answerCaller, callHistory, identifyCaller, logTurn } from "@/lib/eden-voice-brain.server";
import { phoneVoice } from "@/lib/phone-voice.server";

// Only the fallback. Joanna Neural is on every Twilio account, so a failed
// OpenAI render still comes out as a woman rather than the default male voice.
const VOICE = "Polly.Joanna-Neural";

const escapeXml = (value) =>
  String(value ?? "").replace(/[<>&'"]/g, (character) => {
    const map = { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" };
    return map[character];
  });

const xml = (inner) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`, {
    headers: { "Content-Type": "text/xml" },
  });

const twiml = (inner) => xml(inner);

// Her own voice, spoken by OpenAI and played as audio. The Polly voice is only
// the fallback for when that audio cannot be made.
const audioMarkup = async (service, text) => {
  const url = await phoneVoice(service, text);
  return url ? `<Play>${escapeXml(url)}</Play>` : `<Say voice="${VOICE}">${escapeXml(text)}</Say>`;
};

// Say it, then listen. If they say nothing, the Redirect lands back here as a
// silent turn instead of dead air.
const listen = (markup, action) =>
  xml(
    `<Gather input="speech" speechTimeout="auto" speechModel="phone_call" enhanced="true" language="en-US" action="${escapeXml(action)}" method="POST">` +
      markup +
      `</Gather>` +
      `<Redirect method="POST">${escapeXml(action)}</Redirect>`,
  );

const speak = (markup) => xml(markup);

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

        if (!isVoice) {
          await db.entities.Message.create({
            channel: media.length ? "mms" : "sms",
            direction: "inbound",
            from_number: params.From ?? "",
            to_number: params.To ?? "",
            body: String(params.Body ?? "").slice(0, 4000),
            media,
            provider_sid: params.MessageSid ?? "",
            status: "received",
            handled: false,
          }).catch(() => null);
          return twiml("");
        }

        const callSid = params.CallSid ?? "";
        const from = params.From ?? "";
        const to = params.To ?? "";
        const speech = String(params.SpeechResult ?? "").trim();
        // Absent on the first request of a call; present on every turn after it.
        const silent = params.s === undefined ? null : Number(params.s || 0);
        const origin = new URL(request.url).origin;
        const next = (value) => `${origin}/api/public-routes/twilio-inbound?s=${value}`;

        // A new call: she answers it herself, and knows who is ringing when she can.
        if (silent === null) {
          const caller = await identifyCaller(db, from);
          await logTurn(db, { callSid, from, to, body: "Incoming call", direction: "inbound" });

          const greeting = caller?.first_name
            ? `Hey ${caller.first_name}. It's Eden. What's going on?`
            : "Xtreme Polishing Systems. This is Eden. What can I do for you?";

          await logTurn(db, { callSid, from, to, body: greeting, direction: "outbound" });
          return listen(await audioMarkup(db, greeting), next(0));
        }

        // They went quiet. Two nudges, then she lets them go politely.
        if (!speech) {
          if (silent >= 2) {
            return speak(await audioMarkup(db, "No worries. Call me back when you've got a minute."));
          }
          const nudge = silent === 0 ? "Sorry, I didn't catch that." : "Still here when you're ready.";
          return listen(await audioMarkup(db, nudge), next(silent + 1));
        }

        const [history, profilePage, caller] = await Promise.all([
          callHistory(db, callSid),
          db.entities.AgentProfile.filter({}, { sort: "created_date", limit: 1 }).catch(() => ({ items: [] })),
          identifyCaller(db, from),
        ]);

        await logTurn(db, { callSid, from, to, body: speech, direction: "inbound" });

        let reply = "";
        try {
          reply = await answerCaller({
            service: db,
            speech,
            name: caller?.first_name,
            history,
            profile: profilePage?.items?.[0] ?? null,
          });
        } catch {
          reply = "";
        }

        const spoken = reply || "Sorry — say that once more?";
        await logTurn(db, { callSid, from, to, body: spoken, direction: "outbound" });
        return listen(await audioMarkup(db, spoken), next(0));
      },
    },
  },
});