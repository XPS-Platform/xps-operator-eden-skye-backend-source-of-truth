import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { createVoiceSession, endVoiceSession } from "@/lib/voice.server";

export const startVoiceCall = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sdp: z.string().min(20).max(20000) }))
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") throw new Error("Only an app admin can open a voice session");
    return createVoiceSession({ base44: context.getBase44(), sdp: data.sdp });
  });

export const endVoiceCall = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string().min(1).max(200) }))
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") throw new Error("Only an app admin can end a voice session");
    return endVoiceSession({ base44: context.getBase44(), sessionId: data.sessionId });
  });
