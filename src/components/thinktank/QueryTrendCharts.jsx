import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "@/components/console/Panel";

const tip = {
  contentStyle: { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 },
  cursor: { fill: "hsl(var(--accent))" },
};
const axis = { fill: "hsl(var(--muted-foreground))", fontSize: 11 };

export default function QueryTrendCharts({ byQuery, runs }) {
  const trend = [...runs]
    .filter((run) => run.status === "done" || run.status === "partial")
    .reverse()
    .map((run, index) => ({ run: `#${index + 1}`, found: run.businesses_found, rating: run.avg_rating }));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Businesses per search, by service">
        <div className="h-[300px] px-3 pb-3 pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byQuery} margin={{ left: 0, right: 12 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="term" tick={false} />
              <YAxis tick={axis} />
              <Tooltip {...tip} />
              <Bar dataKey="avgBusinesses" name="Avg businesses" fill="hsl(var(--chart-3))" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel title="Run over run: businesses found">
        <div className="h-[300px] px-3 pb-3 pt-4">
          {trend.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ left: 0, right: 12 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="run" tick={axis} />
                <YAxis tick={axis} />
                <Tooltip {...tip} />
                <Line type="monotone" dataKey="found" name="Businesses found" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="flex h-full items-center justify-center text-[12.5px] text-muted-foreground">
              A trend needs two finished runs. The next scheduled run will draw the line.
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}