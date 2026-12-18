# Voice, avatar and brain — the operating split

This is the standing spec for who owns which part of the system. It exists so that
adding a new system later never reopens these decisions.

## Ownership

| Layer | Owner | Why |
| --- | --- | --- |
| Face, video transport, lip sync | **Tavus** (persona `p27187c042d4`, replica `rf531072ccc1`) | Tavus is the only piece that renders a talking face; it does not hold memory or tools. |
| Her brain — reasoning, drafting, planning | **OpenAI** through the Vercel AI Gateway | One vendor for judgement work, routed with fallbacks. |
| Her live voice | **The platform's live voice** (Base44) | The platform owns the call: browser to voice model over WebRTC, platform-issued credentials. |
| Orchestration, memory, tools, telephony | **Base44** — entities, server functions, the bridge, Twilio | Data and permissions live in one place; every channel reads the same records. |
| Fast and bulk work | **Groq**, then free models | Classification, extraction, summarising, routing. Cheap tier, never the final word. |

The rule behind the table: a system owns a layer, and nothing else in the stack
implements that layer a second time. No second audio path, no second memory store,
no second auth.

## Voice — what each surface can actually speak with

| Surface | Voice source | What can be changed |
| --- | --- | --- |
| **Live voice** page (browser call) | Platform live voice, built-in names: `cedar`, `marin`, `sage` documented; `gleam` is set on her profile but not documented, so it is unproven until a real call succeeds | The name only, on her profile. No provider, no API key, ever. |
| **Talk** page (video) | The Tavus persona's TTS layer — currently `tavus-auto` | In Tavus: either `tavus-auto`, or "connect your own" with **Cartesia, ElevenLabs or Azure** — that provider's voice id plus that provider's key. |
| **Generated audio** (one-off files) | `GenerateSpeech` (platform voices) or OpenAI `tts-1` / `gpt-4o-mini-tts` directly | Not a live call. Stored MP3 only. |

### On Gleam

`gleam` is a voice in OpenAI's **GPT-Live** set. The key in Secrets reaches
`gpt-live-1.1`, `gpt-live-1.2`, `gpt-realtime-2.1` and `tts-1` / `gpt-4o-mini-tts`,
so the name is real — but GPT-Live voices are not shared with the TTS models, and
Tavus's "connect your own" takes Cartesia, ElevenLabs or Azure voice ids, not
OpenAI ones. So:

- **Live voice page:** worth one test call with `gleam` already set on her profile.
  If the platform refuses it, the call says so and `marin` is the fallback.
- **Tavus video:** `gleam` cannot be entered there. Adding an OpenAI key to the
  Tavus provider form does not unlock GPT-Live voices, because that form expects a
  Cartesia/ElevenLabs/Azure voice id to go with it.

## Brain — routing

Order is tried in sequence; the first usable answer wins.

| Task | Model | Tier |
| --- | --- | --- |
| Reasoning, drafting, planning, tool choice | `openai/gpt-6.1-sol` | paid |
| Fallback for the above | `openai/gpt-5-mini` | low cost |
| Bulk extraction, classification, routing | Groq (`GROQ_API_KEY`, 11 models reachable) | cheap |
| Last resort, non-critical text | free model in the chain | free |

Never route a live voice turn through a text model: the platform's live voice
already picks its own model per turn.

## Vercel

Vercel is **not** the host of this app. This app is built and served by Base44.

What the Vercel token in Secrets does reach, verified: the project
`xps-operator-eden-skye-backend-source-of-truth` (framework `vite`, Node 26),
its deployments (3 READY, production), its domains (the auto-assigned
`*.vercel.app` only) and its environment variables (none set). That is the
foundation for the sandbox where Eden's autonomous app-building runs later —
a separate project, not this app.

## Hard limits, stated once

- No custom voice provider in the platform's live call, and no key for one.
- No relay, no second agent loop, no hand-built WebRTC.
- No second auth system: the platform owns sign-in.
- No second database: the app's entities are the store.
