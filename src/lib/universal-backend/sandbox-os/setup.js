// Durable setup for the sandbox OS: the original intent, the versioned contract, the
// approved packet and the manifest, all written into the one protected database.
// The compiler's draft is recorded as a draft. Nothing here grants authority.
import { buildPacket } from "../intake.js";
import { createManifest } from "../manifest.js";
import { admit, jobIdFor } from "../admission.js";
import {
  latestOf,
  readOnce,
  recordDecision,
  recordEvent,
  versionsOf,
  writeOnce,
  writeVersion,
} from "./memory.js";
import { IDENTITY, INTAKE, MANIFEST_INPUT, OPERATION, SYNTHETIC_RAW, TENANT, WORK_ID } from "./fixtures.js";

const contractBody = (packet, version) => {
  const work = packet.envelope.payload;
  return {
    version,
    work_order_id: work.work_order_id,
    work_order_sha256: packet.envelope.sha256,
    status: work.status,
    execution_performed: work.execution_performed,
    first_unverified_stage: work.first_unverified_stage,
    first_stage: {
      stage_id: work.stages[0]?.stage_id ?? "",
      instructions: work.stages[0]?.instructions ?? [],
    },
    requirements: work.requirements,
    exclusions: work.exclusions,
    outcomes: work.outcomes,
    pass_bar: "one effect, observed and verified, one receipt",
  };
};

export async function initialise({ store, now, raw = SYNTHETIC_RAW }) {
  const manifest = await createManifest(MANIFEST_INPUT);
  const packet = await buildPacket({ raw, intake: INTAKE, identity: IDENTITY, manifest, operation: OPERATION });
  const admission_key = WORK_ID;

  const intent = await writeOnce(store, {
    kind: "intent",
    key: WORK_ID,
    body: {
      raw,
      raw_sha256: packet.raw_sha256,
      admission_key,
      operation: OPERATION,
      tenant: TENANT,
      work_order_id: packet.work_order_id,
    },
    at: now,
  });

  // The original request is preserved. A later run may not quietly replace it.
  if (!intent.created && intent.row.body.raw_sha256 !== packet.raw_sha256) {
    await recordDecision(store, {
      work_id: WORK_ID,
      decision: "refuse_intent_rewrite",
      detail: { stored: intent.row.body.raw_sha256, offered: packet.raw_sha256 },
      at: now,
    });
    return { created: false, reason: "ORIGINAL_INTENT_IMMUTABLE", stored_sha256: intent.row.body.raw_sha256 };
  }

  let contract = latestOf(store, "contract", WORK_ID);
  if (!contract) {
    const written = await writeVersion(store, { kind: "contract", key: WORK_ID, body: contractBody(packet, 1), at: now });
    contract = written.row;
  }

  const manifestRow = await writeOnce(store, { kind: "manifest", key: WORK_ID, body: manifest, at: now });
  const packetRow = await writeOnce(store, { kind: "packet", key: WORK_ID, body: packet, at: now });
  const job_id = await jobIdFor(TENANT, OPERATION, admission_key);

  if (intent.created) {
    await recordDecision(store, {
      work_id: WORK_ID,
      decision: "approved_packet",
      detail: { packet_id: packet.packet_id, manifest_id: manifest.manifest_id, job_id },
      at: now,
    });
    await recordEvent(store, { work_id: WORK_ID, kind: "initialised", detail: { job_id, contract_version: contract.version }, at: now });
  }

  return {
    created: intent.created,
    intent_sha256: intent.sha256,
    work_order_id: packet.work_order_id,
    packet_id: packetRow.row.body.packet_id,
    approved_packet_id: packet.packet_id,
    manifest_id: manifestRow.row.body.manifest_id,
    contract_version: Number(contract.version),
    job_id,
  };
}

// A revised draft is recorded, and then refused at admission: the approved packet for
// an admitted key cannot be swapped for a newer one. Compiler output is not authority.
export async function reviseContract({ store, now }) {
  const manifestRow = readOnce(store, "manifest", WORK_ID);
  const packetRow = readOnce(store, "packet", WORK_ID);
  const intent = readOnce(store, "intent", WORK_ID);
  if (!manifestRow || !packetRow || !intent) return { reason: "NOT_INITIALISED", admitted: false };

  const manifest = manifestRow.body;
  const revised = await buildPacket({
    raw: SYNTHETIC_RAW,
    intake: { ...INTAKE, title: "Sandbox OS unit (revised draft)" },
    identity: IDENTITY,
    manifest,
    operation: OPERATION,
  });

  const prior = versionsOf(store, "contract", WORK_ID).length;
  const contract = await writeVersion(store, { kind: "contract", key: WORK_ID, body: contractBody(revised, prior + 1), at: now });

  const admission = await admit(store, {
    tenant: TENANT,
    operation: OPERATION,
    key: intent.body.admission_key,
    packet: revised,
    manifest,
    now,
  });

  await recordDecision(store, {
    work_id: WORK_ID,
    decision: "revised_draft_refused",
    detail: { contract_version: contract.version, revised_packet_id: revised.packet_id, reason: admission.reason ?? "ADMITTED" },
    at: now,
  });

  return {
    contract_version: contract.version,
    revised_packet_id: revised.packet_id,
    admitted: Boolean(admission.admitted),
    reason: admission.reason ?? "",
    approved_packet_id: packetRow.body.packet_id,
  };
}