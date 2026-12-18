import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { listStandard, saveRun } from "@/lib/standard-fns";
import GateTable from "@/components/standard/GateTable";
import RoleCardTile from "@/components/standard/RoleCardTile";
import EvalForm from "@/components/standard/EvalForm";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/standard")({
  ssr: false,
  loader: () => listStandard(),
  head: () => ({ meta: [{ title: "Standard — Operator" }] }),
  component: StandardPage,
});

function StandardPage() {
  const { roles, runs } = Route.useLoaderData();
  const router = useRouter();
  const save = useServerFn(saveRun);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);

  const latestFor = (role) => runs.find((run) => run.role_slug === role.slug) ?? null;

  const submit = async (payload) => {
    setBusy(true);
    try {
      await save({ data: payload });
      setRecording(false);
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Standard</p>
          <h1 className="display mt-2 text-3xl text-foreground">What she is measured against</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            One persona, five roles, the same seven gates in each. Score a run and the verdict follows from the gates, not from how it felt.
          </p>
        </div>
        {!recording ? <Button onClick={() => setRecording(true)}>Record a run</Button> : null}
      </header>

      {recording ? (
        <EvalForm roles={roles} busy={busy} onSave={submit} onCancel={() => setRecording(false)} />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {roles.map((role) => (
              <RoleCardTile key={role.id} role={role} run={latestFor(role)} />
            ))}
          </div>
          {roles.length === 0 ? (
            <div className="panel p-8 text-center text-sm text-muted-foreground">
              No roles yet. Add one to start scoring her against it.
            </div>
          ) : null}
        </div>
        <div className="space-y-4">
          <GateTable />
          {runs.length ? (
            <section className="panel p-5">
              <p className="eyebrow">Last run</p>
              <p className="mt-2 text-[13px] text-foreground">
                {runs[0].role_name ?? runs[0].role_slug} · {runs[0].verdict}
              </p>
              {runs[0].notes ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{runs[0].notes}</p> : null}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}