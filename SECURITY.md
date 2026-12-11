# Security Policy

## Security Model

PayDayIT is designed for self-hosting with defense-in-depth isolation between components:

- **PostgreSQL Row-Level Security (RLS)**: Tenant data (`services`, `api_tokens`) is isolated at the database level. Every authenticated API or MCP request binds `app.current_user_id` inside a transaction before executing queries.
- **Least-Privilege Database Roles**:
  - `paydayit_app`: Used by the HTTP API and MCP server. Cannot bypass RLS and has no schema modification rights.
  - `paydayit_worker`: Used by the Telegram bot and notification scheduler via tightly scoped `SECURITY DEFINER` database functions.
  - `paydayit_admin`: Used only during one-shot migrations (`docker compose --profile migrate run --rm migrate`).
- **Authentication**:
  - Mini App requests validate Telegram `initData` HMAC-SHA256 signatures using the bot token and enforce a freshness window.
  - Personal API / MCP tokens (`pdit_...`) are generated with cryptographically secure randomness and stored only as SHA-256 hashes in PostgreSQL; the plaintext token is displayed once on creation.
  - Tokens support scoped permissions (`services:read` or `services:write`), optional expiration, and instant revocation.
- **Container Hardening**:
  - All host ports (`DB_PORT`, `BACKEND_PORT`, `FRONTEND_PORT`) bind strictly to `127.0.0.1` so services are never exposed directly to the public internet without a reverse proxy.
  - Backend and worker containers run as non-root (`USER node`) with `cap_drop: [ALL]` and `no-new-privileges:true`.
  - Frontend serves a static export via `nginx-unprivileged` on a read-only root filesystem (`read_only: true`).

## Network Activity & Privacy

PayDayIT collects **no telemetry, analytics, or crash reports**. Outbound network requests are limited to:

1. **Telegram Bot API (`api.telegram.org`)**: Bot commands, Mini App authentication, and renewal reminder notifications.
2. **Exchange Rates (`open.er-api.com`)**: Periodic public currency exchange rate sync (RUB, USD, EUR, GBP, TRY, KZT, BYN, AED, CNY, CHF, JPY, CAD, PLN).
3. **RDAP / WHOIS servers**: Queried only when a user explicitly invokes domain expiration lookup / auto-scan.

## Reporting a Vulnerability

If you discover a security vulnerability, please do **not** open a public GitHub issue.

1. Use GitHub's **Private Vulnerability Reporting** ("Security" tab -> "Report a vulnerability") on this repository.
2. Include reproduction steps, affected component (`backend`, `frontend`, `mcp`, `database`, or `scripts`), and potential impact.
3. You will receive an acknowledgement and remediation timeline as soon as possible.
