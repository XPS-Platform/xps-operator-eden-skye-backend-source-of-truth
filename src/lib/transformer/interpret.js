// The interpretation layer: turns the operator's own words — typos, fragments,
// missing context, voice-to-text — into a complete, unambiguous intake.
// It never invents facts. Anything it cannot know becomes an open question.
export const INTERPRET_SCHEMA = {
  type: "object",
  properties: {
    restated_goal: {
      type: "string",
      description:
        "The request rewritten as one clear, complete instruction in plain professional English. Preserve the intent exactly. Expand abbreviations. Do not add facts the operator did not imply.",
    },
    title: { type: "string", description: "Six words or fewer that name the job." },
    intake_kind: {
      type: "string",
      enum: ["goal", "vision", "dream", "idea_request", "strategy_request", "improve_existing", "resume"],
    },
    requirements: { type: "array", items: { type: "string" }, description: "What must be true when it is done." },
    exclusions: { type: "array", items: { type: "string" }, description: "What must not happen or be touched." },
    outcomes: { type: "array", items: { type: "string" }, description: "Observable results the operator would recognise." },
    environment: { type: "string", enum: ["design", "development", "sandbox", "staging", "preview", "production"] },
    preferred_mode: { type: "string", enum: ["manual", "hybrid", "bounded_autopilot", "autonomous"] },
    assumptions: { type: "array", items: { type: "string" }, description: "What you had to assume to make it coherent." },
    open_questions: { type: "array", items: { type: "string" }, description: "Only what truly blocks a decision." },
    confidence: { type: "number", description: "0 to 1: how sure you are that you understood the intent." },
  },
  required: ["restated_goal", "title", "intake_kind", "requirements", "exclusions", "outcomes", "environment", "preferred_mode", "assumptions", "open_questions", "confidence"],
};

const WORKSPACE =
  "Workspace: Xtreme Polishing Systems (XPS) — a flooring and epoxy contractor and supplier with roughly seventy stores, run by Chris and Jeremy. " +
  "Eden Skye is the chief of staff agent. The app holds records for the directory, roles, playbooks, standards, templates, meetings, briefings, training and the message log. " +
  "It can text and ring out from the business number. Gmail, Calendar, Contacts, Drive, Docs and Sheets are connected to the app but not yet driven by the agent.";

export function buildInterpretPrompt(raw, context) {
  return [
    "You are the intake interpreter for a deterministic work-order compiler.",
    WORKSPACE,
    context ? `Extra context supplied by the app: ${context}` : "",
    "",
    "The operator types fast, often on a phone, in fragments. Expect: misspellings, no punctuation, dropped words, abbreviations, all caps, and requests that assume you already know the background.",
    "Your job is to recover the intent and state it so completely that a builder could act on it without asking anything further.",
    "",
    "Rules:",
    "1. Read charitably. Correct spelling silently. Interpret the nearest sensible meaning rather than a literal one.",
    "2. Never invent a name, price, date, quantity or address. If a number is missing, leave it out and ask for it in open_questions.",
    "3. Expand every abbreviation you can justify from the workspace above; leave the rest alone.",
    "4. Requirements are testable statements. Exclusions are things that must not be touched. Outcomes are what the operator sees when it works.",
    "5. Keep open_questions short and only for genuine blockers, at most three.",
    "6. The restated goal keeps the operator's intent and priority, not your opinion about it.",
    "7. If the request is already clear, do not pad it. A short accurate restatement beats a long invented one.",
    "",
    "The operator's raw words follow between the markers.",
    "<<<RAW",
    raw,
    "RAW>>>",
  ]
    .filter(Boolean)
    .join("\n");
}

const clean = (value, maximum = 12) =>
  (Array.isArray(value) ? value : [])
    .map((entry) => String(entry ?? "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, maximum)
    .map((entry) => entry.slice(0, 400));

const KINDS = ["goal", "vision", "dream", "idea_request", "strategy_request", "improve_existing", "resume"];
const ENVIRONMENTS = ["design", "development", "sandbox", "staging", "preview", "production"];
const MODES = ["manual", "hybrid", "bounded_autopilot", "autonomous"];

export function normalizeInterpret(raw, parsed) {
  const restated = String(parsed?.restated_goal ?? "").replace(/\s+/g, " ").trim() || String(raw).trim();
  const confidence = Number(parsed?.confidence);
  return {
    original_goal: restated.slice(0, 4000),
    title: (String(parsed?.title ?? "").trim() || restated.split(" ").slice(0, 6).join(" ")).slice(0, 120),
    intake_kind: KINDS.includes(parsed?.intake_kind) ? parsed.intake_kind : "goal",
    environment: ENVIRONMENTS.includes(parsed?.environment) ? parsed.environment : "design",
    preferred_mode: MODES.includes(parsed?.preferred_mode) ? parsed.preferred_mode : "hybrid",
    requirements: clean(parsed?.requirements),
    exclusions: clean(parsed?.exclusions),
    outcomes: clean(parsed?.outcomes),
    assumptions: clean(parsed?.assumptions, 6),
    open_questions: clean(parsed?.open_questions, 3),
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0.5,
  };
}