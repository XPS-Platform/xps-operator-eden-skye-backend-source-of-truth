// The continuous, checkpointed cycle: pick the next eligible lane, run one bounded
// step, heal one recoverable fault, archive what cannot be healed, and pick again.
// It is bounded by the immutable stop controls and the manifest, never by silence.
// Routine operation needs no human; an owner-only gate holds one lane and no more.
import { admit } from "./admission.js";
import { runLoop } from "./loop.js";
import { reconcile } from "./outbox.js";
import { archive } from "./limits.js";
import { attemptRepair } from "./repair.js";
import { checkStopControls, holdForOwner, isEligible, reopenCondition } from "./governance.js";
import { iso, sha256 } from "./hash.js";

const HELD_STATUSES = ["JOB_PAUSED", "JOB_CANCELLED", "JOB_AWAITING_OWNER"];
const SETTLED = ["done", "archived_blocked", "awaiting_owner", "cancelled", "expired"];

async function laneRows(store, lanes) {
  const rows = await store.list("admission");
  const byJob = new Map(rows.map((row) => [row.job_id, row]));
  return lanes
    .map((lane) => ({ lane, row: byJob.get(lane.job_id) ?? null }))
    .filter((entry) => entry.row);
}

const runLaneTests = async (lane) => (typeof lane.test === "function" ? Boolean(await lane.test()) : true);

export async function runCycle({
  store,
  writer_id,
  work_id,
  manifest,
  lanes = [],
  controls,
  verifier,
  clock = () => Date.now(),
  worker_id = "worker-1",
}) {
  store.assertWriter(writer_id);
  const now = () => clock();
  const cycleKey = String(work_id);

  // The cycle's own durable checkpoint. A restart resumes this same row.
  await store.insertIfAbsent("cycles", cycleKey, {
    work_id: cycleKey,
    manifest_id: manifest?.manifest_id ?? "",
    writer_id,
    started_at: iso(now()),
    steps: 0,
    events: [],
  });

  const record = async (event) => {
    const cycle = await store.get("cycles", cycleKey);
    const events = [...(cycle?.events ?? []), { ...event, at: iso(now()) }];
    await store.updateIf("cycles", cycleKey, () => true, {
      events,
      steps: events.filter((entry) => entry.kind === "step").length,
      updated_at: iso(now()),
    });
  };

  const assess = async (list) => {
    const rows = await laneRows(store, list);
    const receipts = await store.list("receipts");
    return {
      rows,
      done: rows.filter(({ row }) => row.status === "done" && receipts.some((entry) => entry.job_id === row.job_id && entry.acceptance === "pass")),
      archived: rows.filter(({ row }) => row.status === "archived_blocked"),
      awaiting: rows.filter(({ row }) => row.status === "awaiting_owner"),
      expired: rows.filter(({ row }) => row.status === "expired"),
      pending: rows.filter(({ row }) => !SETTLED.includes(row.status)),
    };
  };

  // Stop controls are checked before launch, before anything is admitted.
  const launch = checkStopControls(controls, { manifest, steps: 0, now: now() });
  if (launch.stop) {
    await record({ kind: "stopped", reason: launch.reason, phase: "before_launch" });
    return {
      work_id: cycleKey,
      ran: false,
      steps: 0,
      events: (await store.get("cycles", cycleKey))?.events ?? [],
      acceptance: { status: "stopped", reason: launch.reason, receipt_id: null, completed: 0, archived: 0, awaiting_owner: 0, expired: 0, pending: 0, lanes_total: lanes.length },
      lanes: [],
    };
  }

  // Admit every lane once, and hold the owner-gated ones before any claim.
  const admitted = [];
  for (const lane of lanes) {
    const admission = await admit(store, { tenant: manifest.tenant, operation: lane.operation, key: lane.key, packet: lane.packet, manifest, now: now() });
    if (admission.denied) {
      await record({ kind: "lane_denied", key: lane.key, reason: admission.reason });
      continue;
    }
    admitted.push({ ...lane, job_id: admission.job_id });
    if (lane.requires_owner && !lane.owner_granted) {
      const held = await holdForOwner(store, admission.job_id, { gate: lane.owner_gate ?? "grant", now: now() });
      await record({ kind: "awaiting_owner", key: lane.key, job_id: admission.job_id, gate: held.gate, reopen_condition: held.reopen_condition, held: held.held });
    }
  }

  let guard = 0;
  while (guard++ < 500) {
    const steps = (await store.get("cycles", cycleKey))?.steps ?? 0;
    const stop = checkStopControls(controls, { manifest, steps, now: now() });
    if (stop.stop) {
      await record({ kind: "stopped", reason: stop.reason, phase: "before_step" });
      break;
    }

    const rows = await laneRows(store, admitted);
    const next = rows.find(({ row }) => isEligible(row, now()));
    if (!next) break;

    const { lane, row } = next;
    await record({ kind: "step", key: lane.key, job_id: row.job_id });

    const result = await runLoop({
      store,
      writer_id,
      manifest,
      packet: lane.packet,
      operation: lane.operation,
      key: lane.key,
      transport: lane.transport,
      verifier,
      worker_id,
      clock,
      effect_body: lane.effect_body ?? "",
    });

    if (result.completed && result.accepted) {
      await record({ kind: "lane_accepted", key: lane.key, job_id: row.job_id, receipt_id: result.receipt_id });
      continue;
    }

    // A blocked receipt is unresolved work, never a completion.
    if (result.completed && !result.accepted) {
      const reopen = await reopenCondition({ job_id: row.job_id, operation: lane.operation, reason: result.verification_reason });
      await archive(store, row.job_id, { blocker: `verifier:${result.verification_reason}`, unblock_criteria: reopen.text, now: now() });
      await record({ kind: "lane_archived", key: lane.key, job_id: row.job_id, reason: result.verification_reason, reopen_condition: reopen.text });
      continue;
    }

    // Paused, cancelled or held lanes are not faults, and are not ours to undo.
    if (!result.ran && HELD_STATUSES.includes(result.reason)) {
      await record({ kind: "lane_held", key: lane.key, job_id: row.job_id, reason: result.reason });
      continue;
    }

    // A job whose own deadline ran out is `expired`, already recorded by the loop.
    // It is neither a routine fault to repair nor a session exit to resume.
    if (result.reason === "MANIFEST_EXPIRED") {
      await record({ kind: "lane_expired", key: lane.key, job_id: row.job_id, reason: result.reason });
      continue;
    }

    await record({ kind: "fault", key: lane.key, job_id: row.job_id, reason: result.reason });
    const effect_key = `${row.job_id}:effect`;

    if (result.reason === "DELIVERY_UNKNOWN") {
      const reconciled = await reconcile(store, effect_key, lane.transport, { now: now() });
      await record({ kind: "reconciled", key: lane.key, state: reconciled.state, duplicate_suppressed: Boolean(reconciled.duplicate_suppressed) });
      if (reconciled.state === "delivered") continue;
    }

    const repair = await attemptRepair(store, { job_id: row.job_id, effect_key, worker_id, fault: result.reason, now: now() });
    if (repair.repaired) {
      const testsPassed = await runLaneTests(lane);
      await record({ kind: "repaired", key: lane.key, repair: repair.kind, inverse: repair.inverse, tests: testsPassed ? "pass" : "fail" });
      if (testsPassed) continue;

      const reopen = await reopenCondition({ job_id: row.job_id, operation: lane.operation, reason: `repair_tests_failed:${result.reason}` });
      await archive(store, row.job_id, { blocker: `routine_fault:${result.reason};repair_tests_failed`, unblock_criteria: reopen.text, now: now() });
      await record({ kind: "lane_archived", key: lane.key, job_id: row.job_id, reason: "REPAIR_TESTS_FAILED", reopen_condition: reopen.text });
      continue;
    }

    const reopen = await reopenCondition({ job_id: row.job_id, operation: lane.operation, reason: result.reason });
    await archive(store, row.job_id, { blocker: `routine_fault:${result.reason}`, unblock_criteria: reopen.text, now: now() });
    await record({ kind: "lane_archived", key: lane.key, job_id: row.job_id, reason: result.reason, repair: repair.reason, reopen_condition: reopen.text });
  }

  const state = await assess(admitted);
  const acceptance = {
    status: "incomplete",
    reason: "",
    receipt_id: null,
    completed: state.done.length,
    archived: state.archived.length,
    awaiting_owner: state.awaiting.length,
    expired: state.expired.length,
    pending: state.pending.length,
    lanes_total: state.rows.length,
  };

  // Only every lane accepted ends the work. An archive is never a completion.
  if (state.rows.length > 0 && state.done.length === state.rows.length) {
    const receipt_id = `acc_${(await sha256(`${cycleKey}|${manifest.manifest_id}`)).slice(0, 32)}`;
    await store.insertIfAbsent("receipts", receipt_id, {
      job_id: cycleKey,
      receipt_id,
      effect_key: `work:${cycleKey}`,
      outcome: "work_accepted",
      acceptance: "pass",
      detail: `${state.done.length} lanes accepted`,
      created_at: iso(now()),
    });
    acceptance.status = "complete";
    acceptance.receipt_id = receipt_id;
  } else if (state.awaiting.length) acceptance.reason = "OWNER_GATE_OPEN";
  else if (state.expired.length) acceptance.reason = "LANE_EXPIRED";
  else if (state.archived.length) acceptance.reason = "LANE_ARCHIVED";
  else if (state.pending.length) acceptance.reason = "LANE_PENDING";
  else acceptance.reason = "NO_LANES";

  await record({ kind: "assessed", status: acceptance.status, reason: acceptance.reason, receipt_id: acceptance.receipt_id });

  return {
    work_id: cycleKey,
    ran: true,
    steps: (await store.get("cycles", cycleKey))?.steps ?? 0,
    events: (await store.get("cycles", cycleKey))?.events ?? [],
    acceptance,
    lanes: state.rows.map(({ lane, row }) => ({
      key: lane.key,
      job_id: row.job_id,
      status: row.status,
      repair_attempts: row.repair_attempts ?? 0,
      owner_gate: row.owner_gate ?? "",
      reopen_condition: row.reopen_condition ?? "",
    })),
  };
}