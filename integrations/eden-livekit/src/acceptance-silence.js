const CLIENT_EVENT = 'openai_client_event_queued';
const SERVER_EVENT = 'openai_server_event_received';
const MAX_COMMANDS = 16;

function fixedError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

/**
 * Enable provider-supplied silence on the EXISTING, authorized GPTLiveSession.
 * The caller obtains it from session.currentAgent.duplexSession after start and
 * checks instanceof openai.realtime.GPTLiveSession. This helper creates no session,
 * enables no local audio, logs nothing, and never returns wire data or error text.
 *
 * muteInput() returns void. Its emitted client event_id must match the server's
 * session.input_audio.muted client_event_id. That acknowledgment has no `muted`
 * boolean. Multiple IDs can occur when the SDK restores a pre-start mute and
 * subsequently flushes its queued command.
 */
export async function awaitAcceptedSilence(live, { timeoutMs = 10000, signal } = {}) {
  if (!live || typeof live.on !== 'function' || typeof live.off !== 'function' || typeof live.muteInput !== 'function') throw fixedError('silence_session_invalid');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000) throw fixedError('silence_timeout_invalid');
  if (signal && (typeof signal.aborted !== 'boolean' || typeof signal.addEventListener !== 'function' || typeof signal.removeEventListener !== 'function')) throw fixedError('silence_signal_invalid');
  if (signal?.aborted) throw fixedError('silence_aborted');

  return new Promise((resolve, reject) => {
    const commandIds = new Set();
    let settled = false;
    let timer;
    let providerStarted = false;
    try { providerStarted = Boolean(live.sessionId); } catch { reject(fixedError('silence_session_invalid')); return; }

    function finish(code) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      live.off(CLIENT_EVENT, onClient);
      live.off(SERVER_EVENT, onServer);
      live.off('error', onProviderError);
      signal?.removeEventListener('abort', onAbort);
      const sent = commandIds.size > 0;
      commandIds.clear();
      if (code) reject(fixedError(code));
      else resolve(Object.freeze({ provider_started: providerStarted, mute_sent: sent, mute_acknowledged: true }));
    }

    function onClient(event) {
      if (event?.type !== 'session.input_audio.mute') return;
      if (typeof event.event_id !== 'string' || !/^[A-Za-z0-9_-]{1,512}$/.test(event.event_id)) { finish('silence_command_id_invalid'); return; }
      if (!commandIds.has(event.event_id) && commandIds.size >= MAX_COMMANDS) { finish('silence_command_limit'); return; }
      commandIds.add(event.event_id);
    }

    function onServer(event) {
      if (event?.type === 'session.started') providerStarted = true;
      else if (event?.type === 'session.input_audio.muted' && commandIds.has(event.client_event_id)) {
        // A matching accepted command also proves provider startup when attached late.
        providerStarted = true;
        finish();
      } else if (event?.type === 'session.closed') finish('silence_session_closed');
      else if (event?.type === 'error') finish(commandIds.has(event.error?.client_event_id) ? 'silence_command_rejected' : 'silence_provider_error');
    }

    function onAbort() { finish('silence_aborted'); }
    function onProviderError() { finish('silence_provider_error'); }

    // Both wire listeners are installed before the SDK can emit a mute command.
    live.on(CLIENT_EVENT, onClient);
    live.on(SERVER_EVENT, onServer);
    live.on('error', onProviderError);
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => finish('silence_ack_timeout'), timeoutMs);
    if (signal?.aborted) { onAbort(); return; }
    try { live.muteInput(); } catch { finish('silence_command_failed'); }
  });
}
