import { useQuery } from "@tanstack/react-query";
import { APPROVED_PROFILE_ID } from "@/lib/approved-profile";
import { base44 } from "@/api/base44Client";

const page = async (entity, options) => {
  const result = await entity.filter({}, options);
  return result.items ?? [];
};

export const useAgentProfile = () =>
  useQuery({
    queryKey: ["agent-profile"],
    queryFn: async () => {
      return base44.entities.AgentProfile.get(APPROVED_PROFILE_ID);
    },
  });

export const useSkills = () =>
  useQuery({
    queryKey: ["skills"],
    queryFn: () => page(base44.entities.Skill, { sort: "created_date", limit: 100 }),
  });

export const useTemplates = () =>
  useQuery({
    queryKey: ["templates"],
    queryFn: () => page(base44.entities.Template, { sort: "-updated_date", limit: 200 }),
  });

export const useApps = () =>
  useQuery({
    queryKey: ["apps"],
    queryFn: () => page(base44.entities.AppCatalog, { sort: "-updated_date", limit: 200 }),
  });

export const useActions = (limit = 60) =>
  useQuery({
    queryKey: ["actions", limit],
    queryFn: () => page(base44.entities.AgentAction, { sort: "-created_date", limit }),
  });

export const useMemories = () =>
  useQuery({
    queryKey: ["memories"],
    queryFn: () => page(base44.entities.Memory, { sort: "created_date", limit: 20 }),
  });

export const usePlaybooks = () =>
  useQuery({
    queryKey: ["playbooks"],
    queryFn: () => page(base44.entities.Playbook, { sort: "created_date", limit: 100 }),
  });

export const useDoctrine = () =>
  useQuery({
    queryKey: ["doctrine"],
    queryFn: () => page(base44.entities.Doctrine, { sort: "order", limit: 60 }),
  });

export const useWorkflowSteps = () =>
  useQuery({
    queryKey: ["workflow-steps"],
    queryFn: () => page(base44.entities.WorkflowStep, { sort: "order", limit: 300 }),
  });

export const useTrainingModules = () =>
  useQuery({
    queryKey: ["training-modules"],
    queryFn: () => page(base44.entities.TrainingModule, { sort: "order", limit: 200 }),
  });

export const useWorkspaceStats = () =>
  useQuery({
    queryKey: ["workspace-stats"],
    queryFn: async () => {
      const [templates, apps, actions] = await Promise.all([
        base44.entities.Template.count({}),
        base44.entities.AppCatalog.count({}),
        page(base44.entities.AgentAction, { sort: "-created_date", limit: 200 }),
      ]);
      // Calls still in flight are not wins or losses yet, so they stay out of the rate.
      const settled = actions.filter((action) => action.status !== "running");
      const blocked = settled.filter((action) => action.status === "blocked").length;
      const failed = settled.filter((action) => action.status === "failed").length;
      const succeeded = settled.filter((action) => action.status === "success").length;
      const total = settled.length;
      return {
        templates,
        apps,
        actions: total,
        blocked,
        failed,
        successRate: total ? Math.round((succeeded / total) * 100) : 100,
      };
    },
  });