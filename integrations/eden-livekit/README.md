# Eden LiveKit integration

A separate Node.js module for the existing XPS Operator repository. It adds an authenticated, read-only voice worker using OpenAI GPT-Live, Gleam and a Tavus face. No existing Base44 page, route, entity, secret, or PAL is changed by this package.

**Current validation:** the SDK imports and local contract tests have run. No live OpenAI, Tavus, LiveKit, or XPS session has been started. The production admission adapter and runtime credentials still need to be connected through the existing host and secret manager.

## What is included

| File | Responsibility |
| --- | --- |
| `src/worker.js` | Explicitly dispatched LiveKit agent, GPT-Live, Tavus and session cleanup |
| `src/admission.js` | Ed25519 signatures and room, identity, user, expiry and tool scope verification |
| `src/host.js` | Admission API for an existing authenticated Node server; caller token never leaves server storage |
| `src/readonly.js` | Fixed GET adapter for two existing XPS read routes, bounded inputs and outputs |
| `src/lifecycle.js` | Hard deadline, disconnect handling and cleanup after partial startup |
| `src/config.js` | Configuration validation and optional read-only validation of a custom Tavus PAL |
| `src/check.js` | SDK/configuration check with no provider calls and no secret values printed |
| `examples/host-adapter.js` | Composition example for an existing authorized host |
| `test/*.test.js` | Admission, read scope, token privacy, PAL and lifecycle tests |

## Run the local checks

Use Node.js 22 or newer and pnpm. From this directory:

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm lint
pnpm check
```

`pnpm check` verifies that the installed SDK exposes the classes used by the worker. It prints only public configuration and the names of missing settings. `configuration: incomplete` means runtime configuration is missing; it is not a connected-account success result. The check makes no provider requests.

Dependencies and the lockfile are pinned. The package's `pnpm-workspace.yaml` enforces the repository's seven-day release cooldown. OpenTelemetry API is pinned to 1.9.0 to satisfy the installed SDK's peer requirements. The only explicitly allowed dependency install script is the inspected no-op `node -e ""` script in `@livekit/local-inference` 0.3.2; this module does not use its local model path.

## Voice and avatar settings

| Setting | Default |
| --- | --- |
| Live model | `gpt-live-1.1` |
| Voice | `gleam` |
| Delegated Responses model | `gpt-6.1-sol` |
| Face | `rf531072ccc1` |
| Agent name | `eden-livekit-readonly` |
| Session limit | 600 seconds, maximum configurable limit 900 seconds |
| OpenAI endpoint | Explicitly `https://api.openai.com/v1` |
| Tavus endpoint | Explicitly `https://tavusapi.com/v2` |
| Tavus PAL | Pinned plugin's stock LiveKit echo PAL `pb87e71797da` |

The existing PAL `p27187c042d4` and Tavus voice `v9c20bf4b11ca` are preserved. They are not assumed to be compatible with this external-audio path. To use that PAL later, set `EDEN_TAVUS_PAL_ID` through the host configuration. The worker performs a GET on the PAL and refuses it unless it already has `pipeline_mode: echo` and `layers.transport.transport_type: livekit`. It never updates the PAL. The separate variable name avoids accidentally inheriting an unrelated `TAVUS_PAL_ID`.

GPT-Live generates the spoken voice. Tavus renders the face from that audio, so no Cartesia, external Tavus voice key, or second TTS stage is configured. The avatar starts before the agent session; the SDK sends its audio to Tavus. RoomIO's separate audio publication and transcription output are disabled. Silence frames are not filtered by this module.

The model and voice names are documented by the providers. Their availability under the actual paid accounts, the selected face's readiness, lip synchronization and live interruption behavior still require an end-to-end call. A local test cannot prove those properties.

## Connect through the existing authenticated host

The agent needs an existing Node worker or container with persistent network access to LiveKit, OpenAI and Tavus. Reuse the authorized runtime. It does not run inside the Base44 Cloudflare frontend runtime. The separate Vercel Sandbox quickstart has `deny-all` networking and is intentionally unsuitable as this live media host.

Supply the variable names in `.env.example` through the existing secret manager or server environment. For development only, a gitignored `.env.local` can be used. Do not paste credentials into chat or commit them. The private Ed25519 signing key stays on the authenticated admission host; the worker receives only its public verification key. Keep that key pair in the existing credential vault.

`src/host.js` exports `createAdmissionHost(dependencies)`. Integrate it into a server that already knows the signed-in visitor. It does not create a public endpoint or change Base44. The dependencies are:

| Dependency | Required behavior |
| --- | --- |
| `authenticateCaller(request)` | Verify the existing session and authorize the exact read scopes; return `{ subject, accessToken, tokenExpiresAt, tools }`. Do not trust IDs or roles in the request body. |
| `store.put(id, record)` | Store a server-only grant record, encrypted at rest, expiring at `record.expiresAt`. |
| `store.get(id)` | Return the current record or null after revocation/expiry. |
| `store.claim(id, jobId)` | Atomic lease: allow the first job ID, allow idempotent retries by it, reject every other job ID and expired/revoked records. |
| `store.revoke(id)` | Remove the grant and caller token. |
| `privateKey` | Ed25519 private signing key, server-side only. |
| LiveKit settings | Existing URL, API key and secret from the credential vault. |

The access token must be the **individual caller's bearer token accepted by the existing Base44 read routes**, not an owner-wide service-role credential. An OAuth MCP token is not automatically interchangeable with a Base44 visitor token. Use the authorized host's existing exchange/session mechanism and prove it against a permitted GET. Do not invent a token exchange or expose a shared owner token.

After the host is composed:

```js
// Inside the existing server's authenticated route, with its normal CSRF/session checks:
const connection = await host.admit(request);
// Return only connection to the caller, with Cache-Control: no-store.
```

`admit()` creates a unique private LiveKit room with space for the caller, worker and Tavus avatar; stores a short-lived per-caller grant; and dispatches only `eden-livekit-readonly`. It returns `serverUrl`, `participantToken`, `room`, `participantIdentity` and `expiresAt`. The caller token, signing key and provider credentials are never in that response or in room/participant metadata. The LiveKit join token is restricted to its one room and expires after at most 60 seconds. Application access expires at the earlier grant/token deadline; token expiry does not itself disconnect an already connected room, so the worker enforces a separate hard deadline.

Create a server adapter module that exports the host's two worker functions:

```js
// Existing host infrastructure supplies `host` and its shared durable store.
export const claimAdmission = host.claimAdmission;
export const resolveCallerAccess = host.resolveCallerAccess;
```

Set `EDEN_ADMISSION_MODULE` to that module's absolute file path. It is loaded from trusted server configuration, never from job metadata or a model argument. It must use the same durable grant store as the admission host. No in-memory production store is supplied because the admission process and worker can run on different machines or restart independently.

Then start the worker:

```bash
pnpm start
```

Without the required settings it exits with the names of missing settings. `pnpm dev` is also available for an authorized development room. The worker does not automatically join arbitrary rooms: every job must carry the host-signed `admissionTicket` in its dispatch metadata. It first validates the signature and atomic job lease, binds to the exact caller identity, then verifies a real authenticated read before starting paid media.

## Read-only enforcement

The local tool allowlist contains exactly:

| Tool | Existing method and path | Output |
| --- | --- | --- |
| `agent_brief` | `GET /api/mcp/agent-brief` | Name, role, greeting and workspace counts |
| `list_templates` | `GET /api/mcp/list-templates` | At most 20 bounded template summaries |

The wrapper drops owner memory, private contacts, system instructions and playbooks from the agent brief. It passes the individual caller's token to the server so existing entity access rules still apply. It never imports `runBridgeTool` or calls `/api/public-routes/tavus-bridge`: that bridge uses service role and writes action logs even for nominally read tools. The module does not infer read-only status from an MCP annotation.

Unknown tool names, write tools, extra parameters, oversized input, revoked grants, wrong-room users, token-record mismatches, redirects and oversized responses fail closed. Tokens are resolved afresh on each call. The tool executor returns a fixed availability error rather than forwarding provider errors, response headers or secret-bearing objects. Retrieved content is treated as untrusted data. There is no Gmail, Calendar, SMS, browser action or code execution tool in this module.

The authenticated host must be the sole issuer of human join tokens for these private rooms, and must not grant users permission to create arbitrary room tokens or mint agent identities. The worker checks room membership before and after every data read and shuts down if another participant appears. A runtime guard supplements server-side room access control; it cannot undo media already delivered to an improperly admitted listener.

## Shutdown, rollback and live acceptance

The hard duration is measured separately from GPT-Live's reconnect settings. Immediately before provider startup, the lifecycle calculates the remaining time from the absolute signed admission expiry and `EDEN_MAX_SESSION_SECONDS`; time spent on the authenticated preflight does not extend that expiry. On expiry, disconnect or startup failure, new data reads are aborted and both provider close methods are called. Rejected or timed-out close promises produce a non-sensitive failure count. However, Tavus plugin 1.12.0 catches and logs some `endConversation` errors internally and resolves its close promise, so a zero failure count does **not** prove that the remote Tavus conversation ended. Remote termination must be independently verified in the live acceptance run, especially after a provider outage.

To roll back activation, stop the worker, revoke active admission grants in the existing store and stop dispatching its agent name. Confirm any active Tavus conversation ends. No Base44 source rollback is needed because this package does not modify the app.

Before calling the integration live, verify these on the selected accounts:

1. The existing host authenticates the caller and resolves an individual token; a second user cannot reuse the grant or join the room.
2. A permitted XPS GET succeeds with that token and disallowed operations are absent.
3. Tavus joins with face `rf531072ccc1`, GPT-Live speaks as Gleam, and two-way audio/lip synchronization work.
4. Interruptions and a follow-up delegated read work without duplicate audio.
5. Caller departure and the hard deadline end the LiveKit and Tavus sessions; no provider session keeps running.
6. A repeat session uses a fresh grant and room, and the rollback procedure stops further dispatches.

Provider credentials, account entitlement and the host adapter have not been verified by this package's local tests. Deployment remains a separate authorized step.

## Sources and repository evidence

- [Tavus LiveKit integration](https://docs.tavus.io/sections/integrations/livekit)
- [Tavus speech-to-speech guide](https://docs.tavus.io/sections/integrations/speech-to-speech)
- [LiveKit GPT-Live integration](https://docs.livekit.io/agents/models/realtime/gpt-live/)
- [LiveKit Tavus integration](https://docs.livekit.io/agents/models/avatar/plugins/tavus/)
- [OpenAI GPT-Live voices and sessions](https://developers.openai.com/api/docs/guides/live-conversations)
- [OpenAI GPT-6.1 Sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol)
- Existing source examined: `base44/mcp/config.json`, `src/routes/api/mcp/agent-brief.js`, `src/routes/api/mcp/list-templates.js`, `src/lib/auth-middleware.js`, `src/lib/bridge.server.js` and `src/routes/api/public-routes/tavus-bridge.js`.
