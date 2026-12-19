import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { issueAdmission, verifyAdmission, validateCallerAccess } from '../src/admission.js';
import { createAdmissionHost } from '../src/host.js';

const pair = generateKeyPairSync('ed25519');
const privateKey = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
const publicKey = pair.publicKey.export({ type: 'spki', format: 'pem' });
const issue = (options = {}) => issueAdmission({
  privateKey, subject: 'user-123', room: 'private-room', identity: 'caller-123',
  tools: ['agent_brief', 'list_templates'], ...options,
});

test('acceptance mode is signed, short lived and requires knowledge scope',()=>{
  const {ticket}=issue({acceptanceTest:'knowledge-v1',ttlSeconds:120,tools:['search_knowledge']});
  assert.equal(verifyAdmission({ticket,publicKey,room:'private-room'}).acceptanceTest,'knowledge-v1');
  assert.throws(()=>issue({acceptanceTest:'knowledge-v1',ttlSeconds:121,tools:['search_knowledge']}),/acceptance/);
  assert.throws(()=>issue({acceptanceTest:'knowledge-v1',ttlSeconds:120,tools:['agent_brief']}),/acceptance/);
  assert.throws(()=>issue({acceptanceTest:'arbitrary-prompt',ttlSeconds:120,tools:['search_knowledge']}));
  const claims=verifyAdmission({ticket,publicKey,room:'private-room'});
  const record={subject:claims.sub,room:claims.room,identity:claims.identity,expiresAt:claims.exp,accessToken:'test-token',tools:['search_knowledge'],acceptanceTest:'knowledge-v1'};
  assert.equal(validateCallerAccess(claims,record).acceptanceTest,'knowledge-v1');
  assert.throws(()=>validateCallerAccess(claims,{...record,acceptanceTest:undefined}),/does not match/);
});

test('valid signature binds subject, room, caller, and read scopes', () => {
  const { ticket } = issue();
  const result = verifyAdmission({ ticket, publicKey, room: 'private-room', identity: 'caller-123' });
  assert.equal(result.sub, 'user-123');
  assert.deepEqual(result.tools, ['agent_brief', 'list_templates']);
  assert.throws(() => verifyAdmission({ ticket, publicKey, room: 'another-room' }), /does not match/);
  assert.throws(() => verifyAdmission({ ticket, publicKey, room: 'private-room', identity: 'other-person' }), /does not match/);
});

test('tampered claims, expired grants, oversized lifetime, and write scopes fail closed', () => {
  const { ticket } = issue({ now: 1000, ttlSeconds: 10 });
  assert.throws(() => verifyAdmission({ ticket, publicKey, room: 'private-room', now: 1010 }), /expired/);
  const parts = ticket.split('.');
  const body = JSON.parse(Buffer.from(parts[1], 'base64url'));
  parts[1] = Buffer.from(JSON.stringify({ ...body, sub: 'admin' })).toString('base64url');
  assert.throws(() => verifyAdmission({ ticket: parts.join('.'), publicKey, room: 'private-room', now: 1001 }), /signature rejected/);
  assert.throws(() => issue({ ttlSeconds: 901 }));
  assert.throws(() => issue({ tools: ['send_email'] }));
  assert.throws(() => issue({ identity: 'eden-avatar-spoof' }));
});

test('resolver cannot widen scope or lend another caller token record', () => {
  const { claims } = issue({ tools: ['agent_brief'] });
  const access = {
    subject: claims.sub, room: claims.room, identity: claims.identity, expiresAt: claims.exp,
    accessToken: 'test-only-caller-token', tools: ['agent_brief'],
  };
  assert.equal(validateCallerAccess(claims, access).subject, claims.sub);
  assert.throws(() => validateCallerAccess(claims, { ...access, subject: 'another-user' }));
  assert.throws(() => validateCallerAccess(claims, { ...access, tools: ['agent_brief', 'list_templates'] }));
  assert.throws(() => validateCallerAccess(claims, { ...access, expiresAt: claims.exp + 1 }));
});

test('host admission returns only one-room LiveKit token; server token stays in store', async () => {
  const records = new Map();
  const calls = [];
  const store = {
    put: async (id, record) => records.set(id, record),
    get: async (id) => records.get(id),
    revoke: async (id) => records.delete(id),
    claim: async (id, jobId) => {
      const item = records.get(id);
      if (!item || (item.claimedBy && item.claimedBy !== jobId)) return false;
      item.claimedBy = jobId;
      return true;
    },
  };
  const host = createAdmissionHost({
    privateKey, livekitUrl: 'wss://example.livekit.cloud', livekitApiKey: 'test-key', livekitApiSecret: 'test-secret-with-sufficient-entropy', store,
    authenticateCaller: async () => ({ subject: 'user-123', accessToken: 'caller-private-token', tools: ['agent_brief'], tokenExpiresAt: Math.floor(Date.now() / 1000) + 1000 }),
    roomClient: { createRoom: async (value) => calls.push(value), deleteRoom: async () => {} },
    dispatchClient: { createDispatch: async (room, name, metadata) => calls.push({ room, name, ...metadata }) },
  });
  const result = await host.admit({});
  assert.equal(JSON.stringify(result).includes('caller-private-token'), false);
  const token = JSON.parse(Buffer.from(result.participantToken.split('.')[1], 'base64url'));
  assert.equal(token.video.room, result.room);
  assert.equal(token.video.canUpdateOwnMetadata, false);
  assert.equal(token.video.canPublishData, false);
  const grant = verifyAdmission({ ticket: JSON.parse(calls[1].metadata).admissionTicket, publicKey, room: result.room });
  assert.equal(await host.claimAdmission({ grant, jobId: 'job-1' }), true);
  assert.equal(await host.claimAdmission({ grant, jobId: 'job-2' }), false);
  assert.equal((await host.resolveCallerAccess({ grant, jobId: 'job-1' })).subject, 'user-123');
  await host.revokeAdmission(grant.jti);
  await assert.rejects(host.resolveCallerAccess({ grant, jobId: 'job-1' }), /revoked/);
});
