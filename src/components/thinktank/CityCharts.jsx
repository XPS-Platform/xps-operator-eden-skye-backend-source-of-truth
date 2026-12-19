import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "@/components/console/Panel";

const tip = {
  contentStyle: { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 },
  cursor: { fill: "hsl(var(--accent))" },
};

function CityBar({ title, note, data, dataKey, color }) {
  return (
    <Panel title={title}>
      <div className="px-3 pb-3 pt-4">
        <div className="h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ left: 24, right: 12 }}>
              <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
              <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
              <YAxis type="category" dataKey="city" width={96} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
              <Tooltip {...tip} />
              <Bar dataKey={dataKey} fill={color} radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="px-3 pt-2 text-[11.5px] leading-relaxed text-muted-foreground">{note}</p>
      </div>
    </Panel>
  );
}

export default function CityCharts({ byCity }) {
  const top = byCity.slice(0, 14);
  const densest = [...byCity].sort((a, b) => b.avgBusinesses - a.avgBusinesses).slice(0, 14);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <CityBar
        title="White-space hint, by city"
        data={top}
        dataKey="whitespace"
        color="hsl(var(--primary))"
        note="Modeled, not measured: fewer page-one competitors with thinner review depth scores higher. It points where to look, it does not prove demand."
      />
      <CityBar
        title="Businesses on page one, by city"
        data={densest}
        dataKey="avgBusinesses"
        color="hsl(var(--chart-2))"
        note="Observed from Google Places: the average number of floor contractors returned per search, capped by Google at one page."
      />
    </div>
  );
}