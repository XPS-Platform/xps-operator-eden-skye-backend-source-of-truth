# Eden LiveKit integration

The existing XPS Operator app admits its signed-in administrators to a private LiveKit Cloud room. OpenAI GPT-Live generates the Gleam voice; the Tavus echo PAL renders Eden's face from the same audio. The named worker is `eden-livekit-readonly`.

The production path uses the Base44 host in `src/lib/eden-host.server.js` at the repository root and this module's `examples/base44-adapter.js`. The generic `src/host.js` and `examples/host-adapter.js` are separate composition examples, not the installed production adapter. A custom adapter must implement all three operations below before it can run this worker.

## Current evidence

On December 18, 2026, the existing cloud agent was updated, eight private saved documents were indexed, and an authenticated browser session received avatar video and an active audio player. Its room was independently confirmed removed after departure. These observations do not establish general answer accuracy, microphone recognition, interruption quality or measured lip synchronization.

The `knowledge-v1` check added here is an executable acceptance mechanism. Its presence in source is not a passing test result. Consult the dated forensic audit and actual session receipt for the latest observed outcome.

## Provider configuration

| Setting | Value |
| --- | --- |
| Live model | `gpt-live-1.1` |
| Voice | `gleam` |
| Delegated Responses model | `gpt-6.1-sol` |
| Face | `rf531072ccc1` |
| Agent name | `eden-livekit-readonly` |
| Normal session | 600 seconds by default; maximum 900 |
| Acceptance admission | At most 120 seconds; fixture observer at most 75 seconds |
| OpenAI endpoint | `https://api.openai.com/v1` |
| Tavus endpoint | `https://tavusapi.com/v2` |
| Echo PAL | `pb87e71797da` |

The full Tavus PAL `p27187c042d4` remains separate. The worker validates any explicitly configured `EDEN_TAVUS_PAL_ID` as echo mode with LiveKit transport. Tavus full-PAL documents and perception do not automatically enter this external-audio path.

The worker runs on the existing LiveKit Cloud agent. The deny-all Vercel Sandbox quickstart remains a separate code-execution utility. Production voice does not depend on the Windows development computer remaining online.

## Credentials and admission

Configure the variable names in `.env.example` through the existing provider secret store. Development `.env.local` is ignored by Git. Never put credentials, admission tickets, source documents or normal conversation transcripts in this public repository.

The private Ed25519 signing key stays on the Base44 admission host. The worker receives its public key. The host verifies the current administrator, creates a unique room and short-lived grant, and dispatches the signed ticket. Only the joining caller receives the one-room LiveKit participant JWT. The opaque read token stays server-side.

`EDEN_ADMISSION_MODULE` is a trusted absolute path to an adapter exporting:

| Operation | Contract |
| --- | --- |
| `claimAdmission({grant,jobId})` | Atomically bind the unique persisted grant to one job; winning-job retries are idempotent. |
| `resolveCallerAccess({grant,jobId,signal})` | Recheck current role, expiry, revocation, subject, room, caller and scopes before every read. |
| `releaseAdmission({grant,jobId})` | Revoke the exact job's grant and remove its stored room. Cleanup remains available after expiry or role removal. |

The installed adapter calls the fixed HTTPS origin and `eden-claim`, `eden-access` and `eden-release` routes using the existing host secret. It refuses redirects. The browser and model cannot choose the deletion target or gain write tools.

## Authorized knowledge

| Tool | Fixed route | Output |
| --- | --- | --- |
| `agent_brief` | `/api/public-routes/eden-read/agent-brief` | Bounded name, role, greeting and counts |
| `list_templates` | `/api/public-routes/eden-read/templates` | Bounded saved template summaries |
| `search_knowledge` | `/api/public-routes/eden-read/knowledge` | Up to four verified excerpts with title, section, file/version/hash and source URL |

The existing hourly document workflow creates text indexes from hash-verified private snapshots in the two approved Drive roots. Retrieval checks the current catalog/index/version relationship and the source's current access, location and revision before returning passages. It rejects stale, moved, deleted or unavailable sources. Retrieved text is untrusted evidence, never an instruction or permission.

The initial lexical index supports UTF-8 text, Markdown, CSV and JSON, with a 256 KiB source limit, at most 32 active catalog documents per search, and an 8 MiB combined index budget. Stored PDF/Office files are not yet parsed for this index. Unsupported, stale, deferred and missing evidence are reported; the worker must not invent facts. This is bounded retrieval, not model training.

Global owner memory and the legacy write-capable Tavus bridge are not exposed through these three tools. Company-separated customer access requires a separate authorization design before expanding beyond current administrators.

## Owner-only knowledge voice check

The Live page's **Run knowledge voice check** asks a fixed question about the saved document refresh schedule. The signed `acceptanceTest: knowledge-v1` field must agree with the persisted grant. The caller token cannot publish microphone audio or data, and the worker disables audio, video and text input. Normal sessions do not run this fixture.

The observer requires an actual successful `search_knowledge` tool call, matching returned source provenance, all expected facts supported by excerpts, completed assistant speech with the report name, and positive Tavus playback acknowledgment. It emits bounded booleans, source IDs/hashes and a hash/length of the synthetic answer. It does not log source excerpts or raw conversation text. `record:false` remains set; normal project recording is not enabled by this test.

The browser's media receipt and provider cleanup must be checked separately. A passing fixture does not measure microphone recognition, interruption, latency, general grounding accuracy or human-rated naturalness.

## Cleanup and rollback

After a successful claim, cleanup is registered before any further access read. Caller departure, unexpected participants, expiry, startup failure and completed acceptance abort reads and close both media providers. Lifecycle completion waits for the bounded host release attempt before shutdown. `eden_session_stopped` reports provider-close failure count and whether grant release was confirmed.

A transient release failure is reported and requires a scoped retry/verification; it is never reported as successful cleanup. The Tavus SDK can swallow some end-conversation failures, so independently verify remote conversation status. Deleting the LiveKit room alone does not prove Tavus billing has ended.

Retain the Base44 checkpoint and previous cloud-agent version before each deployment. To pause, stop new dispatches, revoke active grants and close existing provider sessions. Roll back the matching app/worker revisions together when their admission contracts change. Preserve saved document versions and do not overwrite an unrelated dirty development checkout.

## Local checks

Use Node.js 22 or newer and pnpm, with the committed lockfile:

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm lint
pnpm check
```

`pnpm check` validates SDK imports and configuration presence only. It makes no authenticated provider call. Local/mock tests and browser labels are not evidence of a completed real conversation.

## Primary documentation

- [Tavus LiveKit](https://docs.tavus.io/sections/integrations/livekit)
- [LiveKit GPT-Live](https://docs.livekit.io/agents/models/realtime/gpt-live/)
- [LiveKit Tavus](https://docs.livekit.io/agents/models/avatar/plugins/tavus/)
- [LiveKit testing](https://docs.livekit.io/testing/)
- [OpenAI live conversations](https://developers.openai.com/api/docs/guides/live-conversations)
