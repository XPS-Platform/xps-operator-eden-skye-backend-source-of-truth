// The platform's live-voice contract, one entry per setting, so the control plane states
// the rule instead of an opinion. Every line below is the platform spec, not a preference.
export const VOICE_SPEC = {
  voice: {
    summary: "A built-in voice name. The platform documents three; Gleam comes from the GPT-Live voice set.",
    rule: "The platform takes a built-in voice name — cedar, marin or sage are the ones it documents — and offers no default. Pick the one that fits the persona.",
    recommendation:
      "Gleam is listed as a feminine, North American voice in OpenAI's GPT-Live voice set, which is a separate set from the other models. The platform does not document it, so it may be refused — if a call fails, fall back to marin or sage.",
    changeWhen: "Change only if she sounds wrong for the persona.",
  },
  agentModel: {
    summary: "The platform default suits simple chat. The complex setting is for multi-step work.",
    rule: "Omit for the platform default. Set gpt-6.1-sol only when the call's job is complex — multi-step actions, or answers that combine several lookups.",
    recommendation: "Her job is exactly that: several lookups behind one answer, so gpt-6.1-sol is the documented choice for it.",
    changeWhen: "Switch to the platform default only if you want the simplest, fastest behaviour.",
  },
  voiceInstructions: {
    summary: "Persona, tone and how she opens the call. Read on the server, never sent by the page.",
    rule: "A persona with a name that fits the app and its tone, how she opens the call by name, that she says she is an AI when asked and never claims to be a person, short spoken replies with no lists or markdown, that she stops when interrupted, and that anything about the app's data goes to the agent.",
    recommendation: "Keep every rule above in the text. If a call fails as voice settings rejected, the instructions are too long and need shortening.",
    changeWhen: "Edit for tone and phrasing only — never drop a rule the platform requires.",
  },
  agentInstructions: {
    summary: "Which tool answers what, and how short the spoken answer stays.",
    rule: "Which tool answers which question, answer only from tool results, a few short spoken sentences, and what to say when the caller is signed out or a tool returns nothing.",
    recommendation: "Extend the mapping as the workspace grows. She must never answer from memory.",
    changeWhen: "Edit the tool mapping when records are added or renamed.",
  },
};

export const VOICE_OPTIONS = ["cedar", "marin", "sage", "gleam"];

export const MODEL_OPTIONS = [
  { value: "gpt-6.1-sol", label: "gpt-6.1-sol — complex job (spec)" },
  { value: "default", label: "Platform default" },
];

// What the platform fixes, and therefore what this page must not pretend to control.
export const FIXED_SETTINGS = [
  {
    label: "Answer profile id",
    value: "a3f9c1d47b2e4f60a8c5d93b",
    spec: {
      summary: "The id her tools come from. It lives in code, not in this page.",
      rule: "A profile id is generated once and never changed: a changed id silently points the voice at no tools at all.",
      recommendation: "Leave it exactly as it is.",
      changeWhen: "Never — changing it is a code change and would empty her tool set.",
    },
  },
  {
    label: "Opening line",
    value: "“Begin the conversation now.”",
    spec: {
      summary: "The exact line the browser sends once so she speaks first.",
      rule: "The browser sends this one fixed line when the channel opens. What she actually says lives in How she sounds.",
      recommendation: "Keep it fixed. The greeting is set in How she sounds instead.",
      changeWhen: "Not changeable — edit the greeting in How she sounds.",
    },
  },
  {
    label: "Call length",
    value: "30 minutes, or 2 minutes of silence",
    spec: {
      summary: "The platform ends the call; the page then offers a new one.",
      rule: "Calls end after 30 minutes, or after 2 minutes with nobody speaking.",
      recommendation: "Nothing to set. The call page shows it ended and offers a fresh call.",
      changeWhen: "Not changeable.",
    },
  },
  {
    label: "What a call costs",
    value: "Voice minutes + her model usage → workspace credits",
    spec: {
      summary: "Billed to the workspace, not to a personal key.",
      rule: "Every call bills voice minutes plus the agent's model usage to the workspace's credits.",
      recommendation: "No setting controls it. An OpenAI key of your own cannot pay for this call.",
      changeWhen: "Not changeable.",
    },
  },
];