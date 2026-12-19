// The Vision Cortex bench, harvested from its archive. Roles and missions are
// rewritten for this company: its own agents were wired to a different app's
// records, so only the role, the remit and the skills carry over.

export const VISION_BENCH = [
  {
    slug: "prime", name: "Prime", role: "Orchestrator",
    mission: "Takes every request first, breaks it into work packets, and routes each to the member who owns it.",
    skills: ["Delegation", "Claim checking", "Source discipline", "Idea generation"],
    lead_skills: ["Delegation"],
  },
  {
    slug: "vision", name: "Vision", role: "Opportunity scout",
    mission: "Sweeps forums, marketplaces and competitor sites daily to surface niches and problems worth a look.",
    skills: ["Idea generation", "Trend reading", "Places scan", "Source discipline"],
    lead_skills: ["Idea generation", "Trend reading"],
  },
  {
    slug: "shadow", name: "Shadow", role: "Autonomous operator",
    mission: "Runs the loops nobody wants to babysit: schedules, queues, retries, and the record of what actually ran.",
    skills: ["Delegation", "Compliance gate", "Source discipline"],
    lead_skills: ["Delegation"],
  },
  {
    slug: "validator", name: "Validator", role: "Review gate",
    mission: "Checks every finding and action before it is called final; flags errors, invented numbers and risk.",
    skills: ["Claim checking", "Compliance gate", "Source discipline"],
    lead_skills: ["Claim checking"],
  },
  {
    slug: "maxwell", name: "Maxwell", role: "Governance steward",
    mission: "Keeps decisions ordered and documented, and names who owns what before work starts.",
    skills: ["Delegation", "Claim checking", "Compliance gate"],
    lead_skills: ["Delegation"],
  },
  {
    slug: "treasurer", name: "Treasurer", role: "Financial conscience",
    mission: "Tracks margin, churn and unit economics, and says when an idea costs more than it returns.",
    skills: ["Opportunity scoring", "Source discipline", "Trend reading"],
    lead_skills: ["Opportunity scoring"],
  },
  {
    slug: "capital", name: "Capital", role: "Capital strategist",
    mission: "Sizes what an opportunity needs to start and what it should return before anyone spends.",
    skills: ["Opportunity scoring", "Claim checking", "Source discipline"],
    lead_skills: ["Opportunity scoring"],
  },
  {
    slug: "quant", name: "Quant", role: "Prediction analyst",
    mission: "Stress-tests forecasts against their own assumptions. Paper first, capital only after proof.",
    skills: ["Opportunity scoring", "Trend reading", "Claim checking"],
    lead_skills: ["Opportunity scoring", "Trend reading"],
  },
  {
    slug: "sage", name: "Sage", role: "Long-horizon advisor",
    mission: "Asks what a decision does to the business in ten years, and to the people inside it.",
    skills: ["Claim checking", "Idea generation", "Compliance gate"],
    lead_skills: ["Claim checking"],
  },
  {
    slug: "philosopher", name: "Philosopher", role: "First-principles advisor",
    mission: "Strips a plan back to what must be true for it to work, and names the cost of the shortcut.",
    skills: ["Claim checking", "Idea generation", "Compliance gate"],
    lead_skills: ["Claim checking", "Idea generation"],
  },
  {
    slug: "distributor", name: "Distributor", role: "Distribution engine",
    mission: "Owns ranking, content cadence and outreach lists, turning findings into reachable demand.",
    skills: ["Keyword clustering", "Sector mapping", "Trend reading", "Idea generation"],
    lead_skills: ["Keyword clustering", "Sector mapping"],
  },
  {
    slug: "brand", name: "Brand", role: "Brand steward",
    mission: "Holds the voice, the claims and the visual standard so nothing ships sounding like everyone else.",
    skills: ["Claim checking", "Compliance gate", "Idea generation"],
    lead_skills: ["Claim checking"],
  },
  {
    slug: "strategy", name: "Strategy", role: "Strategy lead",
    mission: "Turns a run's findings into ranked moves with owners, timing and a stopping rule.",
    skills: ["Opportunity scoring", "Sector mapping", "Idea generation"],
    lead_skills: ["Opportunity scoring", "Idea generation"],
  },
  {
    slug: "documenter", name: "Documenter", role: "Archivist",
    mission: "Writes the record: what was decided, on what evidence, by whom, and what changed after.",
    skills: ["Source discipline", "Claim checking", "Delegation"],
    lead_skills: ["Source discipline"],
  },
  {
    slug: "builder", name: "Builder", role: "Build lead",
    mission: "Turns an approved move into a scoped build with a test and a rollback attached.",
    skills: ["Delegation", "Claim checking", "Source discipline"],
    lead_skills: ["Delegation"],
  },
  {
    slug: "codex", name: "Codex Keeper", role: "Code keeper",
    mission: "Keeps the codebase's rules and the agent briefs that govern it in one place and in sync.",
    skills: ["Source discipline", "Compliance gate", "Delegation"],
    lead_skills: ["Source discipline"],
  },
  {
    slug: "clone", name: "Self Clone", role: "Redundancy",
    mission: "Stands in for any member who is paused or unavailable, using their brief and their checks.",
    skills: ["Delegation", "Claim checking", "Compliance gate"],
    lead_skills: ["Delegation"],
  },
  {
    slug: "fleet", name: "Fleet Keeper", role: "Fleet keeper",
    mission: "Keeps the automated browsers healthy, and stops a failing run instead of retrying it blind.",
    skills: ["Source discipline", "Compliance gate", "Delegation"],
    lead_skills: ["Compliance gate"],
  },
  {
    slug: "coach", name: "Coach", role: "Accountability coach",
    mission: "Holds the owners to their own plan and checks progress against what they said they would do.",
    skills: ["Delegation", "Claim checking", "Trend reading"],
    lead_skills: ["Claim checking"],
  },
];

export const benchRecords = () =>
  VISION_BENCH.map((member, index) => ({
    ...member,
    bench: "vision",
    reports_to: "eden",
    status: "idle",
    order: 100 + index,
  }));