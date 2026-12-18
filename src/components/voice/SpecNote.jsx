import { Info } from "lucide-react";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";

// The info mark beside every setting: the platform rule, the recommendation, and whether
// it needs touching at all. Hover or focus to read it.
export default function SpecNote({ rule, recommendation, changeWhen }) {
  return (
    <HoverCard openDelay={80} closeDelay={80}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          aria-label="Platform standard for this setting"
          className="shrink-0 text-muted-foreground/70 transition-colors hover:text-primary focus-visible:text-primary focus-visible:outline-none"
        >
          <Info className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </HoverCardTrigger>
      <HoverCardContent className="w-80 space-y-2.5 text-[12px] leading-relaxed">
        <p className="eyebrow">Platform standard</p>
        <p className="text-foreground/90">{rule}</p>
        {recommendation ? <p className="text-muted-foreground">{recommendation}</p> : null}
        {changeWhen ? (
          <p className="border-t border-border/60 pt-2.5 font-medium text-primary/90">{changeWhen}</p>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}