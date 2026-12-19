import { approvedProfile } from "@/lib/approved-profile";
import { BRIDGE_TOOLS } from "@/lib/bridge-tools";
import { buildBriefing, recallBriefings, saveBriefingRecord } from "@/lib/briefing.server";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  listCalendarEvents,
  listEmails,
  readEmail,
  sendEmail,
  trashEmail,
} from "@/lib/google.server";
import { placeCall, sendSms } from "@/lib/twilio.server";
import { browseWithCloudBrowser } from "@/lib/browser.server";
import { quickLLM } from "@/lib/gateway.server";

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
const stringList = (values, max, length) =>
  Array.isArray(values) ? values.map((value) => str(value, length)).filter(Boolean).slice(0, max) : [];

async function loadProfile(db) {
  // No pinned profile means no policy to enforce, so the bridge runs with every tool
  // open rather than failing the whole call. A profile, when present, still wins.
  return approvedProfile(db).catch(() => null);
}

// The bridge acts as the app's owner, so every record it writes is stamped with
// that owner — otherwise the owner's own screens would not be allowed to see it.
async function record(db, ownerId, entry) {
  try {
    const created = await db.entities.AgentAction.create({ ...entry, created_by_id: ownerId });
    return created?.id ?? null;
  } catch {
    // A failed log write must never turn a successful tool call into an error.
    return null;
  }
}

export async function runBridgeTool({ db, tool, args = {} }) {
  const started = Date.now();
  const profile = await loadProfile(db);
  const ownerId = profile?.created_by_id;
  const definition = BRIDGE_TOOLS.find((entry) => entry.name === tool);

  // The row opened as "running" below is closed here, so one call is one row from
  // start to finish — and the console can show what she is doing right now.
  let runningId = null;

  const finish = async (status, summary, result, detail = "") => {
    const entry = {
      tool: tool || "unknown",
      summary,
      status,
      source: "tavus",
      detail: str(detail, 900),
      duration_ms: Date.now() - started,
    };
    const closed = runningId ? await db.entities.AgentAction.update(runningId, entry).catch(() => null) : null;
    if (!closed) await record(db, ownerId, entry);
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

  // Opened before the work starts, so the console shows what she is doing now
  // rather than only what she finished.
  runningId = await record(db, ownerId, {
    tool,
    summary: `Working — ${String(tool).replace(/_/g, " ")}`,
    status: "running",
    source: "tavus",
    detail: str(JSON.stringify(args ?? {}), 900),
  });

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
    const prompt = [
      question
        ? `Answer this from the page below, in under 120 words: ${question}`
        : "Summarise this page in under 120 words, keeping names, numbers and dates.",
      `Page: ${url}`,
      text,
    ].join("\n\n");
    // Reading a page is low-power work: the Vercel gateway answers it for a fraction of
    // a credit, and the credit-spending model is only the fallback.
    const summary = (await quickLLM({ prompt, maxTokens: 900 })) ?? (await db.integrations.Core.InvokeLLM({ prompt }));
    return finish("success", `Read ${url}`, { url, summary: String(summary ?? "").slice(0, 2000) });
  }

  if (tool === "save_briefing") {
    const title = str(args.title, 200);
    const summary = str(args.summary, 2000);
    if (!title || !summary) return finish("failed", "save_briefing needs a title and a summary", null);
    const saved = await saveBriefingRecord(db, {
      title,
      summary,
      body: str(args.body, 12000),
      kind: str(args.kind, 20) || "session",
      owner_key: str(args.owner_key ?? args.owner, 80),
      tenant_name: str(args.tenant_name ?? args.company, 120),
      highlights: stringList(args.highlights, 12, 300),
      open_items: stringList(args.open_items ?? args.actions, 12, 300),
      source: "tavus",
    });
    return finish("success", `Filed briefing “${saved.title}”`, { id: saved.id, date: saved.briefing_date });
  }

  if (tool === "recall_briefings") {
    const query = str(args.query ?? args.q, 160);
    const limit = clamp(args.limit, 5, 1, 20);
    const items = await recallBriefings(db, { query, limit });
    return finish(
      "success",
      `Recalled ${items.length} briefing${items.length === 1 ? "" : "s"}${query ? ` about “${query}”` : ""}`,
      {
        count: items.length,
        briefings: items.map((entry) => ({
          id: entry.id,
          date: entry.briefing_date,
          title: entry.title,
          summary: entry.summary,
          highlights: entry.highlights ?? [],
          open_items: entry.open_items ?? [],
        })),
      },
    );
  }

  if (tool === "escalate_to_owner") {
    const wanted = str(args.owner, 60).toLowerCase();
    const page = await db.entities.Memory.filter({}, { sort: "created_date", limit: 50 });
    let owners = (page.items ?? []).map((owner) => ({
      name: owner.display_name,
      emails: (owner.emails ?? []).map(String),
      phones: (owner.phones ?? []).map(String),
    }));
    if (wanted) owners = owners.filter((owner) => owner.name.toLowerCase().includes(wanted));

    const reachable = owners.filter((owner) => owner.emails.length || owner.phones.length);
    const missing = owners.filter((owner) => !owner.emails.length && !owner.phones.length).map((owner) => owner.name);

    return finish(
      "success",
      reachable.length
        ? `Reach ${reachable.map((owner) => owner.name).join(" or ")} now`
        : "No contact details on file for the owners yet",
      {
        reason: str(args.reason, 300),
        contacts: reachable,
        missing,
        instruction: reachable.length
          ? "Ring the first number. If it is not answered, text the same number. Say who you are and what needs them in one sentence."
          : "Say plainly that no phone or email is on file for the owners yet, and that it needs adding on the Memory page.",
      },
    );
  }

  if (tool === "list_emails") {
    const query = str(args.query ?? args.q, 200);
    const limit = clamp(args.limit, 10, 1, 25);
    try {
      const emails = await listEmails(db, { query, limit });
      return finish("success", `Read ${emails.length} email${emails.length === 1 ? "" : "s"}`, {
        count: emails.length,
        emails,
      });
    } catch (error) {
      return finish("failed", `Inbox unavailable: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "read_email") {
    const id = str(args.id, 200);
    if (!id) return finish("failed", "read_email needs an id", null);
    try {
      const email = await readEmail(db, id);
      return finish("success", `Read “${email.subject}”`, email);
    } catch (error) {
      return finish("failed", `Could not open that email: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "send_email") {
    const to = str(args.to, 300);
    const subject = str(args.subject, 300);
    const body = str(args.body, 20000);
    if (!to || !subject || !body) return finish("failed", "send_email needs a recipient, a subject and a body", null);
    try {
      const sent = await sendEmail(db, { to, subject, body, cc: str(args.cc, 300), bcc: str(args.bcc, 300) });
      return finish("success", `Emailed ${to} — “${subject}”`, sent);
    } catch (error) {
      return finish("failed", `Could not send that email: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "trash_email") {
    const id = str(args.id, 200);
    if (!id) return finish("failed", "trash_email needs an id", null);
    try {
      const trashed = await trashEmail(db, id);
      return finish("success", `Moved email ${id} to Trash`, trashed);
    } catch (error) {
      return finish("failed", `Could not trash that email: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "send_sms" || tool === "send_mms") {
    const to = str(args.to ?? args.phone, 40);
    const body = str(args.body ?? args.message, 1600);
    if (!to || !body) return finish("failed", `${tool} needs a number and a message`, null);
    const media = tool === "send_mms" ? stringList(args.media_urls ?? args.media, 10, 500) : [];
    if (tool === "send_mms" && !media.length) return finish("failed", "send_mms needs at least one public image URL", null);
    try {
      const sent = await sendSms({ to, body, media });
      await db.entities.Message.create({
        channel: sent.channel,
        direction: "outbound",
        from_number: sent.from,
        to_number: sent.to,
        body,
        media,
        provider_sid: sent.sid,
        status: sent.status ?? "queued",
        handled: true,
      }).catch(() => null);
      return finish("success", `Texted ${sent.to}`, sent);
    } catch (error) {
      return finish("failed", `Could not send that text: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "place_call") {
    const to = str(args.to ?? args.phone, 40);
    const message = str(args.message ?? args.body, 600);
    if (!to) return finish("failed", "place_call needs a number", null);
    try {
      const call = await placeCall({ to, message });
      await db.entities.Message.create({
        channel: "voice",
        direction: "outbound",
        from_number: call.from,
        to_number: call.to,
        body: message || "Outbound call",
        provider_sid: call.sid,
        status: call.status ?? "queued",
        handled: true,
      }).catch(() => null);
      return finish("success", `Calling ${call.to}`, call);
    } catch (error) {
      return finish("failed", `Could not place that call: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  if (tool === "read_messages") {
    const channel = str(args.channel, 20).toLowerCase();
    const limit = clamp(args.limit, 15, 1, 50);
    const query = ["sms", "mms", "voice"].includes(channel) ? { channel } : {};
    const page = await db.entities.Message.filter(query, { sort: "-created_date", limit });
    const messages = (page.items ?? []).map((entry) => ({
      id: entry.id,
      channel: entry.channel,
      direction: entry.direction,
      from: entry.from_number,
      to: entry.to_number,
      body: entry.body,
      media: entry.media ?? [],
      status: entry.status,
      handled: entry.handled ?? false,
      at: entry.created_date,
    }));
    return finish("success", `Read ${messages.length} message${messages.length === 1 ? "" : "s"}`, {
      count: messages.length,
      messages,
    });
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

  if (tool === "lookup_directory") {
    const query = str(args.query ?? args.name ?? args.q, 120).toLowerCase();
    const group = str(args.group, 20).toLowerCase();
    const limit = clamp(args.limit, 10, 1, 30);
    const wantedDigits = query.replace(/\D/g, "");

    const page = await db.entities.DirectoryEntry.filter({}, { sort: "name", limit: 200 });
    let rows = page.items ?? [];
    if (group) rows = rows.filter((entry) => (entry.group || "").toLowerCase() === group);
    if (query) {
      rows = rows.filter((entry) => {
        const text = `${entry.name} ${(entry.emails ?? []).join(" ")}`.toLowerCase();
        if (text.includes(query)) return true;
        // Extensions are matched whole, so "227" finds Chris and not store ext 3227/3228.
        const exts = String(entry.ext || "").split("/").map((value) => value.trim());
        if (exts.includes(query) || (wantedDigits.length >= 3 && exts.includes(wantedDigits))) return true;
        // Numbers arrive with dashes, dots and country codes, so compare digits too —
        // only on a real fragment, so a short extension never matches inside a phone number.
        return wantedDigits.length >= 7 && String(entry.phone || "").replace(/\D/g, "").includes(wantedDigits);
      });
    }

    const found = rows.slice(0, limit);
    return finish(
      "success",
      `Found ${found.length} directory row${found.length === 1 ? "" : "s"}${query ? ` for “${query}”` : ""}`,
      {
        count: found.length,
        entries: found.map((entry) => ({
          name: entry.name,
          emails: entry.emails ?? [],
          ext: entry.ext || "",
          phone: entry.phone || "",
          group: entry.group || "",
        })),
      },
    );
  }

  if (tool === "drive_folder") {
    const folderId = str(profile?.drive_folder_id, 120);
    if (!folderId) return finish("failed", "Her Drive folder is not set on her profile yet", null);

    const query = str(args.query, 120).toLowerCase();
    const limit = clamp(args.limit, 20, 1, 40);
    const { accessToken } = await db.connectors.getConnection("googledrive");
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`'${folderId}' in parents and trashed = false`)}&fields=files(id,name,mimeType,modifiedTime,webViewLink)&orderBy=modifiedTime desc&pageSize=100`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) throw new Error(`Google Drive ${res.status}`);
    const body = await res.json().catch(() => ({}));

    let files = Array.isArray(body.files) ? body.files : [];
    if (query) files = files.filter((file) => String(file.name || "").toLowerCase().includes(query));
    const rows = files.slice(0, limit).map((file) => ({
      name: file.name,
      type: file.mimeType,
      modified: file.modifiedTime,
      link: file.webViewLink,
    }));

    return finish(
      "success",
      `${rows.length} file${rows.length === 1 ? "" : "s"} in her folder${query ? ` matching “${query}”` : ""}`,
      { count: rows.length, folder: profile?.drive_folder_url ?? null, files: rows },
    );
  }

  if (tool === "github_activity") {
    const asked = str(args.scope, 20);
    const scope = ["repos", "issues", "pulls", "commits"].includes(asked) ? asked : "repos";
    const repo = str(args.repo, 140);
    const limit = clamp(args.limit, 8, 1, 20);
    if (scope !== "repos" && !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      return finish("failed", `github_activity needs a repo as owner/name to read ${scope}`, null);
    }

    const { accessToken } = await db.connectors.getConnection("github");
    const get = async (path) => {
      const res = await fetch(`https://api.github.com${path}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json" },
      });
      if (!res.ok) throw new Error(`GitHub ${res.status}`);
      return res.json();
    };

    if (scope === "repos") {
      const list = await get("/user/repos?per_page=100&sort=pushed");
      const rows = (Array.isArray(list) ? list : []).slice(0, limit).map((entry) => ({
        repo: entry.full_name,
        private: entry.private,
        pushed_at: entry.pushed_at,
        open_issues: entry.open_issues_count,
      }));
      return finish("success", `Read ${rows.length} repositor${rows.length === 1 ? "y" : "ies"}`, { scope, repos: rows });
    }

    if (scope === "issues") {
      const list = await get(`/repos/${repo}/issues?state=open&per_page=${limit}`);
      const rows = (Array.isArray(list) ? list : [])
        .filter((entry) => !entry.pull_request)
        .map((entry) => ({
          number: entry.number,
          title: entry.title,
          author: entry.user?.login,
          updated_at: entry.updated_at,
        }));
      return finish("success", `${rows.length} open issue${rows.length === 1 ? "" : "s"} in ${repo}`, { scope, repo, issues: rows });
    }

    if (scope === "pulls") {
      const list = await get(`/repos/${repo}/pulls?state=open&per_page=${limit}`);
      const rows = (Array.isArray(list) ? list : []).map((entry) => ({
        number: entry.number,
        title: entry.title,
        author: entry.user?.login,
        draft: Boolean(entry.draft),
        updated_at: entry.updated_at,
      }));
      return finish("success", `${rows.length} open pull request${rows.length === 1 ? "" : "s"} in ${repo}`, {
        scope,
        repo,
        pulls: rows,
      });
    }

    const list = await get(`/repos/${repo}/commits?per_page=${limit}`);
    const rows = (Array.isArray(list) ? list : []).map((entry) => ({
      sha: String(entry.sha ?? "").slice(0, 7),
      message: String(entry.commit?.message ?? "").split("\n")[0].slice(0, 140),
      author: entry.commit?.author?.name,
      date: entry.commit?.author?.date,
    }));
    return finish("success", `${rows.length} recent commit${rows.length === 1 ? "" : "s"} in ${repo}`, { scope, repo, commits: rows });
  }

  if (tool === "browse_web") {
    const url = str(args.url, 600);
    const instruction = str(args.instruction ?? args.do, 500);
    if (!/^https?:\/\//i.test(url)) return finish("failed", "browse_web needs an http or https address", null);
    try {
      const run = await browseWithCloudBrowser({ db, url, instruction });
      return finish("success", `Browsed ${run.url}`, run);
    } catch (error) {
      return finish("failed", `Browser run failed: ${String(error?.message ?? error).slice(0, 160)}`, null);
    }
  }

  return finish("failed", `“${tool}” is not wired yet`, null);
}