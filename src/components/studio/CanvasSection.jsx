import { cn } from "@/lib/utils";

// Token maps stay literal so the build keeps them.
const PAD = { tight: "py-3", normal: "py-6", roomy: "py-9" };
const PROMINENCE = {
  featured: "border-primary/45 bg-primary/[0.055]",
  standard: "border-border/70 bg-card",
  compact: "border-border/45 bg-card/55",
};

function Card({ card, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(card.id)}
      className={cn(
        "rounded-lg border px-3 py-2.5 text-left transition-colors",
        selected ? "border-primary/50 bg-primary/[0.07]" : "border-border/60 bg-background/40 hover:border-primary/35",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-foreground">{card.title}</span>
        <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted-foreground">{card.owner}</span>
      </span>
      <span className="mt-1 block text-[11.5px] leading-relaxed text-muted-foreground">{card.body}</span>
    </button>
  );
}

export default function CanvasSection({ section, selected, selectedCard, onSelectSection, onSelectCard }) {
  return (
    <section
      className={cn(
        "rounded-xl border px-4 transition-all duration-300",
        PROMINENCE[section.prominence] ?? PROMINENCE.standard,
        PAD[section.spacing] ?? PAD.normal,
        selected && "ring-1 ring-primary/45",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[8.5px] uppercase tracking-[0.2em] text-muted-foreground">
            {section.type.replace("_", " ")} · {section.id} · {section.mobile_order}
          </p>
          <h3
            className={cn(
              "mt-1.5 font-semibold tracking-tight text-foreground",
              section.prominence === "featured" ? "text-[21px] leading-tight" : "text-[15.5px]",
            )}
          >
            {section.heading}
          </h3>
          {section.sub ? <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{section.sub}</p> : null}
        </div>
        <button
          type="button"
          onClick={() => onSelectSection(section.id)}
          className="shrink-0 rounded-md border border-border/60 px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          {selected ? "Selected" : "Select"}
        </button>
      </div>

      {section.type === "stat_strip" ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(section.items ?? []).map((item) => (
            <div key={item.id} className="rounded-lg border border-border/50 bg-background/40 px-2.5 py-2">
              <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted-foreground">{item.label}</p>
              <p className="mt-0.5 text-[13px] font-medium text-foreground">{item.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {section.type === "card_grid" ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {(section.items ?? []).map((card) => (
            <Card key={card.id} card={card} selected={selectedCard === card.id} onSelect={(id) => onSelectCard(section.id, id)} />
          ))}
        </div>
      ) : null}
    </section>
  );
}