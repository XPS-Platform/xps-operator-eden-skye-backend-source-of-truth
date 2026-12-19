import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { draftXtremeBrief } from "@/lib/xtreme-draft-fns";

export default function XtremePromptIntake() {
  const compile = useServerFn(draftXtremeBrief);
  const [goal, setGoal] = useState("");
  const [constraints, setConstraints] = useState("");
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy || !goal.trim()) return;
    setBusy(true); setNotice(""); setDraft(null);
    try { setDraft(await compile({ data: { goal, constraints } })); }
    catch { setNotice("Couldn’t draft this brief. Your original request is still here."); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(draft.stagePrompt); setNotice("Draft copied."); }
    catch { setNotice("Couldn’t copy automatically. You can select and copy the draft below."); }
  }
  return (
    <section aria-labelledby="xtreme-prompt-heading" className="space-y-5 rounded-2xl border bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Draft only</p>
          <h2 id="xtreme-prompt-heading" className="text-2xl font-semibold">Xtreme Prompt Transformer</h2>
          <p className="mt-1 text-sm text-muted-foreground">Say what you want done. Review the brief before it goes to anyone.</p>
        </div>
        <Link to="/prompt-os" className="text-sm text-primary underline underline-offset-4">Open Prompt OS</Link>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="xtreme-goal" className="block text-sm font-medium">What do you want done?</label>
        <textarea id="xtreme-goal" rows={3} maxLength={4000} required value={goal} onChange={(e) => setGoal(e.currentTarget.value)}
          className="w-full rounded-xl border bg-background p-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          placeholder="Check what’s missing before we can price this bid." />
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Add boundaries or things to leave out</summary>
          <label htmlFor="xtreme-boundaries" className="sr-only">Boundaries</label>
          <textarea id="xtreme-boundaries" rows={2} maxLength={2000} value={constraints} onChange={(e) => setConstraints(e.currentTarget.value)}
            className="mt-2 w-full rounded-xl border bg-background p-3" />
        </details>
        <button type="submit" disabled={busy || !goal.trim()} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">
          {busy ? "Drafting…" : "Draft a brief"}
        </button>
      </form>
      <p role="status" className="text-sm text-muted-foreground">{notice || (draft ? "Draft generated. No job was dispatched." : "")}</p>
      {draft && <div className="space-y-3 border-t pt-4">
        <p className="text-xs text-muted-foreground">Draft reference: {draft.workId}</p>
        <div className="grid gap-3 md:grid-cols-2">
          <div><h3 className="text-sm font-semibold">Your original request</h3>
            <p className="mt-2 whitespace-pre-wrap break-words rounded-lg border p-3 text-sm">{draft.original}</p></div>
          <div><h3 className="text-sm font-semibold">Compiled brief</h3>
            <pre tabIndex={0} className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border p-3 text-xs">{draft.stagePrompt}</pre></div>
        </div>
        <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => void copy()}>Copy brief</button>
      </div>}
    </section>
  );
}
