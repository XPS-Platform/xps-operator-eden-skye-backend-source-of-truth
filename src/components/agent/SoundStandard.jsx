import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { SOUNDS_REAL } from "@/lib/eden-persona";
import { applySoundStandard } from "@/lib/persona-fns";

export default function SoundStandard({ onApplied }) {
  const [saving, setSaving] = useState(false);
  const apply = useServerFn(applySoundStandard);

  const run = async () => {
    setSaving(true);
    try {
      const result = await apply();
      if (!result?.ok) {
        toast.error("She has no profile yet. Create it first.");
        return;
      }
      toast.success("The sound standard is on her voice and her brain");
      onApplied?.();
    } catch (error) {
      toast.error(error?.message ?? "That did not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <h2 className="text-[13px] font-medium tracking-tight text-foreground">Sound standard</h2>
        <Button size="sm" onClick={run} disabled={saving}>
          {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
          Apply to her voice and brain
        </Button>
      </div>
      <pre className="whitespace-pre-wrap px-5 py-4 font-body text-[11.5px] leading-relaxed text-foreground/70">
        {SOUNDS_REAL}
      </pre>
    </section>
  );
}