export class CoreError extends Error {
  constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.name = 'CoreError'; this.code = code; }
}
export function fail(code, detail) { throw new CoreError(code, detail); }
export const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
export const isHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const isId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,159}$/.test(value);
export function requiredText(value, maximum = 4000, name = 'text') {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) fail('INVALID_TEXT', name);
  return value;
}
export function stringList(value, maximum = 100) {
  if (!Array.isArray(value) || value.length > maximum) fail('INVALID_LIST');
  return value.map(v => requiredText(v, 4000));
}
export function assertKeys(value, allowed, required = []) {
  if (!isObject(value) || Object.keys(value).some(k => !allowed.includes(k)) || required.some(k => !Object.hasOwn(value, k))) fail('INVALID_FIELDS');
}
export function canonicalJson(value, depth = 0) {
  if (depth > 50) fail('JSON_TOO_DEEP');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(v => canonicalJson(v, depth + 1)).join(',')}]`;
  if (isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonicalJson(value[k], depth + 1)}`).join(',')}}`;
  }
  fail('NON_JSON_VALUE');
}
export const clone = value => JSON.parse(canonicalJson(value));
export async function sha256(value) {
  if (!globalThis.crypto?.subtle) fail('WEB_CRYPTO_UNAVAILABLE');
  const bytes = new TextEncoder().encode(typeof value === 'string' ? value : canonicalJson(value));
  return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))].map(n => n.toString(16).padStart(2, '0')).join('');
}
export function deepFreeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); }
  return value;
}
export async function seal(payload) { const copy = clone(payload); return deepFreeze({ payload: copy, sha256: await sha256(copy) }); }
export async function assertEnvelope(envelope, schema) {
  assertKeys(envelope, ['payload', 'sha256'], ['payload', 'sha256']);
  if (!isObject(envelope.payload) || !isHash(envelope.sha256) || envelope.payload.schema_version !== schema || await sha256(envelope.payload) !== envelope.sha256) fail('INTEGRITY_MISMATCH');
  return clone(envelope.payload);
}
export function contextIdentity(context) {
  for (const k of ['tenant_id', 'project_id', 'actor_id', 'policy_version']) if (!isId(context?.[k])) fail('TRUSTED_CONTEXT_REQUIRED', k);
  const now = typeof context.now === 'number' ? context.now : Date.parse(context.now);
  if (!Number.isFinite(now)) fail('TRUSTED_CLOCK_REQUIRED');
  return { tenant_id: context.tenant_id, project_id: context.project_id, actor_id: context.actor_id, policy_version: context.policy_version, now, timestamp: new Date(now).toISOString() };
}
export const CONTROL_POLICY = deepFreeze({ schema_version: 'x1.immutable-controls/1', arbitrary_code_evaluation: false, model_output_is_authority: false, self_approval: false, prompt_can_modify_grants: false, external_release_requires_independent_guardian: true, unknown_effect_requires_reconciliation: true });
