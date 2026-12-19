import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { runDailyAudit } from "@/lib/audit.server";

const requireAdmin = (context) => {
  if (context.user.role !== "admin") throw new Error("Only an app admin can read the audit");
};

// Everything the audit dashboard renders: what the run found, what it said, and
// how the benchmarks currently score.
export const getAuditDashboard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const db = context.getBase44();

    const [recPage, briefPage, evalPage] = await Promise.all([
      db.entities.Recommendation.filter({}, { sort: "-generated_at", limit: 100 }),
      db.entities.Briefing.filter({ kind: "daily" }, { sort: "-briefing_date", limit: 6 }),
      db.entities.EvalRun.filter({}, { sort: "-ran_at", limit: 40 }),
    ]);

    return {
      recommendations: recPage.items ?? [],
      briefings: briefPage.items ?? [],
      evals: evalPage.items ?? [],
    };
  });

export const runAuditNow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    return runDailyAudit(context.getBase44().asServiceRole);
  });