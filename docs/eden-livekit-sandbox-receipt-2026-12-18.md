# Eden integration and sandbox receipt — 2026-12-18

## Status

The requested Vercel sandbox exists in the exact account and project, ran the
generated example in the cloud, and is stopped with its filesystem retained.
The exact `pnpm exec tsx index.ts` command **passed on the authorized Windows
workstation** at `2026-12-18T21:06:30.222Z` (4:06 p.m. America/New_York), printed
`Hello from generated code`, and exited with code zero. This resolves the earlier
managed-terminal IPC limitation without changing the program or its protections.

The Tavus/LiveKit/OpenAI module is a source-only addition for review. Its local
checks pass; it is not connected to a production admission host or live media
accounts. The Base44 application was inspected read-only.

The initial GitHub connector upload returned HTTP 403, `Resource not accessible
by integration`; its accessible installations did not include `XPS-Platform`.
The authorized workstation's existing GitHub CLI session independently identified
`xps-admin` and returned `ADMIN` access to this exact repository. Source review
uses the dedicated branch below through that existing local authorization.
No main-branch merge or Base44 production activation is part of this change.

## Existing resources reused

| Resource | Value |
| --- | --- |
| GitHub repository | `XPS-Platform/xps-operator-eden-skye-backend-source-of-truth` |
| Reviewed base commit | `5b595787042fdef69e73f463330e219fd17a3835` |
| Review branch | `eden/tavus-livekit-sandbox-quickstart` |
| Base44 app | `6b252b0ca46ea71edd422c26` |
| Vercel account | `xtreme-ai-systems` |
| Vercel team | `team_kRZgAZTW6LlJqG3UjuIb8xVi` |
| Vercel project | `xps-operator-eden-skye-backend-source-of-truth` |
| Vercel project ID | `prj_QMvRun62a6U48NhQqaHosK0vSinJ` |
| Sandbox | `my-sandbox-378924` |

## Vercel setup evidence

The official onboarding guide at
`https://vercel.com/get-started.md?user=strategic-minds-ai` was read. The installed
Vercel plugin and its Bootstrap guidance were reused. Authenticated connector
calls for the exact project and team listing succeeded; documentation search
also succeeded. There was no need to add a duplicate MCP connection or plugin.

Vercel CLI 69.5.1 completed interactive login as `strategic-minds-ai`. The exact
`npx vercel@latest link --yes --scope "xtreme-ai-systems" --project
"xps-operator-eden-skye-backend-source-of-truth"` command and subsequent
`npx vercel@latest env pull .env.local --yes` both completed. The project-link IDs
matched the connected API's IDs. A presence-only check reported
`VERCEL_OIDC_TOKEN present: true`; its value was not displayed or committed.

Installed sandbox dependencies: SDK 3.9.1, dotenv 18.0.10 and tsx 4.23.15.
TypeScript checking passed. The lockfile observes the repository's seven-day
package release cooldown.

## Cloud execution evidence

| Check | Observed result |
| --- | --- |
| Required command: `pnpm exec tsx index.ts` | Passed on the authorized Windows workstation, exit code `0` |
| Initial managed-terminal attempt | Failed before script execution: `listen EPERM` for the local tsx IPC socket |
| Initial extra terminal permission request | Rejected by the managed environment's automatic approval policy |
| Earlier supported alternate command | `NODE_USE_ENV_PROXY=1 pnpm exec node --import tsx index.ts`, exit code `0` |
| Actual stdout | `Hello from generated code` |
| Exact-command receipt time | `2026-12-18T21:06:30.222Z` (4:06 p.m. America/New_York) |
| Independent verification time | `2026-12-18T21:06:57Z` (4:06 p.m. America/New_York) |
| `finally` cleanup | `sandbox.stop()` completed |
| Independent connector readback | Exact sandbox and session both `stopped`; `resume: false` |
| Persistent | `true` |
| Network policy | `deny-all` on both sandbox and session |
| Exposed public routes | None |
| Session timeout | 120,000 milliseconds |
| Snapshot expiration | `0` |
| Snapshot retention | Latest one snapshot, no expiry |
| Saved snapshot | `snap_5ff15a08d57ecedd487268120f12`, independently read as `created` |
| Latest session | `sbx_MzEhU4CpHekggn6zLLDrRBWiSv8w`, stopped on request |

The proxy adapter is the SDK's supported fetch hook. It honors the terminal's
existing proxy for host-to-Vercel calls and does not affect the VM's network
policy. No provider keys or local OIDC credentials are copied into the VM.

The sandbox is available for later reuse without an idle VM. Snapshot storage
is subject to Vercel billing. Local OIDC credentials need refreshing after
12 hours. No production deployment was made by this work.

## Voice module scope

`integrations/eden-livekit` adds a Node.js worker with `gpt-live-1.1`, voice
`gleam`, delegated reasoning model `gpt-6.1-sol`, and Tavus face `rf531072ccc1`.
It uses the installed plugin's stock LiveKit echo PAL by default. It preserves
the existing custom PAL; a requested custom PAL must pass a read-only
echo/LiveKit compatibility check.

The application adapter permits only two existing authenticated GET routes:
agent brief and template summaries. It uses the caller's own access, with
signed room/identity/tool grants and an atomic job claim. It does not expose
write tools or invoke the existing bridge that records actions during reads.
Sensitive memory and internal instructions are not sent to the model by these
default summary tools.

The admission host and grant store are interfaces for the existing authorized
runtime. Their production binding is not implemented in Base44 because that
application is read-only for this task. No new provider account, voice host,
public endpoint, IAM role, credential store or production deployment was created.

## Validation and remaining acceptance

Repository `npm run lint`, sandbox TypeScript checks, and the voice module's
14 local contract tests and lint passed. Independent reviewers checked the
sandbox's real cloud state and the voice module's installed SDK contracts.
Local voice tests are not evidence of a working live media connection.

Before activating voice, bind the existing LiveKit/OpenAI/Tavus credentials via
the authorized secret manager, connect the authenticated admission host and
durable grant store, and prove the caller's token against the existing XPS GET
route. Then verify synchronized audio/video, Gleam, interruption behavior,
cross-user isolation, grant expiry, and remote Tavus shutdown. The Tavus SDK can
swallow termination errors, so a resolved close promise is not remote shutdown
proof. Complete the user's live acceptance and Guardian release gates before
production activation.

The exact tsx launcher passed on Windows after a frozen-lockfile install,
successful exact-target link and environment pull, presence-only OIDC check,
and TypeScript check. The same source remains compatible with the documented
alternate loader for managed terminals that restrict the tsx IPC socket.

## Reuse and rollback

See `sandbox-quickstart/README.md` for the exact rerun and authentication recovery
commands. The live worker's README documents activation and rollback. Stop
dispatching the worker and revoke admission grants to roll back voice activation.
This source addition can be abandoned without reverting Base44 application files.

The workstation's existing GitHub authorization provides the source-publication
route. The separate ChatGPT GitHub connector's installation scope has not been
changed. Keep review on the dedicated branch and draft pull request; merging
or activating the Base44 application requires the applicable release approval.

## Primary references

- https://docs.tavus.io/sections/integrations/livekit
- https://docs.tavus.io/sections/integrations/speech-to-speech
- https://docs.livekit.io/agents/models/realtime/gpt-live/
- https://docs.livekit.io/agents/models/avatar/plugins/tavus/
- https://developers.openai.com/api/docs/guides/live-conversations
- https://vercel.com/docs/sandbox/quickstart
- https://vercel.com/docs/sandbox/concepts/authentication
- https://vercel.com/docs/sandbox/sdk/javascript
- https://vercel.com/docs/sandbox/concepts/persistent-sandboxes
