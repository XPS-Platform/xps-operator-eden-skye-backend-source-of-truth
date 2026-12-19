// The think tank: five members, one shared ten-skill kit. Each member leads on
// three of the ten. Eden is the delegator: she hands work out and checks it.

export const TEN_SKILLS = [
  { name: "Source discipline", note: "Every number carries its source, date and scope, or it is marked unknown." },
  { name: "Places scan", note: "Reads competitor density, review depth and websites by city from Google Places." },
  { name: "Keyword clustering", note: "Groups phrases by intent: learn, fix, buy, bid, compare." },
  { name: "Opportunity scoring", note: "Weighs demand, buyer economics and white space, and shows its weights." },
  { name: "Trend reading", note: "Compares this run with the last and says what actually moved." },
  { name: "Sector mapping", note: "Places every finding in residential, commercial, industrial or government." },
  { name: "Claim checking", note: "Labels every statement fact, vendor claim, modeled or inference." },
  { name: "Idea generation", note: "Turns a finding into a ranked idea with one bounded experiment." },
  { name: "Compliance gate", note: "Stops at restricted sources, unconsented outreach and invented numbers." },
  { name: "Delegation", note: "Hands a task to the right desk with a check, then verifies the result." },
];

export const TEAM = [
  {
    slug: "eden",
    name: "Eden",
    role: "Chair and delegator",
    mission: "Reads the run, decides what matters, hands each follow-up to a member or a desk, and checks it came back true.",
    lead_skills: ["Delegation", "Idea generation", "Claim checking"],
    reports_to: "",
  },
  {
    slug: "scout",
    name: "Scout",
    role: "Market scanner",
    mission: "Runs the daily Places scan across the seed list and logs what is actually on page one in each city.",
    lead_skills: ["Places scan", "Source discipline", "Trend reading"],
    reports_to: "eden",
  },
  {
    slug: "cartographer",
    name: "Cartographer",
    role: "City and sector mapper",
    mission: "Turns raw scans into city rankings and a white-space read, starting with Florida.",
    lead_skills: ["Sector mapping", "Opportunity scoring", "Trend reading"],
    reports_to: "eden",
  },
  {
    slug: "analyst",
    name: "Analyst",
    role: "Keyword and demand analyst",
    mission: "Keeps the keyword seed list clean, clusters it by intent and flags what still needs real volume data.",
    lead_skills: ["Keyword clustering", "Source discipline", "Opportunity scoring"],
    reports_to: "eden",
  },
  {
    slug: "sentinel",
    name: "Sentinel",
    role: "Compliance and claims",
    mission: "Blocks restricted sources, unverified claims and unconsented outreach before anything leaves the building.",
    lead_skills: ["Compliance gate", "Claim checking", "Source discipline"],
    reports_to: "eden",
  },
];

export const teamRecords = () =>
  TEAM.map((member, index) => ({
    ...member,
    skills: TEN_SKILLS.map((skill) => skill.name),
    status: "idle",
    order: index,
  }));