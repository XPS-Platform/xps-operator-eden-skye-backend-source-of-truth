// 02 — one admission row per tenant+operation+key, written before any acknowledgement.
// Atomicity is the store's guarantee, not this code's hope: insertIfAbsent either
// creates the row or reports the row that already exists. There is no read-then-create.
import { checkManifest } from "./manifest.js";
import { verifyPacket } from "./intake.js";
import { iso, sha256 } from "./hash.js";

export const ADMISSION_VERSION = "ub.admission/1";

export const admissionKey = (tenant, operation, key) => `${tenant}:${operation}:${key}`;

// Stable for the life of the key: the same lane always resolves to the same job,
// whether it is admitted now or recovered after a restart.
export const jobIdFor = async (tenant, operation, key) =>
  `job_${(await sha256(admissionKey(tenant, operation, key))).slice(0, 32)}`;

const deny = (reason, extra = {}) => ({ admitted: false, denied: true, reason, ...extra });

export async function admit(store, { tenant, operation, key, packet, manifest, now = Date.now() }) {
  if (!key) return deny("KEY_REQUIRED");
  if (!packet) return deny("PACKET_REQUIRED");

  const authority = await checkManifest(manifest, { operation, role: "builder", now, tenant });
  if (!authority.allowed) return deny(authority.reason);

  const seal = await verifyPacket(packet);
  if (!seal.valid) return deny(seal.reason);
  if (packet.tenant !== tenant || packet.operation !== operation) return deny("PACKET_SCOPE_MISMATCH");
  if (packet.manifest_id !== manifest.manifest_id) return deny("MANIFEST_MISMATCH");

  const idKey = admissionKey(tenant, operation, key);
  const job_id = await jobIdFor(tenant, operation, key);
  const row = {
    schema_version: ADMISSION_VERSION,
    job_id,
    admission_key: idKey,
    tenant,
    operation,
    key,
    packet_id: packet.packet_id,
    packet_sha256: packet.packet_sha256,
    work_order_id: packet.work_order_id,
    manifest_id: manifest.manifest_id,
    status: "queued",
    lease_owner: "",
    lease_token: 0,
    lease_expires_at: 0,
    attempts: 0,
    checkpoint: null,
    admitted_at: iso(now),
  };

  const result = await store.insertIfAbsent("admission", idKey, row);
  if (result.inserted) return { admitted: true, duplicate: false, job_id, row: result.row };

  if (result.row.packet_sha256 !== packet.packet_sha256) {
    return deny("PACKET_CHANGED_FOR_KEY", { job_id: result.row.job_id });
  }
  return { admitted: false, duplicate: true, job_id: result.row.job_id, row: result.row };
}

export async function readAdmission(store, jobId) {
  return store.findOne("admission", (row) => row.job_id === jobId);
}