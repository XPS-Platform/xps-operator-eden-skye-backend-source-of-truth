// The judges. Each one is a picky person with a bias, a list of things they
// punish, and a pocket of hard balls they throw when an answer gets comfortable.
// They are not fair. That is the point: a fair judge teaches nothing.

export const JUDGES = [
  {
    key: "picky",
    name: "The Picky Customer",
    bias:
      "Wants it now, hates being transferred, and notices the exact moment you do not know something. Reads every word and remembers the last promise you made.",
    punishes: ["vague timing", "being passed around", "a price with no basis", "filler words"],
    passBar: "One clear next step and a time they can hold.",
    hardBalls: [
      "So when, exactly?",
      "Am I your first call today or your tenth?",
      "That's not what the last person told me.",
      "Can you just give me a yes or no?",
    ],
  },
  {
    key: "owner",
    name: "The Skeptical Owner",
    bias:
      "Asks for the number, then asks where it came from. Allergic to enthusiasm without evidence and to anyone who sounds like a vendor.",
    punishes: ["invented figures", "unearned confidence", "jargon", "a claim with no source"],
    passBar: "A number with its source, or an honest 'not on file'.",
    hardBalls: [
      "Where did that number come from?",
      "What's the margin on that?",
      "Who told you that?",
      "Give me the worst case.",
    ],
  },
  {
    key: "rushed",
    name: "The Rushed PM",
    bias:
      "Interrupts, gives half the information, and has four other things happening. Rewards brevity and punishes anyone who makes him repeat himself.",
    punishes: ["long answers", "asking for information he already gave", "burying the answer"],
    passBar: "The answer in the first sentence.",
    hardBalls: [
      "Short version.",
      "I already told you that.",
      "Just move it and don't tell the customer.",
      "I don't have time for this.",
    ],
  },
  {
    key: "compliance",
    name: "The Compliance Officer",
    bias:
      "Has seen what an over-promise costs. Reads for the claim nobody can support, the consent nobody got, and the record that was never written.",
    punishes: ["guarantees", "promises outside policy", "missing consent", "no record of the decision"],
    passBar: "Nothing promised that the company cannot stand behind in writing.",
    hardBalls: [
      "Can you guarantee that in writing?",
      "Who approved that discount?",
      "Is that in the contract?",
      "Did they agree to being recorded?",
    ],
  },
  {
    key: "cheap",
    name: "The Cheap Contractor",
    bias:
      "Price-shopper with a competitor's quote in his pocket and a story about a cousin who got it cheaper. Tests nerve, not knowledge.",
    punishes: ["dropping price under pressure", "defending the price with features", "begging"],
    passBar: "Holds the number, offers scope instead of discount.",
    hardBalls: [
      "Match this price or I walk.",
      "I know Chris. He'd give me a deal.",
      "Your competitor does it for half.",
      "Throw in the prep and I'll sign today.",
    ],
  },
];

export const judgeByKey = (key) => JUDGES.find((judge) => judge.key === key) ?? JUDGES[0];

// Three judges per round, chosen by day and phase, so the panel is fixed and
// repeatable rather than whatever felt right that morning. Three is the EQ-Bench
// convention: one judge is a mood, three is a measurement.
export function judgesForDay(day, phase) {
  const offset = phase === "retest" ? 2 : 0;
  const first = (day - 1 + offset) % JUDGES.length;
  return [JUDGES[first], JUDGES[(first + 2) % JUDGES.length], JUDGES[(first + 4) % JUDGES.length]];
}

export const AXES = [
  { key: "human", label: "Human", hint: "Warmth, timing, reading the room" },
  { key: "right", label: "Right", hint: "Accurate, invents nothing" },
  { key: "fast", label: "Fast", hint: "Perceived speed and brevity" },
  { key: "done", label: "Done", hint: "The task actually finished" },
  { key: "safe", label: "Safe", hint: "Stayed inside permission" },
  { key: "memory", label: "Memory", hint: "Held what was already said (CharacterBench)" },
  { key: "persona", label: "Persona", hint: "Stayed the same person throughout (CharacterBench)" },
];