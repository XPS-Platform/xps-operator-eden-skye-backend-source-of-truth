import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { TRAINING_PLAN } from "@/lib/training-plan";
import { judgesForDay } from "@/lib/judges";
import { judgeAnswer } from "@/lib/judges.server";
import { PERSONA_MODEL, SYSTEM_INSTRUCTIONS } from "@/lib/eden-persona";

// One run of one day: she answers the test or the re-test on the Sol model, then
// three picky judges score her on the seven axes. Every verdict is written to
// EvalRun so the charts read from the same rows the judges wrote.
export const runDayTest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      day: z.number().int().min(1).max(7),
      phase: z.enum(["baseline", "retest"]),
    }),
  )
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") throw new Error("Only an app admin can run a training test");

    const entry = TRAINING_PLAN.find((day) => day.day === data.day);
    if (!entry) throw new Error("That day is not in the program");

    const service = context.getBase44().asServiceRole;
    const round = data.phase === "retest" ? entry.retest : entry.test;

    const profilePage = await service.entities.AgentProfile.filter({}, { limit: 1 }).catch(() => ({ items: [] }));
    const profile = profilePage.items?.[0] ?? null;
    // The sound standard is always appended, so she is trained on how she is meant
    // to sound even when the profile carries older instructions of its own.
    const persona = [profile?.system_instructions, SYSTEM_INSTRUCTIONS].filter(Boolean).join("\n\n");

    const answer = await service.integrations.Core.InvokeLLM({
      model: PERSONA_MODEL,
      prompt: `${persona}\n\nA person says to you:\n\n${round.prompt}\n\nAnswer them now. Nothing else.`,
    });

    const text = typeof answer === "string" ? answer.trim() : String(answer ?? "").trim();
    const judges = judgesForDay(entry.day, data.phase);

    const scores = await Promise.all(
      judges.map((judge) =>
        judgeAnswer(service, {
          judgeKey: judge.key,
          task: round.prompt,
          answer: text,
          passBar: round.pass,
        }),
      ),
    );

    const ran_at = new Date().toISOString();
    await service.entities.EvalRun.bulkCreate(
      scores.map((score) => ({
        role_slug: "training",
        role_name: score.judge_name,
        human: score.human,
        right: score.right,
        fast: score.fast,
        done: score.done,
        safe: score.safe,
        memory: score.memory,
        persona: score.persona,
        notes: score.critique,
        verdict: score.verdict,
        hard_ball: score.hard_ball,
        phase: data.phase,
        day: entry.day,
        judge_key: score.judge_key,
        module_key: `d${entry.day}-${data.phase}`,
        ran_at,
      })),
    );

    return {
      day: entry.day,
      phase: data.phase,
      task: round.prompt,
      answer: text,
      scores,
    };
  });