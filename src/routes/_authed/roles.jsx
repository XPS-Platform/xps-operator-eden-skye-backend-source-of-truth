import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import RoleRow from "@/components/roles/RoleRow";
import { ROLE_BLOCKS, TOTAL_ROLES } from "@/lib/roles-map";

export const Route = createFileRoute("/_authed/roles")({
  head: () => ({ meta: [{ title: "Roles — Operator" }] }),
  component: RolesPage,
});

function RolesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Roles · one day"
        title="Every hat, in order."
        description="The roles a person plays between opening and close, and the automation that takes each one. She runs the loop; the person keeps the judgment."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {TOTAL_ROLES} roles
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {ROLE_BLOCKS.length} blocks
          </span>
        </div>
      </PageHeader>

      {ROLE_BLOCKS.map((block) => (
        <Panel
          key={block.key}
          title={block.label}
          action={
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
              {block.clock}
            </span>
          }
        >
          <ul className="divide-y divide-border/50">
            {block.roles.map((role) => (
              <RoleRow key={role.role} role={role} />
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}