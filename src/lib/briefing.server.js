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
  const [profilePage, skillPage, ownerPage, companyPage, playbookPage, standardPage, templateCount, appCount] = await Promise.all([
    db.entities.AgentProfile.filter({}, { sort: "-created_date", limit: 1 }),
    db.entities.Skill.filter({ enabled: true }, { sort: "created_date", limit: 50 }),
    db.entities.Memory.filter({}, { sort: "created_date", limit: 20 }),
    db.entities.Tenant.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Playbook.filter({ enabled: true }, { sort: "created_date", limit: 100 }),
    db.entities.Doctrine.filter({}, { sort: "order", limit: 60 }),
    db.entities.Template.count({}),
    db.entities.AppCatalog.count({}),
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
    workspace: { templates: templateCount, apps: appCount },
    next: "Read your standards with get_benchmark_bible, then identify_owner before you act.",
  };
}