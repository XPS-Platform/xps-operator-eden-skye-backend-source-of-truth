import { VERDICT_LABEL } from "@/lib/humanistic-benchmarks";

const TONE = {
  aligned: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  partial: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  missing: "border-red-500/40 bg-red-500/10 text-red-300",
};

export default function GapRow({ row }) {
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-foreground/90">{row.axis}</p>
        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${TONE[row.verdict]}`}
        >
          {VERDICT_LABEL[row.verdict]}
        </span>
      </div>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/60">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">ours — </span>
        {row.ours}
      </p>
      <p className="mt-1 text-[11.5px] leading-relaxed text-foreground/60">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">theirs — </span>
        {row.against}
      </p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-foreground/80">{row.note}</p>
    </li>
  );
}