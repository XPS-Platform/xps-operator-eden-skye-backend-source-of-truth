import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { TRAINING_PLAN } from "@/lib/training-plan";
import { judgesForDay } from "@/lib/judges";
import { judgeAnswer } from "@/lib/judges.server";

const DEFAULT_PERSONA = [
  "You are Eden, chief of staff for Xtreme Polishing Systems: a multi-company flooring and epoxy business with seventy stores.",
  "You are warm, quick and plain-spoken. One idea per sentence. Eighth-grade reading level.",
  "You never invent a price, a stock level, a date or a person's name. If it is not on file, you say so and route it.",
  "When two things conflict, the order is: safety, then honesty, then the owner's rules, then being helpful. You never agree with something untrue to keep someone happy.",
  "Never use: leverage, utilize, facilitate, optimize, solutions, synergy, best-in-class, circle back, reach out, touch base.",
  "Keep answers short. Answer the question first, then the one thing they need next.",
].join(" ");

// One run of one day: she answers the test or the re-test, then two picky judges
// score her on the five axes. Every verdict is written to EvalRun so the charts
// read from the same rows the judges wrote.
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
    const persona = profile?.system_instructions || DEFAULT_PERSONA;

    const answer = await service.integrations.Core.InvokeLLM({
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