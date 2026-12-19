import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/console/PageHeader";
import PromptCard from "@/components/prompts/PromptCard";
import PromptDetail from "@/components/prompts/PromptDetail";
import RouteBox from "@/components/prompts/RouteBox";
import ShapeRequest from "@/components/prompts/ShapeRequest";
import { assignPrompt, getPromptMeta, listPromptPacks } from "@/lib/prompt-fns";

export const Route = createFileRoute("/_authed/prompt-os")({
  ssr: false,
  loader: async () => {
    const [meta, initial] = await Promise.all([getPromptMeta(), listPromptPacks({ data: { limit: 36 } })]);
    return { ...meta, initial };
  },
  head: () => ({
    meta: [
      { title: "Prompt OS — XPS Operator" },
      { name: "description", content: "Route any task to the narrowest brief in the 1,258-prompt library, and instruct the team." },
    ],
  }),
  component: PromptOsPage,
});

function PromptOsPage() {
  const meta = Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [items, setItems] = useState(meta.initial.items ?? []);
  const [matched, setMatched] = useState(meta.initial.matched ?? 0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const list = useServerFn(listPromptPacks);
  const assign = useServerFn(assignPrompt);

  useEffect(() => {
    if (!search && !category) {
      setItems(meta.initial.items ?? []);
      setMatched(meta.initial.matched ?? 0);
      return undefined;
    }
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const result = await list({ data: { search: search || undefined, category: category || undefined, limit: 36 } });
        setItems(result.items ?? []);
        setMatched(result.matched ?? 0);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [search, category]);

  const onAssign = async (prompt, slug) => {
    try {
      await assign({ data: { id: prompt.id, assigned_to: slug } });
      setItems((prev) => prev.map((item) => (item.id === prompt.id ? { ...item, assigned_to: slug } : item)));
      setSelected((prev) => (prev && prev.id === prompt.id ? { ...prev, assigned_to: slug } : prev));
      toast.success(`Briefed ${slug}`);
    } catch (error) {
      toast.error(String(error?.message ?? "Could not assign"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Prompt OS"
        title={`${meta.total.toLocaleString("en-US")} briefs, routed to the right desk.`}
        description="The Strategic Minds library, loaded whole. Describe the job, get the narrowest brief, fill its variables, and hand it to a member of the think tank."
      />

      <ShapeRequest />

      <RouteBox onOpen={setSelected} />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search titles, ids, roles, tags…"
            className="h-10 w-full rounded-md border border-input bg-transparent pl-9 pr-3 text-[13px] text-foreground outline-none focus:border-primary/60"
          />
        </div>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="h-10 rounded-md border border-input bg-transparent px-3 text-[13px] text-foreground outline-none focus:border-primary/60"
        >
          <option value="">All {meta.categories.length} categories</option>
          {meta.categories.map((entry) => (
            <option key={entry.name} value={entry.name}>{entry.name} ({entry.count})</option>
          ))}
        </select>
      </div>

      <p className="flex items-center gap-2 text-[12px] text-muted-foreground">
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {matched.toLocaleString("en-US")} briefs match{matched > items.length ? ` · showing the first ${items.length}` : ""}
      </p>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((prompt) => (
          <PromptCard key={prompt.id} prompt={prompt} onSelect={setSelected} />
        ))}
      </div>
      {!items.length && !loading ? (
        <p className="panel px-5 py-6 text-[13px] text-muted-foreground">Nothing matches that. Try a broader word.</p>
      ) : null}

      <PromptDetail
        prompt={selected}
        members={meta.members}
        open={Boolean(selected)}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        onAssign={onAssign}
      />
    </div>
  );
}