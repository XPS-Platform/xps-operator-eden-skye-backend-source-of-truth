/**
 * SDK v3 supplies a direct undici dispatcher, which ignores Node's configured
 * environment proxy. The public fetch hook lets restricted corporate/CI hosts
 * keep their existing proxy when NODE_USE_ENV_PROXY=1 is explicitly enabled.
 * This affects host-to-Vercel API calls, never the generated-code VM policy.
 */
export const environmentFetch: typeof globalThis.fetch = (input, options) => {
  if (process.env.NODE_USE_ENV_PROXY !== '1') return globalThis.fetch(input, options);
  const request = { ...options } as RequestInit & { dispatcher?: unknown };
  delete request.dispatcher;
  return globalThis.fetch(input, request);
};
