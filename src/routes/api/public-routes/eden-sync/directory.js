import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { pullContactsIntoDirectory, syncDirectoryToContacts } from "@/lib/contacts.server";

export const Route = createFileRoute("/api/public-routes/eden-sync/directory")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });
        const db = context.getBase44().asServiceRole;
        const pushed = await syncDirectoryToContacts(db);
        const pulled = await pullContactsIntoDirectory(db);
        return Response.json({ pushed, pulled }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});