import { Progress } from "@/components/ui/progress";
import { ACCEPTANCE_CHECKS, REQUIRED_SCOPE, evaluateBackend } from "@/lib/backend-acceptance";
import { DEMO_RECEIPTS, DEMO_REVISION } from "./backend-demo";
import BackendCheckRow from "./BackendCheckRow";

export default function BackendProgress() {
  const demo = evaluateBackend(DEMO_RECEIPTS, { requiredScope: REQUIRED_SCOPE, requiredRevision: DEMO_REVISION });
  const pct = Math.round((demo.counted / demo.total) * 100);

  return (
    <section className="panel console-glow overflow-hidden">
      <div className="border-b border-border/60 px-5 py-4">
        <p className="eyebrow">Backend verified · {REQUIRED_SCOPE}</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="display text-[19px] text-foreground">Backend verified</h2>
            <p className="mt-1 max-w-xl text-[11.5px] leading-relaxed text-muted-foreground">
              Seven fixed acceptance checks. A check counts only on one independent, end-to-end receipt matching the
              exact scope and revision. Fixtures and discussion never count.
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[26px] leading-none text-foreground">
              — <span className="text-muted-foreground">/ {ACCEPTANCE_CHECKS.length}</span>
            </p>
            <p className="mt-1.5 text-[9.5px] uppercase tracking-[0.16em] text-amber-400">
              Live progress not connected
            </p>
          </div>
        </div>
      </div>

      <div className="border-b border-border/60 bg-secondary/10 px-5 py-3">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          This preview binds no live receipt, so there is no live percentage. The bar below is a separate synthetic
          demo showing how it will render once a receipt is bound.
        </p>
      </div>

      <div className="px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-full border border-amber-400/60 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-amber-400">
            Synthetic demo — not evidence
          </span>
          <p className="font-mono text-[13px] text-foreground">
            {demo.counted} / {demo.total} <span className="text-muted-foreground">· {pct}%</span>
          </p>
        </div>
        <Progress value={pct} className="mt-2 h-2" />
        <p className="mt-2 text-[10.5px] text-muted-foreground">
          Invented receipts against {DEMO_REVISION}. Denominator {demo.total}: {ACCEPTANCE_CHECKS.map((check) => check.id).join(", ")}.
        </p>

        <div className="mt-3">
          {demo.checks.map((check) => (
            <BackendCheckRow key={check.id} check={check} />
          ))}
        </div>
      </div>

      <div className="border-t border-border/60 px-5 py-3">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {demo.total} of {demo.total} would still not mean released: release controls are independent. The scheduled
          read-only wake proof is a separate milestone and passes none of these seven by itself.
        </p>
      </div>
    </section>
  );
}