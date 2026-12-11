# PayDayIT

**English** | [Русский](README.ru.md)

Self-hosted Telegram Bot and Telegram Mini App for tracking expiration dates and renewal costs of servers, domains, SSL certificates, VPNs, hosting, and SaaS/AI subscriptions.

> **Live hosted version:** A fully functional instance is already running in Telegram at [t.me/paydayitbot/start](https://t.me/paydayitbot/start) — use it right away or self-host your own private instance on your server with the guide below.

---

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/dashboard.webp" alt="PayDayIT Dashboard" width="260" /><br /><sub>Dashboard</sub></td>
    <td align="center"><img src="docs/screenshots/calendar.webp" alt="PayDayIT Calendar" width="260" /><br /><sub>Renewal Calendar</sub></td>
    <td align="center"><img src="docs/screenshots/add-service.webp" alt="Add New Service" width="260" /><br /><sub>Add Service</sub></td>
  </tr>
</table>

## What It Does

- **Expiration reminders in Telegram**: Automatic notifications 30, 7, and 1 day before due dates, plus on the due date itself, with one-tap renewal (`+1 month` / `+1 year`) and snooze actions.
- **Telegram Mini App dashboard**: Overview cards, timeline/status view, monthly list, interactive calendar, and archive for inactive services.
- **Domain auto-scan**: Built-in RDAP/WHOIS expiration date lookup for domain names.
- **Multi-currency totals**: Supports 13 currencies (`RUB`, `USD`, `EUR`, `GBP`, `TRY`, `KZT`, `BYN`, `AED`, `CNY`, `CHF`, `JPY`, `CAD`, `PLN`) with automatic daily exchange-rate conversion.
- **AI Agent & MCP support**: Built-in Streamable HTTP MCP endpoint (`/mcp`), REST API (`/api/services`), and a standalone stdio MCP server (`mcp/`) authenticated with scoped personal tokens (`services:read` / `services:write`).
- **Bilingual interface**: Full English and Russian UI in both the Telegram Bot and Mini App.
- **No precompiled binaries**: Built entirely from source via Docker or Node.js.

## Architecture

| Component | Stack | Role |
| :--- | :--- | :--- |
| `db` | PostgreSQL 19 (`alpine`) | Primary datastore with Row-Level Security (RLS) and least-privilege roles |
| `backend` | Node.js 26, Fastify, TypeScript | Authenticated REST API + Streamable HTTP MCP server (`/mcp`) |
| `worker` | Node.js 26, grammY | Telegram bot commands, reminder scheduler, daily exchange-rate sync |
| `frontend` | Next.js 16 (static export), unprivileged Nginx | Telegram Mini App web UI served from a read-only container |
| `mcp` | TypeScript, `@modelcontextprotocol/sdk` | Optional local stdio MCP bridge for desktop AI clients |

All containers bind strictly to `127.0.0.1` by default (`DB_PORT=5435`, `BACKEND_PORT=4005`, `FRONTEND_PORT=3005`) and expect a reverse proxy (Caddy or Nginx) for HTTPS termination.

## Requirements

- Linux server (Ubuntu/Debian/Alpine/etc.) or macOS on `x86_64` (`amd64`) or `arm64` (`aarch64`)
- Docker Engine 24+ with Docker Compose v2 (`docker compose`)
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- Two HTTPS domains (or subdomains) pointing to your server — Telegram Mini Apps require valid HTTPS:
  - Frontend (Mini App): e.g. `https://paydayit.example.com`
  - API & MCP: e.g. `https://api.paydayit.example.com`

## Quick Start (Recommended)

1. Clone the repository:

```bash
git clone https://github.com/vldks/paydayit.git
cd paydayit
```

2. Run pre-flight checks without changing anything on your system:

```bash
./scripts/install.sh --self-test
```

3. Run the guided installer:

```bash
./scripts/install.sh
```

The installer:
- Validates OS, CPU architecture, Docker daemon, Compose v2, and free local ports before modifying anything.
- Generates `.env` with cryptographically random database passwords (`chmod 600 .env`).
- Builds the Docker images, starts PostgreSQL, runs database migrations, and starts `backend`, `worker`, and `frontend`.
- Verifies `/api/ready` and frontend healthchecks, automatically rolling back containers and `.env` if startup fails.

## Manual Deployment (Docker Compose)

1. Copy `.env.example` to `.env` and fill in strong random passwords, `TELEGRAM_BOT_TOKEN`, `WEBAPP_URL`, and `API_URL`:

```bash
cp .env.example .env
chmod 600 .env
```

2. Build images and start PostgreSQL:

```bash
docker compose build
docker compose up -d db
```

3. Apply database migrations (required on fresh installations and upgrades):

```bash
docker compose --profile migrate run --rm migrate
```

4. Start the application stack:

```bash
docker compose up -d backend worker frontend
```

5. Verify health:

```bash
docker compose ps
curl -fsS http://127.0.0.1:4005/api/ready
```

## Reverse Proxy Setup

Telegram Mini Apps require HTTPS. Ready-to-use examples are included in `deploy/`:

- **Caddy** (automatic Let's Encrypt TLS): [`deploy/Caddyfile.example`](deploy/Caddyfile.example)
- **Nginx**: [`deploy/nginx-reverse-proxy.conf.example`](deploy/nginx-reverse-proxy.conf.example)

## Telegram Bot Configuration

1. Open [@BotFather](https://t.me/BotFather) and run `/newbot` to get `TELEGRAM_BOT_TOKEN`.
2. Set the bot's Menu Button or Mini App URL to your `WEBAPP_URL` (`https://paydayit.example.com`):
   - `/setmenubutton` -> select your bot -> enter `https://paydayit.example.com` -> label `Dashboard`.
3. Send `/start` to your bot in Telegram and tap **Open Dashboard**.

## AI Agent & MCP Integration

Create a personal token inside the Mini App under **Settings -> AI Agent / MCP & API**.

### Option 1: Streamable HTTP MCP (Recommended)

Point any MCP-compatible agent to:

- **Endpoint**: `https://api.paydayit.example.com/mcp`
- **Header**: `Authorization: Bearer <your-pdit-token>`

### Option 2: Local stdio MCP server

```bash
cd mcp
npm ci && npm run build
PAYDAYIT_API_URL="https://api.paydayit.example.com" \
PAYDAYIT_API_TOKEN="<your-pdit-token>" \
node dist/index.js
```

Available MCP tools: `list_services`, `get_service`, `get_account_summary`, `lookup_domains`, `create_service`, `update_service`, `bulk_sync_domains`, `archive_service`, `unarchive_service`, `delete_service`.

## Local Development & Verification

Requires Node.js 26+ (or matching the version in `.github/workflows/verify.yml`):

```bash
npm run install:all
npm run verify
```

`npm run verify` runs frontend ESLint, TypeScript builds for `backend`, `frontend`, and `mcp`, plus unit tests for `backend` and `mcp`.

## Security

See [`SECURITY.md`](SECURITY.md) for the full threat model, PostgreSQL RLS architecture, least-privilege roles, token hashing, and vulnerability reporting process.

## FAQ

### How does authentication work? Does PayDayIT store passwords?
Mini App users authenticate automatically via Telegram's cryptographically signed `initData` (HMAC-SHA256 verified against `TELEGRAM_BOT_TOKEN`). No user passwords are stored. AI agents use scoped personal tokens (`pdit_...`) stored as SHA-256 hashes.

### Can I self-host PayDayIT on a small VPS?
Yes. All four containers have explicit memory limits (`db`: 256 MB, `backend`: 256 MB, `worker`: 256 MB, `frontend`: 64 MB) and comfortably run on a 1 vCPU / 1 GB RAM VPS.

### Does PayDayIT send any telemetry or analytics?
No. Outbound connections are limited to the Telegram Bot API, public ECB/Frankfurter exchange rates, and RDAP/WHOIS servers when you explicitly scan a domain.

### How do I back up my data?
All persistent data lives in the `paydayit_pgdata` PostgreSQL volume. Create a backup with:

```bash
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-paydayit_admin}" "${POSTGRES_DB:-paydayit_db}" > backup.sql
```

### How do I update to a new version without losing data?
Pull the latest changes and re-run `./scripts/install.sh` (or run `docker compose build`, `docker compose --profile migrate run --rm migrate`, and `docker compose up -d`). Never pass `-v` to `docker compose down`, as that deletes database volumes.

## License

Licensed under the **PolyForm Noncommercial License 1.0.0**. See [`LICENSE`](LICENSE) for the full text.

In short: you may freely use, self-host, modify, and share PayDayIT for personal, educational, and any non-commercial purposes without restrictions. Commercial use is not permitted under this license.
