import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/console/PageHeader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import StatStrip from "@/components/thinktank/StatStrip";
import CityCharts from "@/components/thinktank/CityCharts";
import QueryTrendCharts from "@/components/thinktank/QueryTrendCharts";
import MemberCard from "@/components/thinktank/MemberCard";
import SeedLists from "@/components/thinktank/SeedLists";
import SourceTable from "@/components/thinktank/SourceTable";
import RunLog from "@/components/thinktank/RunLog";
import { getThinkTank, runThinkTankNow } from "@/lib/think-tank-fns";

export const Route = createFileRoute("/_authed/think-tank")({
  ssr: false,
  loader: () => getThinkTank(),
  head: () => ({
    meta: [
      { title: "Think tank — XPS Operator" },
      { name: "description", content: "The think tank team, its seed list, and the daily market scan results." },
    ],
  }),
  component: ThinkTankPage,
});

function ThinkTankPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const run = useServerFn(runThinkTankNow);
  const [running, setRunning] = useState(false);

  const scanNow = async () => {
    setRunning(true);
    try {
      const result = await run();
      toast.success(`Scan ${result.status}: ${result.queries_ok} of ${result.queries} searches, ${result.businesses_found} businesses`);
      await router.invalidate();
    } catch (error) {
      toast.error(String(error?.message ?? "The scan failed"));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Think tank"
        title="Five minds, one daily scan."
        description="Eden chairs. Scout reads the market through Google Places at 5am and 5pm. Everything here is observed competitor data, not search volume."
      >
        <Button onClick={scanNow} disabled={running}>
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {running ? "Scanning…" : "Run scan now"}
        </Button>
      </PageHeader>

      <StatStrip totalScans={data.totalScans} runs={data.runs} byCity={data.byCity} />

      <Tabs defaultValue="results">
        <TabsList>
          <TabsTrigger value="results">Results</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
          <TabsTrigger value="seeds">Seed list</TabsTrigger>
          <TabsTrigger value="sources">Sources</TabsTrigger>
          <TabsTrigger value="runs">Runs</TabsTrigger>
        </TabsList>
        <TabsContent value="results" className="mt-4 space-y-4">
          {data.byCity.length ? (
            <>
              <CityCharts byCity={data.byCity} />
              <QueryTrendCharts byQuery={data.byQuery} runs={data.runs} />
            </>
          ) : (
            <p className="panel px-5 py-6 text-[13px] text-muted-foreground">
              No readings yet. Press Run scan now to file the first 24.
            </p>
          )}
        </TabsContent>
        <TabsContent value="team" className="mt-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.members.map((member) => (
              <MemberCard key={member.id} member={member} briefs={data.briefs} />
            ))}
          </div>
        </TabsContent>
        <TabsContent value="seeds" className="mt-4"><SeedLists /></TabsContent>
        <TabsContent value="sources" className="mt-4"><SourceTable /></TabsContent>
        <TabsContent value="runs" className="mt-4"><RunLog runs={data.runs} latest={data.latest} /></TabsContent>
      </Tabs>
    </div>
  );
}