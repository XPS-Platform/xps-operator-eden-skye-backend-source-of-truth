import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import VoiceControlForm from "@/components/voice/VoiceControlForm";
import FixedSettings from "@/components/voice/FixedSettings";
import { useAgentProfile } from "@/hooks/useWorkspace";
import { lazy, Suspense } from "react";
const VoicePilotPanel = lazy(() => import("@/components/talk/VoicePilotPanel"));

export const Route = createFileRoute("/_authed/voice-control")({
  head: () => ({ meta: [{ title: "Voice control — Operator" }] }),
  component: VoiceControlPage,
});

function VoiceControlPage() {
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useAgentProfile();

  const save = useMutation({
    mutationFn: (patch) => base44.entities.AgentProfile.update(profile.id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent-profile"] });
      toast.success("Saved — she uses it on the next call");
    },
    onError: () => toast.error("Could not save her voice settings"),
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Control plane"
        title="Her live voice, end to end."
        description="Every setting the platform lets you change, with the platform's own rule beside it. Hover an info mark to read the standard, and the badge tells you whether that setting needs touching at all."
      />

      <ClientOnly fallback={<p>Loading Voice Mixer…</p>}>
        <Suspense fallback={<p>Loading Voice Mixer…</p>}><VoicePilotPanel /></Suspense>
      </ClientOnly>

      {isLoading ? (
        <div className="panel h-96 animate-pulse bg-card/60" />
      ) : profile ? (
        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <Panel title="Changeable" action={<span className="eyebrow">her profile</span>} className="p-0">
            <VoiceControlForm
              key={profile.updated_date || profile.id}
              profile={profile}
              onSave={(patch) => save.mutate(patch)}
              saving={save.isPending}
            />
          </Panel>
          <Panel title="Fixed, or set elsewhere" action={<span className="eyebrow">platform</span>} className="p-0">
            <FixedSettings />
          </Panel>
        </div>
      ) : (
        <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
          <p className="display text-[22px] text-foreground">She has no profile yet</p>
          <p className="max-w-sm text-[13px] text-muted-foreground">
            Her voice settings live on her profile. Create it first, then come back here.
          </p>
          <Link
            to="/agent"
            className="mt-2 rounded-md bg-primary px-4 py-2 text-[13px] font-medium text-primary-foreground hover:bg-primary/90"
          >
            Go to the Agent page
          </Link>
        </div>
      )}
    </div>
  );
}