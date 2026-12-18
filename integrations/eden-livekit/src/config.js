import { isAbsolute } from 'node:path';

export const defaults = Object.freeze({
  faceId: 'rf531072ccc1', voice: 'gleam', model: 'gpt-live-1.1',
  backendModel: 'gpt-6.1-sol', agentName: 'eden-livekit-readonly', maxSessionSeconds: 600,
});

export function loadConfig(env = process.env) {
  const required = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'OPENAI_API_KEY',
    'TAVUS_API_KEY', 'XPS_BASE_URL', 'EDEN_ADMISSION_PUBLIC_KEY', 'EDEN_ADMISSION_MODULE'];
  const missing = required.filter((name) => !env[name]?.trim());
  const duration = Number(env.EDEN_MAX_SESSION_SECONDS || defaults.maxSessionSeconds);
  if (!Number.isInteger(duration) || duration < 10 || duration > 900) throw new Error('EDEN_MAX_SESSION_SECONDS must be 10–900');
  if (env.EDEN_ADMISSION_MODULE && !isAbsolute(env.EDEN_ADMISSION_MODULE)) throw new Error('EDEN_ADMISSION_MODULE must be an absolute server-side file path');
  if (env.LIVEKIT_URL && new URL(env.LIVEKIT_URL).protocol !== 'wss:') throw new Error('LIVEKIT_URL must use wss://');
  if (env.XPS_BASE_URL) {
    const url = new URL(env.XPS_BASE_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('XPS_BASE_URL must be an HTTPS origin');
    }
  }
  return Object.freeze({
    ...defaults,
    maxSessionSeconds: duration,
    faceId: env.TAVUS_FACE_ID || defaults.faceId,
    // EDEN_TAVUS_PAL_ID deliberately avoids silently inheriting the old app's TAVUS_PAL_ID.
    palId: env.EDEN_TAVUS_PAL_ID || null,
    voice: env.OPENAI_LIVE_VOICE || defaults.voice,
    model: env.OPENAI_LIVE_MODEL || defaults.model,
    backendModel: env.OPENAI_BACKEND_MODEL || defaults.backendModel,
    baseUrl: env.XPS_BASE_URL,
    publicKey: env.EDEN_ADMISSION_PUBLIC_KEY,
    admissionModule: env.EDEN_ADMISSION_MODULE,
    missing,
  });
}

/** A read-only PAL check: never update the owner's existing PAL. */
export async function validatePal({ palId, apiKey, signal, fetchImpl = fetch }) {
  if (!palId) return;
  if (!/^p[a-zA-Z0-9]{6,63}$/.test(palId)) throw new Error('Invalid Tavus PAL ID');
  const response = await fetchImpl(`https://tavusapi.com/v2/pals/${palId}`, {
    method: 'GET', redirect: 'error', signal,
    headers: { 'x-api-key': apiKey, Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Tavus PAL validation returned HTTP ${response.status}`);
  const pal = await response.json();
  if (pal.pipeline_mode !== 'echo' || pal.layers?.transport?.transport_type !== 'livekit') {
    throw new Error('The selected PAL must already use echo mode and LiveKit transport; no change was made');
  }
}
