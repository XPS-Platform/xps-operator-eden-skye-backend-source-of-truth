import { cn } from "@/lib/utils";

const TONES = {
  match: { label: "Set to spec", className: "border-primary/40 bg-primary/10 text-primary" },
  change: { label: "Needs changing", className: "border-amber-400/40 bg-amber-400/10 text-amber-300" },
  fixed: { label: "Fixed by platform", className: "border-border bg-white/[0.03] text-muted-foreground" },
};

export default function SpecBadge({ verdict = "fixed" }) {
  const tone = TONES[verdict] ?? TONES.fixed;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em]",
        tone.className,
      )}
    >
      {tone.label}
    </span>
  );
}