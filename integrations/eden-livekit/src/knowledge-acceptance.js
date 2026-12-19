import { createHash } from 'node:crypto';

export const ACCEPTANCE_TEST = 'knowledge-v1';
export const ACCEPTANCE_REPORT = 'XPS-Document-Sync-Verification-2026-12-18.md';
export const ACCEPTANCE_QUESTION = 'Use the saved XPS Document Sync Verification report to explain how often private documents refresh, full source reconciliation runs, and integrity checks run. Name the report.';
export const ACCEPTANCE_INSTRUCTIONS = `${ACCEPTANCE_QUESTION} Use search_knowledge before answering. Start with the search query "document refresh hourly daily weekly schedule" and refine it if needed. When supported, use three separate sentences: "Private documents refresh [frequency]. Full source reconciliation runs [frequency]. Integrity checks run [frequency]." Then name the supporting report and stop speaking. Fill frequencies only from returned evidence. If the source does not support an answer, say so.`;
export const DEFAULT_EXPECTED_FACTS = Object.freeze([
  Object.freeze({ id: 'hourly_refresh', sourceSubjects: Object.freeze(['private documents', 'documents refresh', 'document refresh', 'base44']), spokenSubjects: Object.freeze(['private documents', 'documents refresh', 'document refresh', 'documents are refreshed', 'documents get refreshed', 'documents update']), sourceAny: Object.freeze(['hourly', 'every hour']), spokenAny: Object.freeze(['hourly', 'every hour', 'once an hour']) }),
  Object.freeze({ id: 'daily_reconciliation', sourceSubjects: Object.freeze(['reconciliation', 'reconcile']), spokenSubjects: Object.freeze(['reconciliation', 'reconcile']), sourceAny: Object.freeze(['daily', '24h', '24 hours', '24 hour', 'every day']), spokenAny: Object.freeze(['daily', '24 hours', '24 hour', 'twenty four hours', 'every day', 'once a day']) }),
  Object.freeze({ id: 'weekly_integrity', sourceSubjects: Object.freeze(['integrity']), spokenSubjects: Object.freeze(['integrity']), sourceAny: Object.freeze(['weekly', '7 days', '7 day', 'every week']), spokenAny: Object.freeze(['weekly', '7 days', '7 day', 'seven days', 'every week', 'once a week']) }),
]);

const LIMITS = Object.freeze({ passages: 4, results: 8, messages: 24, transcript: 12000, handles: 32, toolPairs: 16, playbackEvents: 64, toolOutput: 20000 });
const identifier = /^[A-Za-z0-9_-]{1,200}$/;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const normalize = (value) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
const includesPhrase = (text, phrase) => (` ${text} `).includes(` ${phrase} `);
const shortString = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max && ![...value].some((character) => character.codePointAt(0) < 32 || character.codePointAt(0) === 127);

function factsConfig(facts) {
  if (!Array.isArray(facts) || facts.length < 1 || facts.length > 8) throw new TypeError('Expected 1 to 8 configured facts');
  const seen = new Set();
  return facts.map((fact) => {
    if (!fact || !/^[a-z][a-z0-9_]{0,47}$/.test(fact.id ?? '') || seen.has(fact.id)) throw new TypeError('Invalid fact ID');
    seen.add(fact.id);
    const phrases = (items) => {
      if (!Array.isArray(items) || items.length < 1 || items.length > 12 || items.some((item) => !shortString(item, 160))) throw new TypeError('Invalid fact phrases');
      const normalized = items.map(normalize);
      if (normalized.some((item) => !item)) throw new TypeError('Empty fact phrase');
      return normalized;
    };
    return { id: fact.id, sourceSubjects: phrases(fact.sourceSubjects), spokenSubjects: phrases(fact.spokenSubjects), sourceAny: phrases(fact.sourceAny), spokenAny: phrases(fact.spokenAny) };
  });
}

/**
 * A bounded observer for ONE already-authorized, microphone-disabled synthetic session.
 * This helper does not authenticate grants, start/stop providers, enable recording, or
 * provide a normal-user transcript logger. The caller must verify signed admission,
 * start with record:false, disable room/microphone input, and stop its managed session
 * when result settles. Install before session.start; kickoff only after avatar/start.
 *
 * onKnowledgeResult is called only by the actual search_knowledge execute function,
 * after its authorized client.call resolves and before returning the same result.
 * An SDK FunctionToolsExecuted event with a paired successful output must match that
 * callback's canonical passage fingerprint. A callback or preflight read alone fails.
 *
 * Activity/cadence clause checks are bounded fixture assertions, not general semantic
 * evaluation. Negated, uncertain, contradictory and swapped cadence clauses fail.
 * All expected facts must occur in retrieved passages from expectedTitle, then in
 * completed assistant speech after that retrieval, together with the title words.
 * No transcript, excerpt, URL, tool arguments, or raw error enters the receipt.
 */
export function createKnowledgeAcceptance({
  session,
  eventTypes,
  playbackFinishedEvent = 'playbackFinished',
  acceptanceTest,
  expectedFacts = DEFAULT_EXPECTED_FACTS,
  expectedTitle = ACCEPTANCE_REPORT,
  titleWords = ['xps', 'document', 'sync', 'verification'],
  timeoutMs = 75000,
  onEvidence = () => {},
  clock = { now: () => Date.now(), setTimeout, clearTimeout },
} = {}) {
  if (acceptanceTest !== ACCEPTANCE_TEST) throw new TypeError('Signed knowledge-v1 acceptance scope required');
  if (!session || typeof session.on !== 'function' || typeof session.off !== 'function' || typeof session.generateReply !== 'function') throw new TypeError('Invalid session');
  const requiredEvents = ['ConversationItemAdded', 'SpeechCreated', 'FunctionToolsExecuted', 'Error', 'Close'];
  if (!eventTypes || requiredEvents.some((key) => !shortString(eventTypes[key], 80))) throw new TypeError('Missing SDK event names');
  if (!shortString(playbackFinishedEvent, 80) || !shortString(expectedTitle, 256)) throw new TypeError('Invalid playback event or title');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 60000 || timeoutMs > 75000) throw new RangeError('Deadline must be 60000 to 75000 ms');
  if (typeof onEvidence !== 'function' || typeof clock.now !== 'function' || typeof clock.setTimeout !== 'function' || typeof clock.clearTimeout !== 'function') throw new TypeError('Invalid callbacks');
  const facts = factsConfig(expectedFacts);
  const allCadences = [...new Set([...facts, ...factsConfig(DEFAULT_EXPECTED_FACTS)].flatMap((fact) => [...fact.sourceAny, ...fact.spokenAny]))];
  function analyzeFact(text, fact, mode) {
    const subjects = mode === 'source' ? fact.sourceSubjects : fact.spokenSubjects;
    const expected = mode === 'source' ? fact.sourceAny : fact.spokenAny;
    const expectedFamily = new Set([...fact.sourceAny, ...fact.spokenAny]);
    let supports = false;
    let contradicts = false;
    // A simple fixed-format assertion: a task and its cadence must share a clause.
    // Split conjunctions too, so neighboring activities cannot lend each other a cadence.
    const clauses = text.split(/[.!?;,\n]+|\b(?:and|while|whereas|but)\b/iu).map(normalize);
    for (const clause of clauses) {
      if (!subjects.some((subject) => includesPhrase(clause, subject))) continue;
      const found = allCadences.filter((cadence) => includesPhrase(clause, cadence));
      if (!found.length) continue;
      const denied = /\b(?:not|never|no|neither|cannot|can t|don t|doesn t|isn t|wasn t|aren t|won t|or|maybe|perhaps|might|may)\b/u.test(clause);
      if (denied || found.some((cadence) => !expectedFamily.has(cadence))) contradicts = true;
      else if (expected.some((cadence) => includesPhrase(clause, cadence))) supports = true;
    }
    return { supports: supports && !contradicts, contradicts };
  }
  if (!Array.isArray(titleWords) || titleWords.length < 2 || titleWords.length > 12 || titleWords.some((word) => !shortString(word, 64) || !normalize(word))) throw new TypeError('Invalid spoken title words');
  const expectedTitleNormalized = normalize(expectedTitle);
  const normalizedTitleWords = titleWords.map(normalize);
  const beganAt = clock.now();
  if (!Number.isFinite(beganAt)) throw new TypeError('Invalid clock');

  let sequence = 0;
  let kickedOff = false;
  let finished = false;
  let timer;
  let audioOutput;
  let observerErrors = 0;
  let retrievalCallbacks = 0;
  let toolFailures = 0;
  let speechFailureCode = null;
  let playbackEvents = 0;
  let transcriptCharacters = 0;
  let terminalReceipt;
  const ownResults = new Map();
  const successfulOutputs = new Map();
  const proofs = new Map();
  const messages = new Map();
  const handles = new Map();
  const completedMessageIds = new Set();
  const positivePlayback = [];
  const listeners = [];
  let resolveResult;
  const result = new Promise((resolve) => { resolveResult = resolve; });

  function inspectResult(value) {
    if (!value || typeof value !== 'object' || !['ready', 'partial'].includes(value.status) || !Array.isArray(value.passages) || value.passages.length < 1) return null;
    if (value.passages.length > LIMITS.passages) throw new RangeError('passages');
    const canonical = [];
    const safeSources = [];
    const supported = new Set();
    const contradicted = new Set();
    for (const passage of value.passages) {
      if (!passage || !identifier.test(passage.file_id ?? '') || !identifier.test(passage.version_id ?? '') || !/^[A-Za-z0-9_-]{1,32}$/.test(passage.chunk_id ?? '') || !/^[a-f0-9]{64}$/i.test(passage.sha256 ?? '') || !shortString(passage.title, 256) || typeof passage.excerpt !== 'string' || !passage.excerpt.trim() || passage.excerpt.length > 1200 || passage.excerpt.includes('\0')) return null;
      canonical.push([passage.file_id, passage.version_id, passage.chunk_id, passage.sha256.toLowerCase(), passage.title, passage.excerpt]);
      if (normalize(passage.title) !== expectedTitleNormalized) continue;
      for (const fact of facts) {
        const assessment = analyzeFact(passage.excerpt, fact, 'source');
        if (assessment.supports) supported.add(fact.id);
        if (assessment.contradicts) contradicted.add(fact.id);
      }
      safeSources.push({ file_id: passage.file_id, version_id: passage.version_id, chunk_id: passage.chunk_id, sha256: passage.sha256.toLowerCase() });
    }
    canonical.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
    for (const id of contradicted) supported.delete(id);
    return { fingerprint: sha256(JSON.stringify([value.status, canonical])), supported, contradicted, sources: safeSources };
  }

  function state() {
    const support = new Set();
    const contradictions = new Set();
    const sources = new Map();
    let firstReadSequence = Infinity;
    for (const proof of proofs.values()) {
      firstReadSequence = Math.min(firstReadSequence, proof.sequence);
      for (const id of proof.supported) support.add(id);
      for (const id of proof.contradicted) contradictions.add(id);
      for (const source of proof.sources) sources.set(`${source.file_id}:${source.version_id}:${source.chunk_id}`, source);
    }
    for (const id of contradictions) support.delete(id);
    const completedMessages = [...messages.values()].filter((message) => message.sequence > firstReadSequence && message.playbackSequence > firstReadSequence && completedMessageIds.has(message.id));
    const text = completedMessages.map((message) => message.text).join('\n');
    const normalized = normalize(text);
    const spoken = facts.filter((fact) => analyzeFact(text, fact, 'spoken').supports).map((fact) => fact.id);
    const positive = positivePlayback.filter((playback) => playback.sequence > firstReadSequence && completedMessages.some((message) => message.id === playback.messageId));
    return {
      support, text,
      sources: [...sources.values()].sort((a, b) => `${a.file_id}:${a.chunk_id}`.localeCompare(`${b.file_id}:${b.chunk_id}`, 'en')),
      checks: {
        question_started: kickedOff,
        successful_search_knowledge: proofs.size > 0,
        supported_facts: facts.filter((fact) => support.has(fact.id)).map((fact) => fact.id),
        spoken_facts: spoken,
        report_cited: normalizedTitleWords.every((word) => includesPhrase(normalized, word)),
        completed_assistant_messages: completedMessages.length,
        positive_avatar_playbacks: positive.length,
        successful_speech_handles: [...handles.values()].filter((handle) => handle.successful).length,
        outstanding_speech_handles: [...handles.values()].filter((handle) => !handle.done).length,
      },
    };
  }

  function receipt(status, reason) {
    const current = state();
    return {
      event: 'eden_knowledge_acceptance', test: ACCEPTANCE_TEST, status, reason,
      elapsed_ms: Math.max(0, Math.round(clock.now() - beganAt)),
      checks: current.checks,
      expected_fact_ids: facts.map((fact) => fact.id),
      sources: current.sources.map((source) => ({ ...source })),
      assistant_text_sha256: current.text ? sha256(current.text) : null,
      assistant_text_characters: current.text.length,
      retrieval_callback_count: retrievalCallbacks,
      failed_tool_count: toolFailures,
      speech_failure_code: speechFailureCode,
      observer_error_count: observerErrors,
    };
  }

  function notify(value) {
    try {
      const response = onEvidence(structuredClone(value));
      // Observers must never cause an unhandled rejection or expose their raw error.
      if (response && typeof response.then === 'function') response.catch(() => { observerErrors += 1; });
    } catch { observerErrors += 1; }
  }

  function cleanup() {
    if (timer !== undefined) clock.clearTimeout(timer);
    for (const [emitter, event, handler] of listeners) emitter.off(event, handler);
    listeners.length = 0;
    for (const record of handles.values()) record.handle.removeDoneCallback?.(record.callback);
  }

  function settle(status, reason) {
    if (finished) return terminalReceipt;
    finished = true;
    cleanup();
    terminalReceipt = receipt(status, reason);
    notify(terminalReceipt);
    terminalReceipt.observer_error_count = observerErrors;
    // Raw fixture material is intentionally discarded at terminal settlement.
    messages.clear();
    handles.clear();
    completedMessageIds.clear();
    ownResults.clear();
    successfulOutputs.clear();
    resolveResult(structuredClone(terminalReceipt));
    return terminalReceipt;
  }

  function active() {
    if (finished || !kickedOff) return false;
    if (clock.now() - beganAt >= timeoutMs) { settle('failed', 'deadline_exceeded'); return false; }
    sequence += 1;
    return true;
  }

  function evaluate() {
    if (finished) return;
    const { checks } = state();
    if (checks.successful_search_knowledge && checks.supported_facts.length === facts.length && checks.spoken_facts.length === facts.length && checks.report_cited && checks.completed_assistant_messages > 0 && checks.positive_avatar_playbacks > 0 && checks.outstanding_speech_handles === 0) settle('passed', 'knowledge_speech_playback_verified');
  }

  function matchProof(fingerprint) {
    const own = ownResults.get(fingerprint);
    if (own && successfulOutputs.has(fingerprint) && own.sources.length) proofs.set(fingerprint, own);
    evaluate();
  }

  function onKnowledgeResult(value) {
    if (!active()) return false;
    if (++retrievalCallbacks > LIMITS.results) { settle('failed', 'knowledge_result_limit'); return false; }
    let parsed;
    try { parsed = inspectResult(value); } catch { settle('failed', 'knowledge_result_limit'); return false; }
    if (!parsed) return false;
    ownResults.set(parsed.fingerprint, { ...parsed, sequence });
    matchProof(parsed.fingerprint);
    return true;
  }

  function onTools(event) {
    if (!active()) return;
    const calls = event?.functionCalls;
    const outputs = event?.functionCallOutputs;
    if (!Array.isArray(calls) || !Array.isArray(outputs) || calls.length > LIMITS.toolPairs || outputs.length > LIMITS.toolPairs) { settle('failed', 'tool_evidence_invalid'); return; }
    for (let index = 0; index < calls.length; index += 1) {
      const call = calls[index];
      if (call?.name !== 'search_knowledge') continue;
      const output = outputs[index];
      if (!shortString(call.callId, 200) || output?.callId !== call.callId || output.isError !== false) { toolFailures += 1; continue; }
      let value = output.output;
      try {
        if (typeof value === 'string') {
          if (value.length > LIMITS.toolOutput) throw new RangeError('output');
          value = JSON.parse(value);
        }
        const parsed = inspectResult(value);
        if (!parsed) { toolFailures += 1; continue; }
        if (successfulOutputs.size >= LIMITS.results && !successfulOutputs.has(parsed.fingerprint)) throw new RangeError('results');
        successfulOutputs.set(parsed.fingerprint, true);
        matchProof(parsed.fingerprint);
        if (finished) return;
      } catch { settle('failed', 'tool_evidence_invalid'); return; }
    }
  }

  function recordDone(record) {
    if (finished || record.done) return;
    try {
      if (!record.handle.done()) return;
      record.done = true;
      const failure = record.handle.exception();
      record.successful = !record.handle.interrupted && failure === undefined;
      if (!record.successful) {
        const failureCodes = new Map([
          ['the model did not start speaking when asked', 'no_speech_after_10s'],
          ['the session reconnected before the model replied', 'reconnected_before_reply'],
          ['a newer ask superseded this one', 'reply_superseded'],
          ['the session closed before the model replied', 'closed_before_reply'],
          ['the session is closed', 'session_closed'],
          ['the reply was aborted', 'reply_aborted'],
        ]);
        speechFailureCode = record.handle.interrupted ? 'speech_interrupted' : failureCodes.get(failure?.message) || 'other_sdk_error';
        settle('failed', 'speech_failed'); return;
      }
      const items = record.handle.chatItems;
      if (!Array.isArray(items) || items.length > 128) { settle('failed', 'speech_evidence_invalid'); return; }
      if (record.successful) for (const item of items) if (item?.type === 'message' && item.role === 'assistant' && identifier.test(item.id ?? '')) completedMessageIds.add(item.id);
      evaluate();
    } catch { settle('failed', 'speech_evidence_invalid'); }
  }

  function observeHandle(handle) {
    if (!handle || !identifier.test(handle.id ?? '') || typeof handle.done !== 'function' || typeof handle.exception !== 'function' || typeof handle.addDoneCallback !== 'function' || typeof handle.removeDoneCallback !== 'function') { settle('failed', 'speech_handle_invalid'); return; }
    if (handles.has(handle.id)) {
      if (handles.get(handle.id).handle !== handle) settle('failed', 'speech_handle_conflict');
      return;
    }
    if (handles.size >= LIMITS.handles) { settle('failed', 'speech_handle_limit'); return; }
    const record = { handle, done: false, successful: false, callback: null };
    record.callback = () => recordDone(record);
    handles.set(handle.id, record);
    handle.addDoneCallback(record.callback);
    recordDone(record);
  }

  function onSpeech(event) {
    if (active()) observeHandle(event?.speechHandle);
  }

  function onMessage(event) {
    if (!active()) return;
    const item = event?.item;
    if (item?.type !== 'message' || item.role !== 'assistant' || item.interrupted !== false) return;
    if (!identifier.test(item.id ?? '') || typeof item.textContent !== 'string') { settle('failed', 'assistant_evidence_invalid'); return; }
    const text = item.textContent;
    if (!text.trim()) return;
    if (messages.has(item.id)) {
      if (messages.get(item.id).text !== text) settle('failed', 'assistant_message_conflict');
      return;
    }
    if (messages.size >= LIMITS.messages || transcriptCharacters + text.length > LIMITS.transcript || text.includes('\0')) { settle('failed', 'assistant_evidence_limit'); return; }
    transcriptCharacters += text.length;
    const playback = positivePlayback.filter((entry) => entry.messageId === undefined);
    for (const entry of playback) entry.messageId = item.id;
    messages.set(item.id, { id: item.id, text, sequence, playbackSequence: playback.at(-1)?.sequence });
    evaluate();
  }

  function onPlayback(event) {
    if (!active()) return;
    if (++playbackEvents > LIMITS.playbackEvents) { settle('failed', 'playback_event_limit'); return; }
    if (Number.isFinite(event?.playbackPosition) && event.playbackPosition > 0 && event.interrupted === false) positivePlayback.push({ sequence });
    evaluate();
  }

  function bind(emitter, event, handler) {
    emitter.on(event, handler);
    listeners.push([emitter, event, handler]);
  }

  bind(session, eventTypes.ConversationItemAdded, onMessage);
  bind(session, eventTypes.SpeechCreated, onSpeech);
  bind(session, eventTypes.FunctionToolsExecuted, onTools);
  bind(session, eventTypes.Error, (event) => {
    if (!finished && event?.error?.recoverable === false) settle('failed', 'session_error');
  });
  bind(session, eventTypes.Close, () => { if (!finished) settle('failed', 'session_closed'); });
  timer = clock.setTimeout(() => settle('failed', 'deadline_exceeded'), timeoutMs);

  return Object.freeze({
    result,
    onKnowledgeResult,
    kickoff({ audioOutput: output = session.output?.audio } = {}) {
      if (finished || kickedOff) return false;
      if (clock.now() - beganAt >= timeoutMs) { settle('failed', 'deadline_exceeded'); return false; }
      if (!output || typeof output.on !== 'function' || typeof output.off !== 'function') { settle('failed', 'audio_output_missing'); return false; }
      audioOutput = output;
      kickedOff = true;
      bind(audioOutput, playbackFinishedEvent, onPlayback);
      notify(receipt('running', 'fixed_question_started'));
      try {
        const handle = session.generateReply({ instructions: ACCEPTANCE_INSTRUCTIONS });
        if (!finished) observeHandle(handle);
      } catch { settle('failed', 'question_start_failed'); return false; }
      return true;
    },
    cancel() { return settle('failed', 'cancelled'); },
    dispose() { return settle('failed', 'disposed'); },
  });
}
