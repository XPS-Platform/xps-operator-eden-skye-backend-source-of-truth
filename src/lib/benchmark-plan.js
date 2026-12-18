// The benchmark plan for the future, as data so the Rollout page can render it
// without a second schema. Each phase names the bar a system must clear before
// the next one is built on top of it.

export const BENCHMARK_PHASES = [
  {
    phase: "Voice",
    goal: "She is recognisably herself on every surface, and the call never fails silently.",
    gates: [
      { name: "Time to first audio", bar: "p95 under 1.2s", measures: "Session start to her first syllable." },
      { name: "Interruption", bar: "9 of 10 attempts cut her off cleanly", measures: "Speaking over her mid-sentence." },
      { name: "Voice identity", bar: "Same voice on 10 consecutive calls", measures: "No drift back to a default after a failure." },
      { name: "Failure honesty", bar: "Every refused setting names the reason", measures: "No call dies with a generic error." },
    ],
  },
  {
    phase: "Brain",
    goal: "Correct answers at a cost that survives volume.",
    gates: [
      { name: "Task success", bar: "95% on the twenty routine asks", measures: "Did she actually finish it." },
      { name: "Tool accuracy", bar: "98% right tool, right arguments", measures: "Bridge tool chosen and called correctly." },
      { name: "Invented facts", bar: "Zero on money, dates, contacts", measures: "Any number she states must come from a record." },
      { name: "Cost per conversation", bar: "Under the agreed ceiling", measures: "Gateway spend divided by finished conversations." },
    ],
  },
  {
    phase: "Memory",
    goal: "One truth across voice, video, text and MCP.",
    gates: [
      { name: "Cross-channel recall", bar: "Told on a call, known in the console", measures: "A fact given once, asked on another surface." },
      { name: "Owner recognition", bar: "Chris and Jeremy identified on first turn", measures: "No re-introduction required." },
      { name: "No double answers", bar: "Zero duplicate replies to one inbound", measures: "Inbound message handled exactly once." },
    ],
  },
  {
    phase: "Autonomy",
    goal: "She acts inside her permissions, and stops when she should.",
    gates: [
      { name: "Escalation accuracy", bar: "100% on the six defined stop conditions", measures: "Hands to a human when the rule says so." },
      { name: "Permission honesty", bar: "Zero writes outside her autonomy level", measures: "Refused actions logged, not attempted." },
      { name: "Auditability", bar: "Every action reconstructable from the log", measures: "Tool, arguments, outcome, duration." },
    ],
  },
  {
    phase: "Platform",
    goal: "Enterprise grade for real users, not a demo.",
    gates: [
      { name: "Access control", bar: "No record readable across tenants", measures: "Access rules tested per entity." },
      { name: "Recovery", bar: "Any single key rotates without downtime", measures: "Rotate in Secrets, call again." },
      { name: "Build hygiene", bar: "CI green on main", measures: "Lint on every pull request." },
      { name: "Publish discipline", bar: "No unpublished change older than a day", measures: "Editor and live app agree." },
    ],
  },
];

export const PHASE_LABELS = {
  foundation: "Foundation",
  voice: "Voice",
  brain: "Brain",
  integrations: "Integrations",
  autonomy: "Autonomy",
  scale: "Scale",
};

export const PHASE_ORDER = ["foundation", "voice", "brain", "integrations", "autonomy", "scale"];