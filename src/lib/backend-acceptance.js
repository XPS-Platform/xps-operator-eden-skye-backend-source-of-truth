// The seven acceptance checks for xps-universal-backend-document-walkthrough-01.
// Ids are fixed and never renumber: a receipt bound to B03 stays bound to B03.
// A check counts only on one independent, end-to-end receipt matching the exact
// scope and revision. Fixtures, discussion, held work and failed runs never count.
export const REQUIRED_SCOPE = "xps-universal-backend-document-walkthrough-01";

export const ACCEPTANCE_CHECKS = [
  { id: "B01", label: "Concurrent atomic admission" },
  { id: "B02", label: "Tamper rejection" },
  { id: "B03", label: "Restart with no duplicate effect" },
  { id: "B04", label: "Failed verification blocks release" },
  { id: "B05", label: "Expiry" },
  { id: "B06", label: "Cost stop" },
  { id: "B07", label: "Reconciliation of a successful write after a timeout" },
];

export function evaluateBackend(receipts, { requiredScope = REQUIRED_SCOPE, requiredRevision } = {}) {
  const checks = ACCEPTANCE_CHECKS.map((check) => ({
    ...check,
    status: "unverified",
    receipt_id: null,
    reason: "No receipt bound",
    notes: [],
    at: null,
  }));
  const byId = new Map(checks.map((check) => [check.id, check]));
  const seen = new Set();

  for (const receipt of receipts ?? []) {
    const target = byId.get(receipt.check_id);
    if (!target) continue;

    // The same receipt id is the same evidence: it can never advance a check twice.
    if (receipt.receipt_id && seen.has(receipt.receipt_id)) {
      target.notes.push("duplicate receipt ignored");
      continue;
    }
    if (receipt.receipt_id) seen.add(receipt.receipt_id);

    const reject = (status, reason) => {
      if (target.status === "verified") return;
      target.status = status;
      target.reason = reason;
      target.at = receipt.at ?? null;
    };

    if (receipt.fixture) {
      target.notes.push("fixture ignored");
      reject("unverified", "Fixture — fixtures never count");
      continue;
    }
    if (receipt.state === "held") {
      reject("held", "Held — held work is not evidence");
      continue;
    }
    if (receipt.state === "failed") {
      reject("failed", "Failed — a failed run proves nothing");
      continue;
    }
    if (receipt.state !== "passed") {
      reject("unverified", `State "${receipt.state ?? "unknown"}" is not a pass`);
      continue;
    }
    if (receipt.scope !== requiredScope) {
      reject("unverified", `Scope mismatch — expected ${requiredScope}`);
      continue;
    }
    if (!requiredRevision || receipt.revision !== requiredRevision) {
      reject("unverified", "Revision does not match the required revision");
      continue;
    }
    if (receipt.independent !== true) {
      reject("unverified", "Not independent — the writer cannot verify itself");
      continue;
    }
    if (receipt.end_to_end !== true) {
      reject("unverified", "Not end to end — a partial check does not count");
      continue;
    }

    target.status = "verified";
    target.receipt_id = receipt.receipt_id ?? null;
    target.reason = "Independent end-to-end receipt";
    target.at = receipt.at ?? null;
  }

  return {
    checks,
    counted: checks.filter((check) => check.status === "verified").length,
    total: checks.length,
  };
}