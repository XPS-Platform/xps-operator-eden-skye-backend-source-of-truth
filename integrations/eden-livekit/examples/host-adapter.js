// Wire this factory into the existing Node server and secret manager. Do not deploy as a public route.
// Import it from EDEN_ADMISSION_MODULE after supplying the authenticated caller resolver and store.
import { createAdmissionHost } from '../src/host.js';

export function buildHostAdapter({ authenticateCaller, store, secrets }) {
  return createAdmissionHost({
    authenticateCaller, store,
    privateKey: secrets.EDEN_ADMISSION_PRIVATE_KEY,
    livekitUrl: secrets.LIVEKIT_URL,
    livekitApiKey: secrets.LIVEKIT_API_KEY,
    livekitApiSecret: secrets.LIVEKIT_API_SECRET,
  });
}
