import { z } from 'zod';
import { validateCallerAccess } from './admission.js';

export const inputSchemas = Object.freeze({
  agent_brief: z.object({}).strict(),
  search_knowledge: z.object({query:z.string().trim().min(2).max(240),limit:z.number().int().min(1).max(4).default(4)}).strict(),
  list_templates: z.object({
    q: z.string().max(120).optional(),
    category: z.string().max(80).optional(),
    limit: z.number().int().min(1).max(20).default(10),
  }).strict(),
});
// Token-gated routes: the opaque per-session token is the only credential presented.
const routes = Object.freeze({
  agent_brief: '/api/public-routes/eden-read/agent-brief',
  search_knowledge: '/api/public-routes/eden-read/knowledge',
  list_templates: '/api/public-routes/eden-read/templates',
});
const short = (value, length = 500) => typeof value === 'string' ? value.slice(0, length) : '';

function safeSummary(tool, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Unexpected XPS response');
  if (tool === 'search_knowledge') {
    const states = ['ready', 'partial', 'no_results', 'source_unavailable'];
    if (!states.includes(body.status) || !Array.isArray(body.passages) || body.passages.length > 4) throw new Error('Invalid knowledge result');
    const count = (key) => Number.isSafeInteger(body.coverage?.[key]) && body.coverage[key] >= 0 ? body.coverage[key] : 0;
    return {
      status: body.status, index_version: short(body.index_version, 80), retrieved_at: short(body.retrieved_at, 40),
      coverage: Object.fromEntries(['catalog_documents','indexed_documents','pending_documents','unsupported_documents','excluded_stale_matches','verified_sources'].map((key) => [key,count(key)])),
      passages: body.passages.map((item) => {
        if (!/^[A-Za-z0-9_-]{1,200}$/.test(item.file_id || '') || !/^[a-f0-9]{64}$/i.test(item.sha256 || '')) throw new Error('Invalid knowledge provenance');
        return { file_id: item.file_id, version_id: short(item.version_id, 200), source_version: short(item.source_version, 256),
          title: short(item.title, 256), chunk_id: short(item.chunk_id, 16), section: short(item.section, 160),
          excerpt: short(item.excerpt, 1200), sha256: item.sha256,
          source_modified_at: short(item.source_modified_at, 40), captured_at: short(item.captured_at, 40), indexed_at: short(item.indexed_at, 40),
          source_url: 'https://drive.google.com/file/d/' + encodeURIComponent(item.file_id) + '/view' };
      }),
    };
  }
  if (tool === 'agent_brief') {
    return {
      name: short(body.name, 100), role: short(body.role, 300), greeting: short(body.greeting),
      // Deliberately omit owner memory, contact details, system instructions, and playbooks.
      workspace: {
        templates: Number.isFinite(body.workspace?.templates) ? body.workspace.templates : null,
        apps: Number.isFinite(body.workspace?.apps) ? body.workspace.apps : null,
      },
    };
  }
  return {
    count: Number.isFinite(body.count) ? body.count : 0,
    templates: (Array.isArray(body.templates) ? body.templates : []).slice(0, 20).map((item) => ({
      id: short(item?.id, 100), name: short(item?.name, 160), category: short(item?.category, 80),
      description: short(item?.description, 600), status: short(item?.status, 40),
      tags: (Array.isArray(item?.tags) ? item.tags : []).slice(0, 8).map((tag) => short(tag, 40)),
    })),
  };
}

async function limitedJson(response) {
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Expected JSON from XPS');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty XPS response');
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 65536) throw new Error('XPS response exceeds 64 KiB');
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

/** Only existing authenticated GET routes are callable; no generic bridge is used. */
export function createReadonlyClient({ baseUrl, grant, resolveCallerAccess, assertRoom, signal, fetchImpl = fetch }) {
  const origin = new URL(baseUrl);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/') {
    throw new Error('XPS_BASE_URL must be an HTTPS origin without a path');
  }
  if (typeof resolveCallerAccess !== 'function' || typeof assertRoom !== 'function') {
    throw new Error('Caller resolver and room guard are required');
  }
  return {
    async call(tool, rawArgs = {}) {
      if (!Object.hasOwn(routes, tool) || !grant.tools.includes(tool)) throw new Error('Read tool is not authorized');
      const args = inputSchemas[tool].parse(rawArgs);
      signal?.throwIfAborted();
      assertRoom();
      const timeoutSignal = AbortSignal.timeout(tool === 'search_knowledge' ? 15000 : 10000);
      const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
      const access = validateCallerAccess(grant, await resolveCallerAccess({ grant, signal: requestSignal }));
      if (!access.tools.includes(tool)) throw new Error('Read tool scope was revoked');
      assertRoom();
      const url = new URL(routes[tool], origin);
      for (const [key, value] of Object.entries(args)) url.searchParams.set(key, String(value));
      let response;
      try {
        response = await fetchImpl(url, {
          method: 'GET', redirect: 'error', signal: requestSignal,
          headers: { Authorization: `Bearer ${access.accessToken}`, Accept: 'application/json' },
        });
      } catch {
        throw new Error('XPS read request failed');
      }
      if (!response.ok) throw new Error(`XPS read request returned HTTP ${response.status}`);
      const result = safeSummary(tool, await limitedJson(response));
      signal?.throwIfAborted();
      assertRoom();
      const currentAccess = validateCallerAccess(grant, await resolveCallerAccess({ grant, signal: requestSignal }));
      requestSignal.throwIfAborted();
      assertRoom();
      if (!currentAccess.tools.includes(tool)) throw new Error('Read tool scope was revoked');
      return result;
    },
  };
}
