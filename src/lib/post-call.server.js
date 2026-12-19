// One follow-up routine for every call that ends, whichever system took it.
// Tavus, Twilio and the LiveKit room all post the same shape here, so the
// follow-up is written once instead of configured persona by persona.
const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string", description: "Two sentences, plain English, what the call was about and where it landed" },
    next_steps: { type: "array", items: { type: "string" }, description: "Each starts with a verb and names who does it" },
    their_asks: { type: "array", items: { type: "string" }, description: "What the other person asked for, in their words" },
    needs_human: { type: "boolean", description: "True when a person must pick this up, not the assistant" },
    follow_up_needed: { type: "boolean" },
    sentiment: { type: "string", enum: ["happy", "neutral", "unhappy"] },
    email_subject: { type: "string" },
    email_body: { type: "string" },
  },
  required: ["summary", "next_steps", "their_asks", "needs_human", "follow_up_needed", "sentiment", "email_subject", "email_body"],
};

const asText = (value) => (typeof value === "string" ? value : "");

// Every caller sends a slightly different body. This reads all of them into one
// shape so the follow-up below never has to know who posted it.
export function readCall(body) {
  const inner = body?.properties ?? body?.data ?? body ?? {};
  const raw = inner.transcript ?? body?.transcript ?? inner.messages ?? body?.messages ?? [];
  const transcript = Array.isArray(raw)
    ? raw
        .map((line) => {
          const who = line?.role ?? line?.speaker ?? line?.speaker_name ?? "speaker";
          return `${who}: ${asText(line?.content ?? line?.text ?? line?.message)}`;
        })
        .join("\n")
    : asText(raw);

  const people = Array.isArray(inner.participants) ? inner.participants : [];
  const fromList = people.map((person) => (typeof person === "string" ? person : person?.email)).find((value) => typeof value === "string" && value.includes("@"));

  return {
    source: asText(body?.source ?? inner.source) || "tavus",
    call_id: asText(inner.conversation_id ?? body?.conversation_id ?? inner.call_id ?? body?.call_id),
    persona: asText(inner.persona_name ?? body?.persona_name ?? inner.persona_id ?? body?.persona_id),
    participant_name: asText(inner.participant_name ?? body?.participant_name),
    participant_email: (asText(inner.participant_email ?? body?.participant_email) || asText(fromList)).trim(),
    transcript: transcript.slice(0, 12000),
  };
}

const toBase64 = (value) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const toBase64Url = (value) => toBase64(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// A correct RFC 2822 message: the subject is RFC 2047 encoded when it is not
// plain ASCII, and the body goes out as base64 UTF-8.
function buildMime({ to, subject, body }) {
  const header = /^[\x20-\x7E]*$/.test(subject) ? subject : `=?UTF-8?B?${toBase64(subject)}?=`;
  return [
    `To: ${to}`,
    `Subject: ${header}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    toBase64(body).replace(/(.{76})/g, "$1\r\n"),
  ].join("\r\n");
}

async function createGmailDraft(accessToken, { to, subject, body }) {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw: toBase64Url(buildMime({ to, subject, body })) } }),
  });
  if (!response.ok) throw new Error(`Gmail answered ${response.status}`);
  const json = await response.json();
  return json.id ?? null;
}

const buildPrompt = (call) =>
  [
    "You write the follow-up to a phone call that just ended for Xtreme Polishing Systems, a flooring and surface-prep company with a warehouse, stores and installation crews.",
    "Read the transcript and return:",
    "- summary: two sentences, plain English, what the call was about and where it landed.",
    "- next_steps: every next step agreed on the call. Each one starts with a verb and names who does it, e.g. 'Send the revised quote to Dana by Friday'.",
    "- their_asks: what the other person asked for, in their words. Empty when they asked for nothing.",
    "- needs_human: true when a person has to pick this up — money, a complaint, a promise, a decision.",
    "- follow_up_needed: true when anything is still owed.",
    "- sentiment: happy, neutral or unhappy, judged from how they spoke, not from what was agreed.",
    "- email_subject: under 70 characters, specific to this call.",
    "- email_body: the email itself, under 150 words, in the voice of whoever took the call. Warm and direct. Open with their name, say what was agreed in one short paragraph, list the next steps, close with who does what and by when. No filler, no corporate jargon, no 'I hope this email finds you well', no em-dashes.",
    "If the transcript is thin, say less rather than inventing detail. Never invent a date, a price or a name that is not in the transcript.",
    `Call source: ${call.source}. Persona: ${call.persona || "not stated"}. Participant: ${call.participant_name || call.participant_email || "not named"}.`,
    "--- TRANSCRIPT ---",
    call.transcript,
  ].join("\n");

export async function runFollowUp(db, call) {
  if (!call.transcript.trim()) return { ok: false, error: "The call arrived with no transcript." };

  // Tavus may deliver the same call twice; one follow-up per call, never two drafts.
  if (call.call_id) {
    const recent = await db.entities.AgentAction.filter({ tool: "post_call_follow_up" }, { sort: "-created_date", limit: 25 });
    if ((recent.items ?? []).some((row) => String(row.detail ?? "").includes(call.call_id))) {
      return { ok: true, call_id: call.call_id, duplicate: true };
    }
  }

  const analysis = await db.integrations.Core.InvokeLLM({
    prompt: buildPrompt(call),
    response_json_schema: ANALYSIS_SCHEMA,
  });

  const nextSteps = Array.isArray(analysis?.next_steps) ? analysis.next_steps.map((step) => String(step).slice(0, 300)) : [];
  const subject = String(analysis?.email_subject ?? "").slice(0, 160);
  const body = String(analysis?.email_body ?? "").slice(0, 4000);

  // A draft is worth having even when Gmail is not reachable; the summary and the
  // next steps are the part that must not be lost.
  let draft = { created: false, id: null, error: null };
  if (call.participant_email && subject && body) {
    try {
      const { accessToken } = await db.connectors.getConnection("gmail");
      draft = { created: true, id: await createGmailDraft(accessToken, { to: call.participant_email, subject, body }), error: null };
    } catch (error) {
      draft = { created: false, id: null, error: String(error?.message ?? error) };
    }
  }

  const who = call.participant_name || call.participant_email || "the caller";
  await db.entities.Briefing.create({
    title: `Call with ${who}${call.persona ? ` · ${call.persona}` : ""}`,
    briefing_date: new Date().toISOString(),
    kind: "session",
    owner_key: "",
    tenant_name: "",
    summary: String(analysis?.summary ?? "").slice(0, 2000),
    body: [call.transcript, "", "--- DRAFT ---", subject, body].join("\n").slice(0, 20000),
    highlights: Array.isArray(analysis?.their_asks) ? analysis.their_asks.map((ask) => String(ask).slice(0, 300)) : [],
    open_items: nextSteps,
    source: call.source === "tavus" ? "tavus" : "console",
  });

  await db.entities.AgentAction.create({
    tool: "post_call_follow_up",
    summary: `Follow-up written for the call with ${who}${nextSteps.length ? ` · ${nextSteps.length} next step${nextSteps.length === 1 ? "" : "s"}` : ""}`,
    status: "success",
    source: call.source === "tavus" ? "tavus" : "console",
    detail: [
      `call: ${call.call_id || "unidentified"}`,
      `sentiment: ${analysis?.sentiment ?? "unknown"}`,
      `needs human: ${analysis?.needs_human ? "yes" : "no"}`,
      `draft: ${draft.created ? `created ${draft.id}` : draft.error || "not attempted"}`,
    ].join("\n"),
  });

  return {
    ok: true,
    call_id: call.call_id,
    summary: analysis?.summary ?? "",
    next_steps: nextSteps,
    needs_human: Boolean(analysis?.needs_human),
    sentiment: analysis?.sentiment ?? "neutral",
    draft,
  };
}