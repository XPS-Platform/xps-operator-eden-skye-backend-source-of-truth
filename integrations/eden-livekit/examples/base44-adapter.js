// EDEN_ADMISSION_MODULE — point the worker at this file (absolute path).
// It satisfies the worker's adapter contract by calling the XPS Operator host over HTTPS.
// The caller's read token is fetched per call, so revoking a grant stops the next tool call.
const BASE = process.env.XPS_BASE_URL || 'https://xps-operator.base44.app';
const HOST_TOKEN = process.env.EDEN_HOST_TOKEN;

function endpoint(path) {
  if (new URL(BASE).origin !== 'https://xps-operator.base44.app') throw new Error('Unexpected XPS Operator origin');
  if (!HOST_TOKEN) throw new Error('EDEN_HOST_TOKEN is not set');
  return new URL(path, BASE).href;
}

async function post(path, body, signal) {
  const response = await fetch(endpoint(path), {
    method: 'POST',
    redirect: 'error',
    signal,
    headers: { Authorization: `Bearer ${HOST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`XPS host returned HTTP ${response.status}`);
  return response.json();
}

/** Atomic first-claim of the signed grant. Retries from the same job id are idempotent. */
export async function claimAdmission({ grant, jobId }) {
  if (!grant?.jti || !jobId) return false;
  const body = await post('/api/public-routes/eden-claim', { jti: grant.jti, jobId }, AbortSignal.timeout(10000));
  return Boolean(body?.claimed);
}

/** Read access for the current job, re-checked before every tool call. */
export async function resolveCallerAccess({ grant, jobId, signal }) {
  const body = await post(
    '/api/public-routes/eden-access',
    { jti: grant.jti, jobId },
    signal ?? AbortSignal.timeout(10000),
  );
  if (!body) throw new Error('Grant is revoked or expired');
  return body;
}

/** The same claiming job can revoke its grant and remove its room after teardown. */
export async function releaseAdmission({ grant, jobId }) {
  const body = await post('/api/public-routes/eden-release', { jti: grant.jti, jobId }, AbortSignal.timeout(4500));
  if (body?.released !== true) throw new Error('Admission release was not confirmed');
  return true;
}
