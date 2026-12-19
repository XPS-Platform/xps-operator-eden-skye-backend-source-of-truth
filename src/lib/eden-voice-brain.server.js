// Her ears on the phone line. Twilio hears the caller and hands us the words;
// this turns those words into a short answer in her own voice, with the call so far.
import { PHONE_MODEL, SYSTEM_INSTRUCTIONS } from "@/lib/eden-persona";

const tail = (value) => String(value ?? "").replace(/\D/g, "").slice(-10);

// Whoever is ringing, she should know before she says hello.
export async function identifyCaller(service, from) {
  const number = tail(from);
  if (!number) return null;

  const [owners, directory] = await Promise.all([
    service.entities.Memory.filter({}, { limit: 50 }).catch(() => ({ items: [] })),
    service.entities.DirectoryEntry.filter({}, { limit: 500 }).catch(() => ({ items: [] })),
  ]);

  const owner = (owners.items ?? []).find((row) => (row.phones ?? []).some((phone) => tail(phone) === number));
  if (owner) {
    return { first_name: String(owner.display_name || "").split(" ")[0], role: owner.role || "", owner: true };
  }

  const person = (directory.items ?? []).find((row) => tail(row.phone) === number);
  if (person) return { first_name: String(person.name || "").split(" ")[0], role: person.role || "", owner: false };

  return null;
}

// The turns already spoken on this call, oldest first.
export async function callHistory(service, callSid) {
  if (!callSid) return [];
  const page = await service.entities.Message.filter(
    { provider_sid: callSid },
    { sort: "created_date", limit: 12 },
  ).catch(() => ({ items: [] }));

  // The last few turns only: a long transcript slows the reply past what a
  // caller will wait for.
  return (page.items ?? [])
    .filter((row) => String(row.body ?? "").trim() && row.body !== "Incoming call")
    .map((row) => `${row.direction === "inbound" ? "Caller" : "You"}: ${String(row.body).slice(0, 600)}`)
    .slice(-8);
}

export async function answerCaller({ service, speech, name, history, profile }) {
  const persona = [profile?.system_instructions, SYSTEM_INSTRUCTIONS].filter(Boolean).join("\n\n");

  const prompt = [
    persona,
    "You are on a live phone call, speaking out loud. Everything you write is read aloud, so write nothing a person would not say.",
    "Two sentences at most. No lists, no markdown, no stage directions, no emoji.",
    name ? `The person on the line is ${name}.` : "You do not recognise this number. Do not pretend you do.",
    history.length ? `What has already been said on this call:\n${history.join("\n")}` : "",
    `They just said: "${speech}"`,
    "Answer them out loud now. Nothing else.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const reply = await service.integrations.Core.InvokeLLM({ model: PHONE_MODEL, prompt });
  const text = typeof reply === "string" ? reply : String(reply?.text ?? "");
  return text.replace(/\s+/g, " ").trim().slice(0, 600);
}

export async function logTurn(service, { callSid, from, to, body, direction }) {
  await service.entities.Message.create({
    channel: "voice",
    direction,
    from_number: direction === "inbound" ? from : to,
    to_number: direction === "inbound" ? to : from,
    body: String(body ?? "").slice(0, 4000),
    provider_sid: callSid,
    status: direction === "inbound" ? "received" : "sent",
    handled: direction === "inbound",
  }).catch(() => null);
}