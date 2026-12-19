import { createPrivateKey, createPublicKey, randomUUID, sign, verify } from 'node:crypto';
import { z } from 'zod';

export const READ_TOOLS = Object.freeze(['agent_brief', 'list_templates', 'search_knowledge']);
export const MAX_SESSION_SECONDS = 900;
const name = z.string().min(1).max(128);
const fader = z.number().int().min(0).max(2);
const voiceMixSchema = z.object({ warmth: fader, brevity: fader, space: fader }).strict();
const claimsSchema = z.object({
  iss: z.literal('xps-operator'),
  aud: z.literal('eden-livekit'),
  sub: name,
  room: name,
  identity: name,
  jti: z.uuid(),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
  tools: z.array(z.enum(READ_TOOLS)).min(1).max(READ_TOOLS.length),
  acceptanceTest: z.literal('knowledge-v1').optional(),
  voiceMix: voiceMixSchema.optional(),
}).strict();

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const epoch = () => Math.floor(Date.now() / 1000);

function assertClaims(claims, now) {
  if (claims.iat > now + 5 || claims.exp <= now || claims.exp <= claims.iat ||
      claims.exp - claims.iat > MAX_SESSION_SECONDS || new Set(claims.tools).size !== claims.tools.length) {
    throw new Error('Invalid or expired admission grant');
  }
  if (claims.voiceMix && (claims.exp - claims.iat > 120 || !claims.tools.includes('agent_brief') || claims.acceptanceTest)) throw new Error('Invalid voice mixer grant');
  if (claims.acceptanceTest && (claims.exp - claims.iat > 120 || !claims.tools.includes('search_knowledge'))) throw new Error('Invalid acceptance grant');
  if (claims.identity.startsWith('eden-') || claims.identity === 'tavus-avatar-agent') {
    throw new Error('Caller identity uses a reserved agent prefix');
  }
}

/** Host only: call after authenticating the caller and authorizing the read scopes. */
export function issueAdmission({ privateKey, subject, room, identity, tools, ttlSeconds = 600, now = epoch(), acceptanceTest }) {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > MAX_SESSION_SECONDS) {
    throw new Error('Admission lifetime must be between 1 and 900 seconds');
  }
  const claims = claimsSchema.parse({
    iss: 'xps-operator', aud: 'eden-livekit', sub: subject, room, identity,
    jti: randomUUID(), iat: now, exp: now + ttlSeconds, tools,
    ...(acceptanceTest ? { acceptanceTest } : {}),
  });
  assertClaims(claims, now);
  const key = createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('An Ed25519 private key is required');
  const payload = `${encode({ alg: 'EdDSA', typ: 'JWT' })}.${encode(claims)}`;
  return { ticket: `${payload}.${sign(null, Buffer.from(payload), key).toString('base64url')}`, claims };
}

/** Worker: the public key and expected room come from trusted server configuration. */
export function verifyAdmission({ ticket, publicKey, room, identity, now = epoch() }) {
  if (typeof ticket !== 'string' || ticket.length > 4096 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(ticket)) {
    throw new Error('A signed admission ticket is required');
  }
  const [head, body, signature] = ticket.split('.');
  const header = JSON.parse(Buffer.from(head, 'base64url').toString());
  if (header.alg !== 'EdDSA' || header.typ !== 'JWT' || Object.keys(header).length !== 2) {
    throw new Error('Unsupported admission signature');
  }
  const key = createPublicKey(publicKey);
  if (key.asymmetricKeyType !== 'ed25519' || !verify(null, Buffer.from(`${head}.${body}`), key, Buffer.from(signature, 'base64url'))) {
    throw new Error('Admission signature rejected');
  }
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(body, 'base64url').toString()));
  assertClaims(claims, now);
  if (claims.room !== room || (identity !== undefined && claims.identity !== identity)) {
    throw new Error('Admission does not match this room and caller');
  }
  return Object.freeze({ ...claims, tools: Object.freeze([...claims.tools]) });
}

/** Must be checked on every tool call so token revocation takes effect during a call. */
export function validateCallerAccess(grant, record, now = epoch()) {
  const parsed = z.object({
    subject: name, room: name, identity: name,
    expiresAt: z.number().int(),
    accessToken: z.string().min(1).max(16384).regex(/^[^\s]+$/),
    tools: z.array(z.enum(READ_TOOLS)).max(READ_TOOLS.length),
    acceptanceTest: z.literal('knowledge-v1').optional(),
  }).strict().safeParse(record);
  if (!parsed.success) throw new Error('Caller access is unavailable');
  const access = parsed.data;
  if (grant.exp <= now || access.expiresAt <= now || access.expiresAt > grant.exp ||
      access.subject !== grant.sub || access.room !== grant.room || access.identity !== grant.identity ||
      access.acceptanceTest !== grant.acceptanceTest ||
      access.tools.some((tool) => !grant.tools.includes(tool))) {
    throw new Error('Caller access does not match the signed grant');
  }
  return access;
}
