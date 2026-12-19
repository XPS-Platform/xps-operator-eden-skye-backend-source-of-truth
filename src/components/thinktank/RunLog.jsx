import Panel from "@/components/console/Panel";

const when = (value) =>
  value ? new Date(value).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";

export default function RunLog({ runs, latest }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Runs">
        {runs.length ? (
          <ul className="divide-y divide-border/50">
            {runs.map((run) => (
              <li key={run.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13px] text-foreground">
                    {when(run.started_at)} · {run.trigger}
                  </p>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{run.status}</span>
                </div>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {run.queries_ok ?? 0}/{run.queries ?? 0} searches · {run.businesses_found ?? 0} businesses · {run.cities}
                </p>
                {run.notes ? <p className="mt-1 text-[11.5px] text-destructive">{run.notes}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-4 text-[12.5px] text-muted-foreground">No runs yet. Press Run scan now, or wait for 5am or 5pm.</p>
        )}
      </Panel>
      <Panel title="Latest readings">
        {latest.length ? (
          <ul className="divide-y divide-border/50">
            {latest.map((scan) => (
              <li key={scan.id} className="px-5 py-3">
                <p className="text-[13px] text-foreground">{scan.query_term} · {scan.city}, {scan.state}</p>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {scan.business_count} businesses · rating {scan.avg_rating} · {scan.review_total} reviews
                </p>
                <p className="mt-1 text-[11.5px] text-muted-foreground/80">{scan.top_businesses}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-4 text-[12.5px] text-muted-foreground">Readings appear here after the first run.</p>
        )}
      </Panel>
    </div>
  );
}