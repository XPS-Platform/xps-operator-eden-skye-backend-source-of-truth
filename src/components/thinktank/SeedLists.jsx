import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import Panel from "@/components/console/Panel";
import { CITIES, KEYWORD_GROUPS, SCAN_QUERIES, SECTOR_GROUPS, SEED_TOTALS } from "@/lib/think-tank-seeds";

const chip = "rounded-full border border-border/70 px-2.5 py-1 text-[11.5px] text-foreground/85";

function Chips({ items }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={item} className={chip}>{item}</span>
      ))}
    </div>
  );
}

export default function SeedLists() {
  return (
    <div className="space-y-4">
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        {SEED_TOTALS.keywords} keyword phrases, {SEED_TOTALS.cities} cities, {SEED_TOTALS.sectors} sectors and buyer
        channels, and {SEED_TOTALS.sources} sources. The scan searches {SEED_TOTALS.queries} services across{" "}
        {SEED_TOTALS.cities} cities, {SEED_TOTALS.combos} combinations in rotation. Keywords are candidates until real
        volume is imported.
      </p>
      <Panel title="Services the scan searches">
        <div className="p-5"><Chips items={SCAN_QUERIES.map((query) => query.term)} /></div>
      </Panel>
      <Panel title="Cities, Florida first">
        <div className="space-y-3 p-5">
          <Chips items={CITIES.filter((c) => c.region === "florida").map((c) => `${c.name}, ${c.state}`)} />
          <Chips items={CITIES.filter((c) => c.region === "national").map((c) => `${c.name}, ${c.state}`)} />
        </div>
      </Panel>
      <Panel title="Keyword seed list">
        <Accordion type="multiple" className="px-5">
          {KEYWORD_GROUPS.map((group) => (
            <AccordionItem key={group.group} value={group.group}>
              <AccordionTrigger className="text-[13px]">{group.group} ({group.terms.length})</AccordionTrigger>
              <AccordionContent><Chips items={group.terms} /></AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Panel>
      <Panel title="Sectors and buyer channels">
        <Accordion type="multiple" className="px-5">
          {SECTOR_GROUPS.map((group) => (
            <AccordionItem key={group.group} value={group.group}>
              <AccordionTrigger className="text-[13px]">{group.group} ({group.items.length})</AccordionTrigger>
              <AccordionContent><Chips items={group.items} /></AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Panel>
    </div>
  );
}