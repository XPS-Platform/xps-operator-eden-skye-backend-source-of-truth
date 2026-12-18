import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import VoiceCall from "@/components/voice/VoiceCall";

export const Route = createFileRoute("/_authed/voice")({
  ssr: false,
  head: () => ({ meta: [{ title: "Live voice — XPS Operator" }] }),
  component: VoicePage,
});

function VoicePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        eyebrow="Realtime"
        title="Live voice"
        description="Speak to her directly. Realtime voice on one side, her workspace lookups on the other."
      />
      <VoiceCall />
    </div>
  );
}