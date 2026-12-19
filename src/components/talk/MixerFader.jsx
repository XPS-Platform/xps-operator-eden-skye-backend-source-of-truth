import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

const thumbClass =
  "block h-7 w-7 rounded-md border border-primary/60 bg-background shadow-md transition-colors " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 " +
  "focus-visible:ring-offset-card disabled:opacity-50";

// One channel of the console: a real slider with its endpoints, the mark where
// its default sits, and one plain sentence about what it changes. Vertical on a
// wide screen like a mixer strip, horizontal and thumb-sized on a phone.
export default function MixerFader({
  id,
  label,
  value,
  min,
  max,
  defaultValue,
  step = 1,
  orientation = "horizontal",
  low,
  high,
  effect,
  valueText,
  disabled = false,
  onChange,
}) {
  const vertical = orientation === "vertical";
  const defaultPercent = Math.round(((defaultValue - min) / (max - min)) * 100);

  const slider = (
    <SliderPrimitive.Root
      className={cn(
        "relative flex touch-none select-none items-center",
        vertical ? "h-40 w-8 justify-center" : "h-9 w-full",
      )}
      orientation={orientation}
      min={min}
      max={max}
      step={step}
      value={[value]}
      disabled={disabled}
      onValueChange={(next) => {
        if (next.length) onChange(next[0]);
      }}
    >
      <SliderPrimitive.Track
        className={cn("relative overflow-hidden rounded-full bg-muted", vertical ? "h-full w-1.5" : "h-1.5 w-full grow")}
      >
        <SliderPrimitive.Range className={cn("absolute rounded-full bg-primary", vertical ? "w-full" : "h-full")} />
        <span
          aria-hidden="true"
          className={cn("absolute bg-border", vertical ? "left-0 h-px w-full" : "top-0 h-full w-px")}
          style={vertical ? { top: `${100 - defaultPercent}%` } : { left: `${defaultPercent}%` }}
        />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        className={thumbClass}
        aria-labelledby={`${id}-label`}
        aria-label={label}
        aria-valuetext={valueText}
      />
    </SliderPrimitive.Root>
  );

  if (vertical) {
    return (
      <div className={cn("flex min-w-0 flex-col items-center gap-2", disabled && "opacity-60")}>
        <output className="font-mono text-[11px] tabular-nums text-foreground">{valueText}</output>
        <div className="flex items-stretch gap-2">
          {slider}
          <div
            aria-hidden="true"
            className="flex flex-col justify-between py-1 text-[9px] uppercase tracking-[0.14em] text-muted-foreground"
          >
            <span>{high}</span>
            <span>{low}</span>
          </div>
        </div>
        <span id={`${id}-label`} className="text-[13px] font-medium leading-tight text-foreground">
          {label}
        </span>
        <p className="max-w-[10rem] text-center text-[11px] leading-snug text-muted-foreground">{effect}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1.5", disabled && "opacity-60")}>
      <div className="flex items-baseline justify-between gap-3">
        <span id={`${id}-label`} className="text-sm font-medium text-foreground">
          {label}
        </span>
        <output className="font-mono text-xs tabular-nums text-muted-foreground">{valueText}</output>
      </div>
      {slider}
      <div
        aria-hidden="true"
        className="flex justify-between text-[9px] uppercase tracking-[0.14em] text-muted-foreground"
      >
        <span>{low}</span>
        <span>{high}</span>
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">{effect}</p>
    </div>
  );
}