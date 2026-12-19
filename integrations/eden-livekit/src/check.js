import { config as loadEnv } from 'dotenv';
import { defaults, loadConfig } from './config.js';

loadEnv({ path: '.env.local', quiet: true });
try {
  const config = loadConfig();
  await import('@livekit/agents');
  const openai = await import('@livekit/agents-plugin-openai');
  const tavus = await import('@livekit/agents-plugin-tavus');
  if (typeof openai.realtime.GPTLiveModel !== 'function' || typeof tavus.AvatarSession !== 'function') {
    throw new Error('Installed SDK is missing a required integration class');
  }
  console.log(JSON.stringify({
    sdkImports: 'passed', mode: 'read-only', voice: config.voice, model: config.model,
    backendModel: config.backendModel, faceId: config.faceId,
    palId: config.palId,
    palSelection: config.palId === defaults.palId ? 'pinned stock LiveKit echo PAL' : 'custom PAL',
    palValidation: 'authenticated echo/livekit validation required at session startup',
    maxSessionSeconds: config.maxSessionSeconds,
    configuration: config.missing.length ? 'incomplete' : 'present (not authenticated or live-tested)',
    missingVariableNames: config.missing, liveCallsMade: false,
  }, null, 2));
} catch {
  console.error('Configuration or SDK validation failed; no live provider call was made.');
  process.exitCode = 1;
}
