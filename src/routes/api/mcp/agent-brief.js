import { approvedProfile } from "@/lib/approved-profile";
import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";

export const Route = createFileRoute("/api/mcp/agent-brief")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ context }) => {
        const db = context.getBase44();
        const [profilePage, skillsPage, templateCount, appCount, ownersPage, playbooksPage, companiesPage] = await Promise.all([
          approvedProfile(db).then((profile) => ({items:[profile]})),
          db.entities.Skill.filter({ enabled: true }, { sort: "created_date", limit: 50 }),
          db.entities.Template.count({}),
          db.entities.AppCatalog.count({}),
          db.entities.Memory.filter({}, { sort: "created_date", limit: 20 }),
          db.entities.Playbook.filter({ enabled: true }, { sort: "created_date", limit: 100 }),
          db.entities.Tenant.filter({}, { sort: "created_date", limit: 50 }),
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
          owners: (ownersPage.items ?? []).map((owner) => ({
            name: owner.display_name,
            role: owner.role,
            emails: owner.emails ?? [],
            phones: owner.phones ?? [],
            preferences: owner.preferences,
            never_do: owner.never_do,
            notes: owner.notes,
          })),
          companies: (companiesPage.items ?? []).map((company) => ({
            name: company.name,
            url: company.url ?? "",
            notes: company.notes ?? "",
          })),
          playbooks: (playbooksPage.items ?? []).map((playbook) => ({
            name: playbook.name,
            trigger: playbook.trigger,
            steps: playbook.steps,
          })),
          workspace: { templates: templateCount, apps: appCount },
        });
      },
    },
  },
});
