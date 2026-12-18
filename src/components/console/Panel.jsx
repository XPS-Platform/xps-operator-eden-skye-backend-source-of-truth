import { cn } from "@/lib/utils";

export default function Panel({ title, action, children, className, bodyClassName }) {
  return (
    <section className={cn("panel overflow-hidden", className)}>
      {title || action ? (
        <div className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
          <h2 className="text-[13px] font-medium tracking-tight text-foreground">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}