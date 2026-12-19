import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import FunctionCard from "@/components/duties/FunctionCard";
import { COMPANY, FUNCTIONS, TOTAL_DUTIES } from "@/lib/duties-map";

export const Route = createFileRoute("/_authed/duties")({
  head: () => ({ meta: [{ title: "Duties — Operator" }] }),
  component: DutiesPage,
});

function DutiesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Duties · every company"
        title="Every duty, mapped."
        description={COMPANY.promise}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {FUNCTIONS.length} functions
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {TOTAL_DUTIES} duties
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {COMPANY.stores} stores
          </span>
          <span className="rounded-full border border-primary/40 bg-primary/12 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
            {COMPANY.revenue}
          </span>
        </div>
      </PageHeader>

      <p className="max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
        The target is not fewer people. It is the same people producing two to four times the output, with
        less stress, fewer failures, fewer callbacks and less waste. Each line below is a duty someone does
        by hand today, and the part she takes so they can do the part only a person can.
      </p>

      {FUNCTIONS.map((entry) => (
        <FunctionCard key={entry.key} entry={entry} />
      ))}
    </div>
  );
}