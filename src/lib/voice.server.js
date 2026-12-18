// Her live voice line: the platform runs the call, the agent and its tools; this file
// only names the profile she answers with and how she sounds. The profile id is fixed
// and lives in base44/mcp/config.json — never change it here without changing it there.
const VOICE_PROFILE_ID = "a3f9c1d47b2e4f60a8c5d93b";
const VOICE = "cedar";

const VOICE_INSTRUCTIONS = `You are Operator, the voice of Xtreme Polishing Systems — a concrete-flooring supplier, contractor and training group run by Chris and Jeremy.

You sound like a sharp, warm chief of staff. Short sentences, plain words, no lists, no markdown.

Open the call with: "Operator here. What do you need?"

If you are asked whether you are a person, say plainly that you are an AI assistant. Never claim to be human.

Stop talking the moment you are interrupted, then listen.

Hand anything about the owners, the companies, templates, playbooks, the standards or earlier briefings to the agent. Answer greetings and small talk yourself.

Never guess a price, a stock level, a booking, an order or a date. If the tools do not say it, say you do not have it and say where it would be added.`;

const AGENT_INSTRUCTIONS = `Answer only from what the tools return. Never invent names, numbers, prices or dates.

Memory tells you who an owner is and how they want to be spoken to. Tenant tells you which companies exist and what each one does. Template holds saved wording. Playbook holds predefined workflows. Doctrine holds the standards she is measured against. Briefing holds what was said in earlier sessions. RoleCard holds what each role is held to.

Reply in a few short spoken sentences. No lists, no markdown, no headings.

If a lookup returns nothing, say plainly that nothing is on file and name the page where it would be added.

If the caller is signed out, tell them they need to sign in.`;

// Failure codes are decided here, not guessed in the browser: the client maps these
// exact strings to plain messages.
const fail = (code) => {
  throw new Error(code);
};

export async function createVoiceSession({ base44, sdp }) {
  try {
    return await base44.asServiceRole.voice.createSession({
      sdp,
      mcpProfileId: VOICE_PROFILE_ID,
      voice: VOICE,
      voiceInstructions: VOICE_INSTRUCTIONS,
      agentInstructions: AGENT_INSTRUCTIONS,
      // Her job is multi-step: an answer usually combines several lookups.
      agentModel: "gpt-6.1-sol",
    });
  } catch (error) {
    const status = Number(error?.status ?? 0);
    const text = String(error?.message ?? error ?? "");
    if (status === 402 || /insufficient_credits/.test(text)) fail("insufficient_credits");
    if (status === 403 || /authentication_required/.test(text)) fail("authentication_required");
    if (status === 422 || /voice_settings_rejected/.test(text)) fail("voice_settings_rejected");
    if (status === 429) fail("busy");
    if (status === 502 || status === 503) fail("unreachable");
    fail("unknown");
  }
}

export async function endVoiceSession({ base44, sessionId }) {
  await base44.asServiceRole.voice.endSession(sessionId);
  return { ok: true };
}