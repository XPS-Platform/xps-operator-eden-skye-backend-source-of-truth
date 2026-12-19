import { secrets } from "base44:runtime";
import { createPrivateKey, randomUUID, sign } from "node:crypto";

const ROOM_PREFIX = "xps-eden-";
const AGENT_NAME = "eden-livekit-readonly";
const MAX_TTL = 900;
const UNCLAIMED = "unclaimed";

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
export function issueTicket({ privateKey, subject, room, identity, tools, ttlSeconds = 600, acceptanceTest, voiceMix }) {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > MAX_TTL) throw new Error("Admission lifetime must be between 1 and 900 seconds");
  if (acceptanceTest !== undefined && (acceptanceTest !== "knowledge-v1" || ttlSeconds > 120 || !tools.includes("search_knowledge"))) throw new Error("Invalid acceptance mode");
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
    ...(acceptanceTest ? { acceptanceTest } : {}),
    ...(voiceMix ? { voiceMix } : {}),
  };
  const key = createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("An Ed25519 private key is required");
  const payload = `${b64url(JSON.stringify({ alg: "EdDSA", typ: "JWT" }))}.${b64url(JSON.stringify(claims))}`;
  return { ticket: `${payload}.${sign(null, Buffer.from(payload), key).toString("base64url")}`, claims };
}

async function twirp({ url, apiKey, apiSecret, method, body, room, allowNotFound = false }) {
  let token;
  try { token = await livekitJwt({
    apiKey,
    apiSecret,
    identity: "xps-operator-host",
    name: "XPS Operator",
    ttl: 60,
    video: { roomCreate: true, roomAdmin: true, room },
  }); } catch { throw new Error(`LiveKit ${method} signing failed`); }
  let res;
  try { res = await fetch(`${url.replace(/^wss:/, "https:")}/twirp/livekit.${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
    redirect: "manual",
  }); } catch (error) {
    const code = error?.name === "TypeError" ? "transport-type-error" : error?.name === "TimeoutError" ? "transport-timeout" : "transport-error";
    throw new Error(`LiveKit ${method} ${code}`);
  }
  if (allowNotFound && res.status === 404) {
    const error = await res.json().catch(() => null);
    if (error?.code === "not_found") return {};
  }
  if (!res.ok) throw new Error(`LiveKit ${method} failed (${res.status})`);
  return res.json().catch(() => ({}));
}

// One call: room, explicit dispatch with the signed ticket, caller join token, stored grant.
export async function admitEden({ base44, subject, displayName, tools, acceptanceTest, voiceMix }) {
  if (!(await isCurrentAdmin(base44, subject))) throw new Error("Live session access denied");
  const cfg = edenConfig();
  const missing = ["url", "apiKey", "apiSecret", "privateKey", "hostToken"].filter((key) => !cfg[key]);
  if (missing.length) throw new Error(`Live session is not configured: ${missing.join(", ")}`);

  const room = `${ROOM_PREFIX}${randomUUID()}`;
  const identity = `caller-${randomUUID()}`;
  const ttl = acceptanceTest === "knowledge-v1" || voiceMix ? 120 : 600;
  const { ticket, claims } = issueTicket({
    privateKey: cfg.privateKey,
    subject,
    room,
    identity,
    tools,
    ttlSeconds: ttl,
    acceptanceTest,
    voiceMix,
  });
  const accessToken = randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "");

  const grants = base44.asServiceRole.entities.EdenGrant;
  const record = await grants.create({
    jti: claims.jti,
    subject,
    room,
    identity,
    expires_at: claims.exp,
    access_token: accessToken,
    tools,
    revoked: false,
    claimed_by: UNCLAIMED,
    ...(acceptanceTest ? { acceptance_test: acceptanceTest } : {}),
  });
  if (!record?.id) throw new Error("Admission grant was not persisted");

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
    const participantToken = await livekitJwt({
      apiKey: cfg.apiKey,
      apiSecret: cfg.apiSecret,
      identity,
      name: displayName,
      ttl: 60,
      video: {
        roomJoin: true,
        room,
        canPublish: !acceptanceTest,
        canSubscribe: true,
        canPublishData: false,
        canUpdateOwnMetadata: false,
      },
    });

    return { serverUrl: cfg.url, participantToken, room, participantIdentity: identity, expiresAt: claims.exp, acceptanceTest: acceptanceTest || null };
  } catch (error) {
    // Both cleanups are attempted, including after an uncertain CreateRoom response.
    const cleanup = await Promise.allSettled([
      Promise.resolve().then(() => grants.update(record.id, { revoked: true })),
      twirp({
        url: cfg.url,
        apiKey: cfg.apiKey,
        apiSecret: cfg.apiSecret,
        method: "RoomService/DeleteRoom",
        body: { room },
        room,
      }),
    ]);
    if (cleanup.some((result) => result.status === "rejected")) {
      const primary = /^LiveKit [A-Za-z/]+ (?:failed \([0-9]{3}\)|signing failed|transport-[a-z-]+)$/.test(error?.message || "") ? error.message : "Admission operation failed";
      throw new Error(`Live session could not start; cleanup needs administrator review. ${primary}`);
    }
    throw error;
  }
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

// Ticket jti is a field, not the Base44 entity id. Ambiguous matches fail closed.
async function grantByTicket(base44, jti) {
  if (typeof jti !== "string" || !jti || jti.length > 60) return null;
  const page = await base44.asServiceRole.entities.EdenGrant.filter({ jti }, { limit: 2 });
  return page.items?.length === 1 && !page.has_more ? page.items[0] : null;
}

export async function isCurrentAdmin(base44, subject) {
  if (typeof subject !== "string" || !subject || subject.length > 100) return false;
  try {
    const user = await base44.asServiceRole.entities.User.get(subject);
    return user?.id === subject && user.role === "admin";
  } catch { return false; }
}

function usableGrant(record) {
  return Boolean(typeof record?.id === "string" && record.id && record.revoked === false &&
    Number.isFinite(record.expires_at) && record.expires_at > epoch());
}

// One scalar entity id makes updateMany recheck the conditions at write time.
// A retry by the winning LiveKit job remains idempotent.
export async function claimGrantRecord(base44, { jti, jobId }) {
  if (typeof jobId !== "string" || !jobId || jobId.length > 120 || jobId === UNCLAIMED) return false;
  const grants = base44.asServiceRole.entities.EdenGrant;
  const record = await grantByTicket(base44, jti);
  if (!usableGrant(record) || !(await isCurrentAdmin(base44, record.subject))) return false;
  if (record.claimed_by === jobId) return true;
  if (record.claimed_by !== UNCLAIMED) return false;
  const result = await grants.updateMany(
    { id: record.id, jti, claimed_by: UNCLAIMED, revoked: false, expires_at: { $gt: epoch() } },
    { $set: { claimed_by: jobId } },
  );
  if (result?.success !== true || ![0, 1].includes(result.updated) || result.has_more !== false) {
    throw new Error("Admission claim could not be verified");
  }
  const claimed = await grantByTicket(base44, jti);
  return usableGrant(claimed) && claimed.id === record.id && claimed.claimed_by === jobId &&
    await isCurrentAdmin(base44, claimed.subject);
}

// The record the worker's adapter turns into caller access on every tool call.
export async function resolveGrantRecord(base44, { jti, jobId }) {
  if (typeof jobId !== "string" || !jobId || jobId.length > 120 || jobId === UNCLAIMED) return null;
  const record = await grantByTicket(base44, jti);
  if (!usableGrant(record) || record.claimed_by !== jobId || !(await isCurrentAdmin(base44, record.subject))) return null;
  return {
    subject: record.subject,
    room: record.room,
    identity: record.identity,
    expiresAt: record.expires_at,
    accessToken: record.access_token,
    tools: record.tools ?? [],
    ...(record.acceptance_test ? { acceptanceTest: record.acceptance_test } : {}),
  };
}

// Resolve the opaque read token the worker presents on a read route.
export async function grantForToken(base44, token, tool) {
  if (typeof token !== "string" || token.length < 32 || token.length > 200) return null;
  const page = await base44.asServiceRole.entities.EdenGrant.filter({ access_token: token }, { limit: 2 });
  const record = page.items?.length === 1 && !page.has_more ? page.items[0] : null;
  if (!usableGrant(record) || !record.claimed_by || record.claimed_by === UNCLAIMED) return null;
  if (!Array.isArray(record.tools) || !record.tools.includes(tool)) return null;
  return await isCurrentAdmin(base44, record.subject) ? record : null;
}

// Cleanup remains authorized after expiry, revocation or role removal. It cannot lend read access.
// The exact claiming job may revoke only its uniquely matched grant and delete its stored room.
export async function releaseGrantRecord(base44, { jti, jobId }) {
  if (typeof jobId !== "string" || !jobId || jobId.length > 120 || jobId === UNCLAIMED) return false;
  const grants = base44.asServiceRole.entities.EdenGrant;
  const record = await grantByTicket(base44, jti);
  if (!record?.id || record.claimed_by !== jobId ||
      !/^xps-eden-[0-9a-f-]{36}$/i.test(record.room || "")) return false;
  if (record.revoked !== true) {
    const changed = await grants.updateMany(
      { id: record.id, jti, claimed_by: jobId, revoked: false },
      { $set: { revoked: true, closed_at: new Date().toISOString() } },
    );
    if (changed?.success !== true || ![0, 1].includes(changed.updated) || changed.has_more !== false) {
      throw new Error("Admission release could not be verified");
    }
  }
  const closed = await grantByTicket(base44, jti);
  if (closed?.id !== record.id || closed.claimed_by !== jobId || closed.revoked !== true || closed.room !== record.room) return false;
  const cfg = edenConfig();
  await twirp({ url: cfg.url, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret,
    method: "RoomService/DeleteRoom", body: { room: record.room }, room: record.room, allowNotFound: true });
  return true;
}
