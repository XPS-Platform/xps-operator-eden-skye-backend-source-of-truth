export default function SopSection({ entry }) {
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-primary/80">{entry.id}</span>
        <p className="text-[13px] font-medium text-foreground/90">{entry.title}</p>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground/70">{entry.body}</p>
    </li>
  );
}