// 00 — the versioned authority manifest.
// It states what may be done, by whom, for how much, until when. Every later
// boundary cites its manifest_id. Nothing downstream can widen it.
import { sha256 } from "./hash.js";

export const MANIFEST_VERSION = "ub.manifest/1";

const contentOf = (manifest) => {
  const { manifest_id: _ignored, ...content } = manifest ?? {};
  return content;
};

const sorted = (values) => [...(values ?? [])].map((v) => String(v)).sort();

export async function createManifest(input) {
  const content = {
    schema_version: MANIFEST_VERSION,
    tenant: String(input.tenant),
    environment: String(input.environment),
    source: String(input.source),
    operations: sorted(input.operations),
    roles: sorted(input.roles),
    spend_cap_minor: Number(input.spend_cap_minor ?? 0),
    turn_cap: Number(input.turn_cap ?? 0),
    issued_at: String(input.issued_at),
    expires_at: String(input.expires_at),
    rollback: String(input.rollback ?? "restore pinned revision"),
  };
  const manifest_id = `man_${(await sha256(content)).slice(0, 32)}`;
  return Object.freeze({ manifest_id, ...content });
}

const deny = (reason) => ({ allowed: false, reason });

// Checked before any effect. Order matters: a tampered or expired manifest is
// refused before scope is even considered.
export async function checkManifest(manifest, { operation, role = "builder", now = Date.now(), spend_minor = 0, next_cost_minor = 0, turns_used = 0, tenant = "" } = {}) {
  if (!manifest) return deny("MANIFEST_MISSING");
  if (manifest.schema_version !== MANIFEST_VERSION) return deny("MANIFEST_VERSION_UNSUPPORTED");

  const expected = `man_${(await sha256(contentOf(manifest))).slice(0, 32)}`;
  if (expected !== manifest.manifest_id) return deny("MANIFEST_TAMPERED");
  if (tenant && manifest.tenant !== tenant) return deny("MANIFEST_TENANT_MISMATCH");

  const expires = Date.parse(manifest.expires_at);
  if (!Number.isFinite(expires)) return deny("MANIFEST_EXPIRY_INVALID");
  if (now >= expires) return deny("MANIFEST_EXPIRED");

  if (!manifest.operations.includes(String(operation))) return deny("OPERATION_NOT_GRANTED");
  if (manifest.roles.length && !manifest.roles.includes(String(role))) return deny("ROLE_NOT_GRANTED");

  // Stop before the cap is crossed, not after.
  if (spend_minor + next_cost_minor > manifest.spend_cap_minor) return deny("SPEND_CAP_REACHED");
  if (turns_used + 1 > manifest.turn_cap) return deny("TURN_CAP_REACHED");

  return { allowed: true, reason: "", manifest_id: manifest.manifest_id };
}