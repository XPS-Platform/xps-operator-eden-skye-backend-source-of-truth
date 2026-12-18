import { BRIDGE_TOOLS } from "@/lib/bridge-tools";

const WRITE_TOOLS = new Set(BRIDGE_TOOLS.filter((tool) => tool.kind === "write").map((tool) => tool.name));
const AUTONOMY_RANK = { suggest: 1, act: 2, full: 3 };

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const clamp = (value, fallback, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
};
const tagList = (tags) =>
  Array.isArray(tags)
    ? tags
        .map((tag) => str(tag, 40))
        .filter(Boolean)
        .slice(0, 8)
    : [];

async function loadProfile(db) {
  const page = await db.entities.AgentProfile.filter({}, { sort: "-created_date", limit: 1 });
  return page.items?.[0] ?? null;
}

// The bridge acts as the app's owner, so every record it writes is stamped with
// that owner — otherwise the owner's own screens would not be allowed to see it.
async function record(db, ownerId, entry) {
  try {
    await db.entities.AgentAction.create({ ...entry, created_by_id: ownerId });
  } catch {
    // A failed log write must never turn a successful tool call into an error.
  }
}

export async function runBridgeTool({ db, tool, args = {} }) {
  const started = Date.now();
  const profile = await loadProfile(db);
  const ownerId = profile?.created_by_id;
  const definition = BRIDGE_TOOLS.find((entry) => entry.name === tool);

  const finish = async (status, summary, result, detail = "") => {
    await record(db, ownerId, {
      tool: tool || "unknown",
      summary,
      status,
      source: "tavus",
      detail: str(detail, 900),
      duration_ms: Date.now() - started,
    });
    return status === "success" ? { ok: true, tool, result } : { ok: false, tool, error: summary };
  };

  if (!definition) return finish("failed", `Unknown tool "${str(tool, 60) || "(none)"}"`, null);

  if (profile) {
    const enabled = Array.isArray(profile.enabled_tools) ? profile.enabled_tools : [];
    if (enabled.length && !enabled.includes(tool)) {
      return finish("blocked", `“${tool}” is switched off in her profile`, null);
    }
    if (WRITE_TOOLS.has(tool) && (AUTONOMY_RANK[profile.autonomy_level] ?? 2) < 2) {
      return finish("blocked", `Blocked ${tool} — autonomy is set to Suggest`, null);
    }
  }

  if (tool === "get_agent_brief") {
    const skills = await db.entities.Skill.filter({ enabled: true }, { sort: "created_date", limit: 50 });
    const templateCount = await db.entities.Template.count({});
    const appCount = await db.entities.AppCatalog.count({});
    return finish("success", "Loaded her operating brief", {
      name: profile?.name ?? "Operator",
      role: profile?.role ?? "",
      greeting: profile?.greeting ?? "",
      instructions: profile?.system_instructions ?? "",
      autonomy: profile?.autonomy_level ?? "act",
      enabled_tools: profile?.enabled_tools ?? [],
      skills: (skills.items ?? []).map((skill) => ({
        name: skill.name,
        description: skill.description,
        instructions: skill.instructions,
      })),
      workspace: { templates: templateCount, apps: appCount },
    });
  }

  if (tool === "search_templates") {
    const query = str(args.query ?? args.q, 120).toLowerCase();
    const category = str(args.category, 80).toLowerCase();
    const limit = clamp(args.limit, 10, 1, 50);
    const page = await db.entities.Template.filter({}, { sort: "-updated_date", limit: 200 });
    let items = page.items ?? [];
    if (category) items = items.filter((entry) => (entry.category || "").toLowerCase() === category);
    if (query) {
      items = items.filter((entry) =>
        `${entry.name} ${entry.description} ${entry.category} ${(entry.tags || []).join(" ")}`.toLowerCase().includes(query),
      );
    }
    const found = items.slice(0, limit);
    return finish(
      "success",
      `Found ${found.length} template${found.length === 1 ? "" : "s"}${query ? ` for “${query}”` : ""}`,
      {
        count: found.length,
        templates: found.map((entry) => ({
          id: entry.id,
          name: entry.name,
          category: entry.category,
          description: entry.description,
          tags: entry.tags ?? [],
        })),
      },
    );
  }

  if (tool === "get_template") {
    const id = str(args.id, 60);
    const name = str(args.name, 200);
    let template = null;
    if (id) template = await db.entities.Template.get(id).catch(() => null);
    else if (name) {
      const page = await db.entities.Template.filter({}, { limit: 200 });
      template = (page.items ?? []).find((entry) => (entry.name || "").toLowerCase() === name.toLowerCase()) ?? null;
    }
    if (!template) return finish("failed", `No template matched ${name || id || "that request"}`, null);
    const uses = (template.uses ?? 0) + 1;
    await db.entities.Template.update(template.id, { uses });
    return finish("success", `Opened “${template.name}”`, {
      id: template.id,
      name: template.name,
      category: template.category,
      description: template.description,
      body: template.body,
      tags: template.tags ?? [],
      uses,
    });
  }

  if (tool === "save_template") {
    const name = str(args.name, 200);
    if (!name) return finish("failed", "save_template needs a name", null);
    const created = await db.entities.Template.create({
      name,
      category: str(args.category, 80) || "General",
      description: str(args.description, 500),
      body: str(args.body, 8000),
      tags: tagList(args.tags),
      uses: 0,
      status: "active",
      created_by_id: ownerId,
    });
    return finish("success", `Saved “${name}” to Templates`, { id: created.id, name: created.name });
  }

  if (tool === "update_template") {
    const id = str(args.id, 60);
    if (!id) return finish("failed", "update_template needs an id", null);
    const patch = {};
    if (args.name !== undefined) patch.name = str(args.name, 200);
    if (args.category !== undefined) patch.category = str(args.category, 80);
    if (args.description !== undefined) patch.description = str(args.description, 500);
    if (args.body !== undefined) patch.body = str(args.body, 8000);
    if (args.tags !== undefined) patch.tags = tagList(args.tags);
    if (!Object.keys(patch).length) return finish("failed", "Nothing to update", null);
    const updated = await db.entities.Template.update(id, patch).catch(() => null);
    if (!updated) return finish("failed", "That template could not be found", null);
    return finish("success", `Updated “${updated.name}”`, { id: updated.id, name: updated.name });
  }

  if (tool === "list_apps") {
    const query = str(args.query ?? args.q, 120).toLowerCase();
    const status = str(args.status, 40).toLowerCase();
    const page = await db.entities.AppCatalog.filter({}, { sort: "-updated_date", limit: 200 });
    let items = page.items ?? [];
    if (status) items = items.filter((entry) => (entry.status || "").toLowerCase() === status);
    if (query) {
      items = items.filter((entry) =>
        `${entry.name} ${entry.description} ${entry.category} ${entry.notes}`.toLowerCase().includes(query),
      );
    }
    return finish("success", `Found ${items.length} app${items.length === 1 ? "" : "s"}`, {
      count: items.length,
      apps: items.map((entry) => ({
        id: entry.id,
        name: entry.name,
        status: entry.status,
        description: entry.description,
        url: entry.url,
      })),
    });
  }

  if (tool === "get_app") {
    const id = str(args.id, 60);
    const name = str(args.name, 200);
    let app = null;
    if (id) app = await db.entities.AppCatalog.get(id).catch(() => null);
    else if (name) {
      const page = await db.entities.AppCatalog.filter({}, { limit: 200 });
      app = (page.items ?? []).find((entry) => (entry.name || "").toLowerCase() === name.toLowerCase()) ?? null;
    }
    if (!app) return finish("failed", `No app matched ${name || id || "that request"}`, null);
    return finish("success", `Opened “${app.name}”`, {
      id: app.id,
      name: app.name,
      status: app.status,
      description: app.description,
      url: app.url,
      notes: app.notes,
    });
  }

  if (tool === "update_app") {
    const id = str(args.id, 60);
    if (!id) return finish("failed", "update_app needs an id", null);
    const patch = {};
    if (args.status !== undefined) patch.status = str(args.status, 40);
    if (args.description !== undefined) patch.description = str(args.description, 500);
    if (args.url !== undefined) patch.url = str(args.url, 300);
    if (args.notes !== undefined) patch.notes = str(args.notes, 4000);
    if (!Object.keys(patch).length) return finish("failed", "Nothing to update", null);
    const updated = await db.entities.AppCatalog.update(id, patch).catch(() => null);
    if (!updated) return finish("failed", "That app could not be found", null);
    return finish("success", `Updated “${updated.name}”`, { id: updated.id, name: updated.name });
  }

  return finish("failed", `“${tool}” is not wired yet`, null);
}