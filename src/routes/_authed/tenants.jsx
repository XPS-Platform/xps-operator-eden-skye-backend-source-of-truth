import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Plus, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import TenantCard from "@/components/tenants/TenantCard";
import PendingSignIns from "@/components/tenants/PendingSignIns";
import { useIdentity } from "@/hooks/useIdentity";
import {
  useDeletePerson,
  usePlaceSignIn,
  useSavePerson,
  useSaveTenant,
  useTenants,
} from "@/hooks/useTenants";

export const Route = createFileRoute("/_authed/tenants")({
  head: () => ({ meta: [{ title: "Tenants — Operator" }] }),
  component: TenantsPage,
});

function TenantsPage() {
  const { data: identity, isLoading: identityLoading } = useIdentity();
  const canManage = Boolean(identity?.can_manage);
  const { data, isLoading } = useTenants(canManage);

  const saveTenant = useSaveTenant();
  const savePerson = useSavePerson();
  const removePerson = useDeletePerson();
  const placeSignIn = usePlaceSignIn();

  const [newTenant, setNewTenant] = useState({ name: "", plan: "", domains: "" });

  if (identityLoading) {
    return <div className="panel h-64 animate-pulse bg-card/60" />;
  }

  if (!canManage) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Sign-in"
          title="You are signed in."
          description="Your identity was resolved on the way in."
        />
        <Panel title="Tenants">
          <div className="flex items-start gap-3 px-5 py-6">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <p className="text-[13px] text-foreground">
                You are recognised as <span className="text-primary">{identity?.role}</span>
                {identity?.tenant ? ` in ${identity.tenant.name}` : " with no tenant yet"}.
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                Managing tenants and placing people needs the admin role. Ask the app owner to make you an admin in App Users.
              </p>
            </div>
          </div>
        </Panel>
      </div>
    );
  }

  const tenants = data?.tenants ?? [];
  const persons = data?.persons ?? [];
  const signins = data?.signins ?? [];
  const unplaced = signins.filter((entry) => entry.status === "unassigned");

  const busy = savePerson.isPending || removePerson.isPending || placeSignIn.isPending;

  const addMember = async (payload) => {
    try {
      await savePerson.mutateAsync(payload);
      toast.success(`${payload.display_name} added`);
    } catch (error) {
      toast.error(error?.message ?? "Could not add that person");
    }
  };

  const removeMember = async (member) => {
    if (!window.confirm(`Remove ${member.display_name} from this tenant?`)) return;
    try {
      await removePerson.mutateAsync({ id: member.id });
      toast.success("Removed");
    } catch (error) {
      toast.error(error?.message ?? "Could not remove that person");
    }
  };

  const place = async (entry, tenantId) => {
    try {
      await placeSignIn.mutateAsync({ sign_in_id: entry.id, tenant_id: tenantId, role: "member" });
      toast.success("Placed in the tenant");
    } catch (error) {
      toast.error(error?.message ?? "Could not place that sign-in");
    }
  };

  const createTenant = async () => {
    if (!newTenant.name.trim()) {
      toast.error("Give the tenant a name");
      return;
    }
    try {
      await saveTenant.mutateAsync({
        name: newTenant.name.trim(),
        plan: newTenant.plan.trim(),
        domains: newTenant.domains.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean),
        status: "active",
      });
      setNewTenant({ name: "", plan: "", domains: "" });
      toast.success("Tenant created");
    } catch (error) {
      toast.error(error?.message ?? "Could not create that tenant");
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Sign-in"
        title="One door, many workspaces."
        description="People sign in with their own account and land in their tenant. Owners are matched from their memory; everyone else from this directory. A sign-in can never grant itself a role, because only an admin writes here."
      />

      <Panel title="Add a tenant" action={<span className="eyebrow">admin</span>}>
        <div className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
          <Input
            value={newTenant.name}
            onChange={(event) => setNewTenant((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="Tenant name"
            className="h-8 text-[12.5px]"
            aria-label="Tenant name"
          />
          <Input
            value={newTenant.plan}
            onChange={(event) => setNewTenant((prev) => ({ ...prev, plan: event.target.value }))}
            placeholder="Plan"
            className="h-8 text-[12.5px]"
            aria-label="Plan"
          />
          <Input
            value={newTenant.domains}
            onChange={(event) => setNewTenant((prev) => ({ ...prev, domains: event.target.value }))}
            placeholder="client.com, agency.com"
            className="h-8 text-[12.5px]"
            aria-label="Domains"
          />
          <Button size="sm" onClick={createTenant} disabled={saveTenant.isPending} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {saveTenant.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
            Create
          </Button>
        </div>
      </Panel>

      <PendingSignIns signins={unplaced} tenants={tenants} onPlace={place} busy={busy} />

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((key) => (
            <div key={key} className="panel h-64 animate-pulse bg-card/60" />
          ))}
        </div>
      ) : tenants.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {tenants.map((tenant) => (
            <TenantCard
              key={tenant.id}
              tenant={tenant}
              members={persons.filter((person) => person.tenant_id === tenant.id)}
              onAddMember={addMember}
              onRemoveMember={removeMember}
              busy={busy}
            />
          ))}
        </div>
      ) : (
        <div className="panel px-6 py-14 text-center">
          <p className="display text-[22px] text-foreground">No tenants yet</p>
          <p className="mx-auto mt-2 max-w-sm text-[13px] text-muted-foreground">
            Create the first one above. People who sign in without a place show up in the list before this.
          </p>
        </div>
      )}
    </div>
  );
}