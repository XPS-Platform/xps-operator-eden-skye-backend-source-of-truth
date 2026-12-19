import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { requireUserRoute } from "@/lib/auth-middleware";
import { shapeRequestOnce } from "@/lib/transformer/shape.server";

const Body = z.object({
  raw: z.string().min(2).max(8000),
  context: z.string().max(600).optional(),
});

// Eden's shaping tool: her raw read of a request in, a sealed work order out.
export const Route = createFileRoute("/api/eden/shape-request")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ request, context }) => {
        if (context.user.role !== "admin") {
          return Response.json({ error: "Only an owner can shape requests" }, { status: 403 });
        }
        const parsed = Body.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) {
          return Response.json({ error: "Send the request in raw" }, { status: 400 });
        }
        try {
          const result = await shapeRequestOnce(context.getBase44(), {
            raw: parsed.data.raw,
            context: parsed.data.context,
            user: context.user,
          });
          return Response.json({
            shaped: true,
            restated: result.restated,
            work_order_id: result.work_order_id,
            sha256: result.sha256,
            valid: result.valid,
            intake_kind: result.intake_kind,
            requirements: result.requirements,
            exclusions: result.exclusions,
            outcomes: result.outcomes,
            open_questions: result.open_questions,
            stages: result.stages.map((stage) => `${stage.stage_id} ${stage.title}`),
          });
        } catch (error) {
          return Response.json({ shaped: false, error: String(error?.message ?? "Could not shape that") }, { status: 502 });
        }
      },
    },
  },
});