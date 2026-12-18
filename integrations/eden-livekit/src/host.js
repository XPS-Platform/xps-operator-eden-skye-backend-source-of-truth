import { randomUUID } from 'node:crypto';
import { AccessToken, AgentDispatchClient, RoomServiceClient } from 'livekit-server-sdk';
import { issueAdmission, validateCallerAccess } from './admission.js';

/**
 * Compose in an existing authorized server. This module exposes no unauthenticated HTTP route.
 * store must be shared by the host and workers and implement put/get/claim/revoke atomically.
 */
export function createAdmissionHost({ authenticateCaller, store, privateKey, livekitUrl, livekitApiKey, livekitApiSecret, roomClient, dispatchClient }) {
  if (typeof authenticateCaller !== 'function' || ['put', 'get', 'claim', 'revoke'].some((method) => typeof store?.[method] !== 'function')) {
    throw new Error('Authenticated caller resolver and durable grant store are required');
  }
  const url = new URL(livekitUrl);
  if (url.protocol !== 'wss:') throw new Error('LiveKit must use wss://');
  const httpUrl = new URL(url);
  httpUrl.protocol = 'https:';
  const rooms = roomClient || new RoomServiceClient(httpUrl.href, livekitApiKey, livekitApiSecret);
  const dispatch = dispatchClient || new AgentDispatchClient(httpUrl.href, livekitApiKey, livekitApiSecret);

  return {
    async admit(request) {
      // This callback must verify the session and scopes; it must never trust request-supplied IDs.
      const caller = await authenticateCaller(request);
      if (!caller?.subject || !caller?.accessToken || !Array.isArray(caller.tools)) throw new Error('Caller is not authorized');
      const now = Math.floor(Date.now() / 1000);
      const ttl = Math.min(600, Math.floor(caller.tokenExpiresAt - now));
      const room = `xps-eden-${randomUUID()}`;
      const identity = `caller-${randomUUID()}`;
      const { ticket, claims } = issueAdmission({
        privateKey, subject: caller.subject, room, identity, tools: caller.tools, ttlSeconds: ttl, now,
      });
      const record = {
        subject: caller.subject, room, identity, expiresAt: claims.exp,
        accessToken: caller.accessToken, tools: [...claims.tools],
      };
      validateCallerAccess(claims, record, now);
      // Encrypt tokens at rest and use expiry equal to the grant. Store access is server-only.
      await store.put(claims.jti, { ...record, claimedBy: null });
      try {
        await rooms.createRoom({ name: room, emptyTimeout: 60, maxParticipants: 3 });
        await dispatch.createDispatch(room, 'eden-livekit-readonly', {
          metadata: JSON.stringify({ admissionTicket: ticket }),
        });
        const join = new AccessToken(livekitApiKey, livekitApiSecret, { identity, ttl: Math.min(60, ttl) });
        join.addGrant({
          roomJoin: true, room, canPublish: true, canSubscribe: true,
          canPublishData: false, canUpdateOwnMetadata: false,
        });
        return {
          serverUrl: livekitUrl, participantToken: await join.toJwt(),
          room, participantIdentity: identity, expiresAt: claims.exp,
        };
      } catch {
        await Promise.allSettled([
          Promise.resolve().then(() => store.revoke(claims.jti)),
          Promise.resolve().then(() => rooms.deleteRoom(room)),
        ]);
        throw new Error('Live session admission failed; no caller token was returned');
      }
    },
    async claimAdmission({ grant, jobId }) {
      if (!jobId || grant.exp * 1000 <= Date.now()) return false;
      // claim must atomically allow only the first job ID; retries from that same ID are idempotent.
      return store.claim(grant.jti, jobId);
    },
    async resolveCallerAccess({ grant, jobId, signal }) {
      signal?.throwIfAborted();
      const record = await store.get(grant.jti);
      if (!record || record.claimedBy !== jobId) throw new Error('Grant is revoked or belongs to a different job');
      const { claimedBy: _claimedBy, ...access } = record;
      return validateCallerAccess(grant, access);
    },
    async revokeAdmission(grantId) { await store.revoke(grantId); },
  };
}
