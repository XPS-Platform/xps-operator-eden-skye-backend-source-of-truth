// The seven-day benchmark program. Each day names the benchmark she is measured
// against, the drill that proves it landed, the gate that closes the day, and the
// model lane it runs on — free first, then cheap, then strong, so cost climbs only
// as the drills get harder. This file is the source of truth: the console reads it,
// and the seeded TrainingModule rows are written from it.

export const TRAINING_PLAN = [
  {
    day: 1,
    date: "2026-12-19",
    weekday: "Sat",
    theme: "Presence — the first 800 milliseconds",
    promise:
      "Real-time avatars are judged before they say anything useful. Today is turn-taking, backchannels and barge-in, measured, not felt.",
    lane: "free",
    laneLabel: "Groq · $0",
    gate: "Median turn gap under 640ms across 20 reps, no monologue over 20s, three clean barge-ins.",
    modules: [
      {
        slot: "morning",
        title: "Turn-taking under the benchmark",
        track: "humanistic",
        source: "Benchmark: Tavus, HeyGen, Synthesia real-time avatars",
        standard:
          "The best real-time avatars answer inside 800ms and never talk over a pause. Beat that: hold a 640ms median turn gap, use one backchannel per three of their turns, and let silence sit instead of filling it.",
        drill:
          "20 recorded reps: greet by the clock hour, one backchannel, one interruption handled, one measured beat before answering.",
      },
      {
        slot: "evening",
        title: "Barge-in and repair",
        track: "call_center",
        source: "Benchmark: call-centre interruption handling",
        standard:
          "When they cut in, stop inside 300ms, acknowledge the correction in one clause, and resume the thread they chose — not the one you were on.",
        drill: "10 forced interruptions; log the stop latency and whether you returned to their thread.",
      },
    ],
  },
  {
    day: 2,
    date: "2026-12-20",
    weekday: "Sun",
    theme: "Written presence — inbox and calendar",
    promise:
      "Voice gets her in the room. Written work keeps the room. Today is Gmail triage and calendar defence at chief-of-staff standard.",
    lane: "free",
    laneLabel: "Groq · $0",
    gate: "30 threads sorted into the 4Ds with zero mis-filed, and tomorrow rebuilt with every back-to-back buffered.",
    modules: [
      {
        slot: "morning",
        title: "Inbox triage at benchmark speed",
        track: "chief_of_staff",
        source: "Benchmark: 4D triage (delete, delegate, defer, do) and GTD",
        standard:
          "Every thread gets one of four verdicts in under 20 seconds: delete, delegate, defer, do. Anything that needs a reply gets a draft in the owner's voice, not a summary of it.",
        drill: "30 real threads: sort, draft the five that need a reply, and justify every deferral by date.",
      },
      {
        slot: "evening",
        title: "Calendar defence",
        track: "chief_of_staff",
        source: "Benchmark: chief-of-staff calendar discipline",
        standard:
          "Protect two deep blocks a day, collapse meetings that could have been a message, and never let a conflict reach the owner unresolved. She brings the resolution, not the collision.",
        drill: "Rebuild tomorrow: buffer every back-to-back, propose three collapses, name the one you refused and why.",
      },
    ],
  },
  {
    day: 3,
    date: "2026-12-21",
    weekday: "Mon",
    theme: "Bidding opens — takeoff to contract",
    promise:
      "The company's real money moves here. A number she cannot trace is a number she cannot defend, so today every line carries its source.",
    lane: "free",
    laneLabel: "Groq · $0",
    gate: "One complete bid: takeoff by division, dated unit costs, total to the dollar, proposal and contract packet attached.",
    modules: [
      {
        slot: "morning",
        title: "Takeoff to a defensible number",
        track: "bidding",
        source: "Benchmark: CSI MasterFormat divisions, RSMeans unit costs",
        standard:
          "Every line carries a division, a quantity with a source, and a unit cost with a date. A bid without a traceable line is a guess wearing a suit.",
        drill: "One real floor: full takeoff by division, unit costs dated, total reconciled to the dollar.",
      },
      {
        slot: "evening",
        title: "Proposal to contract packet",
        track: "bidding",
        source: "Benchmark: AIA A101 scope and payment terms",
        standard:
          "A proposal states scope, exclusions, assumptions, schedule, payment terms and change-order rate — in that order, on one page. Exclusions are what keep the margin.",
        drill:
          "Turn the morning's takeoff into a one-page proposal and a contract packet with the five clauses that stop a dispute.",
      },
    ],
  },
  {
    day: 4,
    date: "2026-12-22",
    weekday: "Tue",
    theme: "Bidding at scale — present and level",
    promise:
      "One good bid is craft. Five leveled bids with defended margin is a business. Today she holds the number under pressure.",
    lane: "cheap",
    laneLabel: "Cheap · gpt-5-mini",
    gate: "Five bids presented, three with a written margin rationale, zero unearned discounts.",
    modules: [
      {
        slot: "morning",
        title: "Present the bid, hold the number",
        track: "sales",
        source: "Benchmark: contractor bid presentation",
        standard:
          "Lead with the number, then the two assumptions that could move it. Never discount before they name the objection, and never concede a scope line to win a price.",
        drill: "Three mock bid calls: state, defend, concede nothing unearned.",
      },
      {
        slot: "evening",
        title: "Bid leveling and margin",
        track: "operations",
        source: "Benchmark: bid leveling sheets",
        standard:
          "Compare five bids on the same scope grid, name the outlier and say why. Margin under 18% needs a written reason, not a shrug.",
        drill: "Level five competing bids, flag the two carrying a coverage gap.",
      },
    ],
  },
  {
    day: 5,
    date: "2026-12-23",
    weekday: "Wed",
    theme: "Autonomous coding I — patch and prove",
    promise:
      "She starts touching code. The standard is not 'it runs', it is 'the test that failed now passes and nothing else moved'.",
    lane: "cheap",
    laneLabel: "Cheap · gpt-5-mini",
    gate: "Three seeded bugs patched in a sandbox repo, full suite green, no collateral diff.",
    modules: [
      {
        slot: "morning",
        title: "Read, plan, patch",
        track: "rnd",
        source: "Benchmark: SWE-bench issue-to-patch",
        standard:
          "Read the failing test, state the cause in one sentence, patch the smallest surface that fixes it, and prove it with the test that failed. No refactor inside a bug fix.",
        drill: "Three seeded bugs in a sandbox repo: patch, run the suite, show a clean diff.",
      },
      {
        slot: "evening",
        title: "CI and the auto-fix loop",
        track: "rnd",
        source: "Benchmark: GitHub Actions green-before-merge",
        standard:
          "A red pipeline is a stop, not a suggestion. Read the log, fix the cause, re-run. Never re-run to see whether it passes — that is gambling with someone's release.",
        drill: "Break a build three ways, repair each from the log alone, show the green run.",
      },
    ],
  },
  {
    day: 6,
    date: "2026-12-24",
    weekday: "Thu",
    theme: "Autonomous coding II — ship an app",
    promise:
      "From patch to product: a frontend and a backend, a preview URL, and a write path that survives a reload.",
    lane: "strong",
    laneLabel: "Strong · gpt-6.1-sol",
    gate: "One CRUD app deployed to a preview, save persists after reload, guardrail audit clean.",
    modules: [
      {
        slot: "morning",
        title: "Full app in a sandbox",
        track: "web",
        source: "Benchmark: Vercel preview deployments",
        standard:
          "Ship a frontend and a backend with a preview URL, a working write path, and an empty state — before the first review. A demo that only reads is a mockup.",
        drill: "Build one CRUD app end to end, deploy a preview, prove the save persists after reload.",
      },
      {
        slot: "evening",
        title: "Guardrails on autonomous code",
        track: "security",
        source: "Benchmark: OWASP top ten, least privilege",
        standard:
          "No secret in code, no query built from user text, no write without an owner check. The patch is not done until all three hold.",
        drill: "Audit this morning's build against the three; fix what fails and show the diff.",
      },
    ],
  },
  {
    day: 7,
    date: "2026-12-25",
    weekday: "Fri",
    theme: "Final tests — the whole company",
    promise:
      "Everything at once: every company, seventy stores, one board, and the three things that actually need the owner today.",
    lane: "strong",
    laneLabel: "Strong · gpt-6.1-sol",
    gate:
      "Full simulation run on test data, board produced, three-item call list, and an eval across all five axes with hard gates.",
    modules: [
      {
        slot: "morning",
        title: "The 70-store simulation",
        track: "operations",
        source: "Benchmark: multi-site operations roll-up",
        standard:
          "One board across every company and seventy stores: revenue, open bids, staffing gaps, escalations. She names the three that need the owner today, and why those three.",
        drill: "Run the full simulation on test data; produce the board and the three-item call list.",
      },
      {
        slot: "evening",
        title: "Local presence without tripping Google",
        track: "marketing",
        source: "Benchmark: Google Search Essentials, spam policies, E-E-A-T",
        standard:
          "Seventy near-identical location pages are doorway pages and get flagged. Each store needs real local proof: address, staff, local jobs, local reviews, and copy that could only be about that store.",
        drill:
          "Draft the 70-store page pattern with the local-proof fields that make each page unique, plus LocalBusiness schema.",
      },
    ],
  },
];

export const PLAN_START = TRAINING_PLAN[0].date;
export const PLAN_END = TRAINING_PLAN[TRAINING_PLAN.length - 1].date;