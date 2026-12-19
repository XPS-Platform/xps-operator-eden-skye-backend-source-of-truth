import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, getEventListeners } from 'node:events';
import { awaitAcceptedSilence } from '../src/acceptance-silence.js';

const CLIENT = 'openai_client_event_queued';
const SERVER = 'openai_server_event_received';
function fakeLive(mute) {
  const live = new EventEmitter();
  live.calls = 0;
  live.muteInput = () => { live.calls += 1; mute?.(live); };
  return live;
}
const sent = (live, id = 'mute_1') => live.emit(CLIENT, { type: 'session.input_audio.mute', event_id: id });
const ack = (live, id = 'mute_1') => live.emit(SERVER, { type: 'session.input_audio.muted', client_event_id: id });
const clean = (live, signal) => {
  assert.equal(live.listenerCount(CLIENT), 0);
  assert.equal(live.listenerCount(SERVER), 0);
  assert.equal(live.listenerCount('error'), 0);
  if (signal) assert.equal(getEventListeners(signal, 'abort').length, 0);
};
const rejectsCode = (promise, code) => assert.rejects(promise, (error) => {
  assert.equal(error.code, code);
  assert.equal(error.message, code);
  assert.equal(error.message.includes('SECRET'), false);
  return true;
});

test('listeners exist before muteInput and a synchronous matching ack returns booleans only', async () => {
  const controller = new AbortController();
  const live = fakeLive((current) => {
    assert.equal(current.listenerCount(CLIENT), 1);
    assert.equal(current.listenerCount(SERVER), 1);
    current.emit(SERVER, { type: 'session.started', session: { id: 'SECRET-SESSION-ID' } });
    sent(current); ack(current);
  });
  const receipt = await awaitAcceptedSilence(live, { signal: controller.signal });
  assert.deepEqual(receipt, { provider_started: true, mute_sent: true, mute_acknowledged: true });
  assert.equal(live.calls, 1);
  assert.equal(JSON.stringify(receipt).includes('SECRET'), false);
  clean(live, controller.signal);
});

test('pre-start queued mute can observe multiple IDs and accept either matching acknowledgment', async (t) => {
  for (const id of ['mute_restored', 'mute_queued']) await t.test(id, async () => {
    const live = fakeLive();
    const pending = awaitAcceptedSilence(live);
    live.emit(SERVER, { type: 'session.started' });
    sent(live, 'mute_restored'); sent(live, 'mute_queued'); ack(live, id);
    assert.equal((await pending).mute_acknowledged, true);
    clean(live);
  });
});

test('stale or unrelated ack and wrong event type do not complete; no invented muted boolean is required', async () => {
  const live = fakeLive();
  const pending = awaitAcceptedSilence(live);
  let settled = false;
  pending.then(() => { settled = true; });
  ack(live, 'old_request');
  sent(live);
  ack(live, 'other_request');
  live.emit(SERVER, { type: 'session.input_audio.unmuted', client_event_id: 'mute_1', muted: true });
  await Promise.resolve(); assert.equal(settled, false);
  ack(live); await pending;
  clean(live);
});

test('late attachment to a started provider preserves the same session and matching proof', async () => {
  const live = fakeLive((current) => { sent(current); ack(current); });
  live.sessionId = 'SECRET-EXISTING-SESSION-ID';
  assert.equal((await awaitAcceptedSilence(live)).provider_started, true);
  assert.equal(live.sessionId, 'SECRET-EXISTING-SESSION-ID');
  clean(live);
});

test('deadline rejects with a fixed error and removes listeners', async () => {
  const live = fakeLive((current) => { sent(current); ack(current, 'unrelated'); });
  await rejectsCode(awaitAcceptedSilence(live, { timeoutMs: 5 }), 'silence_ack_timeout');
  clean(live);
});

test('already aborted signal prevents the command entirely', async () => {
  const controller = new AbortController(); controller.abort(new Error('SECRET-ABORT-REASON'));
  const live = fakeLive();
  await rejectsCode(awaitAcceptedSilence(live, { signal: controller.signal }), 'silence_aborted');
  assert.equal(live.calls, 0); clean(live, controller.signal);
});

test('abort while waiting rejects and removes the abort handler and wire listeners', async () => {
  const controller = new AbortController();
  const live = fakeLive((current) => sent(current));
  const pending = awaitAcceptedSilence(live, { signal: controller.signal });
  controller.abort(new Error('SECRET-ABORT-REASON'));
  await rejectsCode(pending, 'silence_aborted');
  clean(live, controller.signal);
});

test('synchronous command failure is sanitized and settled', async () => {
  const live = fakeLive(() => { throw new Error('SECRET-RAW-COMMAND-ERROR'); });
  await rejectsCode(awaitAcceptedSilence(live), 'silence_command_failed');
  clean(live);
});

test('matched command error, provider error, transport error and session close reject promptly', async (t) => {
  for (const [event, payload, code] of [
    [SERVER, { type: 'error', error: { client_event_id: 'mute_1', message: 'SECRET-RAW-ERROR' } }, 'silence_command_rejected'],
    [SERVER, { type: 'error', error: { message: 'SECRET-RAW-ERROR' } }, 'silence_provider_error'],
    ['error', { recoverable: false, error: new Error('SECRET-RAW-ERROR') }, 'silence_provider_error'],
    [SERVER, { type: 'session.closed', reason: 'SECRET-RAW-REASON' }, 'silence_session_closed'],
  ]) await t.test(code, async () => {
    const live = fakeLive((current) => sent(current));
    const pending = awaitAcceptedSilence(live);
    live.emit(event, payload);
    await rejectsCode(pending, code); clean(live);
  });
});

test('invalid IDs and an excessive number of distinct commands fail closed', async (t) => {
  await t.test('invalid id', async () => {
    const live = fakeLive((current) => sent(current, 'SECRET id\n'));
    await rejectsCode(awaitAcceptedSilence(live), 'silence_command_id_invalid'); clean(live);
  });
  await t.test('command count', async () => {
    const live = fakeLive((current) => { for (let index = 0; index < 17; index += 1) sent(current, `mute_${index}`); });
    await rejectsCode(awaitAcceptedSilence(live), 'silence_command_limit'); clean(live);
  });
});

test('cleanup preserves unrelated existing listeners', async () => {
  const live = fakeLive((current) => { sent(current); ack(current); });
  const originalClient = () => {}; const originalServer = () => {}; const originalError = () => {};
  live.on(CLIENT, originalClient); live.on(SERVER, originalServer); live.on('error', originalError);
  await awaitAcceptedSilence(live);
  assert.deepEqual(live.listeners(CLIENT), [originalClient]);
  assert.deepEqual(live.listeners(SERVER), [originalServer]);
  assert.deepEqual(live.listeners('error'), [originalError]);
});

test('timeout configuration is strictly bounded and rejects before invoking provider API', async () => {
  for (const timeoutMs of [0, -1, 10001, Infinity, NaN, 1.5, '10000']) {
    const live = fakeLive();
    await rejectsCode(awaitAcceptedSilence(live, { timeoutMs }), 'silence_timeout_invalid');
    assert.equal(live.calls, 0); clean(live);
  }
});
