import { secrets } from "base44:runtime";

// Secrets are read only inside server-only modules (this file, server functions and
// server routes), never in a component or anything the browser bundles.
export const bridgeSecret = () => secrets.get("TAVUS_BRIDGE_SECRET") || null;
export const tavusApiKey = () => secrets.get("TAVUS_API_KEY") || null;

const safeEqual = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

// For senders that cannot set headers, the passphrase can arrive as ?key=.
export const matchesBridgeSecret = (value) => {
  const expected = bridgeSecret();
  return Boolean(expected && value && safeEqual(value, expected));
};

// Tavus sends the shared passphrase either as x-bridge-secret or as a bearer token.
// Returning null makes verifyCaller answer 401.
export async function verifyBridgeRequest({ request }) {
  const expected = bridgeSecret();
  if (!expected) return null;
  const direct = request.headers.get("x-bridge-secret") || request.headers.get("x-tavus-secret") || "";
  const bearer = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (safeEqual(direct, expected) || safeEqual(bearer, expected)) return { source: "tavus" };
  return null;
}

export async function createTavusConversation({ personaId, replicaId, name }) {
  const key = tavusApiKey();
  if (!key) return { ok: false, error: "No Tavus API key is set yet." };
  if (!personaId) return { ok: false, error: "Add your Tavus persona id on her profile first." };

  const body = { persona_id: personaId };
  if (replicaId) body.replica_id = replicaId;
  if (name) body.conversation_name = name;

  const response = await fetch("https://tavusapi.com/v2/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { ok: false, error: json?.message || json?.error || `Tavus answered ${response.status}` };
  }
  return { ok: true, conversationUrl: json.conversation_url ?? null, conversationId: json.conversation_id ?? null };
}