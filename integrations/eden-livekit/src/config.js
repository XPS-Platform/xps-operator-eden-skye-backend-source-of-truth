import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export const defaults = Object.freeze({
  faceId: 'rf531072ccc1', voice: 'gleam', model: 'gpt-live-1.1',
  backendModel: 'gpt-6.1-sol', agentName: 'eden-livekit-readonly', maxSessionSeconds: 600,
  // Stock LiveKit echo PAL from the pinned @livekit/agents-plugin-tavus 1.12.0.
  palId: 'pb87e71797da',
});

export function loadConfig(env = process.env) {
  const defaultHost = !env.EDEN_ADMISSION_MODULE;
  const voiceOnly = env.EDEN_VOICE_ONLY === 'true';
  const palId = env.EDEN_TAVUS_PAL_ID?.trim() || defaults.palId;
  const required = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'OPENAI_API_KEY',
    'EDEN_ADMISSION_PUBLIC_KEY'];
  if (!voiceOnly) required.push('TAVUS_API_KEY');
  if (defaultHost || env.EDEN_ADMISSION_MODULE?.replaceAll('\\', '/').endsWith('/base44-adapter.js')) required.push('EDEN_HOST_TOKEN');
  const missing = required.filter((name) => !env[name]?.trim());
  const duration = Number(env.EDEN_MAX_SESSION_SECONDS || defaults.maxSessionSeconds);
  if (!Number.isInteger(duration) || duration < 10 || duration > 900) throw new Error('EDEN_MAX_SESSION_SECONDS must be 10–900');
  if (env.EDEN_ADMISSION_MODULE && !isAbsolute(env.EDEN_ADMISSION_MODULE)) throw new Error('EDEN_ADMISSION_MODULE must be an absolute server-side file path');
  if (env.LIVEKIT_URL) {
    const address = new URL(env.LIVEKIT_URL);
    // The managed service supplies HTTPS. LiveKit's Node SDK maps https: to wss:.
    const managedHttps = env.EDEN_RUNTIME === 'livekit-cloud' && address.protocol === 'https:';
    if (address.username || address.password || address.hash || address.search ||
        (address.protocol !== 'wss:' && !managedHttps)) {
      throw new Error('A secure LiveKit origin is required');
    }
  }
  if (palId === 'p27187c042d4') throw new Error('Use a separate verified echo transport, never the full identity PAL');
  if (env.XPS_BASE_URL) {
    const url = new URL(env.XPS_BASE_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('XPS_BASE_URL must be an HTTPS origin');
    }
  }
  return Object.freeze({
    ...defaults,
    voiceOnly,
    maxSessionSeconds: voiceOnly ? Math.min(duration, 120) : duration,
    faceId: env.TAVUS_FACE_ID || defaults.faceId,
    // An explicit selected ID also prevents the SDK's legacy environment aliases from overriding stock.
    palId,
    voice: env.OPENAI_LIVE_VOICE || defaults.voice,
    model: env.OPENAI_LIVE_MODEL || defaults.model,
    backendModel: env.OPENAI_BACKEND_MODEL || defaults.backendModel,
    baseUrl: env.XPS_BASE_URL || 'https://xps-operator.base44.app',
    publicKey: env.EDEN_ADMISSION_PUBLIC_KEY?.replaceAll('\\n', '\n'),
    admissionModule: env.EDEN_ADMISSION_MODULE || fileURLToPath(new URL('../examples/base44-adapter.js', import.meta.url)),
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
