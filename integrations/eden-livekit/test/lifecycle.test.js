import test from 'node:test';
import assert from 'node:assert/strict';
import { manageSession, assertPrivateRoom } from '../src/lifecycle.js';

function fixtures() {
  const calls = [];
  return {
    calls,
    session: { close: async () => calls.push('session-close') },
    avatar: { start: async () => calls.push('avatar-start'), aclose: async () => calls.push('avatar-close') },
  };
}

test('avatar starts first and hard deadline closes both providers without a user action', async () => {
  const fixture = fixtures();
  const managed = manageSession({ ...fixture, room: {}, maxDurationMs: 25, startSession: async () => fixture.calls.push('session-start') });
  await managed.ready;
  assert.deepEqual(fixture.calls, ['avatar-start', 'session-start']);
  assert.equal(await managed.done, 'session-deadline');
  assert.equal(managed.signal.aborted, true);
  assert.ok(fixture.calls.includes('session-close'));
  assert.ok(fixture.calls.includes('avatar-close'));
});

test('partial avatar or model startup failures close both providers', async () => {
  for (const phase of ['avatar', 'session']) {
    const fixture = fixtures();
    if (phase === 'avatar') fixture.avatar.start = async () => { throw new Error('avatar failed after allocation'); };
    const managed = manageSession({ ...fixture, room: {}, maxDurationMs: 1000, startSession: async () => { throw new Error('model failed'); } });
    await assert.rejects(managed.ready);
    assert.ok(fixture.calls.includes('session-close'));
    assert.ok(fixture.calls.includes('avatar-close'));
    assert.equal(await managed.done, 'startup-failed');
  }
});

test('a late avatar startup after deadline is cleaned up again', async () => {
  const fixture = fixtures();
  let finishStart;
  fixture.avatar.start = () => new Promise((resolve) => { finishStart = resolve; });
  const managed = manageSession({ ...fixture, room: {}, maxDurationMs: 10, startSession: async () => { throw new Error('must not start model'); } });
  const rejected = assert.rejects(managed.ready);
  await managed.done;
  finishStart();
  await rejected;
  assert.ok(fixture.calls.filter((name) => name === 'avatar-close').length >= 2);
});

test('private room guard rejects unexpected listeners and an absent bound caller', () => {
  const grant = { identity: 'caller-1' };
  const room = { remoteParticipants: new Map([['caller', { identity: 'caller-1' }], ['avatar', { identity: 'avatar-1' }]]) };
  assert.doesNotThrow(() => assertPrivateRoom(room, grant, 'avatar-1'));
  room.remoteParticipants.set('stranger', { identity: 'stranger' });
  assert.throws(() => assertPrivateRoom(room, grant, 'avatar-1'), /Unexpected/);
  room.remoteParticipants.delete('stranger');
  room.remoteParticipants.delete('caller');
  assert.throws(() => assertPrivateRoom(room, grant, 'avatar-1'), /absent/);
});

test('an admission that expired during preflight cannot start media despite remaining configured duration', () => {
  const fixture = fixtures();
  assert.throws(() => manageSession({
    ...fixture, room: {}, maxDurationMs: 600000, expiresAtMs: Date.now() - 1,
    startSession: async () => fixture.calls.push('session-start'),
  }), /deadline has elapsed/);
  assert.deepEqual(fixture.calls, []);
});

test('done waits for asynchronous grant release after both provider closes',async()=>{
  const fixture=fixtures();
  let released;
  const managed=manageSession({...fixture,room:{},maxDurationMs:1000,startSession:async()=>{},
    onStopped:async()=>{fixture.calls.push('release-start');await new Promise(resolve=>{released=resolve;});fixture.calls.push('release-done');}});
  await managed.ready;
  let done=false;
  managed.done.then(()=>{done=true;});
  const stopped=managed.stop('test-complete');
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(done,false);
  assert.ok(fixture.calls.indexOf('session-close')<fixture.calls.indexOf('release-start'));
  assert.ok(fixture.calls.indexOf('avatar-close')<fixture.calls.indexOf('release-start'));
  released();await stopped;
  assert.equal(await managed.done,'test-complete');
  assert.equal(fixture.calls.at(-1),'release-done');
});
