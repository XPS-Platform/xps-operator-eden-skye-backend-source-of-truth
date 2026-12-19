import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { admitEden, edenConfig } from "@/lib/eden-host.server";
import { secrets } from "base44:runtime";

const pilotEnabled = () => secrets.get("EDEN_ONE_TAP_PILOT_ENABLED") === "true";

const fader = z.number().int().min(0).max(2);
const pilotMix = z.object({ warmth: fader, brevity: fader, space: fader }).strict();

export const startEdenPilot = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((value) => pilotMix.parse(value))
  .handler(async ({ context, data }) => {
    if (context.user.role !== "admin" || !pilotEnabled()) throw new Error("Private voice pilot is locked.");
    return admitEden({ base44: context.getBase44(), subject: context.user.id,
      displayName: String(context.user.full_name || "Operator").slice(0, 100),
      tools: ["agent_brief", "search_knowledge"], voiceMix: data });
  });

export const edenStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const cfg = edenConfig();
    return {
      livekit: Boolean(cfg.url && cfg.apiKey && cfg.apiSecret),
      admissionKey: Boolean(cfg.privateKey),
      hostToken: Boolean(cfg.hostToken),
      oneTapPilot: context.user.role === "admin" && pilotEnabled(),
    };
  });