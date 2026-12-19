export default function PromptCard({ prompt, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(prompt)}
      className="panel flex w-full flex-col gap-2 p-4 text-left transition-colors hover:border-primary/40"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{prompt.prompt_id}</span>
        {prompt.assigned_to ? (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10.5px] text-primary">{prompt.assigned_to}</span>
        ) : null}
      </div>
      <p className="text-[14px] font-medium leading-snug text-foreground">{prompt.title}</p>
      <p className="text-[11.5px] text-muted-foreground">{prompt.category_name} · {prompt.role}</p>
      <div className="flex flex-wrap gap-1">
        {(prompt.tags ?? []).slice(0, 3).map((tag) => (
          <span key={tag} className="rounded-full border border-border/70 px-2 py-0.5 text-[10.5px] text-muted-foreground">{tag}</span>
        ))}
      </div>
    </button>
  );
}