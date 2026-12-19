// Fixture tests for the Google Sheets projection. No network, no credentials, no
// live sheet: the transport is a local object that records what it was asked to do.
// Run: node --import ./test/helpers/register.mjs --test test/sheets-projection.test.js
import test from "node:test";
import assert from "node:assert/strict";

import { createStore } from "./fixtures/local-store.js";
import {
  SHEETS_COLUMNS,
  createSheetsProjection,
  easternDisplay,
  projectEvents,
  redactResult,
  spreadsheetSafe,
} from "../src/lib/universal-backend/sheets-projection.js";

const SHEET = "sandbox_log";
const T0 = Date.parse("2026-12-19T13:00:00.000Z");
const T1 = Date.parse("2026-12-19T13:00:02.500Z");

const event = (over = {}) => ({
  event_id: "evt_0001abcd",
  work_id: "work-01",
  step: "S9 checkpoint",
  status: "done",
  result: "checkpoint saved",
  evidence_ref: "pkt_9f2c1a4b",
  started_at_utc: "2026-12-19T13:00:00.000Z",
  finished_at_utc: "2026-12-19T13:00:02.500Z",
  ...over,
});

// A local stand-in for the Sheets API. `ambiguous` means the write may have landed:
// the rows are kept, then the call throws as a timeout would.
function fixtureTransport({ offline = false, failWrites = 0, ambiguousWrites = 0, appendOnAmbiguous = true } = {}) {
  const rows = [];
  let writes = 0;
  let ambiguousLeft = ambiguousWrites;
  let failLeft = failWrites;
  return {
    rows,
    writes: () => writes,
    async appendRows({ rows: incoming }) {
      if (offline) {
        const error = new Error("SHEETS_UNAVAILABLE");
        error.code = "UNAVAILABLE";
        throw error;
      }
      writes += 1;
      if (failLeft > 0) {
        failLeft -= 1;
        const error = new Error("SHEETS_500");
        error.code = "SERVER_ERROR";
        throw error;
      }
      if (ambiguousLeft > 0) {
        ambiguousLeft -= 1;
        if (appendOnAmbiguous) rows.push(...incoming.map((row) => ({ ...row })));
        const error = new Error("TIMEOUT_AFTER_WRITE");
        error.ambiguous = true;
        throw error;
      }
      rows.push(...incoming.map((row) => ({ ...row })));
      return { ok: true, appended: incoming.length };
    },
    async readRows() {
      if (offline) {
        const error = new Error("SHEETS_UNAVAILABLE");
        error.code = "UNAVAILABLE";
        throw error;
      }
      return { ok: true, rows: rows.map((row) => ({ ...row })) };
    },
  };
}

const enabled = (transport, over = {}) =>
  createSheetsProjection({ enabled: true, spreadsheet_id: "sheet-fixture-01", sheet_name: SHEET, transport, ...over });

test("disabled by default: no destination, no transport, nothing touched", async (t) => {
  const store = createStore();
  const off = createSheetsProjection();
  const result = await projectEvents(store, off, { events: [event()] });

  t.diagnostic(`expected=disabled actual=${result.status}`);
  assert.equal(off.enabled, false);
  assert.equal(off.ready, false);
  assert.equal(off.reason, "PROJECTION_DISABLED");
  assert.equal(result.status, "disabled");
  assert.equal(await store.count("sheet_projection"), 0);

  // Enabled but with no destination (the XPS knowledge index is not a log destination).
  const transport = fixtureTransport();
  const noSheet = await projectEvents(store, enabled(transport, { spreadsheet_id: "" }), { events: [event()] });
  t.diagnostic(`expected=refused/NO_DESTINATION actual=${noSheet.status}/${noSheet.reason}`);
  assert.equal(noSheet.status, "refused");
  assert.equal(noSheet.reason, "NO_DESTINATION");
  assert.equal(transport.writes(), 0);
  assert.equal(await store.count("sheet_projection"), 0);
});

test("duplicate delivery projects one row per stable event id", async (t) => {
  const store = createStore();
  const transport = fixtureTransport();
  const projection = enabled(transport);

  const first = await projectEvents(store, projection, { events: [event(), event()] });
  const second = await projectEvents(store, projection, { events: [event()] });

  t.diagnostic(`expected=1 row actual=${transport.rows.length} rows`);
  assert.equal(first.written, 1);
  assert.equal(second.written, 0);
  assert.equal(second.skipped, 1);
  assert.equal(transport.rows.length, 1);
  assert.equal(await store.count("sheet_projection"), 1);
  assert.equal((await store.get("sheet_projection", "evt_0001abcd")).status, "delivered");
});

test("late events keep their original times; a retry time is recorded separately", async (t) => {
  const store = createStore();
  const older = event({ event_id: "evt_0001aaaa", started_at_utc: "2026-12-19T09:00:00.000Z", finished_at_utc: "2026-12-19T09:00:04.000Z" });
  const newer = event({ event_id: "evt_0001bbbb", started_at_utc: "2026-12-19T12:00:00.000Z", finished_at_utc: "2026-12-19T12:00:01.000Z" });

  // First attempt at 14:00 fails outright; the retry at 14:05 succeeds.
  const failing = fixtureTransport({ failWrites: 1 });
  const late = await projectEvents(store, enabled(failing), { events: [newer, older], now: () => T0 + 3600_000 });
  const transport = fixtureTransport();
  const retry = await projectEvents(store, enabled(transport), { events: [newer, older], now: () => T0 + 3900_000 });

  const row = transport.rows.find((entry) => entry.event_id === "evt_0001aaaa");
  t.diagnostic(
    `expected=event 09:00:00Z first attempt ${new Date(T0 + 3600_000).toISOString()} exported ${new Date(T0 + 3900_000).toISOString()} actual=${row.event_started_utc} ${row.first_attempt_at_utc} ${row.exported_at_utc}`,
  );
  assert.equal(late.status, "lagging");
  assert.equal(late.written, 0);
  assert.equal(retry.written, 2);
  assert.equal(transport.rows.filter((entry) => entry.event_id === "evt_0001aaaa").length, 1);
  assert.equal(row.event_started_utc, "2026-12-19T09:00:00.000Z");
  assert.equal(row.event_finished_utc, "2026-12-19T09:00:04.000Z");
  assert.equal(row.elapsed_ms, "4000");
  assert.equal(row.first_attempt_at_utc, "2026-12-19T14:00:00.000Z");
  assert.equal(row.exported_at_utc, "2026-12-19T14:05:00.000Z");
  assert.equal(row.delivery_attempts, "2");
});

test("partial write and timeout: read back before any retry, never a duplicate row", async (t) => {
  const store = createStore();
  const transport = fixtureTransport({ ambiguousWrites: 1 });
  const projection = enabled(transport, { batch_size: 1 });

  const first = event({ event_id: "evt_0001cccc", step: "S12 deliver" });
  const second = event({ event_id: "evt_0001dddd", step: "S13 reconcile" });
  const result = await projectEvents(store, projection, { events: [first, second], now: () => T0 + 600_000 });

  const ids = transport.rows.map((row) => row.event_id);
  t.diagnostic(`expected=2 distinct rows actual=${ids.join(",")} status=${result.status}`);
  assert.equal(result.status, "ok");
  assert.equal(result.written, 2);
  assert.equal(transport.rows.length, 2);
  assert.equal(new Set(ids).size, 2);
  const batch = await store.findOne("sheet_batches", (row) => row.event_ids.includes("evt_0001cccc"));
  assert.equal(batch.reconciled, true);
  assert.equal((await store.get("sheet_projection", "evt_0001cccc")).status, "delivered");
});

test("unavailable destination lags reporting and changes no sandbox state", async (t) => {
  const store = createStore();
  await store.insertIfAbsent("admission", "xps:prepare_checklist:lane-a", {
    job_id: "job_aaaabbbbccccdddd",
    status: "queued",
    lease_token: 0,
    lease_expires_at: 0,
  });

  const offline = fixtureTransport({ offline: true });
  const down = await projectEvents(store, enabled(offline), { events: [event()], now: () => T0 + 60_000 });

  t.diagnostic(`expected=lagging + lane queued actual=${down.status} + ${(await store.findOne("admission", (row) => row.job_id === "job_aaaabbbbccccdddd")).status}`);
  assert.equal(down.status, "lagging");
  assert.equal(down.written, 0);
  assert.deepEqual(down.lagging, ["evt_0001abcd"]);
  assert.equal((await store.get("sheet_projection", "evt_0001abcd")).status, "pending");
  assert.equal((await store.findOne("admission", (row) => row.job_id === "job_aaaabbbbccccdddd")).status, "queued");
  assert.equal(await store.count("receipts"), 0);

  // Reporting catches up later; the event is still projected exactly once.
  const healthy = fixtureTransport();
  const caughtUp = await projectEvents(store, enabled(healthy), { events: [event()], now: () => T0 + 120_000 });
  t.diagnostic(`expected=1 row on recovery actual=${healthy.rows.length} row(s), written=${caughtUp.written}`);
  assert.equal(caughtUp.status, "ok");
  assert.equal(caughtUp.written, 1);
  assert.equal(healthy.rows.length, 1);
  assert.equal((await store.findOne("admission", (row) => row.job_id === "job_aaaabbbbccccdddd")).status, "queued");
});

test("Eastern display applies DST, including both 2026 boundaries", async (t) => {
  const cases = [
    ["2026-01-15T14:30:00.000Z", "2026-01-15 09:30:00 EST"],
    ["2026-07-15T14:30:00.000Z", "2026-07-15 10:30:00 EDT"],
    ["2026-03-08T06:59:00.000Z", "2026-03-08 01:59:00 EST"],
    ["2026-03-08T07:00:00.000Z", "2026-03-08 03:00:00 EDT"],
    ["2026-11-01T05:59:00.000Z", "2026-11-01 01:59:00 EDT"],
    ["2026-11-01T06:00:00.000Z", "2026-11-01 01:00:00 EST"],
  ];
  for (const [utc, expected] of cases) {
    const actual = easternDisplay(utc);
    t.diagnostic(`${utc} expected=${expected} actual=${actual}`);
    assert.equal(actual, expected);
  }
});

test("event text is written as a literal, never as a formula", async (t) => {
  const store = createStore();
  const transport = fixtureTransport();
  const hostile = event({
    event_id: "evt_0001eeee",
    step: "+SUM(A1:A9)",
    result: '=IMPORTXML("http://example.test","//x") Bearer abc.def.ghi sk_live_1234567890',
    evidence_ref: "=HYPERLINK(\"http://example.test\")",
  });

  const result = await projectEvents(store, enabled(transport), { events: [hostile], now: () => T0 + 300_000 });
  const row = transport.rows[0];
  t.diagnostic(`expected='=IMPORTXML... actual=${row.result.slice(0, 24)}... evidence=${row.evidence_ref}`);
  assert.equal(result.status, "ok");
  assert.ok(row.result.startsWith("'="), "result must be quoted as a literal");
  assert.equal(row.result.includes("Bearer abc.def.ghi"), false);
  assert.equal(row.result.includes("sk_live_1234567890"), false);
  assert.ok(row.step.startsWith("'+"), "step must be quoted as a literal");
  assert.equal(row.evidence_ref, "[redacted]");
  assert.deepEqual(Object.keys(row), [...SHEETS_COLUMNS]);
  assert.equal(redactResult({ reason: "ok", prompt: "a customer's transcript" }), "ok");
  assert.equal(spreadsheetSafe("@import"), "'@import");
});

test("timing is never invented: a missing or backwards time refuses the event", async (t) => {
  const store = createStore();
  const transport = fixtureTransport();
  const projection = enabled(transport);

  const result = await projectEvents(store, projection, {
    events: [
      event({ event_id: "evt_0001ffff", finished_at_utc: "" }),
      event({ event_id: "evt_0002aaaa", started_at_utc: "2026-12-19T13:00:05.000Z", finished_at_utc: "2026-12-19T13:00:01.000Z" }),
    ],
    now: () => T1,
  });

  t.diagnostic(`expected=MISSING_EVENT_FINISH,NEGATIVE_ELAPSED actual=${result.refused.map((entry) => entry.reason).join(",")}`);
  assert.equal(result.status, "ok");
  assert.equal(result.written, 0);
  assert.equal(transport.writes(), 0);
  assert.deepEqual(
    result.refused.map((entry) => entry.reason),
    ["MISSING_EVENT_FINISH", "NEGATIVE_ELAPSED"],
  );
  assert.equal(await store.count("sheet_projection"), 0);
});