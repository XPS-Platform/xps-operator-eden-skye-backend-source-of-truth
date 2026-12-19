import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { admitEden, edenConfig } from "@/lib/eden-host.server";

export const edenStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => {
    const cfg = edenConfig();
    return {
      livekit: Boolean(cfg.url && cfg.apiKey && cfg.apiSecret),
      admissionKey: Boolean(cfg.privateKey),
      hostToken: Boolean(cfg.hostToken),
    };
  });

// Read scopes the worker may use. Fixed here, never chosen by the caller.
const TOOLS = ["agent_brief", "list_templates", "search_knowledge"];

export const admitEdenSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tools: z.array(z.enum(TOOLS)).max(3).optional(), acceptanceTest: z.literal("knowledge-v1").optional() }).strict().optional())
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") throw new Error("Only an app admin can open a live session");
    const tools = data?.tools?.length ? data.tools : TOOLS;
    return admitEden({
      base44: context.getBase44(),
      subject: context.user.id,
      displayName: context.user.full_name || context.user.email || "Owner",
      tools,
      acceptanceTest: data?.acceptanceTest,
    });
  });
