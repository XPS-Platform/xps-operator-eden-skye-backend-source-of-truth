import { ArrowUpRight } from "lucide-react";

const KIND = {
  published: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  "industry-reported": "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

export default function SourceCard({ source }) {
  return (
    <section className="panel flex flex-col px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-foreground/90">{source.lab}</p>
        <span
          className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${KIND[source.kind]}`}
        >
          {source.kind}
        </span>
      </div>
      <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
        {source.doc} · {source.date}
      </p>
      <p className="mt-2 text-[11.5px] leading-relaxed text-foreground/65">{source.measures}</p>
      <p className="mt-2 text-[11.5px] leading-relaxed text-primary/75">{source.bar}</p>
      <a
        href={source.url}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
      >
        source <ArrowUpRight className="h-3 w-3" />
      </a>
    </section>
  );
}