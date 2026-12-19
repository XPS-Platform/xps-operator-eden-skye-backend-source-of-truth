import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function ScoreTrend({ series }) {
  const empty = series.every((point) => point.baseline === null && point.retest === null);

  if (empty) {
    return (
      <p className="px-5 py-8 text-center text-[12px] text-muted-foreground">
        No rounds scored yet. Run day one and the line starts here.
      </p>
    );
  }

  return (
    <div className="h-[240px] w-full px-2 py-3">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={series} margin={{ top: 8, right: 16, bottom: 4, left: -18 }}>
          <CartesianGrid strokeDasharray="2 4" stroke="hsl(var(--border))" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "hsl(var(--popover))",
              border: "1px solid hsl(var(--border))",
              borderRadius: 12,
              fontSize: 12,
            }}
            labelStyle={{ color: "hsl(var(--muted-foreground))", fontSize: 10 }}
          />
          <Line
            type="monotone"
            dataKey="baseline"
            name="Test"
            stroke="hsl(var(--muted-foreground))"
            strokeWidth={1.6}
            dot={{ r: 2.5 }}
            connectNulls
          />
          <Line
            type="monotone"
            dataKey="retest"
            name="Re-test"
            stroke="hsl(var(--primary))"
            strokeWidth={2}
            dot={{ r: 2.5 }}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}