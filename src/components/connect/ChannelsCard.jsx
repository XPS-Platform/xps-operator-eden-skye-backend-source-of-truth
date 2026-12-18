import { Check, Minus } from "lucide-react";
import Panel from "@/components/console/Panel";

const CHANNELS = [
  {
    name: "Video",
    provider: "Tavus avatar",
    live: true,
    detail: "Her face, on the bridge. Needs her persona and replica ids on the profile page.",
  },
  {
    name: "Voice",
    provider: "OpenAI realtime",
    live: false,
    detail: "Live speech in and out, no avatar. Needs an OpenAI realtime key and a number to reach you on.",
  },
  {
    name: "Text",
    provider: "Twilio SMS / MMS",
    live: false,
    detail: "Messages that wait for you. Needs a Twilio account, a sending number, and the inbound webhook pointed at this app.",
  },
];

export default function ChannelsCard() {
  return (
    <Panel title="Channels" action={<span className="eyebrow">voice · video · text</span>}>
      <ul className="divide-y divide-border/60">
        {CHANNELS.map((channel) => (
          <li key={channel.name} className="flex items-start gap-3 px-5 py-3.5">
            <span
              className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                channel.live ? "border-primary/40 bg-primary/12 text-primary" : "border-border/80 text-muted-foreground/60"
              }`}
            >
              {channel.live ? <Check className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[13px] text-foreground">
                {channel.name}
                <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground">{channel.provider}</span>
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{channel.detail}</p>
            </div>
            <span
              className={`ml-auto shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
                channel.live ? "border-primary/35 text-primary" : "border-border/80 text-muted-foreground"
              }`}
            >
              {channel.live ? "ready" : "not wired"}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}