import { Monitor, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import CanvasSection from "@/components/studio/CanvasSection";
import { SCHEMA_VERSION } from "@/lib/studio/schema";

const SURFACE = { charcoal: "bg-[hsl(0_0%_5%)]", ink: "bg-[hsl(0_0%_2%)]" };
const DENSITY = { normal: "gap-3", airy: "gap-5" };

export default function StudioCanvas({ doc, device, onDevice, selection, onSelect, previewing }) {
  const ordered =
    device === "mobile"
      ? doc.sections.slice().sort((a, b) => a.mobile_order - b.mobile_order)
      : doc.sections;

  return (
    <section className="panel overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div>
          <h2 className="text-[13px] font-medium tracking-tight">Canvas</h2>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            {device === "mobile" ? "Mobile order" : "Desktop order"} · schema v{SCHEMA_VERSION} · {doc.sections.length} sections
          </p>
          {previewing ? (
            <p className="mt-1 inline-block rounded border border-primary/45 bg-primary/10 px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.14em] text-foreground">
              Preview · not applied
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-border/60 p-0.5">
          {[
            { key: "desktop", label: "Desktop", Icon: Monitor },
            { key: "mobile", label: "Mobile", Icon: Smartphone },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onDevice(key)}
              aria-pressed={device === key}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] transition-colors",
                device === key ? "bg-primary/12 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className={cn("px-3 py-4 sm:px-5 sm:py-6", SURFACE[doc.theme?.surface] ?? SURFACE.charcoal)}>
        <div
          className={cn(
            "mx-auto flex flex-col transition-[max-width] duration-300",
            DENSITY[doc.theme?.density] ?? DENSITY.normal,
            device === "mobile" ? "max-w-[392px] rounded-2xl border border-border/60 p-3" : "max-w-none",
          )}
        >
          {ordered.map((section) => (
            <CanvasSection
              key={section.id}
              section={section}
              selected={selection.section === section.id}
              selectedCard={selection.card}
              onSelectSection={(id) => onSelect({ section: id, card: null })}
              onSelectCard={(sectionId, cardId) => onSelect({ section: sectionId, card: cardId })}
            />
          ))}
        </div>
      </div>
    </section>
  );
}