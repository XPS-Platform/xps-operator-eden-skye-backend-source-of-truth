import { Link } from "@tanstack/react-router";
import {
  Activity as ActivityIcon,
  BookOpen,
  Bot as BotIcon,
  Compass,
  FolderOpen,
  Gauge,
  GraduationCap,
  Boxes,
  Brain,
  Building2,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  Lightbulb,
  Layers,
  ListChecks,
  MessageSquare,
  Mic,
  Network as NetworkIcon,
  Phone,
  Plug,
  Radar,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  Users,
  Workflow,
} from "lucide-react";

export const NAV_ITEMS = [
  { to: "/", label: "Control room", icon: LayoutDashboard },
  { to: "/talk", label: "Talk", icon: Phone },
  { to: "/chat", label: "Chat", icon: MessageSquare },
  { to: "/voice", label: "Live voice", icon: Mic },
  { to: "/voice-control", label: "Voice control", icon: SlidersHorizontal },
  { to: "/briefing", label: "Briefing", icon: Compass },
  { to: "/plan", label: "Plan", icon: CalendarDays },
  { to: "/think-tank", label: "Think tank", icon: Lightbulb },
  { to: "/prompt-os", label: "Prompt OS", icon: Sparkles },
  { to: "/studio", label: "Studio", icon: LayoutGrid },
  { to: "/blueprints", label: "Blueprints", icon: FolderOpen },
  { to: "/network", label: "Network", icon: NetworkIcon },
  { to: "/training", label: "Training", icon: GraduationCap },
  { to: "/benchmark", label: "Benchmark", icon: Scale },
  { to: "/operations", label: "Operations", icon: Radar },
  { to: "/duties", label: "Duties", icon: ClipboardList },
  { to: "/roles", label: "Roles", icon: UserCog },
  { to: "/audit", label: "Audit", icon: ShieldAlert },
  { to: "/people", label: "People", icon: Users },
  { to: "/standard", label: "Standard", icon: Gauge },
  { to: "/rollout", label: "Rollout", icon: ListChecks },
  { to: "/templates", label: "Templates", icon: Layers },
  { to: "/apps", label: "Apps", icon: Boxes },
  { to: "/playbooks", label: "Playbooks", icon: Workflow },
  { to: "/memory", label: "Owners", icon: Brain },
  { to: "/tenants", label: "Tenants", icon: Building2 },
  { to: "/bible", label: "Bible", icon: BookOpen },
  { to: "/agent", label: "Agent", icon: BotIcon },
  { to: "/activity", label: "Activity", icon: ActivityIcon },
  { to: "/connect", label: "Connect", icon: Plug },
];

export default function NavItems({ onNavigate }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          onClick={onNavigate}
          activeOptions={{ exact: to === "/" }}
          className="group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-white/[0.045] hover:text-foreground"
          activeProps={{ className: "bg-white/[0.07] text-foreground" }}
        >
          <Icon className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-px" strokeWidth={1.9} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}