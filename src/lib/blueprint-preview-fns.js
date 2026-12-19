import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";

// The whole server side of the preview. It confirms the caller is a signed-in
// app admin and reads no blueprint record — so opening the preview can never
// seed the vault, which the vault's own loader does on a normal visit.
export const openOperatorPreview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") {
      throw new Error("Only an app admin can open the vault preview");
    }
    return { operator: true };
  });