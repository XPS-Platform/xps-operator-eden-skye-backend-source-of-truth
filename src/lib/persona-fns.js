import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import {
  AGENT_INSTRUCTIONS,
  PERSONA_MODEL,
  SYSTEM_INSTRUCTIONS,
  VOICE_INSTRUCTIONS,
} from "@/lib/eden-persona";

// Writes the sound standard onto her actual profile, so the live call and the
// bridge read it too — not just the training rounds.
export const applySoundStandard = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") throw new Error("Only an app admin can change how she sounds");

    const service = context.getBase44().asServiceRole;
    const page = await service.entities.AgentProfile.filter({}, { sort: "created_date", limit: 1 });
    const profile = page?.items?.[0] ?? null;
    if (!profile) return { ok: false, reason: "no-profile" };

    await service.entities.AgentProfile.update(profile.id, {
      system_instructions: SYSTEM_INSTRUCTIONS,
      voice_instructions: VOICE_INSTRUCTIONS,
      agent_instructions: AGENT_INSTRUCTIONS,
      agent_model: "gpt-6.1-sol",
    });

    return { ok: true, model: PERSONA_MODEL, profile_id: profile.id };
  });