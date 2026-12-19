// One shaping run, shared by the console page and Eden's own tool.
// The model interprets; the compiler decides. Nothing here executes anything.
import { compileWorkOrder, renderStagePrompt, verifyWorkOrder } from "@/lib/transformer/core";
import { INTERPRET_SCHEMA, buildInterpretPrompt, normalizeInterpret } from "@/lib/transformer/interpret";
import { CHAT_MODULE } from "@/lib/transformer/module-text";

export async function shapeRequestOnce(base44, { raw, context, user }) {
  const parsed = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt: buildInterpretPrompt(raw, context),
    response_json_schema: INTERPRET_SCHEMA,
  });

  const intake = normalizeInterpret(raw, parsed);
  const envelope = await compileWorkOrder(intake, {
    tenant_id: "xps",
    project_id: `shape_${Date.now()}`,
    actor_id: user.id,
    policy_version: "x1.immutable-controls/1",
    now: Date.now(),
  });

  const validation = await verifyWorkOrder(envelope);
  const work = envelope.payload;
  const firstPrompt = validation.valid ? await renderStagePrompt(envelope, "S00") : "";

  await base44.entities.ShapedRequest.create({
    raw: String(raw).slice(0, 4000),
    restated: intake.original_goal,
    intake_kind: intake.intake_kind,
    environment: intake.environment,
    preferred_mode: intake.preferred_mode,
    requirements: intake.requirements,
    exclusions: intake.exclusions,
    outcomes: intake.outcomes,
    assumptions: intake.assumptions,
    open_questions: intake.open_questions,
    confidence: intake.confidence,
    work_order_id: work.work_order_id,
    sha256: envelope.sha256,
    valid: validation.valid,
    actor_email: String(user.email ?? ""),
  });

  return {
    raw,
    restated: intake.original_goal,
    title: intake.title,
    intake_kind: intake.intake_kind,
    environment: intake.environment,
    preferred_mode: intake.preferred_mode,
    requirements: intake.requirements,
    exclusions: intake.exclusions,
    outcomes: intake.outcomes,
    assumptions: intake.assumptions,
    open_questions: intake.open_questions,
    confidence: intake.confidence,
    work_order_id: work.work_order_id,
    sha256: envelope.sha256,
    valid: validation.valid,
    issues: validation.issues,
    stages: work.stages.map((stage) => ({
      stage_id: stage.stage_id,
      title: stage.title,
      deliverable: stage.required_deliverable,
    })),
    first_prompt: firstPrompt,
    module: CHAT_MODULE,
  };
}