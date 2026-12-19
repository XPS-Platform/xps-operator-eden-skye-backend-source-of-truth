import { secrets } from "base44:runtime";
import { createPrivateKey, randomUUID, sign } from "node:crypto";

const ROOM_PREFIX = "xps-eden-";
const AGENT_NAME = "eden-livekit-readonly";
const MAX_TTL = 900;

const b64url = (input) => Buffer.from(input).toString("base64url");
const epoch = () => Math.floor(Date.now() / 1000);

export function edenConfig() {
  return {
    url: secrets.get("LIVEKIT_URL"),
    apiKey: secrets.get("LIVEKIT_API_KEY"),
    apiSecret: secrets.get("LIVEKIT_API_SECRET"),
    privateKey: secrets.get("EDEN_ADMISSION_PRIVATE_KEY"),
    hostToken: secrets.get("EDEN_HOST_TOKEN"),
  };
}

// LiveKit access JWT. HS256 over the API secret, video grant per the LiveKit spec.
async function livekitJwt({ apiKey, apiSecret, identity, name, ttl, video }) {
  const now = epoch();
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({ iss: apiKey, sub: identity, name, nbf: now - 10, exp: now + ttl, video }));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${Buffer.from(new Uint8Array(sig)).toString("base64url")}`;
}

// Must match integrations/eden-livekit/src/admission.js claimsSchema exactly.
export function issueTicket({ privateKey, subject, room, identity, tools, ttlSeconds = 600 }) {
  if (ttlSeconds < 1 || ttlSeconds > MAX_TTL) throw new Error("Admission lifetime must be between 1 and 900 seconds");
  const now = epoch();
  const claims = {
    iss: "xps-operator",
    aud: "eden-livekit",
    sub: subject,
    room,
    identity,
    jti: randomUUID(),
    iat: now,
    exp: now + ttlSeconds,
    tools,
  };
  const key = createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("An Ed25519 private key is required");
  const payload = `${b64url(JSON.stringify({ alg: "EdDSA", typ: "JWT" }))}.${b64url(JSON.stringify(claims))}`;
  return { ticket: `${payload}.${sign(null, Buffer.from(payload), key).toString("base64url")}`, claims };
}

async function twirp({ url, apiKey, apiSecret, method, body, room }) {
  const token = await livekitJwt({
    apiKey,
    apiSecret,
    identity: "xps-operator-host",
    name: "XPS Operator",
    ttl: 60,
    video: { roomCreate: true, roomAdmin: true, room },
  });
  const res = await fetch(`${url.replace(/^wss:/, "https:")}/twirp/livekit.${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`LiveKit ${method} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json().catch(() => ({}));
}

// One call: room, explicit dispatch with the signed ticket, caller join token, stored grant.
export async function admitEden({ base44, subject, displayName, tools }) {
  const cfg = edenConfig();
  const missing = ["url", "apiKey", "apiSecret", "privateKey"].filter((key) => !cfg[key]);
  if (missing.length) throw new Error(`Live session is not configured: ${missing.join(", ")}`);

  const room = `${ROOM_PREFIX}${randomUUID()}`;
  const identity = `caller-${randomUUID()}`;
  const ttl = 600;
  const { ticket, claims } = issueTicket({
    privateKey: cfg.privateKey,
    subject,
    room,
    identity,
    tools,
    ttlSeconds: ttl,
  });
  const accessToken = randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "");

  await base44.asServiceRole.entities.EdenGrant.create({
    jti: claims.jti,
    subject,
    room,
    identity,
    expires_at: claims.exp,
    access_token: accessToken,
    tools,
    revoked: false,
  });

  try {
    await twirp({
      url: cfg.url,
      apiKey: cfg.apiKey,
      apiSecret: cfg.apiSecret,
      method: "RoomService/CreateRoom",
      body: { name: room, empty_timeout: 60, max_participants: 3 },
      room,
    });
    await twirp({
      url: cfg.url,
      apiKey: cfg.apiKey,
      apiSecret: cfg.apiSecret,
      method: "AgentDispatchService/CreateDispatch",
      body: { room, agent_name: AGENT_NAME, metadata: JSON.stringify({ admissionTicket: ticket }) },
      room,
    });
  } catch (error) {
    await base44.asServiceRole.entities.EdenGrant.update(claims.jti, { revoked: true }).catch(() => null);
    throw error;
  }

  const participantToken = await livekitJwt({
    apiKey: cfg.apiKey,
    apiSecret: cfg.apiSecret,
    identity,
    name: displayName,
    ttl: 60,
    video: {
      roomJoin: true,
      room,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
      canUpdateOwnMetadata: false,
    },
  });

  return { serverUrl: cfg.url, participantToken, room, participantIdentity: identity, expiresAt: claims.exp };
}

// Shared-secret gate for the two worker-facing routes. Not a browser session.
export function assertHostToken(request) {
  const expected = secrets.get("EDEN_HOST_TOKEN");
  if (!expected) throw new Error("EDEN_HOST_TOKEN is not set");
  const given = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// Atomically allow the first job id only; a retry from the same job is idempotent.
export async function claimGrantRecord(base44, { jti, jobId }) {
  if (!jti || !jobId) throw new Error("jti and jobId are required");
  const record = await base44.asServiceRole.entities.EdenGrant.get(jti).catch(() => null);
  if (!record || record.revoked) return false;
  if (record.expires_at * 1000 <= Date.now()) return false;
  if (record.claimed_by && record.claimed_by !== jobId) return false;
  if (record.claimed_by === jobId) return true;
  await base44.asServiceRole.entities.EdenGrant.update(jti, { claimed_by: jobId });
  return true;
}

// The record the worker's adapter turns into caller access on every tool call.
export async function resolveGrantRecord(base44, { jti, jobId }) {
  const record = await base44.asServiceRole.entities.EdenGrant.get(jti).catch(() => null);
  if (!record || record.revoked) return null;
  if (record.expires_at * 1000 <= Date.now()) return null;
  if (record.claimed_by !== jobId) return null;
  return {
    subject: record.subject,
    room: record.room,
    identity: record.identity,
    expiresAt: record.expires_at,
    accessToken: record.access_token,
    tools: record.tools ?? [],
  };
}

// Resolve the opaque read token the worker presents on a read route.
export async function grantForToken(base44, token, tool) {
  if (!token || token.length < 32 || token.length > 200) return null;
  const page = await base44.asServiceRole.entities.EdenGrant
    .filter({ access_token: token }, { limit: 1 })
    .catch(() => ({ items: [] }));
  const record = page.items?.[0] ?? null;
  if (!record || record.revoked) return null;
  if (record.expires_at * 1000 <= Date.now()) return null;
  if (!Array.isArray(record.tools) || !record.tools.includes(tool)) return null;
  return record;
}