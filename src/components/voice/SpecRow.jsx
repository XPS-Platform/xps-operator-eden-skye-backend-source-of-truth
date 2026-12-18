import SpecBadge from "@/components/voice/SpecBadge";
import SpecNote from "@/components/voice/SpecNote";

// One setting: its name, the info mark with the platform rule, the verdict, the control
// and a one-line summary of what the rule means here.
export default function SpecRow({ label, spec, verdict, children }) {
  return (
    <div className="border-b border-border/60 px-5 py-4 last:border-b-0">
      <div className="flex items-center gap-2">
        <h3 className="text-[12.5px] font-medium text-foreground">{label}</h3>
        <SpecNote rule={spec.rule} recommendation={spec.recommendation} changeWhen={spec.changeWhen} />
        <span className="ml-auto">
          <SpecBadge verdict={verdict} />
        </span>
      </div>
      {children ? <div className="mt-2.5">{children}</div> : null}
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">{spec.summary}</p>
    </div>
  );
}