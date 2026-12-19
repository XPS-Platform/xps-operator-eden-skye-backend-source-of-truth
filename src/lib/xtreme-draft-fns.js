import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { compileWorkOrder, renderStagePrompt } from "./xtreme-core/compiler.mjs";

const draftInput = z.object({
  goal: z.string().max(4000).refine((s) => s.trim().length > 0),
  constraints: z.string().max(2000).optional().default(""),
}).strict();

export const draftXtremeBrief = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((value) => draftInput.parse(value))
  .handler(async ({ context, data }) => {
    const exclusions = data.constraints ? [data.constraints, "Draft only. No dispatch, purchases, deployments or external messages."] :
      ["Draft only. No dispatch, purchases, deployments or external messages."];
    const order = await compileWorkOrder({
      intake_kind: "goal", title: "XPS Control Room brief", original_goal: data.goal,
      industry_id: "commercial-flooring", preferred_mode: "manual", environment: "design",
      requirements: [], exclusions, budget: { currency: "USD", maximum_cost_minor: 0 },
      data_classification: "tenant_private",
    }, {
      tenant_id: "xps-operator", project_id: "xps-control-room", actor_id: context.user.id,
      policy_version: "xps-draft-only-1", now: Date.now(), capabilities: [],
    });
    const rendered = await renderStagePrompt(order, "S00");
    return { workId: order.payload.work_order_id, original: order.payload.original_goal,
      exclusions: order.payload.exclusions, status: order.payload.status, stagePrompt: rendered };
  });
