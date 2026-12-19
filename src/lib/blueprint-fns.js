import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { BLUEPRINT_SEED } from "@/lib/blueprints/seed";
import { BLUEPRINT_ADDENDUM } from "@/lib/blueprints/addendum";
import { BLUEPRINT_EXECUTION } from "@/lib/blueprints/execution";

const SEED = [...BLUEPRINT_SEED, ...BLUEPRINT_ADDENDUM, ...BLUEPRINT_EXECUTION];

const requireAdmin = (context) => {
  if (context.user.role !== "admin") throw new Error("Only an app admin can open the vault");
};

// The vault fills itself the first time it is opened, and never overwrites an edit.
export const listBlueprints = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const { entities } = context.getBase44();
    const existing = await entities.BlueprintDoc.list({ sort: "order", limit: 200 });
    const seen = new Set((existing.items ?? []).map((doc) => doc.slug));
    const missing = SEED.filter((doc) => !seen.has(doc.slug)).map((doc) => ({ ...doc, status: "draft", version: "1.0" }));
    if (missing.length) await entities.BlueprintDoc.bulkCreate(missing);
    const page = missing.length ? await entities.BlueprintDoc.list({ sort: "order", limit: 200 }) : existing;
    return page.items ?? [];
  });

export const setBlueprintStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().max(60), status: z.enum(["draft", "approved", "superseded"]) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    return context.getBase44().entities.BlueprintDoc.update(data.id, { status: data.status });
  });

export const saveBlueprint = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(60).optional(),
      kind: z.enum(["architecture", "roadmap", "checklist", "builder_doc", "governance", "audit", "decision", "approval", "test", "evidence", "rollback", "log"]),
      title: z.string().min(1).max(160),
      summary: z.string().max(400).optional(),
      body: z.string().max(40000),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const { entities } = context.getBase44();
    const { id, ...doc } = data;
    if (id) return entities.BlueprintDoc.update(id, doc);
    const slug = `${doc.kind}-${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}-${Date.now().toString(36)}`;
    return entities.BlueprintDoc.create({ ...doc, slug, status: "draft", order: 500 });
  });