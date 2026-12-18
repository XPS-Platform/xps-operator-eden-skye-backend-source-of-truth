import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { bridgeSecret, tavusApiKey, createTavusConversation } from "@/lib/tavus.server";

const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    category: { type: "string" },
    description: { type: "string" },
    body: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
  },
  required: ["name", "description", "body"],
};

export const draftTemplate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      brief: z.string().min(3).max(2000),
      category: z.string().max(80).optional(),
      tone: z.string().max(60).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const prompt = [
      "You write reusable business templates for an independent operator's workspace.",
      "Return a single template that the operator can reuse many times, written in clear, plain professional English.",
      "The body must be the actual template text with [square bracket] placeholders where the operator fills in specifics.",
      data.category ? `Category to file it under: ${data.category}.` : "",
      data.tone ? `Voice: ${data.tone}.` : "Voice: direct, warm, no filler.",
      "Keep the body under 320 words. Suggest 2-4 short lowercase tags.",
      `Brief: ${data.brief}`,
    ]
      .filter(Boolean)
      .join("\n");

    const draft = await context.getBase44().asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: DRAFT_SCHEMA,
    });

    return {
      name: String(draft?.name ?? "").slice(0, 200),
      category: String(draft?.category ?? data.category ?? "General").slice(0, 80),
      description: String(draft?.description ?? "").slice(0, 500),
      body: String(draft?.body ?? "").slice(0, 8000),
      tags: Array.isArray(draft?.tags) ? draft.tags.map((tag) => String(tag).slice(0, 40)).slice(0, 6) : [],
    };
  });

export const getBridgeStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => ({
    bridgeConfigured: Boolean(bridgeSecret()),
    tavusConfigured: Boolean(tavusApiKey()),
  }));

export const startTavusSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const page = await context
      .getBase44()
      .entities.AgentProfile.filter({}, { sort: "-created_date", limit: 1 });
    const profile = page.items?.[0] ?? null;
    return createTavusConversation({
      personaId: profile?.tavus_persona_id,
      replicaId: profile?.tavus_replica_id,
      name: profile?.name ? `${profile.name} · Operator` : undefined,
    });
  });