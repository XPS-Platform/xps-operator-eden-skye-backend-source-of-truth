import { approvedProfile } from "@/lib/approved-profile";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { bridgeSecret, tavusApiKey, createTavusConversation } from "@/lib/tavus.server";
import { buildBriefing } from "@/lib/briefing.server";
import { syncDirectoryToContacts } from "@/lib/contacts.server";

const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    category: { type: "string" },
    description: { type: "string" },
    body: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
  },
  required: ["name", "description", "body"],
};

export const draftTemplate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      brief: z.string().min(3).max(2000),
      category: z.string().max(80).optional(),
      tone: z.string().max(60).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const prompt = [
      "You write reusable business templates for an independent operator's workspace.",
      "Return a single template that the operator can reuse many times, written in clear, plain professional English.",
      "The body must be the actual template text with [square bracket] placeholders where the operator fills in specifics.",
      data.category ? `Category to file it under: ${data.category}.` : "",
      data.tone ? `Voice: ${data.tone}.` : "Voice: direct, warm, no filler.",
      "Keep the body under 320 words. Suggest 2-4 short lowercase tags.",
      `Brief: ${data.brief}`,
    ]
      .filter(Boolean)
      .join("\n");

    const draft = await context.getBase44().asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: DRAFT_SCHEMA,
    });

    return {
      name: String(draft?.name ?? "").slice(0, 200),
      category: String(draft?.category ?? data.category ?? "General").slice(0, 80),
      description: String(draft?.description ?? "").slice(0, 500),
      body: String(draft?.body ?? "").slice(0, 8000),
      tags: Array.isArray(draft?.tags) ? draft.tags.map((tag) => String(tag).slice(0, 40)).slice(0, 6) : [],
    };
  });

const emailsOf = (record) => (Array.isArray(record.emails) ? record.emails : []).map((value) => String(value).toLowerCase().trim());

const ROLES = ["owner", "admin", "member", "guest"];
const STATUSES = ["active", "invited", "blocked"];

// Who is looking at the app, and which tenant they belong to.
// Owners are matched from their memory; everyone else from the directory.
export const resolveIdentity = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const email = String(context.user.email || "").toLowerCase();
    const name = context.user.full_name || email.split("@")[0] || "Someone";
    const isAdmin = context.user.role === "admin";
    const db = context.getBase44();
    const service = db.asServiceRole;

    const [ownerPage, personPage, tenantPage] = await Promise.all([
      service.entities.Memory.filter({}, { limit: 50 }),
      service.entities.Person.filter({}, { limit: 500 }),
      service.entities.Tenant.filter({}, { limit: 100 }),
    ]);

    const owners = ownerPage.items ?? [];
    const persons = personPage.items ?? [];
    const tenants = tenantPage.items ?? [];

    const nameKey = String(name).toLowerCase().trim();
    // An owner is matched on their address when one is on file. When it is not, the
    // name they sign in with decides — so Chris and Jeremy are recognised immediately.
    const ownerMatch =
      owners.find((owner) => emailsOf(owner).includes(email)) ??
      owners.find((owner) => {
        if (emailsOf(owner).length) return false;
        const keys = [owner.display_name, ...(owner.aliases ?? [])]
          .map((value) => String(value || "").toLowerCase().trim())
          .filter(Boolean);
        return keys.some(
          (key) => nameKey === key || nameKey.startsWith(`${key} `) || nameKey.split(" ")[0] === key,
        );
      }) ??
      null;
    const personMatch = persons.find((person) => emailsOf(person).includes(email)) ?? null;

    let role = "unassigned";
    if (ownerMatch) role = "owner";
    else if (personMatch) role = personMatch.role ?? "member";
    else if (isAdmin) role = "admin";

    if (personMatch?.status === "blocked") role = "blocked";

    const tenant =
      (personMatch?.tenant_id ? tenants.find((entry) => entry.id === personMatch.tenant_id) : null) ??
      tenants.find((entry) => (entry.domains ?? []).some((domain) => email.endsWith(String(domain).toLowerCase()))) ??
      null;

    const canManage = isAdmin || role === "owner";
    const displayName = ownerMatch?.display_name || personMatch?.display_name || name;

    // One row per person, refreshed at most hourly, so unassigned sign-ins are visible to an owner.
    const now = new Date();
    const existing = await db.entities.SignIn.filter({ user_id: context.user.id }, { limit: 1 }).catch(() => ({ items: [] }));
    const row = existing.items?.[0] ?? null;
    const payload = {
      user_id: context.user.id,
      email,
      display_name: displayName,
      role,
      tenant_id: tenant?.id ?? "",
      tenant_name: tenant?.name ?? "",
      status: role === "unassigned" ? "unassigned" : role === "blocked" ? "blocked" : "recognised",
      last_seen: now.toISOString(),
    };
    const stale = !row?.last_seen || now.getTime() - new Date(row.last_seen).getTime() > 60 * 60 * 1000;
    if (!row) await db.entities.SignIn.create(payload).catch(() => null);
    else if (stale || row.role !== role || row.tenant_id !== payload.tenant_id) {
      await db.entities.SignIn.update(row.id, payload).catch(() => null);
    }

    return {
      user: { email, full_name: displayName, platform_role: context.user.role ?? "user" },
      role,
      can_manage: canManage,
      tenant: tenant ? { id: tenant.id, name: tenant.name, status: tenant.status, plan: tenant.plan } : null,
      tenants: canManage ? tenants.map((entry) => ({ id: entry.id, name: entry.name })) : [],
      preferences: ownerMatch?.preferences ?? personMatch?.notes ?? "",
      never_do: ownerMatch?.never_do ?? "",
    };
  });

const requireAdmin = (context) => {
  if (context.user.role !== "admin") throw new Error("Only an app admin can manage tenants and people");
};

export const listTenants = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const db = context.getBase44();
    const [tenantPage, personPage, signInPage] = await Promise.all([
      db.entities.Tenant.filter({}, { sort: "created_date", limit: 100 }),
      db.entities.Person.filter({}, { sort: "created_date", limit: 500 }),
      db.entities.SignIn.filter({}, { sort: "-last_seen", limit: 200 }),
    ]);
    return {
      tenants: tenantPage.items ?? [],
      persons: personPage.items ?? [],
      signins: signInPage.items ?? [],
    };
  });

export const saveTenant = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(60).optional(),
      name: z.string().min(1).max(120),
      status: z.enum(["active", "trial", "paused"]).optional(),
      plan: z.string().max(80).optional(),
      domains: z.array(z.string().max(120)).max(10).optional(),
      notes: z.string().max(2000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const { id, ...patch } = data;
    if (id) return context.getBase44().entities.Tenant.update(id, patch);
    return context.getBase44().entities.Tenant.create(patch);
  });

export const savePerson = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(60).optional(),
      display_name: z.string().min(1).max(160),
      emails: z.array(z.string().max(200)).max(10).optional(),
      role: z.enum(ROLES).optional(),
      tenant_id: z.string().max(60).optional(),
      status: z.enum(STATUSES).optional(),
      notes: z.string().max(2000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const { id, ...patch } = data;
    const clean = {
      ...patch,
      emails: (patch.emails ?? []).map((value) => value.toLowerCase().trim()).filter(Boolean),
    };
    if (id) return context.getBase44().entities.Person.update(id, clean);
    return context.getBase44().entities.Person.create(clean);
  });

export const deletePerson = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().max(60) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    await context.getBase44().entities.Person.delete(data.id);
    return { ok: true };
  });

// Place a person who has already signed in into a tenant, in one step.
export const placeSignIn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      sign_in_id: z.string().max(60),
      tenant_id: z.string().max(60),
      role: z.enum(ROLES).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const db = context.getBase44();
    const entry = await db.entities.SignIn.get(data.sign_in_id);
    if (!entry) throw new Error("That sign-in is gone");

    const tenant = data.tenant_id ? await db.entities.Tenant.get(data.tenant_id).catch(() => null) : null;
    const role = data.role ?? "member";

    const person = await db.entities.Person.create({
      display_name: entry.display_name || entry.email,
      emails: [String(entry.email).toLowerCase()],
      role,
      tenant_id: tenant?.id ?? "",
      status: "active",
      notes: "Placed from a sign-in",
    });

    await db.entities.SignIn.update(entry.id, {
      role,
      tenant_id: tenant?.id ?? "",
      tenant_name: tenant?.name ?? "",
      status: "recognised",
    });

    return person;
  });

export const getBriefing = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    return buildBriefing(context.getBase44().asServiceRole);
  });

export const getBridgeStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => ({
    bridgeConfigured: Boolean(bridgeSecret()),
    tavusConfigured: Boolean(tavusApiKey()),
  }));

export const startTavusSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const profile = await approvedProfile(context.getBase44().asServiceRole);
    return createTavusConversation({
      personaId: profile?.tavus_persona_id,
      replicaId: profile?.tavus_replica_id,
      name: profile?.name ? `${profile.name} · Operator` : undefined,
    });
  });

// Writes the directory into Google Contacts. Admin-only: it touches the
// workspace's shared address book, not the caller's own.
export const syncDirectoryContacts = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    return syncDirectoryToContacts(context.getBase44().asServiceRole);
  });
