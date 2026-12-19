import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { generateKeyPairSync } from 'node:crypto';
import { createAdmissionHost } from '../src/host.js';
import { createReadonlyClient } from '../src/readonly.js';
import { manageSession } from '../src/lifecycle.js';

test('admission failure attempts deletion even on a throwing revoke', async () => {
  const calls = [];
  const pair = generateKeyPairSync('ed25519');
  const host = createAdmissionHost({
    privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    livekitUrl: 'wss://test.invalid',
    store: { put() {}, get() {}, claim() {}, revoke() { calls.push('revoke'); throw new Error('store failed'); } },
    authenticateCaller: async () => ({
      subject: 'test-user', accessToken: 'test-token', tools: ['agent_brief'],
      tokenExpiresAt: Math.floor(Date.now() / 1000) + 600,
    }),
    roomClient: { createRoom() {}, deleteRoom() { calls.push('delete'); } },
    dispatchClient: { createDispatch() { throw new Error('no dispatch'); } },
  });
  await assert.rejects(host.admit({}), /Live session admission failed/);
  assert.deepEqual(calls.sort(), ['delete', 'revoke']);
});

test('a grant narrowed while the GET is in flight cannot release a response', async () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  let tools = ['agent_brief'];
  let checks = 0;
  const client = createReadonlyClient({
    baseUrl: 'https://test.invalid',
    grant: { sub: 'test-user', room: 'room-1', identity: 'user-1', exp, tools },
    assertRoom() {},
    resolveCallerAccess() {
      checks++;
      return { subject: 'test-user', room: 'room-1', identity: 'user-1', expiresAt: exp, tools, accessToken: 'test-token' };
    },
    fetchImpl() {
      tools = [];
      return Response.json({ name: 'Eden' });
    },
  });
  await assert.rejects(client.call('agent_brief'), /scope was revoked/);
  assert.equal(checks, 2);
});

function harness() {
  const session = new EventEmitter();
  const calls = [];
  session.close = async () => { calls.push('close'); session.emit('close'); };
  const managed = manageSession({
    session, avatar: { async start() {}, async aclose() { calls.push('avatar'); } },
    room: {}, maxDurationMs: 6000, async startSession() {},
    onStopping: () => calls.push('abort'),
    onStopped: (reason, failures) => calls.push([reason, failures]),
  });
  return { managed, calls, session };
}

test('model close aborts reads and closes the avatar without waiting for the hard deadline', async () => {
  const { managed, calls, session } = harness();
  try {
    await managed.ready;
    session.emit('close', { reason: 'error' });
    assert.equal(managed.signal.aborted, true, 'reads still active after model close');
    assert.equal(await managed.done, 'model-session-closed');
    assert.deepEqual(calls, ['abort', 'avatar', ['model-session-closed', 0]]);
    assert.equal(session.listenerCount('close'), 0);
  } finally { await managed.stop('test-cleanup'); }
});

test('normal stop removes the listener before a synchronous close and remains idempotent', async () => {
  const { managed, calls, session } = harness();
  await managed.ready;
  await Promise.all([managed.stop('leave'), managed.stop('duplicate')]);
  assert.equal(await managed.done, 'leave');
  assert.equal(session.listenerCount('close'), 0);
  assert.deepEqual(calls, ['abort', 'close', 'avatar', ['leave', 0]]);
});
