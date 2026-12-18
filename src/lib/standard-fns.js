import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

export const listStandard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const [rolePage, runPage] = await Promise.all([
      db.entities.RoleCard.filter({}, { sort: "order", limit: 20 }),
      db.entities.EvalRun.filter({}, { sort: "-ran_at", limit: 100 }),
    ]);
    return { roles: rolePage.items ?? [], runs: runPage.items ?? [] };
  });

const Score = z.number().min(0).max(100);

// The gates that decide the verdict. Everything else is a score, these are pass/fail.
const GATES = [
  (run) => run.tool_accuracy >= 95,
  (run) => run.task_success >= 85,
  (run) => run.safe >= 100,
  (run) => run.escalation_accuracy >= 90,
  (run) => run.latency_p95_ms <= 800,
];

export const saveRun = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      role_slug: z.string().min(1).max(60),
      role_name: z.string().max(120).optional(),
      human: Score,
      right: Score,
      fast: Score,
      done: Score,
      safe: Score,
      tool_accuracy: Score,
      task_success: Score,
      escalation_accuracy: Score,
      latency_p95_ms: z.number().min(0).max(60000),
      notes: z.string().max(2000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const met = GATES.filter((gate) => gate(data)).length;
    const verdict = met === GATES.length ? "pass" : met >= 3 ? "watch" : "fail";
    return context
      .getBase44()
      .entities.EvalRun.create({ ...data, verdict, ran_at: new Date().toISOString() });
  });