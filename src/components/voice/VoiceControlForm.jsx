import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SpecRow from "@/components/voice/SpecRow";
import { VOICE_SPEC, VOICE_OPTIONS, MODEL_OPTIONS } from "@/lib/voice-spec";

export default function VoiceControlForm({ profile, onSave, saving }) {
  const [form, setForm] = useState({
    voice: profile.voice || "cedar",
    agent_model: profile.agent_model || "gpt-6.1-sol",
    voice_instructions: profile.voice_instructions || "",
    agent_instructions: profile.agent_instructions || "",
  });
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  // Each verdict is read straight off the platform rule above it — no preference involved.
  const verdict = {
    voice: VOICE_OPTIONS.includes(form.voice) ? "match" : "change",
    agentModel: form.agent_model === "gpt-6.1-sol" ? "match" : "change",
    voiceInstructions: form.voice_instructions.trim() ? "match" : "change",
    agentInstructions: form.agent_instructions.trim() ? "match" : "change",
  };

  return (
    <div>
      <SpecRow label="Voice" spec={VOICE_SPEC.voice} verdict={verdict.voice}>
        <Select value={form.voice} onValueChange={(value) => set("voice", value)}>
          <SelectTrigger className="h-9 w-full max-w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VOICE_OPTIONS.map((voice) => (
              <SelectItem key={voice} value={voice}>
                {voice}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SpecRow>

      <SpecRow label="Model behind her answers" spec={VOICE_SPEC.agentModel} verdict={verdict.agentModel}>
        <Select value={form.agent_model} onValueChange={(value) => set("agent_model", value)}>
          <SelectTrigger className="h-9 w-full max-w-[320px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODEL_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SpecRow>

      <SpecRow label="How she sounds" spec={VOICE_SPEC.voiceInstructions} verdict={verdict.voiceInstructions}>
        <Textarea
          rows={7}
          value={form.voice_instructions}
          onChange={(event) => set("voice_instructions", event.target.value)}
          placeholder="Leave empty to use the built-in persona."
          className="text-[12.5px] leading-relaxed"
        />
        <p className="mt-1.5 font-mono text-[10.5px] text-muted-foreground">
          {form.voice_instructions.length} characters
        </p>
      </SpecRow>

      <SpecRow label="How she answers" spec={VOICE_SPEC.agentInstructions} verdict={verdict.agentInstructions}>
        <Textarea
          rows={6}
          value={form.agent_instructions}
          onChange={(event) => set("agent_instructions", event.target.value)}
          placeholder="Leave empty to use the built-in tool mapping."
          className="text-[12.5px] leading-relaxed"
        />
        <p className="mt-1.5 font-mono text-[10.5px] text-muted-foreground">
          {form.agent_instructions.length} characters
        </p>
      </SpecRow>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <p className="text-[11.5px] text-muted-foreground">Saved to her profile — the next call uses it.</p>
        <Button
          onClick={() => onSave(form)}
          disabled={saving}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {saving ? "Saving…" : "Save voice settings"}
        </Button>
      </div>
    </div>
  );
}