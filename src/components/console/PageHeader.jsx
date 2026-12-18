export default function PageHeader({ eyebrow, title, description, children }) {
  return (
    <header className="flex flex-col gap-6 border-b border-border/60 pb-8 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="display mt-3 text-[32px] leading-[1.06] text-foreground sm:text-[42px]">{title}</h1>
        {description ? (
          <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}