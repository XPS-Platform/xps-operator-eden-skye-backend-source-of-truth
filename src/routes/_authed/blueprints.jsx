import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import PageHeader from "@/components/console/PageHeader";
import DocList from "@/components/blueprints/DocList";
import DocViewer from "@/components/blueprints/DocViewer";
import NumberedViewer from "@/components/blueprints/NumberedViewer";
import BackendProgress from "@/components/blueprints/BackendProgress";
import { PREVIEW_RECEIPT_INDEX, PREVIEW_SECTIONS } from "@/components/blueprints/preview-fixtures";
import { listBlueprints, setBlueprintStatus } from "@/lib/blueprint-fns";
import { openOperatorPreview } from "@/lib/blueprint-preview-fns";

export const Route = createFileRoute("/_authed/blueprints")({
  ssr: false,
  // ?preview=1 renders synthetic fixtures and never reaches the vault. The
  // normal loader seeds missing documents, so the preview takes the operator
  // gate instead: no read, no write, no seed.
  validateSearch: (search) => (String(search?.preview ?? "") === "1" ? { preview: true } : {}),
  loaderDeps: ({ search }) => ({ preview: search?.preview === true }),
  loader: ({ deps }) => (deps.preview ? openOperatorPreview() : listBlueprints()),
  head: () => ({
    meta: [
      { title: "Blueprints — XPS Operator" },
      {
        name: "description",
        content: "Every blueprint, roadmap, checklist, builder document, audit, decision, approval, test, evidence and rollback record in one vault.",
      },
    ],
  }),
  component: BlueprintsPage,
});

function BlueprintsPage() {
  const { preview } = Route.useSearch();
  return preview ? <BlueprintPreview /> : <VaultPage />;
}

function BlueprintPreview() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Blueprints · preview"
        title="Numbered checklist preview"
        description="A private, unmerged preview of the vault's numbering and checkbox states. Fixtures only: no record is read, written or seeded on this view."
      />
      <BackendProgress />
      <NumberedViewer sections={PREVIEW_SECTIONS} receiptIndex={PREVIEW_RECEIPT_INDEX} />
    </div>
  );
}

function VaultPage() {
  const loaded = Route.useLoaderData();
  const [items, setItems] = useState(loaded ?? []);
  const [kind, setKind] = useState("");
  const [active, setActive] = useState((loaded ?? [])[0] ?? null);
  const setStatus = useServerFn(setBlueprintStatus);

  const filtered = kind ? items.filter((doc) => doc.kind === kind) : items;

  const onStatus = async (doc, status) => {
    try {
      const updated = await setStatus({ data: { id: doc.id, status } });
      setItems((prev) => prev.map((entry) => (entry.id === doc.id ? { ...entry, status } : entry)));
      setActive((prev) => (prev?.id === doc.id ? { ...prev, ...updated, status } : prev));
      toast.success(status === "approved" ? "Approved" : "Reopened");
    } catch (error) {
      toast.error(String(error?.message ?? "Could not change that"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Blueprints"
        title="The vault: everything that decides how this system is built."
        description="Architecture, roadmap, checklist, builder briefs, governance, audits, decisions, approvals, tests, evidence and rollback — one record per document, copyable and approvable."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <DocList docs={filtered} activeId={active?.id} kind={kind} onKind={setKind} onSelect={setActive} />
        {active ? (
          <DocViewer doc={active} onStatus={onStatus} />
        ) : (
          <p className="panel px-5 py-6 text-[13px] text-muted-foreground">Pick a document on the left.</p>
        )}
      </div>
    </div>
  );
}