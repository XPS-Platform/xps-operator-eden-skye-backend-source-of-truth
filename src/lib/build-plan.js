// The end-to-end build plan for the XPS platform, as data. Eight phases, in the
// order they have to happen: the factory first, then the product it builds, then
// the fleet that runs it. Each phase carries the gate it must clear before the
// next one is built on top of it.

export const BUILD_PHASES = [
  {
    key: "sandbox",
    label: "Sandbox baseline",
    start: "2026-12-21",
    due: "2026-12-23",
    owner: "you + eden",
    goal: "The Vercel sandbox runs generated code offline and leaves a receipt that cannot be faked.",
    gate: "One job runs twice with the same input and both receipts verify. A failing command produces a failed receipt, never a passing one.",
    tasks: [
      {
        title: "Prove the named sandbox end to end",
        detail: "Start my-sandbox-378924 under xtreme-ai-systems, run the generated program, stop it, and confirm the snapshot saved.",
      },
      {
        title: "Enforce deny-all before any code runs",
        detail: "The network policy is set before generated code is written, not after. A job that needs the network is refused, not relaxed.",
      },
      {
        title: "Add per-job isolation and a writer lease",
        detail: "The quickstart has neither. Until it does, two jobs can share one workspace, so one job at a time with a lease it has to hold.",
      },
      {
        title: "Make the receipt machine-checkable",
        detail: "Timestamp, exact command, exit code and output hash. A receipt from an earlier run is never evidence for a later one.",
      },
    ],
  },
  {
    key: "repo",
    label: "Enterprise repo and Project V2",
    start: "2026-12-29",
    due: "2027-01-02",
    owner: "platform",
    goal: "The code has a home with history, review, and a board that matches this plan.",
    gate: "A trivial pull request goes red on a deliberate lint error, green when fixed, and its issue moves on the board without anyone touching it.",
    tasks: [
      {
        title: "Create the xps-platform repo",
        detail: "Protected main, a pull request template that asks what changed and how it was verified, and owners per folder.",
      },
      {
        title: "Wire CI to the gates",
        detail: "Lint, typecheck, build, and the sandbox smoke test on every pull request. A red gate blocks the merge.",
      },
      {
        title: "Stand up Project V2",
        detail: "One column per phase in this plan, and every task in this list becomes an issue linked back to it.",
      },
      {
        title: "Keep secrets out of the repo",
        detail: "Provider keys stay in Base44 Secrets and Vercel env. The repo carries names and placeholders, never values.",
      },
    ],
  },
  {
    key: "phone",
    label: "Phone core",
    start: "2026-12-21",
    due: "2026-12-27",
    owner: "eden",
    goal: "She answers the four caller questions, and a human takes the call the moment one is asked for.",
    gate: "A test call asking for a price is answered from the price record. A test call asking for a named person reaches that person. Two calls in a row reach two different people.",
    tasks: [
      {
        title: "Wire the four caller flows into the live call",
        detail: "Contractor pricing, contractor specifications, customer colours, customer stock. Each one reads its answer from a record, never from memory.",
      },
      {
        title: "A page for every employee",
        detail: "Department, title, every number and address on the row, and the calls and texts they have already had.",
      },
      {
        title: "Departments, round robin and name routing",
        detail: "Each department rings its own people in rotation; a caller who asks for a name goes straight to that person.",
      },
      {
        title: "Seventy store lines land on corporate",
        detail: "Every store number forwards to the corporate queue, then takes its turn in the rotation like any other call.",
      },
      {
        title: "Hand the call over cleanly",
        detail: "Press zero, or say you want a person, and she transfers with the caller's name and reason attached.",
      },
    ],
  },
  {
    key: "factory",
    label: "Sandbox factory and guardrails",
    start: "2027-01-05",
    due: "2027-01-09",
    owner: "platform",
    goal: "A job goes in, validated work comes out, and nothing ships without a human saying yes.",
    gate: "A planted bad job — one that writes where it should not, or reaches for the network — is caught by a gate and quarantined by name.",
    tasks: [
      {
        title: "Typed job intake",
        detail: "What to build, which repo, which gates it must clear, who owns it, and a spend ceiling per job.",
      },
      {
        title: "Generate, validate, receipt, queue",
        detail: "The pipeline runs the gates in order and stops at the first failure. Nothing reaches the approval queue without a passing receipt.",
      },
      {
        title: "Guardrails end to end",
        detail: "No network in the sandbox, no secrets inside the VM, one job per workspace, a hard spend cap, and a kill switch per run.",
      },
      {
        title: "Failure has a name",
        detail: "A quarantined job says which gate failed and what it saw, so a person can fix it instead of guessing.",
      },
    ],
  },
  {
    key: "outbound",
    label: "Outbound",
    start: "2027-01-12",
    due: "2027-01-16",
    owner: "eden",
    goal: "One place to send a batch by SMS, MMS, voice or email, with a human saying yes before anything leaves.",
    gate: "A ten-message test to your own numbers sends and logs with a provider id. The same batch without approval sends nothing.",
    tasks: [
      {
        title: "The composer",
        detail: "Pick a segment, pick the channels, preview exactly what each person receives, and see the cost before sending.",
      },
      {
        title: "Approval before dispatch",
        detail: "Nothing sends until an owner approves that exact batch. The approved content hash cannot change underneath it.",
      },
      {
        title: "Quiet hours, opt-outs and caps",
        detail: "Per-person frequency limits, a hard stop on anyone who opted out, and a ceiling on any one batch.",
      },
      {
        title: "A stop button and a receipt",
        detail: "Halt a batch mid-run, and log every send with its provider id, status and time so a delivery can be proven.",
      },
    ],
  },
  {
    key: "marketing",
    label: "Marketing engine",
    start: "2027-01-19",
    due: "2027-01-30",
    owner: "eden",
    goal: "One sentence in, a branded multi-channel packet out, and every claim traceable to its source.",
    gate: "One packet per company, where every factual claim resolves to a source reference and a planted false testimonial is rejected.",
    tasks: [
      {
        title: "Install the Prompt Lab chain",
        detail: "P00 to P12 as the actual pipeline, with the input contract, the artifact hashes and the hard-fail rules intact.",
      },
      {
        title: "Brand kit from the uploaded logo",
        detail: "Colours, type and voice per company, so nothing needs re-styling by hand and nothing drifts between channels.",
      },
      {
        title: "The packet builder",
        detail: "Email, SMS, MMS and print flyer from one brief, per company, with the same offer and the same proof across all four.",
      },
      {
        title: "Promo and discount rules",
        detail: "Read the live offer from the website and the social accounts. Never invent a discount, a deadline or a result.",
      },
      {
        title: "Claim review before dispatch",
        detail: "Every unverified number, testimonial or certification is caught before the packet leaves the building.",
      },
    ],
  },
  {
    key: "radar",
    label: "RADAR and the think tank",
    start: "2027-02-02",
    due: "2027-02-13",
    owner: "eden",
    goal: "A daily read of the market that a person can actually act on.",
    gate: "Twenty-five ranked ideas, at least ninety percent carrying a live source URL, and zero invented statistics.",
    tasks: [
      {
        title: "The daily scan",
        detail: "Search trends, city growth, sector economics, construction and coatings signals, starting in Florida and widening from there.",
      },
      {
        title: "Ranked ideas with evidence",
        detail: "Each idea carries its source URL, the date it was observed, and the confidence it deserves. Observation, hypothesis and experiment stay separate.",
      },
      {
        title: "The charts",
        detail: "Keyword volume, city growth and sector split, on one page that reads at a glance.",
      },
      {
        title: "Write it to Drive and Sheets",
        detail: "A dated tab per run, so the history is comparable and the trend is visible instead of remembered.",
      },
    ],
  },
  {
    key: "fleet",
    label: "Intel, government, and Eden as leader",
    start: "2027-02-16",
    due: "2027-03-06",
    owner: "eden",
    goal: "Know who buys, who we beat, and hand the work off instead of doing it.",
    gate: "Eden hands a task to a desk, checks the result and reports it, without doing the work herself.",
    tasks: [
      {
        title: "Buyer intelligence",
        detail: "Who buys, from whom, at what price, and what would make them switch. Named companies, not market averages.",
      },
      {
        title: "The sector taxonomy",
        detail: "Residential, commercial, industrial and government, each with the categories that actually buy our flooring.",
      },
      {
        title: "The government track",
        detail: "SAM.gov and Google Places wired in, the top firms benchmarked, and what they do that we do not yet.",
      },
      {
        title: "The agent fleet",
        detail: "Sales and marketing agents per channel, image and video generation, and Eden on camera through HeyGen.",
      },
      {
        title: "The VTR answer",
        detail: "A written answer on the outbound video calling system: what it takes, what it costs, and whether it is worth it.",
      },
      {
        title: "Rewrite her operating model",
        detail: "She decides, delegates and checks. She only does the work nobody else can do — and says who owns everything else.",
      },
    ],
  },
];

export const PLAN_TASKS = BUILD_PHASES.flatMap((phase, phaseIndex) =>
  phase.tasks.map((task, index) => ({
    phase: phase.key,
    phase_label: phase.label,
    title: task.title,
    detail: task.detail,
    owner: phase.owner,
    start: phase.start,
    due: phase.due,
    gate: phase.gate,
    status: "todo",
    order: (phaseIndex + 1) * 100 + index,
  })),
);