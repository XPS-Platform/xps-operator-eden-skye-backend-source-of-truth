// Durable memory for the sandbox OS, in the same protected SQLite file the loop uses.
// Intent is written once and can never be replaced. Contracts and decisions are
// append-only versions. Events are append-only. Results and checkpoints are keyed so
// a restart reads them back instead of repeating work.
import { iso, sha256 } from "../hash.js";

export const MEMORY_TABLES = ["memory", "schedule", "control", "checkpoint", "event", "result"];

const memoryKey = (kind, key) => `${kind}/${key}`;

// Write once, ever. A second attempt returns the row that already exists.
export async function writeOnce(store, { kind, key, body, at }) {
  const digest = await sha256(body);
  const row = { kind, key, version: 1, body, sha256: digest, at: iso(at) };
  const result = await store.insertIfAbsent("memory", memoryKey(kind, key), row);
  return { created: result.inserted, row: result.row, sha256: digest };
}

export const readOnce = (store, kind, key) => store.get("memory", memoryKey(kind, key));

export const versionsOf = (store, kind, key) =>
  store
    .list("memory")
    .filter((row) => row.kind === kind && row.key === key)
    .sort((a, b) => Number(a.version) - Number(b.version));

export function latestOf(store, kind, key) {
  const all = versionsOf(store, kind, key);
  return all.length ? all[all.length - 1] : null;
}

// Append the next version. The version number is derived from what is on disk, so a
// later process continues the series rather than restarting it.
export async function writeVersion(store, { kind, key, body, at }) {
  const prior = versionsOf(store, kind, key);
  const digest = await sha256(body);
  let version = prior.length + 1;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const row = {
      kind,
      key,
      version,
      supersedes: prior.length ? Number(prior[prior.length - 1].version) : null,
      body,
      sha256: digest,
      at: iso(at),
    };
    const result = await store.insertIfAbsent("memory", `${memoryKey(kind, key)}/v${version}`, row);
    if (result.inserted) return { created: true, row: result.row, version, sha256: digest };
    version += 1;
  }
  throw new Error("VERSION_CONTENDED");
}

export const recordDecision = (store, { work_id, decision, detail = {}, at }) =>
  writeVersion(store, { kind: "decision", key: work_id, body: { decision, detail, at: iso(at) }, at });

export async function recordEvent(store, { work_id, kind, detail = {}, at }) {
  const base = store.count("event") + 1;
  for (let seq = base; seq < base + 6; seq += 1) {
    const result = await store.insertIfAbsent("event", `event/${String(seq).padStart(6, "0")}`, {
      seq,
      work_id,
      kind,
      detail,
      at: iso(at),
    });
    if (result.inserted) return result.row;
  }
  throw new Error("EVENT_SEQ_CONTENDED");
}

export async function saveCheckpoint(store, workId, body) {
  const key = `checkpoint/${workId}`;
  const existing = store.get("checkpoint", key);
  if (!existing) return (await store.insertIfAbsent("checkpoint", key, { work_id: workId, ...body })).row;
  return (await store.updateIf("checkpoint", key, () => true, body)).row;
}

export const readCheckpoint = (store, workId) => store.get("checkpoint", `checkpoint/${workId}`);

// One result row per effect key: evidence of what the unit produced, kept beside the
// receipt rather than instead of it.
export const saveResult = (store, effectKey, body) =>
  store.insertIfAbsent("result", `result/${effectKey}`, { effect_key: effectKey, ...body });

export async function setControl(store, name, body) {
  const key = `control/${name}`;
  const existing = store.get("control", key);
  if (!existing) return (await store.insertIfAbsent("control", key, { name, ...body })).row;
  return (await store.updateIf("control", key, () => true, body)).row;
}

export const readControl = (store, name) => store.get("control", `control/${name}`);