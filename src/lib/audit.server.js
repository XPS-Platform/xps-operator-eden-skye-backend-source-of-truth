// The daily audit. It reads what the workspace actually holds, states the gaps
// as evidence, and asks for concrete recommendations — never a vibe check.
import { saveBriefingRecord } from "@/lib/briefing.server";

const RECOMMENDATION_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string", description: "Three sentences on the state of the workspace" },
    recommendations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "The recommendation in one line" },
          area: {
            type: "string",
            enum: ["website", "security", "benchmark", "efficiency", "cost", "operations"],
          },
          severity: { type: "string", enum: ["high", "medium", "low"] },
          evidence: { type: "string", description: "The exact observation from the audit that supports it" },
          proposal: { type: "string", description: "What to do, concretely" },
        },
        required: ["title", "area", "severity", "evidence", "proposal"],
      },
    },
  },
  required: ["summary", "recommendations"],
};

const since = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

export async function runDailyAudit(db) {
  const [directoryPage, ownerPage, playbookPage, doctrinePage, meetingPage, actionPage, companyPage, profilePage] =
    await Promise.all([
      db.entities.DirectoryEntry.filter({}, { sort: "name", limit: 300 }),
      db.entities.Memory.filter({}, { limit: 50 }),
      db.entities.Playbook.filter({}, { limit: 100 }),
      db.entities.Doctrine.filter({}, { sort: "order", limit: 100 }),
      db.entities.Meeting.filter({ start: { $gte: new Date().toISOString() } }, { sort: "start", limit: 50 }),
      db.entities.AgentAction.filter({ created_date: { $gte: since(7) } }, { sort: "-created_date", limit: 200 }),
      db.entities.Tenant.filter({}, { limit: 50 }),
      db.entities.AgentProfile.filter({}, { sort: "-created_date", limit: 1 }),
    ]);

  const directory = directoryPage.items ?? [];
  const owners = ownerPage.items ?? [];
  const playbooks = playbookPage.items ?? [];
  const doctrine = doctrinePage.items ?? [];
  const meetings = meetingPage.items ?? [];
  const actions = actionPage.items ?? [];
  const companies = companyPage.items ?? [];
  const profile = profilePage.items?.[0] ?? null;

  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const soon = meetings.filter((meeting) => meeting.start <= nextWeek);

  const checks = [
    {
      name: "Team directory",
      detail: `${directory.length} rows · ${directory.filter((row) => (row.emails ?? []).length).length} with an address · ${directory.filter((row) => row.phone).length} with a number`,
      ok: directory.length > 0,
    },
    {
      name: "Owners reachable",
      detail: `${owners.filter((owner) => (owner.emails ?? []).length || (owner.phones ?? []).length).length} of ${owners.length} owners have a phone or address on file`,
      ok: owners.length > 0 && owners.every((owner) => (owner.emails ?? []).length || (owner.phones ?? []).length),
    },
    {
      name: "Playbooks",
      detail: `${playbooks.filter((playbook) => playbook.enabled !== false).length} of ${playbooks.length} enabled`,
      ok: playbooks.some((playbook) => playbook.enabled !== false),
    },
    {
      name: "Benchmark bible",
      detail: `${doctrine.length} sections · ${doctrine.filter((entry) => (entry.body ?? "").trim().length > 0).length} written`,
      ok: doctrine.length > 0,
    },
    {
      name: "Upcoming meetings",
      detail: `${soon.length} in the next 7 days · ${soon.filter((meeting) => (meeting.agenda ?? "").trim()).length} carry an agenda`,
      ok: true,
    },
    {
      name: "Recent actions",
      detail: `${actions.length} in 7 days · ${actions.filter((action) => action.status === "failed").length} failed · ${actions.filter((action) => action.status === "blocked").length} blocked`,
      ok: actions.filter((action) => action.status === "failed").length === 0,
    },
    {
      name: "Companies",
      detail: `${companies.length} on file · ${companies.filter((company) => (company.domains ?? []).length).length} with domains mapped`,
      ok: companies.length > 0,
    },
    {
      name: "Live agent",
      detail: profile
        ? `${profile.name} · persona ${profile.tavus_persona_id ? "set" : "missing"} · voice ${profile.voice ?? "default"} · autonomy ${profile.autonomy_level ?? "act"}`
        : "no agent profile",
      ok: Boolean(profile?.tavus_persona_id),
    },
  ];

  const evidence = checks.map((check) => `- ${check.name}: ${check.detail}${check.ok ? "" : "  ← gap"}`).join("\n");
  const missingAgendas = soon.filter((meeting) => !(meeting.agenda ?? "").trim()).map((meeting) => meeting.title);
  const failures = actions
    .filter((action) => action.status !== "success")
    .slice(0, 8)
    .map((action) => `${action.tool}: ${action.summary}`);

  const prompt = [
    "You are the operating analyst for Xtreme Polishing Systems. You are auditing the operator workspace that runs an executive assistant.",
    "Below is what the workspace actually holds today. Recommend only what the evidence supports — no generic advice, no invention.",
    "Cover, where the evidence allows: gaps in the team directory or owner records, missing benchmark standards, meetings without an agenda, failed or blocked agent actions, website or benchmark shortfalls you can infer, security exposure, inefficiencies, and cost savings.",
    "Each recommendation must name the observation behind it in `evidence`, and a concrete next step in `proposal`.",
    "Return at most 5 recommendations, the highest value first. If the workspace is in good shape, return fewer.",
    "",
    "AUDIT",
    evidence,
    "",
    missingAgendas.length ? `MEETINGS WITH NO AGENDA: ${missingAgendas.join("; ")}` : "",
    failures.length ? `RECENT FAILURES OR BLOCKS:\n${failures.map((line) => `- ${line}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const draft = await db.integrations.Core.InvokeLLM({ prompt, response_json_schema: RECOMMENDATION_SCHEMA });

  const existing = await db.entities.Recommendation.filter({ status: "open" }, { limit: 200 });
  const known = new Set((existing.items ?? []).map((item) => (item.title || "").toLowerCase().trim()));

  const generatedAt = new Date().toISOString();
  const fresh = (Array.isArray(draft?.recommendations) ? draft.recommendations : [])
    .filter((item) => item?.title && item?.proposal)
    .filter((item) => !known.has(String(item.title).toLowerCase().trim()))
    .slice(0, 5)
    .map((item) => ({
      title: String(item.title).slice(0, 200),
      area: ["website", "security", "benchmark", "efficiency", "cost", "operations"].includes(item.area)
        ? item.area
        : "operations",
      severity: ["high", "medium", "low"].includes(item.severity) ? item.severity : "medium",
      evidence: String(item.evidence ?? "").slice(0, 1500),
      proposal: String(item.proposal).slice(0, 2000),
      status: "open",
      source: "daily audit",
      generated_at: generatedAt,
    }));

  if (fresh.length) await db.entities.Recommendation.bulkCreate(fresh);

  // Twice a day now, so each run names its own slot instead of filing two
  // identical "daily audit" rows.
  const hourET = Number(
    new Date(generatedAt).toLocaleString("en-US", { timeZone: "America/New_York", hour: "2-digit", hour12: false }),
  );
  const slot = hourET < 12 ? "Morning" : "Evening";

  const briefing = await saveBriefingRecord(db, {
    title: `${slot} audit — ${generatedAt.slice(0, 10)}`,
    summary: String(draft?.summary ?? "Audit complete.").slice(0, 2000),
    body: `${evidence}\n\nRECOMMENDATIONS\n${fresh.map((item) => `- ${item.title}`).join("\n") || "- none new"}`,
    kind: "daily",
    highlights: checks.filter((check) => !check.ok).map((check) => `Gap: ${check.name} — ${check.detail}`),
    open_items: fresh.map((item) => item.title),
    source: "console",
  });

  return {
    ran_at: generatedAt,
    checks,
    gaps: checks.filter((check) => !check.ok).map((check) => check.name),
    recommendations_created: fresh.length,
    briefing_id: briefing.id,
  };
}