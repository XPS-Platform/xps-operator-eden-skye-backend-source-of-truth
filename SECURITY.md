# Security

## Reporting

Report a suspected vulnerability privately to the repository owner. Do not open a
public issue, and do not include live credentials in a report.

## Where credentials live

All credentials for this app live in **Base44 → Secrets** and reach server code only.
They are never committed, never placed in this repository, and never exposed to the
browser. `.env.example` lists the names for reference and holds no values.

Server code reads them through the platform runtime, never through a public
`VITE_*` variable, and a secret is only ever sent to the service it belongs to.

## Ground rules for this codebase

- Secrets, service-role calls and credit-spending integrations stay in server code.
- Every server function and server route that spends money or uses the service role
  verifies the caller first.
- Entity access rules are the tenant boundary; a new entity ships with its rules in
  the same change, never with open access.
- Third-party webhooks verify a signature or a shared secret before acting.
- Files uploaded by end users are stored privately unless there is a stated reason
  for them to be public.

## Rotation

Rotate a secret in Base44 → Secrets and it reaches the running app within seconds,
with no redeploy. If a key is exposed anywhere else, rotate it first, then remove it.
