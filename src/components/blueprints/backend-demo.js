import { REQUIRED_SCOPE } from "@/lib/backend-acceptance";

// Invented receipts for the synthetic demo only. They are not evidence and they
// are not read from any record. Each one exists to show one rule on screen:
// a fixture that must be ignored, a duplicate id, a held run, a failed run,
// an out-of-scope run, and one check left entirely unbound.
export const DEMO_REVISION = "demo-rev-0001";

const base = {
  scope: REQUIRED_SCOPE,
  revision: DEMO_REVISION,
  state: "passed",
  independent: true,
  end_to_end: true,
  fixture: false,
};

export const DEMO_RECEIPTS = [
  { ...base, receipt_id: "rcpt_demo_b01_fixture", check_id: "B01", fixture: true, at: "2026-12-19T12:40:00Z" },
  { ...base, receipt_id: "rcpt_demo_b01", check_id: "B01", at: "2026-12-19T12:41:00Z" },
  { ...base, receipt_id: "rcpt_demo_b02", check_id: "B02", at: "2026-12-19T12:42:00Z" },
  { ...base, receipt_id: "rcpt_demo_b03", check_id: "B03", at: "2026-12-19T12:43:00Z" },
  { ...base, receipt_id: "rcpt_demo_b03", check_id: "B03", at: "2026-12-19T12:44:00Z" },
  { ...base, receipt_id: "rcpt_demo_b04", check_id: "B04", state: "held", at: "2026-12-19T12:45:00Z" },
  { ...base, receipt_id: "rcpt_demo_b05", check_id: "B05", state: "failed", at: "2026-12-19T12:46:00Z" },
  { ...base, receipt_id: "rcpt_demo_b06", check_id: "B06", scope: "some-other-work", at: "2026-12-19T12:47:00Z" },
];