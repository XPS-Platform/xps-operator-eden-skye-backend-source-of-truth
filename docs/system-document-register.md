# System Document Register

**Rule:** No substantive claim about a platform, quota, price, scope or limit may be made in chat unless the governing document below was fetched **in the same session**, with its URL and access date recorded. Anything else is prefixed **UNVERIFIED**.

Register compiled: 2026-12-18 (America/New_York).
Status values: `FETCHED` = read this session · `PENDING` = listed, not yet read · `FAILED` = attempted, page did not return usable text.

---

## Tier 1 — Read before any answer

| # | Platform | Document | URL | Why it governs us | Status |
|---|---|---|---|---|---|
| 1 | Base44 | Live voice guide | platform capability guide `live_voice` | Defines the call, voices (cedar/marin/sage), the App MCP profile, 30-minute cap, credit billing | FETCHED |
| 2 | Base44 | Browser automation guide | platform capability guide `browser_automation` | Stagehand + Browserbase session model, gateway model naming, 429 semantics | FETCHED |
| 3 | Base44 | Agents, workflows, hooks, RLS, MCP guides | platform capability guides | Agent memory, cron + timezone, before-action hooks, access rules, MCP tool surface | PENDING |
| 4 | OpenAI | Models + pricing | https://platform.openai.com/docs/models · https://developers.openai.com/api/docs/pricing | Model IDs and per-million rates; audio vs text pricing | FETCHED |
| 5 | OpenAI | Realtime API | https://platform.openai.com/docs/docs/guides/realtime (developers.openai.com/api/docs/guides/realtime) | GA flow, ephemeral client secret, WebRTC `/v1/realtime/calls`, Agents SDK, event names | FETCHED |
| 6 | Tavus | PAL, memories, knowledge base, tools, guardrails | Tavus developer docs | Behavior is fixed at PAL level; memories are PAL-scoped; tools dispatch by app message or HTTP | PENDING (summarized from earlier session, not re-fetched) |
| 7 | Twilio | A2P 10DLC | https://www.twilio.com/docs/messaging/compliance/a2p-10dlc | US SMS/MMS is blocked until brand + campaign registration clears | FETCHED |
| 8 | Twilio | Messaging + Voice API reference | https://www.twilio.com/docs/messaging · /docs/voice | Send semantics, MMS media rules, TwiML, delivery status | PENDING |
| 9 | Google | Drive API scopes | https://developers.google.com/drive/api/guides/api-specific-auth | Our grant is `drive.readonly` — no create, no write | PENDING |
| 10 | Google | Apps Script quotas | https://developers.google.com/apps-script/guides/services/quotas | 90 min/day trigger runtime (consumer), 6 h/day Workspace, 20k URL fetches/day | FETCHED (secondary source) |
| 11 | Vercel | Cron / Schedules limits | https://vercel.com/docs/cron-jobs/usage-and-pricing | 100 jobs/project; Hobby once per day; Pro per-minute | PENDING |
| 12 | GitHub | REST API + Actions limits | https://docs.github.com/rest · /actions/reference/limits | Repo/issue/PR/commit reads used by `github_activity`; CI minute caps | PENDING |

---

## Tier 2 — Governing documents per credential

| Secret in workspace | Platform | Owns | Governing docs | Status |
|---|---|---|---|---|
| `OPENAI_API_KEY` | OpenAI | Model calls (fallback path) | platform.openai.com/docs | FETCHED |
| `AI_GATEWAY_API_KEY` | Base44 AI gateway | Model routing for bridge + browser | platform AI gateway guide | PENDING |
| `GROQ_API_KEY` | Groq | Fast/cheap inference fallback | console.groq.com/docs | PENDING |
| `TAVUS_API_KEY` | Tavus | PAL, conversation, video | docs.tavus.io | PENDING |
| `TAVUS_PAL_ID`, `TAVUS_FACE_ID` | Tavus | Persona + replica identity | docs.tavus.io | PENDING |
| `TAVUS_BRIDGE_SECRET` | This app | Shared passphrase for `/api/public-routes/tavus-bridge` | app's own route + bridge tool list | FETCHED (code) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` | Twilio | SMS, MMS, outbound calls | twilio.com/docs + A2P 10DLC | FETCHED (10DLC) |
| `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` | Vercel | Deployments of the five websites | vercel.com/docs | PENDING |

---

## Tier 3 — Attached connectors

| Connector | Mode | Scopes granted | Needed next | Status |
|---|---|---|---|---|
| `googledrive` | shared, authorized | `drive.readonly` | `drive.file` or full write to create the register in Drive | FETCHED (live state) |
| `github` | shared, authorized | `repo`, `read:user` | none for read-only activity | FETCHED (live state) |
| `googlecalendar` | shared, authorized | `calendar` | none | FETCHED (live state) |
| `google_maps` | own credentials | — | — | FETCHED (live state) |
| `gmail`, `google_contacts`, `googledocs`, `googlesheets`, `googletasks`, `hubspot`, `supabase` | workspace-registered | not authorized to this app | authorize before any code uses them | PENDING |

---

## Tier 4 — Companies in the system

| Company | Domain | Role in the group | Source |
|---|---|---|---|
| Xtreme Polishing Systems | xtremepolishingsystems.com | Manufacturing & distribution: machines, coatings, tooling | site fetched 2026-12-18 |
| National Concrete Polishing | nationalconcretepolishing.net | Nationwide installation since 2013 | site fetched 2026-12-18 |
| Polished Concrete University | polishedconcreteuniversity.com | Training brand | site fetched 2026-12-18 |
| EpoxyClasses.com | epoxyclasses.com | Class booking, six locations | site fetched 2026-12-18 |
| XPS Business Systems | xpsbusinesssystems.com | Contractor software, marketing, AI receptionist | site fetched 2026-12-18 |

---

## Tier 5 — How she writes and speaks

| # | Standard | Document | URL | What it governs | Status |
|---|---|---|---|---|---|
| 1 | ISO | Plain language — Part 1: governing principles and guidelines (ISO 24495-1:2023) | iso.org catalogue record (ISO 24495-1:2023) | Four principles: relevant, findable, understandable, usable | FETCHED (summary) 2026-12-19 |
| 2 | US GSA | Plain language guide series, adapted from PlainLanguage.gov | https://digital.gov/guides/plain-language | Plain Writing Act of 2010: content written for its specific audience | FETCHED 2026-12-19 |
| 3 | US GSA | Federal Plain Language Guidelines | https://www.plainlanguage.gov/guidelines/ | Grade level follows the reader, not a fixed number | FETCHED 2026-12-19 |
| 4 | Readability | Flesch-Kincaid grade level | standard formula (206.835 − 1.015×ASL − 84.6×ASW for reading ease) | 8.0 is the working target for business writing to a general audience | FETCHED (formula) 2026-12-19 |

---

## Known contradictions to keep resolving

1. **Her model.** Profile stores `gpt-6.1-sol`; OpenAI's current line is 6.3 Astra / 6.2 Sol / 6.1 Terra / 6 Luna. Base44's voice guide still names `gpt-6.1-sol`. Resolution requires one live call, not a guess.
2. **Her voice.** Profile stores `gleam`; the platform documents `cedar`, `marin`, `sage`. Untested.
3. **Drive write.** The register cannot live in Drive until write scope is granted.
4. **US texting.** Twilio number exists but A2P 10DLC registration status is unverified — assume blocked until confirmed in the Twilio console.
