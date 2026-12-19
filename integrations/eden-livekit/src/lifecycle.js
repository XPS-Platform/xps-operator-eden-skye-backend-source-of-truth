/** Close both providers on success, startup failure, caller departure, and the hard deadline. */
export function manageSession({ avatar, session, startSession, room, maxDurationMs, expiresAtMs = Infinity, onStopping = () => {}, onStopped = () => {} }) {
  const remainingMs = Math.min(maxDurationMs, expiresAtMs - Date.now());
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) throw new Error('Session deadline has elapsed');
  const controller = new AbortController();
  let stopPromise;
  let finished;
  const done = new Promise((resolve) => { finished = resolve; });
  const boundedClose = (callback) => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Provider cleanup timed out')), 5000);
    Promise.resolve().then(callback).then(resolve, reject).finally(() => clearTimeout(timeout));
  });
  let modelClosed = false;
  const closeResources = async () => Promise.allSettled([
    ...(modelClosed ? [] : [boundedClose(() => session.close())]),
    ...(avatar ? [boundedClose(() => avatar.aclose())] : []),
  ]);
  const onModelClosed = () => {
    modelClosed = true;
    void stop('model-session-closed');
  };
  const stop = (reason = 'session-ended') => {
    if (stopPromise) return stopPromise;
    session.off?.('close', onModelClosed);
    controller.abort(new Error(reason));
    onStopping(reason);
    clearTimeout(timer);
    stopPromise = closeResources().then(async (results) => {
      try { await boundedClose(() => onStopped(reason, results.filter((result) => result.status === 'rejected').length)); }
      finally { finished(reason); }
    });
    // A failed cleanup callback must not create an unhandled rejection in event handlers.
    stopPromise.catch(() => {});
    return stopPromise;
  };
  const timer = setTimeout(() => { void stop('session-deadline'); }, remainingMs);
  session.once?.('close', onModelClosed);
  const ready = (async () => {
    try {
      if (avatar) await avatar.start(session, room);
      controller.signal.throwIfAborted();
      await startSession(controller.signal);
      controller.signal.throwIfAborted();
    } catch (error) {
      await stop('startup-failed');
      // A provider may finish starting after the deadline fired; close that late resource too.
      await closeResources();
      throw error;
    }
  })();
  return { ready, stop, done, signal: controller.signal };
}

export function assertPrivateRoom(room, grant, avatarIdentity) {
  const allowed = new Set([grant.identity, avatarIdentity]);
  for (const participant of room.remoteParticipants.values()) {
    if (!allowed.has(participant.identity)) throw new Error('Unexpected participant in private room');
  }
  if (![...room.remoteParticipants.values()].some((person) => person.identity === grant.identity)) {
    throw new Error('Authorized caller is absent');
  }
}
