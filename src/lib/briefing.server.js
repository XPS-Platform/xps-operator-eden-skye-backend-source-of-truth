import { approvedProfile } from "@/lib/approved-profile";
import { BRIDGE_TOOLS } from "@/lib/bridge-tools";
import { GOOGLE_SURFACES, KIND_LABEL, groupTools } from "@/lib/access";

const emailsOf = (record) => (Array.isArray(record.emails) ? record.emails : []).map((value) => String(value).toLowerCase());

async function isConnected(db, surface) {
  try {
    const connection =
      surface.mode === "byo"
        ? await db.connectors.getWorkspaceConnection(surface.connector)
        : await db.connectors.getConnection(surface.integration);
    return Boolean(connection?.accessToken);
  } catch {
    return false;
  }
}

// Everything she needs at the top of a session, in one payload: who she is, what
// she can reach, the companies she serves, and the workflows she already knows.
export async function buildBriefing(db) {
  const [profilePage, skillPage, ownerPage, companyPage, playbookPage, standardPage, templateCount, appCount, briefingPage] = await Promise.all([
    approvedProfile(db).then((profile) => ({items:[profile]})),
    db.entities.Skill.filter({ enabled: true }, { sort: "created_date", limit: 50 }),
    db.entities.Memory.filter({}, { sort: "created_date", limit: 20 }),
    db.entities.Tenant.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Playbook.filter({ enabled: true }, { sort: "created_date", limit: 100 }),
    db.entities.Doctrine.filter({}, { sort: "order", limit: 60 }),
    db.entities.Template.count({}),
    db.entities.AppCatalog.count({}),
    db.entities.Briefing.filter({}, { sort: "-briefing_date", limit: 5 }),
  ]);

  const google = [];
  for (const surface of GOOGLE_SURFACES) {
    const connected = await isConnected(db, surface);
    google.push({
      name: surface.label,
      account: surface.account ?? "",
      abilities: connected ? surface.abilities : [],
      connected,
      note: surface.note ?? "",
    });
  }

  const profile = profilePage.items?.[0] ?? null;

  return {
    you: {
      name: profile?.name ?? "Operator",
      role: profile?.role ?? "",
      greeting: profile?.greeting ?? "",
      instructions: profile?.system_instructions ?? "",
      autonomy: profile?.autonomy_level ?? "act",
    },
    access: {
      tool_count: BRIDGE_TOOLS.length,
      kinds: groupTools().map((group) => ({ kind: group.kind, label: KIND_LABEL[group.kind], tools: group.tools })),
      google,
    },
    owners: (ownerPage.items ?? []).map((owner) => ({
      name: owner.display_name,
      role: owner.role,
      emails: emailsOf(owner),
      phones: (owner.phones ?? []).map(String),
      preferences: owner.preferences,
      never_do: owner.never_do,
    })),
    companies: (companyPage.items ?? []).map((company) => ({
      name: company.name,
      url: company.url ?? "",
      notes: company.notes ?? "",
    })),
    skills: (skillPage.items ?? []).map((skill) => ({
      name: skill.name,
      description: skill.description,
      instructions: skill.instructions,
    })),
    playbooks: (playbookPage.items ?? []).map((playbook) => ({
      name: playbook.name,
      trigger: playbook.trigger,
      category: playbook.category,
    })),
    standards: (standardPage.items ?? []).map((entry) => ({ title: entry.title, section: entry.section })),
    industry: (standardPage.items ?? [])
      .filter((entry) => String(entry.section || "").toLowerCase() === "industry")
      .map((entry) => ({ title: entry.title, standard: entry.body })),
    benchmark: (standardPage.items ?? [])
      .filter((entry) => String(entry.section || "").toLowerCase() === "benchmark")
      .map((entry) => ({ title: entry.title, standard: entry.body })),
    workspace: { templates: templateCount, apps: appCount },
    recent_briefings: (briefingPage.items ?? []).map((entry) => ({
      date: entry.briefing_date,
      title: entry.title,
      summary: entry.summary,
      open_items: entry.open_items ?? [],
    })),
    next: "Read your standards with get_benchmark_bible, identify_owner, and recall_briefings so you never repeat yourself. If a human is needed now, reach one with escalate_to_owner before anything else.",
  };
}

// Her memory of what she has already told an owner, so a later session can pick it up.
export async function saveBriefingRecord(db, payload) {
  return db.entities.Briefing.create({
    title: payload.title,
    briefing_date: new Date().toISOString(),
    kind: payload.kind || "session",
    owner_key: payload.owner_key || "",
    tenant_name: payload.tenant_name || "",
    summary: payload.summary,
    body: payload.body || "",
    highlights: payload.highlights ?? [],
    open_items: payload.open_items ?? [],
    source: payload.source || "tavus",
  });
}

export async function recallBriefings(db, { query = "", limit = 5 } = {}) {
  const page = await db.entities.Briefing.filter({}, { sort: "-briefing_date", limit: 50 });
  let items = page.items ?? [];
  if (query) {
    const needle = query.toLowerCase();
    items = items.filter((entry) =>
      `${entry.title} ${entry.summary} ${entry.body} ${(entry.highlights ?? []).join(" ")} ${(entry.open_items ?? []).join(" ")}`
        .toLowerCase()
        .includes(needle),
    );
  }
  return items.slice(0, limit);
}
