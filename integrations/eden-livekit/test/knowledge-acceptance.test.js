import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ACCEPTANCE_INSTRUCTIONS, ACCEPTANCE_REPORT, createKnowledgeAcceptance } from '../src/knowledge-acceptance.js';

const EVENTS = Object.freeze({ ConversationItemAdded: 'conversation_item_added', SpeechCreated: 'speech_created', FunctionToolsExecuted: 'function_tools_executed', Error: 'error', Close: 'close' });
const SAY = 'The XPS Document Sync Verification report says private documents refresh hourly, full source reconciliation runs daily, and integrity checks run weekly.';
const resultFor = (excerpts = ['Private Base44 documents refresh hourly.', 'Full source reconciliation runs every 24 hours, daily.', 'Saved-copy integrity checks run every 7 days, weekly.']) => ({
  status: 'ready', index_version: 'xps-lexical-v1',
  passages: excerpts.map((excerpt, index) => ({ file_id: 'drive_file_1', version_id: 'version_1', chunk_id: `c${index}`, sha256: 'a'.repeat(64), title: ACCEPTANCE_REPORT, excerpt, section: 'Approved schedule', source_url: 'https://private.invalid/NEVER-LOG-URL', ignored: 'NEVER-LOG-ARBITRARY-METADATA' })),
});

function fakeClock() {
  let now = 100000;
  let id = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout(callback, delay) { timers.set(++id, { callback, due: now + delay }); return id; },
    clearTimeout(timer) { timers.delete(timer); },
    advance(ms) {
      const target = now + ms;
      for (;;) {
        const next = [...timers.entries()].filter(([, timer]) => timer.due <= target).sort((a, b) => a[1].due - b[1].due)[0];
        if (!next) break;
        now = next[1].due;
        timers.delete(next[0]);
        next[1].callback();
      }
      now = target;
    },
    count: () => timers.size,
  };
}

class Handle {
  constructor(id = 'speech_0') { this.id = id; this.finished = false; this.interrupted = false; this.failure = undefined; this.chatItems = []; this.callbacks = new Set(); }
  done() { return this.finished; }
  exception() { if (!this.finished) throw new Error('not done'); return this.failure; }
  addDoneCallback(callback) { this.callbacks.add(callback); }
  removeDoneCallback(callback) { this.callbacks.delete(callback); }
  finish(items = [], { failure, interrupted = false } = {}) {
    this.chatItems = items; this.failure = failure; this.interrupted = interrupted; this.finished = true;
    for (const callback of [...this.callbacks]) callback(this);
  }
}

function setup(options = {}) {
  const session = new EventEmitter();
  session.output = { audio: new EventEmitter() };
  const initial = new Handle();
  const clock = fakeClock();
  const evidence = [];
  const calls = [];
  session.generateReply = (args) => {
    calls.push(args);
    session.emit(EVENTS.SpeechCreated, { speechHandle: initial, source: 'generate_reply', userInitiated: true });
    return initial;
  };
  const tracker = createKnowledgeAcceptance({ session, eventTypes: EVENTS, acceptanceTest: 'knowledge-v1', clock, onEvidence: (entry) => evidence.push(entry), ...options });
  const tools = (value, extra = {}) => session.emit(EVENTS.FunctionToolsExecuted, {
    functionCalls: [{ name: 'search_knowledge', callId: 'call_1', args: 'NEVER-LOG-ARGS' }],
    functionCallOutputs: [{ callId: 'call_1', isError: false, output: JSON.stringify(value), ...extra }],
  });
  const retrieval = (value = resultFor()) => { tracker.onKnowledgeResult(value); tools(value); return value; };
  const speech = (text = SAY, handle = initial, id = 'message_1', { playback = true, interrupted = false } = {}) => {
    if (handle !== initial) session.emit(EVENTS.SpeechCreated, { speechHandle: handle, source: 'tool_response' });
    if (playback) session.output.audio.emit('playbackFinished', { playbackPosition: 2.5, interrupted: false, synchronizedTranscript: 'NEVER-LOG-PLAYBACK-TRANSCRIPT' });
    const item = { id, type: 'message', role: 'assistant', textContent: text, interrupted };
    session.emit(EVENTS.ConversationItemAdded, { item });
    handle.finish([item], { interrupted });
    return item;
  };
  return { session, initial, clock, evidence, calls, tracker, tools, retrieval, speech };
}

async function timedOut(harness) { harness.clock.advance(75000); const receipt = await harness.tracker.result; assert.equal(receipt.status, 'failed'); assert.equal(receipt.reason, 'deadline_exceeded'); return receipt; }

test('verified callback + actual matching tool + completed answer + avatar acknowledgment passes and cleans up', async () => {
  const h = setup();
  assert.equal(h.tracker.kickoff(), true);
  assert.equal(h.tracker.kickoff(), false);
  h.retrieval(); h.speech();
  const receipt = await h.tracker.result;
  assert.equal(receipt.status, 'passed');
  assert.deepEqual(receipt.checks.supported_facts, ['hourly_refresh', 'daily_reconciliation', 'weekly_integrity']);
  assert.deepEqual(receipt.checks.spoken_facts, receipt.checks.supported_facts);
  assert.equal(receipt.checks.report_cited, true);
  assert.equal(receipt.checks.positive_avatar_playbacks, 1);
  assert.equal(receipt.sources.length, 3);
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0], { instructions: ACCEPTANCE_INSTRUCTIONS });
  assert.equal(h.clock.count(), 0);
  assert.equal(h.session.eventNames().length, 0);
  assert.equal(h.session.output.audio.listenerCount('playbackFinished'), 0);
  assert.equal(h.initial.callbacks.size, 0);
});

test('receipts never contain excerpts, raw assistant/user transcript, URL, arbitrary fields, arguments or errors', async () => {
  const h = setup(); h.tracker.kickoff();
  const retrieved = resultFor(['Private documents refresh hourly. NEVER-LOG-EXCERPT', 'Full reconciliation daily.', 'Integrity weekly.']);
  h.retrieval(retrieved);
  h.session.emit(EVENTS.ConversationItemAdded, { item: { type: 'message', role: 'user', textContent: 'NEVER-LOG-NORMAL-USER-TRANSCRIPT' } });
  h.speech(`${SAY} NEVER-LOG-RAW-ASSISTANT-TEXT`);
  const receipt = await h.tracker.result;
  const serialized = JSON.stringify([receipt, h.evidence]);
  assert.equal(receipt.status, 'passed');
  assert.equal(serialized.includes('NEVER-LOG'), false);
  assert.equal(serialized.includes(SAY), false);
  assert.equal(serialized.includes('source_url'), false);
  assert.equal(serialized.includes('excerpt'), false);
  assert.match(receipt.assistant_text_sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(Object.keys(receipt.sources[0]).sort(), ['chunk_id', 'file_id', 'sha256', 'version_id']);
});

test('preflight callback before kickoff cannot count as a successful retrieval', async () => {
  const h = setup(); const data = resultFor();
  assert.equal(h.tracker.onKnowledgeResult(data), false);
  h.tracker.kickoff(); h.tools(data); h.speech();
  const receipt = await timedOut(h);
  assert.equal(receipt.checks.successful_search_knowledge, false);
});

test('tool callback alone and SDK tool event alone cannot pass', async (t) => {
  for (const mode of ['callback', 'event']) await t.test(mode, async () => {
    const h = setup(); h.tracker.kickoff();
    if (mode === 'callback') h.tracker.onKnowledgeResult(resultFor()); else h.tools(resultFor());
    h.speech();
    assert.equal((await timedOut(h)).checks.successful_search_knowledge, false);
  });
});

test('tool output must match callback provenance and content, with matching callId and success', async (t) => {
  for (const mode of ['version', 'excerpt', 'callId', 'isError', 'error_body', 'tool_name']) await t.test(mode, async () => {
    const h = setup(); h.tracker.kickoff();
    const data = resultFor(); h.tracker.onKnowledgeResult(data);
    const output = structuredClone(data);
    if (mode === 'version') output.passages[0].version_id = 'wrong_version';
    if (mode === 'excerpt') output.passages[0].excerpt += ' changed';
    if (mode === 'tool_name') h.session.emit(EVENTS.FunctionToolsExecuted, { functionCalls: [{ name: 'agent_brief', callId: 'call_1' }], functionCallOutputs: [{ callId: 'call_1', isError: false, output: JSON.stringify(output) }] });
    else h.tools(mode === 'error_body' ? { error: 'NEVER-LOG-RAW-ERROR' } : output, mode === 'callId' ? { callId: 'other' } : mode === 'isError' ? { isError: true } : {});
    h.speech();
    assert.equal((await timedOut(h)).checks.successful_search_knowledge, false);
  });
});

test('all three facts need source support: unsupported spoken assertion and partial source coverage fail', async () => {
  const h = setup(); h.tracker.kickoff(); h.retrieval(resultFor(['Private documents refresh hourly.'])); h.speech();
  const receipt = await timedOut(h);
  assert.deepEqual(receipt.checks.supported_facts, ['hourly_refresh']);
});

test('facts from a different report cannot satisfy the fixture', async () => {
  const h = setup(); h.tracker.kickoff(); const data = resultFor();
  for (const passage of data.passages) passage.title = 'Some unrelated report.md';
  h.retrieval(data); h.speech();
  assert.equal((await timedOut(h)).checks.successful_search_knowledge, false);
});

test('a successful read and audio without all spoken facts or a named report does not pass', async (t) => {
  for (const text of ['The XPS Document Sync Verification report says hourly and daily.', 'Documents refresh hourly, reconciliation daily, integrity weekly.']) await t.test(text, async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval(); h.speech(text); await timedOut(h);
  });
});

test('source and speech support 24-hour / seven-day forms and case/punctuation title differences', async () => {
  const h = setup(); h.tracker.kickoff();
  h.retrieval(resultFor(['Private documents every hour; reconciliation 24h; integrity 7-day.']));
  h.speech('According to XPS DOCUMENT SYNC VERIFICATION: private documents every hour, reconciliation twenty-four hours, integrity seven days.');
  assert.equal((await h.tracker.result).status, 'passed');
});

test('the spoken answer must follow the matching authorized retrieval', async () => {
  const h = setup(); h.tracker.kickoff(); h.speech(); h.retrieval();
  assert.equal((await timedOut(h)).checks.completed_assistant_messages, 0);
});

test('a positive acknowledgment is required for the answer, not only an earlier filler', async () => {
  const h = setup(); h.tracker.kickoff(); h.retrieval();
  h.speech('I will check the saved report.', h.initial, 'ack');
  h.speech(SAY, new Handle('followup'), 'answer', { playback: false });
  const receipt = await timedOut(h);
  assert.equal(receipt.checks.report_cited, false);
});

test('zero, interrupted, nonfinite and absent avatar playback cannot pass', async (t) => {
  for (const event of [null, { playbackPosition: 0, interrupted: false }, { playbackPosition: 1, interrupted: true }, { playbackPosition: NaN, interrupted: false }]) await t.test(JSON.stringify(event), async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval();
    if (event) h.session.output.audio.emit('playbackFinished', event);
    h.speech(SAY, h.initial, 'message_1', { playback: false });
    assert.equal((await timedOut(h)).checks.positive_avatar_playbacks, 0);
  });
});

test('split assistant bursts and tool-response speech handles are tracked through completion', async () => {
  const h = setup(); h.tracker.kickoff(); h.retrieval();
  h.speech('The XPS Document Sync Verification report says private documents refresh hourly.', h.initial, 'part_1');
  const next = new Handle('followup');
  h.speech('Full source reconciliation runs daily and integrity checks run weekly.', next, 'part_2');
  const receipt = await h.tracker.result;
  assert.equal(receipt.status, 'passed');
  assert.equal(receipt.checks.successful_speech_handles, 2);
  assert.equal(receipt.checks.completed_assistant_messages, 2);
  assert.equal(receipt.checks.positive_avatar_playbacks, 2);
});

test('completion is mandatory and interrupted/error speech fails even when facts appear', async (t) => {
  await t.test('unfinished', async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval();
    h.session.output.audio.emit('playbackFinished', { playbackPosition: 1, interrupted: false });
    h.session.emit(EVENTS.ConversationItemAdded, { item: { id: 'message_1', type: 'message', role: 'assistant', textContent: SAY, interrupted: false } });
    assert.equal((await timedOut(h)).checks.completed_assistant_messages, 0);
  });
  for (const failure of [true, new Error('NEVER-LOG-SPEECH-ERROR')]) await t.test(String(failure), async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval();
    h.initial.finish([], typeof failure === 'boolean' ? { interrupted: true } : { failure });
    const receipt = await h.tracker.result;
    assert.equal(receipt.reason, 'speech_failed');
    assert.equal(JSON.stringify(receipt).includes('NEVER-LOG'), false);
  });
});

test('startup deadline, premature close, cancellation and fatal error settle and detach', async (t) => {
  for (const mode of ['deadline', 'close', 'cancel', 'error', 'dispose']) await t.test(mode, async () => {
    const h = setup();
    if (mode === 'deadline') h.clock.advance(75000);
    if (mode === 'close') h.session.emit(EVENTS.Close, { reason: 'NEVER-LOG-REASON' });
    if (mode === 'cancel') h.tracker.cancel();
    if (mode === 'error') h.session.emit(EVENTS.Error, { error: { recoverable: false, message: 'NEVER-LOG-ERROR' } });
    if (mode === 'dispose') h.tracker.dispose();
    const receipt = await h.tracker.result;
    assert.equal(receipt.status, 'failed'); assert.equal(h.tracker.kickoff(), false);
    assert.equal(h.clock.count(), 0); assert.equal(h.session.eventNames().length, 0);
    assert.equal(JSON.stringify(receipt).includes('NEVER-LOG'), false);
  });
});

test('synchronous generateReply errors and missing output settle without pending promises', async (t) => {
  await t.test('generate error', async () => {
    const h = setup(); h.session.generateReply = () => { throw new Error('NEVER-LOG-API-ERROR'); };
    assert.equal(h.tracker.kickoff(), false);
    assert.equal((await h.tracker.result).reason, 'question_start_failed');
  });
  await t.test('missing output', async () => {
    const h = setup(); assert.equal(h.tracker.kickoff({ audioOutput: null }), false);
    assert.equal((await h.tracker.result).reason, 'audio_output_missing');
  });
});

test('event and text bounds reject instead of silently passing truncated evidence', async (t) => {
  await t.test('too many passages', async () => {
    const h = setup(); h.tracker.kickoff(); h.tracker.onKnowledgeResult(resultFor(Array(5).fill('hourly daily weekly')));
    assert.equal((await h.tracker.result).reason, 'knowledge_result_limit');
  });
  await t.test('oversized transcript', async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval();
    h.session.emit(EVENTS.ConversationItemAdded, { item: { id: 'large', type: 'message', role: 'assistant', interrupted: false, textContent: 'x'.repeat(12001) } });
    assert.equal((await h.tracker.result).reason, 'assistant_evidence_limit');
  });
  await t.test('malformed tool JSON', async () => {
    const h = setup(); h.tracker.kickoff(); h.tools(resultFor(), { output: '{malformed' });
    assert.equal((await h.tracker.result).reason, 'tool_evidence_invalid');
  });
});

test('observer mutation or failure cannot corrupt the result or leak error text', async () => {
  const h = setup({ onEvidence(entry) { entry.status = 'tampered'; entry.sources.push({ secret: 'NEVER-LOG-OBSERVER' }); throw new Error('NEVER-LOG-OBSERVER'); } });
  h.tracker.kickoff(); h.retrieval(); h.speech();
  const receipt = await h.tracker.result;
  assert.equal(receipt.status, 'passed');
  assert.equal(receipt.observer_error_count, 2);
  assert.equal(JSON.stringify(receipt).includes('NEVER-LOG'), false);
});

test('configuration requires the specific acceptance scope and bounded deadline', () => {
  const s = new EventEmitter(); s.generateReply = () => new Handle();
  const base = { session: s, eventTypes: EVENTS, acceptanceTest: 'knowledge-v1' };
  assert.throws(() => createKnowledgeAcceptance({ ...base, acceptanceTest: undefined }), /scope/);
  assert.throws(() => createKnowledgeAcceptance({ ...base, timeoutMs: 75001 }), /Deadline/);
  assert.throws(() => createKnowledgeAcceptance({ ...base, timeoutMs: 59999 }), /Deadline/);
  assert.throws(() => createKnowledgeAcceptance({ ...base, expectedFacts: [] }), /facts/);
  assert.throws(() => createKnowledgeAcceptance({ ...base, titleWords: [] }), /title/);
  assert.equal(s.eventNames().length, 0);
});

test('an explicitly configured smaller verified fixture may pass without inventing unavailable facts', async () => {
  const h = setup({ expectedFacts: [{ id: 'hourly_refresh', sourceSubjects: ['private documents'], spokenSubjects: ['private documents'], sourceAny: ['hourly'], spokenAny: ['hourly'] }] });
  h.tracker.kickoff(); h.retrieval(resultFor(['Private documents refresh hourly.']));
  h.speech('The XPS Document Sync Verification report says private documents refresh hourly.');
  const receipt = await h.tracker.result;
  assert.equal(receipt.status, 'passed');
  assert.deepEqual(receipt.expected_fact_ids, ['hourly_refresh']);
  assert.equal(JSON.stringify(receipt).includes('daily_reconciliation'), false);
});

test('swapped activity/cadence associations cannot pass despite mentioning all expected words', async (t) => {
  for (const text of [
    'The XPS Document Sync Verification report says document refresh is weekly, full source reconciliation runs hourly, and integrity checks run daily.',
    'Private documents refresh weekly and reconciliation runs hourly and integrity checks run daily. Source: XPS Document Sync Verification.',
    'Private documents refresh weekly reconciliation runs hourly integrity checks run daily. Source: XPS Document Sync Verification.',
  ]) await t.test(text, async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval(); h.speech(text);
    assert.deepEqual((await timedOut(h)).checks.spoken_facts, []);
  });
});

test('negated, uncertain, and contradictory clauses cannot pass', async (t) => {
  for (const text of [
    'Private documents do not refresh hourly. Full source reconciliation is not daily. Integrity checks are not weekly. Source: XPS Document Sync Verification.',
    'Private documents never refresh hourly. Full source reconciliation never runs daily. Integrity checks never run weekly. Source: XPS Document Sync Verification.',
    'Private documents might refresh hourly. Reconciliation might run daily. Integrity checks might run weekly. Source: XPS Document Sync Verification.',
    'Private documents refresh hourly or weekly. Reconciliation daily or hourly. Integrity weekly or daily. Source: XPS Document Sync Verification.',
    `${SAY} Private documents refresh weekly. Full source reconciliation runs hourly. Integrity checks run daily.`,
  ]) await t.test(text, async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval(); h.speech(text);
    assert.deepEqual((await timedOut(h)).checks.spoken_facts, []);
  });
});

test('negated or swapped source claims cannot support a fabricated correct-sounding answer', async (t) => {
  for (const excerpts of [
    ['Private documents refresh weekly.', 'Reconciliation runs hourly.', 'Integrity checks run daily.'],
    ['Private documents never refresh hourly.', 'Reconciliation is not daily.', 'Integrity checks are not weekly.'],
    ['Private documents refresh hourly. Private documents refresh weekly.', 'Reconciliation runs daily. Reconciliation runs hourly.', 'Integrity checks run weekly. Integrity checks run daily.'],
  ]) await t.test(excerpts.join(' '), async () => {
    const h = setup(); h.tracker.kickoff(); h.retrieval(resultFor(excerpts)); h.speech();
    assert.deepEqual((await timedOut(h)).checks.supported_facts, []);
  });
});

for (const [message, expected] of [
  ['the model did not start speaking when asked', 'no_speech_after_10s'],
  ['the session reconnected before the model replied', 'reconnected_before_reply'],
  ['a newer ask superseded this one', 'reply_superseded'],
  ['the session closed before the model replied', 'closed_before_reply'],
  ['the session is closed', 'session_closed'],
  ['the reply was aborted', 'reply_aborted'],
  ['PRIVATE-UNKNOWN-PROVIDER-DETAIL', 'other_sdk_error'],
]) {
  test(`speech failure maps to safe code ${expected}`, async () => {
    const h = setup(); h.tracker.kickoff();
    h.initial.finish([], { failure: new Error(message) });
    const receipt = await h.tracker.result;
    assert.equal(receipt.status, 'failed');
    assert.equal(receipt.speech_failure_code, expected);
    assert.equal(JSON.stringify(receipt).includes(message), false);
  });
}
