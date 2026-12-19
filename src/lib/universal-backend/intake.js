// 01 — retain the raw intent, and seal a packet around the real Transformer output.
// The compiler here is the existing one. No model is called: the intake is supplied
// synthetically, which is exactly the boundary a shaped request would arrive at.
// A packet is a draft. It is never permission.
import { compileWorkOrder, verifyWorkOrder } from "../transformer/core.js";
import { sha256 } from "./hash.js";

export const PACKET_VERSION = "ub.packet/1";
export const DRAFT_NOT_PERMISSION = "draft_not_permission";

export async function buildPacket({ raw, intake, identity, manifest, operation }) {
  const raw_text = String(raw ?? "");
  if (!raw_text.trim()) throw new Error("RAW_INTENT_REQUIRED");
  if (!manifest?.manifest_id) throw new Error("MANIFEST_REQUIRED");

  const envelope = await compileWorkOrder(intake, identity);
  const validation = await verifyWorkOrder(envelope);

  const content = {
    schema_version: PACKET_VERSION,
    manifest_id: manifest.manifest_id,
    tenant: manifest.tenant,
    operation: String(operation),
    raw: raw_text,
    raw_sha256: await sha256(raw_text),
    intake_kind: envelope.payload.intake_kind,
    work_order_id: envelope.payload.work_order_id,
    work_order_sha256: envelope.sha256,
    transformer_valid: validation.valid,
    transformer_issues: validation.issues,
    envelope,
    status: DRAFT_NOT_PERMISSION,
  };
  const packet_sha256 = await sha256(content);
  return Object.freeze({ packet_id: `pkt_${packet_sha256.slice(0, 32)}`, ...content, packet_sha256 });
}

// Re-derives the seal. An edited packet fails here, before admission sees it.
export async function verifyPacket(packet) {
  if (!packet || packet.schema_version !== PACKET_VERSION) return { valid: false, reason: "PACKET_VERSION_UNSUPPORTED" };
  const { packet_id: _id, packet_sha256, ...content } = packet;
  if ((await sha256(content)) !== packet_sha256) return { valid: false, reason: "PACKET_SEAL_INVALID" };
  if (content.status !== DRAFT_NOT_PERMISSION) return { valid: false, reason: "DRAFT_TREATED_AS_PERMISSION" };
  if ((await sha256(content.raw)) !== content.raw_sha256) return { valid: false, reason: "RAW_INTENT_ALTERED" };

  const recheck = await verifyWorkOrder(content.envelope);
  if (!recheck.valid) return { valid: false, reason: `WORK_ORDER_INVALID:${recheck.issues.join(",")}` };
  if (content.envelope.sha256 !== content.work_order_sha256) return { valid: false, reason: "WORK_ORDER_SUBSTITUTED" };
  return { valid: true, reason: "" };
}