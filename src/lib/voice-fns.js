import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { createVoiceSession, endVoiceSession } from "@/lib/voice.server";

export const startVoiceCall = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sdp: z.string().min(20).max(20000) }))
  .handler(async ({ data, context }) => createVoiceSession({ base44: context.getBase44(), sdp: data.sdp }));

export const endVoiceCall = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string().min(1).max(200) }))
  .handler(async ({ data, context }) => endVoiceSession({ base44: context.getBase44(), sessionId: data.sessionId }));