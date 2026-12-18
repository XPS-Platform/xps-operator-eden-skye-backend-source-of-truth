import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { createDoc, appendSheetRow, runAppsScript } from "@/lib/google-workspace.server";

const requireAdmin = (context) => {
  if (context.user.role !== "admin") throw new Error("Only an app admin can write to the workspace");
};

export const createWorkspaceDoc = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().min(1).max(200),
      body: z.string().max(200000).optional(),
      folder_id: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    return createDoc(context.getBase44(), {
      title: data.title,
      body: data.body ?? "",
      folderId: data.folder_id,
    });
  });

export const appendWorkspaceRow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      spreadsheet_id: z.string().min(10).max(120),
      range: z.string().min(1).max(120),
      values: z.array(z.string().max(2000)).min(1).max(50),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    return appendSheetRow(context.getBase44(), {
      spreadsheetId: data.spreadsheet_id,
      range: data.range,
      values: data.values,
    });
  });

export const runWorkspaceScript = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      action: z.enum(["createDoc", "createFolder", "appendRow"]),
      payload: z.record(z.string(), z.any()).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    return runAppsScript({ action: data.action, payload: data.payload });
  });