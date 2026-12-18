import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PageHeader from "@/components/console/PageHeader";
import TemplateCard from "@/components/templates/TemplateCard";
import TemplateDialog from "@/components/templates/TemplateDialog";
import { useTemplates } from "@/hooks/useWorkspace";

export const Route = createFileRoute("/_authed/templates")({
  head: () => ({ meta: [{ title: "Templates — Operator" }] }),
  component: TemplatesPage,
});

function TemplatesPage() {
  const queryClient = useQueryClient();
  const { data: templates, isLoading } = useTemplates();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const categories = useMemo(
    () => Array.from(new Set((templates ?? []).map((item) => item.category).filter(Boolean))).sort(),
    [templates],
  );

  const visible = (templates ?? []).filter((item) => {
    const inCategory = category === "all" || item.category === category;
    const haystack = `${item.name} ${item.description} ${(item.tags ?? []).join(" ")}`.toLowerCase();
    return inCategory && (!query || haystack.includes(query.toLowerCase()));
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["templates"] });

  const handleDelete = async (template) => {
    if (!window.confirm(`Delete “${template.name}”?`)) return;
    await base44.entities.Template.delete(template.id);
    toast.success("Template deleted");
    refresh();
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Library"
        title="Templates she can reach."
        description="Every template here is retrievable through the bridge. She can search them, open one in full, and save new ones when her autonomy allows it."
      >
        <Button
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="mr-1.5 h-4 w-4" /> New template
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, description or tag"
            className="pl-9"
          />
        </div>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-[13px] text-foreground sm:w-52"
        >
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((key) => (
            <div key={key} className="panel h-[186px] animate-pulse bg-card/60" />
          ))}
        </div>
      ) : visible.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              onEdit={(item) => {
                setEditing(item);
                setOpen(true);
              }}
              onDelete={handleDelete}
            />
          ))}
        </div>
      ) : (
        <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
          <p className="display text-[22px] text-foreground">Nothing in the library yet</p>
          <p className="max-w-sm text-[13px] text-muted-foreground">
            Save your first template and she can start reusing it in the next session.
          </p>
          <Button variant="outline" className="mt-2 border-border/80" onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus className="mr-1.5 h-4 w-4" /> New template
          </Button>
        </div>
      )}

      <TemplateDialog open={open} onOpenChange={setOpen} template={editing} onSaved={refresh} />
    </div>
  );
}