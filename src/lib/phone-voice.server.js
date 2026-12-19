// Her voice on the phone line. The reply text is spoken by OpenAI, so the call
// sounds like the same person as the app instead of a phone-system robot.
import { secrets } from "base44:runtime";

const VOICE = "coral";
const MODEL = "gpt-4o-mini-tts";
const INSTRUCTIONS =
  "Warm, natural, conversational American English. Unhurried, like a real person on the phone. Never a narrator, never an announcement.";

// Returns a URL Twilio can play. Empty string means fall back to the phone voice.
export async function phoneVoice(service, text) {
  const key = secrets.get("OPENAI_API_KEY");
  const said = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 900);
  if (!key || !said) return "";

  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      voice: VOICE,
      input: said,
      instructions: INSTRUCTIONS,
      response_format: "mp3",
    }),
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
  if (!response?.ok) return "";

  const bytes = new Uint8Array(await response.arrayBuffer());
  const { file_uri } = await service.integrations.Core.UploadPrivateFile({
    file: new File([bytes], "eden-reply.mp3", { type: "audio/mpeg" }),
  }).catch(() => ({}));
  if (!file_uri) return "";

  const { signed_url } = await service.integrations.Core.CreateFileSignedUrl({
    file_uri,
    expires_in: 900,
  }).catch(() => ({}));
  return signed_url || "";
}