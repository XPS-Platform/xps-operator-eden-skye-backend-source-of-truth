export default function RoleRow({ role }) {
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <p className="text-[13px] font-medium text-foreground/90">{role.role}</p>
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
          {role.playedBy}
        </span>
      </div>

      <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground/80">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">manual — </span>
        {role.manual}
      </p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground/80">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-primary/80">eden — </span>
        {role.eden}
      </p>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/55">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">stays human — </span>
        {role.handoff}
      </p>
    </li>
  );
}