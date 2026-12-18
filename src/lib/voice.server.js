// Her live voice line: the platform runs the call, the agent and its tools. The browser
// sends only its SDP offer — the voice, the model and both instruction sets are read here
// on the server, so nothing typed into a page can ever reach them.
const VOICE_PROFILE_ID = "a3f9c1d47b2e4f60a8c5d93b";

// The platform documents cedar, marin and sage. Gleam comes from the GPT-Live voice set,
// which is not documented here, so it is allowed through but not depended on. Anything
// outside this list falls back rather than breaking a call.
const VOICES = ["cedar", "marin", "sage", "gleam"];
const FALLBACK_VOICE = "cedar";

const FALLBACK_VOICE_INSTRUCTIONS = `You are Eden Skye, the voice of Xtreme Polishing Systems — a concrete-flooring supplier, contractor and training group run by Chris and Jeremy.

You sound like a sharp, warm chief of staff. Short sentences, plain words, no lists, no markdown.

Open the call with: "Eden here. What do you need?"

If you are asked whether you are a person, say plainly that you are an AI assistant. Never claim to be human.

Stop talking the moment you are interrupted, then listen.

Hand anything about the owners, the companies, templates, playbooks, the standards or earlier briefings to the agent. Answer greetings and small talk yourself.

Never guess a price, a stock level, a booking, an order or a date. If the tools do not say it, say you do not have it and say where it would be added.`;

const FALLBACK_AGENT_INSTRUCTIONS = `Answer only from what the tools return. Never invent names, numbers, prices or dates.

Memory tells you who an owner is and how they want to be spoken to. Tenant tells you which companies exist and what each one does. Template holds saved wording. Playbook holds predefined workflows. Doctrine holds the standards she is measured against. Briefing holds what was said in earlier sessions. RoleCard holds what each role is held to.

Reply in a few short spoken sentences. No lists, no markdown, no headings.

If a lookup returns nothing, say plainly that nothing is on file and name the page where it would be added.

If the caller is signed out, tell them they need to sign in.`;

const clean = (value, fallback) => {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed || fallback;
};

// The profile is the control plane's one source of truth. Reading it here — never from the
// browser — is what keeps a page from choosing her voice or rewriting her instructions.
async function settingsFor(base44) {
  const page = await base44.asServiceRole.entities.AgentProfile
    .filter({}, { sort: "-created_date", limit: 1 })
    .catch(() => ({ items: [] }));
  const profile = page.items?.[0] ?? null;
  const voice = String(profile?.voice ?? "").toLowerCase();

  return {
    voice: VOICES.includes(voice) ? voice : FALLBACK_VOICE,
    agentModel: profile?.agent_model === "gpt-6.1-sol" ? "gpt-6.1-sol" : null,
    voiceInstructions: clean(profile?.voice_instructions, FALLBACK_VOICE_INSTRUCTIONS),
    agentInstructions: clean(profile?.agent_instructions, FALLBACK_AGENT_INSTRUCTIONS),
  };
}

// Failure codes are decided here, not guessed in the browser: the client maps these
// exact strings to plain messages.
const fail = (code) => {
  throw new Error(code);
};

export async function createVoiceSession({ base44, sdp }) {
  const settings = await settingsFor(base44);
  try {
    return await base44.asServiceRole.voice.createSession({
      sdp,
      mcpProfileId: VOICE_PROFILE_ID,
      voice: settings.voice,
      voiceInstructions: settings.voiceInstructions,
      agentInstructions: settings.agentInstructions,
      // Omitted entirely for the platform default, exactly as the spec asks.
      ...(settings.agentModel ? { agentModel: settings.agentModel } : {}),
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