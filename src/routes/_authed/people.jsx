import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Search } from "lucide-react";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import PeopleTable from "@/components/people/PeopleTable";
import { Input } from "@/components/ui/input";
import { usePeople } from "@/hooks/usePeople";

export const Route = createFileRoute("/_authed/people")({
  head: () => ({ meta: [{ title: "People — Operator" }] }),
  component: PeoplePage,
});

function PeoplePage() {
  const { data, isLoading } = usePeople();
  const [query, setQuery] = useState("");

  const rows = data ?? [];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      `${row.name} ${row.role} ${row.email} ${row.group}`.toLowerCase().includes(needle),
    );
  }, [rows, query]);

  const withEmail = rows.filter((row) => row.email).length;
  const contractors = rows.filter((row) => row.group === "contractor").length;
  const inMeetings = rows.filter((row) => row.meetingCount).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="People"
        title="Who is who, and who is already in the room."
        description="The team and the contractors in one list: their role, the address to use, and the meetings they are already on. She reads this before she names anyone."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {rows.length} people
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {contractors} contractors
          </span>
          <span className="rounded-full border border-primary/40 bg-primary/12 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
            {inMeetings} in meetings
          </span>
        </div>
      </PageHeader>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a name, role or address"
          className="pl-9"
        />
      </div>

      {isLoading ? (
        <div className="panel h-72 animate-pulse bg-card/60" />
      ) : (
        <Panel
          title="Directory"
          action={
            <span className="eyebrow">
              {filtered.length} of {rows.length} · {withEmail} with an address
            </span>
          }
        >
          <PeopleTable rows={filtered} />
        </Panel>
      )}
    </div>
  );
}