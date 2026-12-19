import { SEED_TOTALS } from "@/lib/think-tank-seeds";

export default function StatStrip({ totalScans, runs, byCity }) {
  const done = runs.filter((run) => run.status === "done" || run.status === "partial").length;
  const tiles = [
    { label: "Readings filed", value: totalScans },
    { label: "Runs completed", value: done },
    { label: "Cities read", value: `${byCity.length}/${SEED_TOTALS.cities}` },
    { label: "Rotation covered", value: `${Math.min(100, Math.round((totalScans / SEED_TOTALS.combos) * 100))}%` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="panel px-4 py-3">
          <p className="eyebrow">{tile.label}</p>
          <p className="display mt-1.5 text-[24px] text-foreground">{tile.value}</p>
        </div>
      ))}
    </div>
  );
}