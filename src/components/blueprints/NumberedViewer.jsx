import ChecklistRow from "./ChecklistRow";

const SOURCE_BADGE = {
  real: "border-border/70 text-muted-foreground",
  fixture: "border-amber-400/60 bg-amber-400/10 text-amber-400",
};

export default function NumberedViewer({ sections, receiptIndex }) {
  return (
    <div className="space-y-5">
      <div className="panel px-5 py-4">
        <p className="eyebrow">Preview · fixtures only</p>
        <p className="mt-2 max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
          Numbering is page-wide and stable: 00 is System Instructions, then 01, 02 onward, with nested rows
          written 01.01. A row shows a green check and Verified only when a receipt id is bound to it and present.
          This page reads and writes no record, so no row is checked from live data.
        </p>
      </div>

      {sections.map((section) => (
        <section key={section.number} className="panel overflow-hidden">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-[22px] leading-none text-primary">{section.number}</span>
              <div>
                <h2 className="display text-[17px] text-foreground">{section.title}</h2>
                <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted-foreground">{section.note}</p>
              </div>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] ${
                SOURCE_BADGE[section.source] ?? SOURCE_BADGE.real
              }`}
            >
              {section.source === "fixture" ? "Fixture" : "Real"}
            </span>
          </header>

          <div className="hidden grid-cols-[auto_minmax(0,1.35fr)_minmax(0,1fr)_auto] gap-x-3 border-b border-border/40 px-4 py-2 md:grid">
            <span aria-hidden="true" />
            <span className="eyebrow">Step</span>
            <span className="eyebrow">Result / evidence</span>
            <span className="eyebrow">Time · Eastern</span>
          </div>

          <div>
            {section.rows.map((row) => (
              <ChecklistRow key={row.ref} row={row} receiptIndex={receiptIndex} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}