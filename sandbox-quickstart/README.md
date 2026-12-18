# XPS Operator: persistent Vercel Sandbox quickstart

This independent TypeScript package runs one generated Node.js program in the
exact named Vercel Sandbox requested by the owner. It does not deploy or change
the Base44 application or start the live voice agent.

| Target | Exact value |
| --- | --- |
| Account | `xtreme-ai-systems` |
| Project | `xps-operator-eden-skye-backend-source-of-truth` |
| Sandbox | `my-sandbox-378924` |
| SDK | `@vercel/sandbox` 3.9.1, locked in `pnpm-lock.yaml` |
| Generated file | `/vercel/generated.mjs` |
| Network policy | `deny-all` |

## Setup and execution

Use Node.js 22 or newer and pnpm 11.25.0. The npm Vercel CLI is run through npx;
no global Vercel installation is required. From this folder, in order:

```bash
pnpm install --frozen-lockfile
npx vercel@latest whoami
```

If signed out, complete the interactive login before continuing:

```bash
npx vercel@latest login
```

Then run:

```bash
npx vercel@latest link --yes --scope "xtreme-ai-systems" --project "xps-operator-eden-skye-backend-source-of-truth"
npx vercel@latest env pull .env.local --yes
pnpm exec tsx scripts/check-auth.ts
pnpm exec tsc --noEmit
pnpm exec tsx index.ts
```

The presence check prints only the target and `VERCEL_OIDC_TOKEN present: true`.
It never prints, decodes or copies the token into a sandbox. Expected final stdout:

```text
Hello from generated code
```

The exact final command was verified on the authorized Windows workstation on
18 December 2026 at 4:06 p.m. America/New_York: the expected output appeared,
the process exited with code zero, and an independent cloud read confirmed the
sandbox stopped with its persistent snapshot saved.

The script verifies the exact local project link, creates or retrieves the named
sandbox, enforces `deny-all` before writing or running generated code, validates
the command's exit code and output, and stops the sandbox in `finally`.
Only after execution and stop complete does it write a non-sensitive local
receipt under `receipts/latest.json`. A receipt from a prior run is not evidence
that a later failed run passed; inspect its timestamp and the command exit status.

The initial dependency-install command was:

```bash
pnpm add @vercel/sandbox@3 dotenv tsx
```

The committed lockfile also includes TypeScript and Node declarations for static
checking. The local pnpm policy mirrors the repository's seven-day package
release cooldown and allows only esbuild's required registry install script.

## Authentication recovery

Local OIDC tokens expire after 12 hours. If the token is missing, rejected, or
expired, rerun the exact `link` and `env pull` commands above once, then retry.
If interactive login is needed, pause and finish it yourself. Never paste keys,
tokens, environment values or repository contents into chat.

If `xtreme-ai-systems` or the exact project is forbidden or missing, stop and
resolve access to that target. Do not create a replacement project, select a
different account, or substitute a personal access token.

## Retained for later use

`persistent: true` saves the filesystem when the sandbox stops. The latest
snapshot is retained without expiry (`snapshotExpiration: 0`, one retained
snapshot). This avoids idle VM compute while retaining the saved files; snapshot
storage remains subject to Vercel billing. This is the latest working filesystem,
not a historical backup service. Source history stays in GitHub.

Rerun the same command from this package to reuse the same sandbox. After
12 hours, refresh OIDC first. To inspect without starting a VM:

```bash
pnpm exec tsx scripts/inspect.ts
```

The VM is limited to 120 seconds per session and the example command to 10
seconds. The package never exposes a port or copies provider credentials into
the VM. Treat this named sandbox as one owner's serialized workspace. Before
adding arbitrary user code or multiple tenants, add per-job isolation and a
distributed writer lease; this quickstart has no public execution endpoint.

## Restricted terminal compatibility

Some managed terminals prohibit the local IPC socket that the `tsx` CLI opens.
In that environment, `pnpm exec tsx index.ts` fails with `listen EPERM` before any
project code runs. The supported Node loader can execute the same TypeScript:

```bash
pnpm exec node --import tsx index.ts
```

On a host that already uses `HTTP_PROXY`/`HTTPS_PROXY`, Node versions supporting
`--use-env-proxy` can honor that existing policy with:

```bash
NODE_USE_ENV_PROXY=1 pnpm exec node --import tsx index.ts
```

The SDK's public fetch hook preserves the host's configured proxy in this mode.
It never changes the VM's `deny-all` policy. No proxy credentials are printed.
An alternate-loader success is **not** a pass of the exact `pnpm exec tsx`
command. The installation receipt records the two results separately.

## Relation to the live integration

The sibling `integrations/eden-livekit` package is the Tavus/OpenAI media worker.
It needs authorized network connections to the providers. Keep it outside this
generated-code sandbox; do not relax the sandbox policy to host live media.

## Sources

- https://vercel.com/docs/sandbox/quickstart
- https://vercel.com/docs/sandbox/concepts/authentication
- https://vercel.com/docs/sandbox/sdk/javascript
- https://vercel.com/docs/sandbox/concepts/persistent-sandboxes
- https://vercel.com/docs/cli
- https://vercel.com/get-started.md
- https://github.com/openai/codex/issues/8343
