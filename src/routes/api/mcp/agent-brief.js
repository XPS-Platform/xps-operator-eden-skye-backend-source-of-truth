import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";

export const Route = createFileRoute("/api/mcp/agent-brief")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ context }) => {
        const db = context.getBase44();
        const [profilePage, skillsPage, templateCount, appCount] = await Promise.all([
          db.entities.AgentProfile.filter({}, { sort: "-created_date", limit: 1 }),
          db.entities.Skill.filter({ enabled: true }, { sort: "created_date", limit: 50 }),
          db.entities.Template.count({}),
          db.entities.AppCatalog.count({}),
        ]);
        const profile = profilePage.items?.[0] ?? null;

        return Response.json({
          name: profile?.name ?? "Operator",
          role: profile?.role ?? "",
          greeting: profile?.greeting ?? "",
          instructions: profile?.system_instructions ?? "",
          autonomy: profile?.autonomy_level ?? "act",
          enabled_tools: profile?.enabled_tools ?? [],
          skills: (skillsPage.items ?? []).map((skill) => ({
            name: skill.name,
            description: skill.description,
            instructions: skill.instructions,
          })),
          workspace: { templates: templateCount, apps: appCount },
        });
      },
    },
  },
});