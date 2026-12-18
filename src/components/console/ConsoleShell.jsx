import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import NavItems from "@/components/console/NavItems";
import { useIdentity } from "@/hooks/useIdentity";

function Brand({ onClick }) {
  return (
    <Link to="/" onClick={onClick} className="group flex items-center gap-2.5">
      <span className="brand-mark grid h-8 w-8 place-items-center rounded-[10px] bg-primary text-[11px] text-primary-foreground transition-transform duration-300 group-hover:rotate-3">
        XPS
      </span>
      <span className="flex flex-col leading-none">
        <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
          <span className="h-1 w-1 rounded-full bg-destructive" />
          Xtreme Polishing
        </span>
        <span className="mt-1 text-[15px] font-semibold tracking-tight text-foreground">Operator</span>
      </span>
    </Link>
  );
}

export default function ConsoleShell({ children }) {
  const [open, setOpen] = useState(false);
  const { data: identity } = useIdentity();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div aria-hidden="true" className="console-glow pointer-events-none fixed inset-x-0 top-0 h-[460px]" />

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col border-r border-border/70 bg-[hsl(0_0%_3%)] px-4 py-6 lg:flex">
        <Brand />
        <div className="mt-9">
          <NavItems />
        </div>
        <div className="mt-auto space-y-3 pt-8">
          <div className="rounded-xl border border-border/70 bg-card/60 p-3">
            <p className="eyebrow">Signed in</p>
            <p className="mt-1.5 truncate text-[13px] text-foreground/90">{identity?.user?.full_name ?? "…"}</p>
            <p className="mt-0.5 truncate font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
              {identity?.role ?? "resolving"}
              {identity?.tenant ? ` · ${identity.tenant.name}` : ""}
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-card/60 p-3">
            <p className="eyebrow">Bridge</p>
            <p className="mt-1.5 flex items-center gap-2 text-[13px] text-foreground/90">
              <span className="h-1.5 w-1.5 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary))]" />
              Ready for Tavus
            </p>
          </div>
          <p className="px-1 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">v1 · XPS operator</p>
        </div>
      </aside>

      <div className="relative lg:pl-[252px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/70 bg-background/80 px-4 backdrop-blur-md lg:hidden">
          <Brand />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open navigation">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[272px] border-border/70 bg-[hsl(0_0%_3%)] px-4">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="pt-2">
                <Brand onClick={() => setOpen(false)} />
              </div>
              <div className="mt-8">
                <NavItems onNavigate={() => setOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>
        </header>

        <main className="mx-auto w-full max-w-[1200px] px-5 pb-24 pt-8 lg:px-10 lg:pb-16 lg:pt-12">{children}</main>
      </div>
    </div>
  );
}