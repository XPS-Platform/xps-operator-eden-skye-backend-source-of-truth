import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { shapeRequestOnce } from "@/lib/transformer/shape.server";

const requireAdmin = (context) => {
  if (context.user.role !== "admin") throw new Error("Only an app admin can shape requests");
};

// The operator's own words in, a sealed work order out.
export const shapeRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      raw: z.string().min(2).max(8000),
      context: z.string().max(600).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    return shapeRequestOnce(context.getBase44(), {
      raw: data.raw,
      context: data.context,
      user: context.user,
    });
  });

export const listShaped = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const page = await context
      .getBase44()
      .entities.ShapedRequest.filter({}, { sort: "-created_date", limit: 8 });
    return page.items ?? [];
  });