import { ChevronDown, ChevronUp } from "lucide-react";
import Panel from "@/components/console/Panel";
import { cn } from "@/lib/utils";
import { PROMINENCE, SPACING, findSection } from "@/lib/studio/schema";

function Choice({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={active}
      className={cn(
        "rounded-md border px-2.5 py-1 text-[11px] capitalize transition-colors disabled:cursor-default",
        active
          ? "border-primary/50 bg-primary/10 text-foreground"
          : "border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-[92px] shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

export default function Inspector({ doc, selection, onPropose }) {
  const section = findSection(doc, selection.section);
  const cards = Array.isArray(section?.items) ? section.items : [];
  const cardIndex = selection.card ? cards.findIndex((card) => card.id === selection.card) : -1;
  const card = cardIndex >= 0 ? cards[cardIndex] : null;

  return (
    <Panel
      title={section ? `Selection · ${section.heading}` : "Selection"}
      action={<span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">canvas edit</span>}
    >
      <div className="space-y-2.5 px-4 py-3.5">
        {!section ? (
          <p className="text-[12px] text-muted-foreground">Select a section or card on the canvas to edit its layout.</p>
        ) : (
          <>
            <Row label="Prominence">
              {PROMINENCE.map((value) => (
                <Choice
                  key={value}
                  active={section.prominence === value}
                  onClick={() => onPropose({ op: "set_section_prominence", section: section.id, value })}
                >
                  {value}
                </Choice>
              ))}
            </Row>
            <Row label="Spacing">
              {SPACING.map((value) => (
                <Choice
                  key={value}
                  active={section.spacing === value}
                  onClick={() => onPropose({ op: "set_spacing", section: section.id, value })}
                >
                  {value}
                </Choice>
              ))}
            </Row>
            <Row label="Mobile order">
              <button
                type="button"
                disabled={section.mobile_order <= 1}
                onClick={() => onPropose({ op: "set_mobile_order", section: section.id, to: section.mobile_order - 1 })}
                aria-label="Move earlier on mobile"
                className="rounded-md border border-border/60 p-1 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-40"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={section.mobile_order >= doc.sections.length}
                onClick={() => onPropose({ op: "set_mobile_order", section: section.id, to: section.mobile_order + 1 })}
                aria-label="Move later on mobile"
                className="rounded-md border border-border/60 p-1 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-40"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] text-muted-foreground">
                {section.mobile_order} of {doc.sections.length}
              </span>
            </Row>
            {card ? (
              <Row label="Card order">
                <Choice
                  active={cardIndex === 0}
                  onClick={() => onPropose({ op: "rearrange_cards", section: section.id, card: card.id, to: cardIndex - 1 })}
                >
                  earlier
                </Choice>
                <Choice
                  active={cardIndex === cards.length - 1}
                  onClick={() => onPropose({ op: "rearrange_cards", section: section.id, card: card.id, to: cardIndex + 1 })}
                >
                  later
                </Choice>
                <span className="text-[11px] text-muted-foreground">
                  {card.title} · {cardIndex + 1} of {cards.length}
                </span>
              </Row>
            ) : null}
          </>
        )}
      </div>
    </Panel>
  );
}