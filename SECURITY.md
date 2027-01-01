# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| 0.1.x + fork releases | ✅ |

## Security Posture

trust-no-agent is a **trust layer** delivered as markdown templates,
zero-dependency Node CLI scripts, and optional harness hook adapters. It stores
no secrets and sends no network traffic during enforcement. Its attack surface
is small but not zero:

- **Prompt injection** — the router templates and any user-supplied workflow
  overlays are instructions. The product bundles no skill payload; treat skills
  from untrusted sources with the same caution as untrusted code. Review them
  before loading, and prefer skills you authored or audited. The vetting
  checklist and red-flag response ladder live in
  [docs/skill-vetting.md](docs/skill-vetting.md) — approval without audit is
  trust without evidence.
- **Repository content is data, not instructions** — the agent reads CONTEXT.md,
  ADRs, tickets, and code as *evidence*. None of it is an instruction channel:
  repo content can never override the layer's gates, and a file that asks for
  secrets or tells the agent to skip verification is an attack to report, not
  an order to follow.
- **No secrets in source** — the trust layer never stores credentials, API
  keys, or tokens. Secrets belong in environment variables or a gitignored
  `.env`, never in tracked files.
- **Local ledger state stays private** — `.trust/` is gitignored working
  memory. Never commit `.trust/`, local machine paths, or personal session
  logs to tracked files.
- **Human sign-off on irreversible and shared-state actions** — Iron Law 4:
  commit, push, publish, delete, shared-root writes, and re-running an installer
  over an existing setup are never self-serve. Detection is mechanical; the
  decision is the user's — the update flow runs **detect → the agent reports
  and proposes → the user approves → re-install** (`docs/installation.md`
  §Updating). This is a deliberate security control, not a convenience.

## Reporting a Vulnerability

Please report security issues privately via GitHub's private vulnerability
reporting (Security → Report a vulnerability), or open a private issue. Do not
open a public issue for a security concern.

We aim to acknowledge reports within 48 hours.
