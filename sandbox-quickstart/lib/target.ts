import { readFileSync } from 'node:fs';
import { environmentFetch } from './transport.js';

export const TARGET = Object.freeze({
  account: 'xtreme-ai-systems',
  project: 'xps-operator-eden-skye-backend-source-of-truth',
  teamId: 'team_kRZgAZTW6LlJqG3UjuIb8xVi',
  projectId: 'prj_QMvRun62a6U48NhQqaHosK0vSinJ',
  sandboxName: 'my-sandbox-378924',
});

export class QuickstartError extends Error {}

export function assertLinkedTarget(): void {
  let linked: { orgId?: string; projectId?: string; projectName?: string };
  try {
    linked = JSON.parse(readFileSync(new URL('../.vercel/project.json', import.meta.url), 'utf8'));
  } catch {
    throw new QuickstartError('Link this folder to the exact Vercel target before running. See README.md.');
  }
  if (linked.orgId !== TARGET.teamId || linked.projectId !== TARGET.projectId || linked.projectName !== TARGET.project) {
    throw new QuickstartError(`Refusing a different target. Required: ${TARGET.account}/${TARGET.project}.`);
  }
}

export function assertOidcPresent(): void {
  if (!process.env.VERCEL_OIDC_TOKEN) {
    throw new QuickstartError('VERCEL_OIDC_TOKEN is missing. Rerun the exact Vercel link and env pull commands in README.md.');
  }
}

export function credentials() {
  assertLinkedTarget();
  assertOidcPresent();
  // Use only the CLI-issued OIDC token, bound to the verified account/project.
  // Never print it, decode it, persist it in a receipt, or pass it into the VM.
  return { teamId: TARGET.teamId, projectId: TARGET.projectId, token: process.env.VERCEL_OIDC_TOKEN!, fetch: environmentFetch };
}

export function safeError(error: unknown): string {
  if (error instanceof QuickstartError) return error.message;
  const response = error && typeof error === 'object' && 'response' in error ? error.response : undefined;
  const status = response && typeof response === 'object' && 'status' in response ? response.status : undefined;
  if (status === 401) return 'OIDC authentication was rejected or expired. Rerun the exact link and env pull commands once.';
  if (status === 403 || status === 404) return `Access required for ${TARGET.account}/${TARGET.project}. Stop here; do not switch targets.`;
  // SDK errors can include request details. Never log the raw error or cause.
  return `Sandbox request failed${typeof status === 'number' ? ` (HTTP ${status})` : ''}. Inspect provider status without exposing credentials.`;
}
