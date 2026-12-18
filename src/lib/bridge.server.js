import { BRIDGE_TOOLS } from "@/lib/bridge-tools";
import { buildBriefing } from "@/lib/briefing.server";
import { createCalendarEvent, deleteCalendarEvent, listCalendarEvents } from "@/lib/google.server";

const WRITE_TOOLS = new Set(BRIDGE_TOOLS.filter((tool) => tool.kind === "write").map((tool) => tool.name));
const DELETE_TOOLS = new Set(BRIDGE_TOOLS.filter((tool) => tool.kind === "delete").map((tool) => tool.name));
const AUTONOMY_RANK = { suggest: 1, act: 2, full: 3 };

const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const clamp = (value, fallback, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
};
const digits = (value) => String(value ?? "").replace(/\D/g, "").slice(-10);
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
    if (DELETE_TOOLS.has(tool) && (AUTONOMY_RANK[profile.autonomy_level] ?? 2) < 3) {
      return finish("blocked", `Blocked ${tool} — deleting needs Full autonomy`, null);
    }
  }

  if (tool === "get_agent_brief") {
    return finish("success", "Loaded her briefing", await buildBriefing(db));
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

  if (tool === "identify_owner") {
    const email = str(args.email, 200).toLowerCase();
    const phone = digits(args.phone);
    const name = str(args.name ?? args.speaker, 120).toLowerCase();
    const page = await db.entities.Memory.filter({}, { sort: "created_date", limit: 50 });
    const memories = page.items ?? [];

    let match = null;
    if (email) match = memories.find((entry) => (entry.emails ?? []).some((value) => String(value).toLowerCase() === email));
    if (!match && phone) match = memories.find((entry) => (entry.phones ?? []).some((value) => digits(value) === phone));
    if (!match && name.length > 1) {
      match =
        memories.find((entry) =>
          [entry.display_name, ...(entry.aliases ?? [])].some((value) => String(value || "").toLowerCase() === name),
        ) ?? null;
    }

    const summary = match
      ? `Identified ${match.display_name}`
      : `Could not identify the speaker — ${memories.length} owner${memories.length === 1 ? "" : "s"} on file`;

    return finish("success", summary, {
      identified: Boolean(match),
      owner: match
        ? {
            owner_key: match.owner_key,
            name: match.display_name,
            role: match.role,
            preferences: match.preferences,
            never_do: match.never_do,
            notes: match.notes,
          }
        : null,
      known_owners: memories.map((entry) => entry.display_name),
      ask: match ? null : "Ask which owner this is, once, then continue. Never ask twice in one session.",
    });
  }

  if (tool === "recall_owner") {
    const wanted = str(args.owner, 120).toLowerCase();
    const page = await db.entities.Memory.filter({}, { sort: "created_date", limit: 50 });
    const owner = (page.items ?? []).find((entry) =>
      [entry.owner_key, entry.display_name, ...(entry.aliases ?? [])].some(
        (value) => String(value || "").toLowerCase() === wanted,
      ),
    );
    if (!owner) return finish("failed", `No memory for “${str(args.owner, 120)}”`, null);
    return finish("success", `Recalled ${owner.display_name}`, {
      owner_key: owner.owner_key,
      name: owner.display_name,
      role: owner.role,
      aliases: owner.aliases ?? [],
      emails: owner.emails ?? [],
      phones: owner.phones ?? [],
      preferences: owner.preferences,
      never_do: owner.never_do,
      notes: owner.notes,
    });
  }

  if (tool === "get_benchmark_bible") {
    const page = await db.entities.Doctrine.filter({}, { sort: "order", limit: 60 });
    const sections = (page.items ?? []).map((entry) => ({
      title: entry.title,
      section: entry.section,
      standard: entry.body,
    }));
    return finish("success", `Loaded ${sections.length} standards`, { count: sections.length, sections });
  }

  if (tool === "list_playbooks") {
    const query = str(args.query ?? args.q, 120).toLowerCase();
    const category = str(args.category, 80).toLowerCase();
    const page = await db.entities.Playbook.filter({ enabled: true }, { sort: "created_date", limit: 100 });
    let items = page.items ?? [];
    if (category) items = items.filter((entry) => (entry.category || "").toLowerCase() === category);
    if (query) {
      items = items.filter((entry) =>
        `${entry.name} ${entry.trigger} ${entry.category} ${entry.steps}`.toLowerCase().includes(query),
      );
    }
    return finish("success", `Found ${items.length} playbook${items.length === 1 ? "" : "s"}`, {
      count: items.length,
      playbooks: items.map((entry) => ({
        id: entry.id,
        name: entry.name,
        trigger: entry.trigger,
        category: entry.category,
      })),
    });
  }

  if (tool === "run_playbook") {
    const id = str(args.id, 60);
    const name = str(args.name, 200);
    let playbook = null;
    if (id) playbook = await db.entities.Playbook.get(id).catch(() => null);
    else if (name) {
      const page = await db.entities.Playbook.filter({}, { limit: 100 });
      playbook = (page.items ?? []).find((entry) => (entry.name || "").toLowerCase() === name.toLowerCase()) ?? null;
    }
    if (!playbook) return finish("failed", `No playbook matched ${name || id || "that request"}`, null);
    const runs = (playbook.runs ?? 0) + 1;
    await db.entities.Playbook.update(playbook.id, { runs });
    return finish("success", `Started playbook “${playbook.name}”`, {
      id: playbook.id,
      name: playbook.name,
      trigger: playbook.trigger,
      steps: playbook.steps,
      runs,
    });
  }

  if (tool === "list_companies") {
    const query = str(args.query ?? args.q, 120).toLowerCase();
    const page = await db.entities.Tenant.filter({}, { sort: "created_date", limit: 50 });
    let companies = (page.items ?? []).map((entry) => ({
      name: entry.name,
      url: entry.url ?? "",
      status: entry.status ?? "active",
      line_of_business: entry.plan ?? "",
      notes: entry.notes ?? "",
    }));
    if (query) {
      companies = companies.filter((entry) =>
        `${entry.name} ${entry.url} ${entry.line_of_business} ${entry.notes}`.toLowerCase().includes(query),
      );
    }
    return finish("success", `Loaded ${companies.length} compan${companies.length === 1 ? "y" : "ies"}`, {
      count: companies.length,
      companies,
    });
  }

  if (tool === "read_web_page") {
    const url = str(args.url, 600);
    if (!/^https?:\/\//i.test(url)) return finish("failed", "read_web_page needs an http or https address", null);
    const response = await fetch(url, { headers: { "User-Agent": "OperatorBridge/1.0" } }).catch(() => null);
    if (!response || !response.ok) {
      return finish("failed", `Could not open ${url}`, null);
    }
    const html = await response.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 12000);
    if (!text) return finish("failed", `${url} had no readable text`, null);
    const question = str(args.question, 400);
    const summary = await db.integrations.Core.InvokeLLM({
      prompt: [
        question
          ? `Answer this from the page below, in under 120 words: ${question}`
          : "Summarise this page in under 120 words, keeping names, numbers and dates.",
        `Page: ${url}`,
        text,
      ].join("\n\n"),
    });
    return finish("success", `Read ${url}`, { url, summary: String(summary ?? "").slice(0, 2000) });
  }

  if (tool === "list_calendar_events") {
    const days = clamp(args.days, 7, 1, 60);
    try {
      const events = await listCalendarEvents(db, days);
      return finish("success", `Read ${events.length} event${events.length === 1 ? "" : "s"} over ${days} day${days === 1 ? "" : "s"}`, {
        count: events.length,
        days,
        events,
      });
    } catch (error) {
      return finish("failed", `Calendar unavailable: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "create_calendar_event") {
    const title = str(args.title ?? args.summary, 200);
    const start = str(args.start, 60);
    const end = str(args.end, 60);
    if (!title || !start || !end) return finish("failed", "create_calendar_event needs a title, a start and an end", null);
    const startsAt = new Date(start);
    const endsAt = new Date(end);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      return finish("failed", "Those timestamps did not parse — use an ISO date", null);
    }
    if (endsAt <= startsAt) return finish("failed", "The end has to be after the start", null);
    const attendees = Array.isArray(args.attendees)
      ? args.attendees.map((email) => str(email, 200)).filter((email) => email.includes("@")).slice(0, 20)
      : [];
    try {
      const event = await createCalendarEvent(db, {
        title,
        start: startsAt.toISOString(),
        end: endsAt.toISOString(),
        description: str(args.description, 2000),
        location: str(args.location, 300),
        attendees,
      });
      return finish("success", `Booked “${event.title}”`, event);
    } catch (error) {
      return finish("failed", `Could not book that: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "delete_calendar_event") {
    const id = str(args.id, 300);
    if (!id) return finish("failed", "delete_calendar_event needs an event id", null);
    try {
      const removed = await deleteCalendarEvent(db, id);
      return finish("success", `Cancelled event ${id}`, removed);
    } catch (error) {
      return finish("failed", `Could not cancel that: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  return finish("failed", `“${tool}” is not wired yet`, null);
}