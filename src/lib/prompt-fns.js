import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { teamRecords } from "@/lib/think-tank-team";
import { benchRecords } from "@/lib/vision-bench";

const requireAdmin = (context) => {
  if (context.user.role !== "admin") throw new Error("Only an app admin can use the prompt library");
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getPromptMeta = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const { entities } = context.getBase44();
    const seated = await entities.ThinkTankMember.list({ limit: 100 });
    const seatedSlugs = new Set((seated.items ?? []).map((member) => member.slug));
    const missing = [...teamRecords(), ...benchRecords()].filter((member) => !seatedSlugs.has(member.slug));
    if (missing.length) await entities.ThinkTankMember.bulkCreate(missing);
    const [catRows, members, total] = await Promise.all([
      entities.PromptPack.aggregate({ query: {}, groupBy: "category_name" }),
      entities.ThinkTankMember.filter({}, { sort: "order", limit: 60 }),
      entities.PromptPack.count({}),
    ]);
    const categories = (catRows.rows ?? [])
      .map((row) => ({ name: row.category_name, count: row.count }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      categories,
      total,
      members: (members.items ?? []).map((member) => ({ slug: member.slug, name: member.name })),
    };
  });

export const listPromptPacks = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      search: z.string().max(120).optional(),
      category: z.string().max(120).optional(),
      limit: z.number().int().min(1).max(60).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const { entities } = context.getBase44();
    const term = (data.search ?? "").trim();
    const clauses = [];
    if (data.category) clauses.push({ category_name: data.category });
    if (term) {
      const rx = { $regex: escapeRegex(term), $options: "i" };
      clauses.push({ $or: [{ title: rx }, { prompt_id: rx }, { category_name: rx }, { role: rx }, { tags: rx }] });
    }
    const query = clauses.length === 0 ? {} : clauses.length === 1 ? clauses[0] : { $and: clauses };
    const [page, matched] = await Promise.all([
      entities.PromptPack.filter(query, { sort: "prompt_id", limit: data.limit ?? 36 }),
      entities.PromptPack.count(query),
    ]);
    return { items: page.items ?? [], matched };
  });

export const assignPrompt = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().max(60), assigned_to: z.string().max(60) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    await context.getBase44().entities.PromptPack.update(data.id, { assigned_to: data.assigned_to });
    return { ok: true };
  });

const ROUTE_SCHEMA = {
  type: "object",
  properties: {
    found: { type: "boolean" },
    prompt_id: { type: "string" },
    why: { type: "string" },
    missing_inputs: { type: "array", items: { type: "string" } },
    secondary_prompt_id: { type: "string" },
  },
  required: ["found", "prompt_id", "why", "missing_inputs", "secondary_prompt_id"],
};

const tokens = (text) =>
  [...new Set(String(text).toLowerCase().match(/[a-z]{4,}/g) ?? [])].slice(0, 8);

const scoreOf = (record, words) => {
  const title = String(record.title ?? "").toLowerCase();
  const role = String(record.role ?? "").toLowerCase();
  const category = String(record.category_name ?? "").toLowerCase();
  const tags = (record.tags ?? []).join(" ").toLowerCase();
  return words.reduce(
    (score, word) =>
      score + (title.includes(word) ? 3 : 0) + (tags.includes(word) ? 2 : 0) + (category.includes(word) ? 1 : 0) + (role.includes(word) ? 1 : 0),
    0,
  );
};

// Narrows 1,258 briefs to a shortlist, then has the model pick the narrowest one.
export const routeTask = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ task: z.string().min(8).max(1200) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const { entities } = context.getBase44();
    const words = tokens(data.task);
    if (!words.length) return { found: false, why: "Give the task a few more words to route it." };

    const clauses = words.slice(0, 6).map((word) => {
      const rx = { $regex: escapeRegex(word), $options: "i" };
      return { $or: [{ title: rx }, { tags: rx }, { category_name: rx }, { role: rx }] };
    });
    const page = await entities.PromptPack.filter({ $or: clauses }, { limit: 60 });
    const candidates = (page.items ?? [])
      .map((record) => ({ record, score: scoreOf(record, words) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 15)
      .map((entry) => entry.record);

    if (!candidates.length) {
      return { found: false, why: "No brief in the library matches that task. Build a new one with the Universal Prompt Builder." };
    }

    const list = candidates.map((c) => `${c.prompt_id} | ${c.title} | ${c.category_name} | ${c.role}`).join("\n");
    const picked = await context.getBase44().asServiceRole.integrations.Core.InvokeLLM({
      prompt: [
        "You route business work to the narrowest brief in a prompt library.",
        `TASK: ${data.task}`,
        "",
        "CANDIDATES (id | title | category | role):",
        list,
        "",
        "Pick the ONE candidate that most fully matches the task. Name a second only if the task genuinely needs two.",
        "Never invent an id that is not in the candidate list. If nothing fits, set found to false.",
        "missing_inputs are the facts the operator must supply that the task does not state.",
      ].join("\n"),
      response_json_schema: ROUTE_SCHEMA,
    });

    const chosen = candidates.find((c) => c.prompt_id === picked?.prompt_id);
    if (!picked?.found || !chosen) {
      return { found: false, why: String(picked?.why ?? "Nothing in the library fits that task.") };
    }
    const secondary = candidates.find((c) => c.prompt_id === picked.secondary_prompt_id && c.prompt_id !== chosen.prompt_id);
    return {
      found: true,
      why: String(picked.why ?? ""),
      missing_inputs: Array.isArray(picked.missing_inputs) ? picked.missing_inputs.map(String).slice(0, 8) : [],
      record: chosen,
      secondary: secondary ? { prompt_id: secondary.prompt_id, title: secondary.title } : null,
    };
  });