import { Link } from "@tanstack/react-router";
import SpecRow from "@/components/voice/SpecRow";
import { FIXED_SETTINGS } from "@/lib/voice-spec";

// The other half of the truth: what the platform fixes, so the control plane never
// implies it can be changed from here.
export default function FixedSettings() {
  return (
    <div>
      {FIXED_SETTINGS.map((row) => (
        <SpecRow key={row.label} label={row.label} spec={row.spec} verdict="fixed">
          <p className="font-mono text-[11.5px] text-foreground/80">{row.value}</p>
        </SpecRow>
      ))}
      <div className="px-5 py-4">
        <Link to="/agent" className="text-[12px] text-primary underline-offset-4 hover:underline">
          Her persona and Tavus ids are set on the Agent page →
        </Link>
      </div>
    </div>
  );
}