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

// Tavus signs a callback with an HMAC-SHA256 of the exact body bytes, in the
// X-Tavus-Signature header, using the callback_secret saved on the persona.
export async function verifyTavusSignature(rawBody, signature) {
  const secret = bridgeSecret();
  if (!secret || !signature) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return safeEqual(hex, signature.toLowerCase());
}

// Tavus conversation ids are unguessable, so a callback naming a real conversation
// is the caller proving itself even when no signing secret has been set yet.
export async function conversationIsReal(conversationId) {
  const key = tavusApiKey();
  if (!key || !conversationId) return false;
  const response = await fetch(`https://tavusapi.com/v2/conversations/${encodeURIComponent(conversationId)}`, {
    headers: { "x-api-key": key },
  });
  if (!response.ok) return false;
  const json = await response.json().catch(() => ({}));
  return Boolean(json?.conversation_id);
}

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