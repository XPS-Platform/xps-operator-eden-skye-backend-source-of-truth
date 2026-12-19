import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import AgentForm from "@/components/agent/AgentForm";
import SoundStandard from "@/components/agent/SoundStandard";
import ToolAccess from "@/components/agent/ToolAccess";
import SkillList from "@/components/agent/SkillList";
import { useAgentProfile, useSkills } from "@/hooks/useWorkspace";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/agent")({
  head: () => ({ meta: [{ title: "Agent — Operator" }] }),
  component: AgentPage,
});

const DEFAULT_PROFILE = {
  name: "Ava",
  initials: "AV",
  role: "Chief of staff",
  greeting: "What are we moving today?",
  system_instructions:
    "You work for the owner of this workspace. Be brief and concrete. Use the templates you are given rather than inventing new formats. Never claim you changed something unless a tool confirmed it.",
  autonomy_level: "full",
  enabled_tools: [],
  status: "active",
};

function AgentPage() {
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useAgentProfile();
  const { data: skills } = useSkills();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["agent-profile"] });
    queryClient.invalidateQueries({ queryKey: ["skills"] });
  };

  const create = useMutation({
    mutationFn: () => base44.entities.AgentProfile.create(DEFAULT_PROFILE),
    onSuccess: () => {
      toast.success("Profile created");
      refresh();
    },
  });

  const saveTools = useMutation({
    mutationFn: (list) => base44.entities.AgentProfile.update(profile.id, { enabled_tools: list }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["agent-profile"] }),
    onError: () => toast.error("Could not update tool access"),
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Agent"
        title="Who she is, and how far she may go."
        description="These instructions are handed to her through the bridge at the start of every session, alongside the skills below."
      />

      {isLoading ? (
        <div className="panel h-72 animate-pulse bg-card/60" />
      ) : profile ? (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Panel title="Profile" className="p-0">
            <div className="p-5">
              <AgentForm profile={profile} onSaved={refresh} />
            </div>
          </Panel>

          <div className="space-y-4">
            <SoundStandard onApplied={refresh} />
            <Panel title="Skills" action={<span className="eyebrow">{skills?.length ?? 0}</span>}>
              <SkillList skills={skills} onChanged={refresh} />
            </Panel>
            <Panel title="Tool access" action={<span className="eyebrow">bridge</span>}>
              <ToolAccess profile={profile} onSave={(list) => saveTools.mutate(list)} saving={saveTools.isPending} />
            </Panel>
          </div>
        </div>
      ) : (
        <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
          <p className="display text-[22px] text-foreground">She has no profile yet</p>
          <p className="max-w-sm text-[13px] text-muted-foreground">
            Create her profile to set her name, instructions and autonomy level.
          </p>
          <Button onClick={() => create.mutate()} disabled={create.isPending} className="mt-2 bg-primary text-primary-foreground hover:bg-primary/90">
            Create her profile
          </Button>
        </div>
      )}
    </div>
  );
}