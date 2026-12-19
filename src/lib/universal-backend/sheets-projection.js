// Google Sheets log projection. A projection, never the record: the durable ledger
// stays authoritative, and this writes one timestamped, redacted, spreadsheet-safe
// row per stable event id.
//
// Disabled by default. With no destination, no transport or enabled !== true it
// returns `disabled`/`refused` and touches nothing. It is pull-based — a caller
// passes the events it already holds — so it starts no queue, timer or scheduler,
// and it imports nothing from the lease, limits or cycle modules. A Sheets outage
// can therefore only lag reporting; it cannot pause, resume, authorise or advance
// sandbox work.
import { iso, sha256 } from "./hash.js";

export const PROJECTION_VERSION = "ub.sheets/1";
export const DEFAULT_SHEET_NAME = "sandbox_log";
export const MAX_RESULT_CHARS = 200;

// Exact column order. Only these fields are ever emitted: prompts, transcripts,
// customer records and anything else on an event are never projected.
export const SHEETS_COLUMNS = Object.freeze([
  "event_id",
  "work_id",
  "step",
  "status",
  "result",
  "evidence_ref",
  "event_started_utc",
  "event_finished_utc",
  "elapsed_ms",
  "first_attempt_at_utc",
  "exported_at_utc",
  "exported_at_eastern",
  "delivery_attempts",
  "projection_version",
]);

const EASTERN = "America/New_York";
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EVIDENCE_ID = /^(job|pkt|rcpt|man|acc|eff|evt|batch)_[A-Za-z0-9]{4,64}$/;
const REOPEN = /^reopen:[a-z0-9_:]+#[0-9a-f]{16}$/;

// The same instant, displayed in Eastern with DST applied. Display only — the
// stored timestamps stay UTC.
export function easternDisplay(isoUtc) {
  const at = Date.parse(String(isoUtc));
  if (!Number.isFinite(at)) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: EASTERN,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).formatToParts(new Date(at));
  const part = (type) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")} ${part("timeZoneName")}`;
}

// Every cell is a literal string. A value that starts with a formula trigger is
// written with a leading apostrophe, so a sheet never evaluates event text.
export function spreadsheetSafe(value, max = 500) {
  const text = String(value ?? "").replace(/\r\n?/g, "\n").replace(CONTROL, " ").slice(0, max);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

// An evidence reference must be an id or a reopen condition; anything else is
// content and is replaced.
export function redactEvidenceRef(value) {
  const text = String(value ?? "").trim();
  if (EVIDENCE_ID.test(text) || REOPEN.test(text)) return text;
  return text ? "[redacted]" : "";
}

// Short, scrubbed, single-line result. Never a payload.
export function redactResult(value) {
  if (value == null) return "";
  const source =
    typeof value === "string"
      ? value
      : String(value?.reason ?? value?.outcome ?? value?.detail ?? "");
  const scrubbed = source
    .replace(/\b(Bearer)\s+[A-Za-z0-9._\-]+/gi, "$1 [redacted]")
    .replace(/\b(sk|pk|rk)[_-][A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/\b[A-Za-z0-9+/=_-]{40,}\b/g, "[redacted]");
  return spreadsheetSafe(scrubbed, MAX_RESULT_CHARS);
}

// Timing is only ever copied or subtracted from observed values. A missing or
// backwards time refuses the event: nothing is estimated.
export function validateEvent(event) {
  if (!event?.event_id) return { valid: false, reason: "MISSING_EVENT_ID" };
  if (!event?.work_id) return { valid: false, reason: "MISSING_WORK_ID" };
  const started = Date.parse(String(event.started_at_utc ?? ""));
  const finished = Date.parse(String(event.finished_at_utc ?? ""));
  if (!Number.isFinite(started)) return { valid: false, reason: "MISSING_EVENT_START" };
  if (!Number.isFinite(finished)) return { valid: false, reason: "MISSING_EVENT_FINISH" };
  if (finished < started) return { valid: false, reason: "NEGATIVE_ELAPSED" };
  return { valid: true, reason: "" };
}

export function buildRow(event, { exported_at_utc, first_attempt_at_utc, delivery_attempts }) {
  const started = Date.parse(String(event.started_at_utc));
  const finished = Date.parse(String(event.finished_at_utc));
  return {
    event_id: spreadsheetSafe(event.event_id, 64),
    work_id: spreadsheetSafe(event.work_id, 64),
    step: spreadsheetSafe(event.step, 120),
    status: spreadsheetSafe(event.status, 40),
    result: redactResult(event.result),
    evidence_ref: redactEvidenceRef(event.evidence_ref),
    event_started_utc: iso(started),
    event_finished_utc: iso(finished),
    elapsed_ms: String(finished - started),
    first_attempt_at_utc: iso(first_attempt_at_utc),
    exported_at_utc: iso(exported_at_utc),
    exported_at_eastern: easternDisplay(exported_at_utc),
    delivery_attempts: String(delivery_attempts),
    projection_version: PROJECTION_VERSION,
  };
}

export function createSheetsProjection({
  enabled = false,
  spreadsheet_id = "",
  sheet_name = DEFAULT_SHEET_NAME,
  transport = null,
  batch_size = 25,
  clock = () => Date.now(),
} = {}) {
  const hasDestination = Boolean(String(spreadsheet_id).trim());
  const hasTransport = Boolean(transport?.appendRows) && Boolean(transport?.readRows);
  const reason = !enabled
    ? "PROJECTION_DISABLED"
    : !hasDestination
      ? "NO_DESTINATION"
      : !hasTransport
        ? "NO_TRANSPORT"
        : "";
  return Object.freeze({
    enabled: Boolean(enabled),
    ready: Boolean(enabled) && hasDestination && hasTransport,
    reason,
    spreadsheet_id: String(spreadsheet_id),
    sheet_name: String(sheet_name || DEFAULT_SHEET_NAME),
    batch_size: Math.max(1, Number(batch_size) || 25),
    transport,
    clock,
  });
}

const summary = (status, reason = "", extra = {}) => ({
  status,
  reason,
  written: 0,
  skipped: 0,
  attempts: 0,
  refused: [],
  lagging: [],
  exported_at_utc: "",
  ...extra,
});

async function appendOnce(projection, rows) {
  try {
    const result = await projection.transport.appendRows({
      sheet_name: projection.sheet_name,
      columns: SHEETS_COLUMNS,
      rows,
    });
    if (result && result.ok === false) {
      return { ok: false, ambiguous: result.ambiguous === true, reason: String(result.reason ?? "WRITE_REJECTED") };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, ambiguous: error?.ambiguous === true, reason: String(error?.message ?? "WRITE_FAILED").slice(0, 120) };
  }
}

export async function projectEvents(store, projection, { events = [], now } = {}) {
  if (!projection?.enabled) return summary("disabled", projection?.reason || "PROJECTION_DISABLED");
  if (!projection.ready) return summary("refused", projection.reason || "PROJECTION_NOT_READY");

  const observe = typeof now === "function" ? now : () => projection.clock();
  const refused = [];
  const seen = new Set();
  const pending = [];
  let skipped = 0;

  for (const event of events) {
    const check = validateEvent(event);
    if (!check.valid) {
      refused.push({ event_id: String(event?.event_id ?? ""), reason: check.reason });
      continue;
    }
    if (seen.has(event.event_id)) {
      skipped += 1;
      continue;
    }
    seen.add(event.event_id);
    const prior = await store.get("sheet_projection", event.event_id);
    if (prior?.status === "delivered") {
      skipped += 1;
      continue;
    }
    pending.push({ event, prior });
  }

  const exported_at_utc = iso(observe());
  const lagging = [];
  let written = 0;
  let attempts = 0;

  for (let index = 0; index < pending.length; index += projection.batch_size) {
    const batch = pending.slice(index, index + projection.batch_size);
    const prepared = [];

    for (const { event, prior } of batch) {
      // The first attempt is observed once and kept; a retry never rewrites it.
      const first_attempt_at = prior?.first_attempt_at_utc ? Date.parse(prior.first_attempt_at_utc) : observe();
      const delivery_attempts = Number(prior?.delivery_attempts ?? 0) + 1;
      await store.insertIfAbsent("sheet_projection", event.event_id, {
        event_id: event.event_id,
        work_id: event.work_id,
        status: "pending",
        first_attempt_at_utc: iso(first_attempt_at),
        delivery_attempts,
        projection_version: PROJECTION_VERSION,
      });
      await store.updateIf("sheet_projection", event.event_id, (row) => row.status !== "delivered", {
        delivery_attempts,
        last_attempt_at_utc: exported_at_utc,
      });
      prepared.push({
        event,
        row: buildRow(event, { exported_at_utc, first_attempt_at_utc: first_attempt_at, delivery_attempts }),
      });
    }

    attempts += 1;
    let outcome = await appendOnce(projection, prepared.map((entry) => entry.row));
    let reconciled = false;

    // Ambiguous write: the sheet may already hold it. Read back before any retry.
    if (!outcome.ok && outcome.ambiguous) {
      const observed = await projection.transport
        .readRows({ sheet_name: projection.sheet_name })
        .catch(() => null);
      const present = new Set((observed?.rows ?? []).map((row) => String(row.event_id)));
      const missing = prepared.filter((entry) => !present.has(entry.event.event_id));
      reconciled = missing.length < prepared.length;
      if (missing.length === 0) {
        outcome = { ok: true, reconciled: true };
      } else {
        attempts += 1;
        outcome = await appendOnce(projection, missing.map((entry) => entry.row));
        if (!outcome.ok) lagging.push(...missing.map((entry) => entry.event.event_id));
      }
    }

    if (!outcome.ok) {
      if (!lagging.length) lagging.push(...prepared.map((entry) => entry.event.event_id));
      continue;
    }

    const batch_id = `batch_${(await sha256(prepared.map((entry) => entry.event.event_id).join("|"))).slice(0, 24)}`;
    await store.insertIfAbsent("sheet_batches", batch_id, {
      batch_id,
      event_ids: prepared.map((entry) => entry.event.event_id),
      status: "delivered",
      reconciled,
      exported_at_utc,
      attempts,
      projection_version: PROJECTION_VERSION,
    });

    for (const entry of prepared) {
      await store.updateIf("sheet_projection", entry.event.event_id, () => true, {
        status: "delivered",
        exported_at_utc,
        exported_at_eastern: entry.row.exported_at_eastern,
        batch_id,
      });
    }
    written += prepared.length;
  }

  return {
    status: lagging.length ? "lagging" : "ok",
    reason: lagging.length ? "DESTINATION_LAGGING" : "",
    written,
    skipped,
    attempts,
    refused,
    lagging,
    exported_at_utc,
  };
}