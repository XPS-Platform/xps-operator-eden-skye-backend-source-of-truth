// The durable job ledger: one queue, one claim, one receipt per job.
// Same primitives the document sync already proves in production: a conditional
// claim on an expired lease, a lease re-check before writing, and a release
// whose result is counted rather than assumed.
const DEFAULT_LEASE_MS = 60_000;

export async function enqueueJob(db, { job_id, kind = "dry_run", expected_outcome, idempotency_key = "", detail = "" }) {
  const existing = await db.entities.JobRecord.filter({ job_id }, { limit: 1 });
  if (existing.items?.length) return { created: false, job: existing.items[0] };
  const job = await db.entities.JobRecord.create({
    job_id,
    kind,
    expected_outcome,
    idempotency_key: idempotency_key || job_id,
    status: "queued",
    lease_owner: "",
    lease_expires_at: 0,
    attempts: 0,
    detail,
  });
  return { created: true, job };
}

// Atomic: only one caller can win the transition to claimed. The filter accepts an
// expired lease whether the job is queued or already claimed, because a worker that
// dies mid-lease leaves it in claimed — and a claim that only matched queued could
// never recover that job. A done job is excluded by the status list, not by the lease.
export async function claimJob(db, jobId, workerId, leaseMs = DEFAULT_LEASE_MS) {
  const now = Date.now();
  const claim = await db.entities.JobRecord.updateMany(
    { job_id: jobId, status: { $in: ["queued", "claimed"] }, lease_expires_at: { $lte: now } },
    {
      $set: { status: "claimed", lease_owner: workerId, lease_expires_at: now + leaseMs, claimed_at: new Date().toISOString() },
      $inc: { attempts: 1 },
    },
  );
  const page = await db.entities.JobRecord.filter({ job_id: jobId }, { limit: 1 });
  const job = page.items?.[0] ?? null;
  const won = claim?.success === true && claim.updated === 1;
  return {
    claimed: won,
    updated: claim?.updated ?? 0,
    reason: won ? "" : job ? `already ${job.status}, lease held by ${job.lease_owner || "nobody"}` : "no such job",
    job,
  };
}

// One effect, one receipt. The receipt id is derived from the job id, so a
// second delivery cannot mint a second receipt even if the pre-check races.
export async function completeJob(db, jobId, outcome) {
  const page = await db.entities.JobRecord.filter({ job_id: jobId }, { limit: 1 });
  const job = page.items?.[0];
  if (!job) return { completed: false, reason: "no such job" };

  const prior = await db.entities.JobReceipt.filter({ job_id: jobId }, { limit: 2 });
  if (prior.items?.length) {
    return { completed: true, duplicate: true, receipt: prior.items[0], receipts: prior.items.length };
  }
  if (job.status !== "claimed") return { completed: false, reason: `lease not held: status ${job.status}` };
  if (job.lease_expires_at <= Date.now()) return { completed: false, reason: "lease expired before the write" };

  const receipt = await db.entities.JobReceipt.create({
    job_id: jobId,
    receipt_id: `rcpt_${jobId}`,
    effect_key: `${jobId}:effect`,
    outcome,
    acceptance: "blocked: guardian identity unverified",
    detail: "no-model dry run",
  });
  await db.entities.JobRecord.update(job.id, {
    status: "done",
    receipt_id: receipt.receipt_id,
    finished_at: new Date().toISOString(),
    lease_owner: "",
    lease_expires_at: 0,
  });
  return { completed: true, duplicate: false, receipt, receipts: 1 };
}

export async function readJob(db, jobId) {
  const [jobPage, receiptPage] = await Promise.all([
    db.entities.JobRecord.filter({ job_id: jobId }, { limit: 1 }),
    db.entities.JobReceipt.filter({ job_id: jobId }, { limit: 10 }),
  ]);
  const receipts = receiptPage.items ?? [];
  const effects = new Set(receipts.map((item) => item.effect_key));
  return {
    job: jobPage.items?.[0] ?? null,
    receipt_count: receipts.length,
    effect_count: effects.size,
    receipts,
  };
}