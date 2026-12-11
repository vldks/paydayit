#!/usr/bin/env bash
set -euo pipefail

# PayDayIT self-hosted installer & updater
# Supports: --self-test (non-mutating pre-flight validation)

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$PROJECT_DIR/.env"
ENV_EXAMPLE="$PROJECT_DIR/.env.example"
COMPOSE_FILE="$PROJECT_DIR/docker-compose.yml"

SELF_TEST=false
ENV_BACKUP=""
STACK_MODIFIED=false

for arg in "$@"; do
  case "$arg" in
    --self-test)
      SELF_TEST=true
      ;;
    -h|--help)
      cat <<'EOF'
Usage: ./scripts/install.sh [--self-test]

Options:
  --self-test   Validate OS, architecture, Docker/Compose, compose config, and
                local ports without modifying any files or running containers.
  -h, --help    Show this help message.
EOF
      exit 0
      ;;
    *)
      echo "ERROR: Unknown option: $arg" >&2
      echo "Run './scripts/install.sh --help' for usage." >&2
      exit 1
      ;;
  esac
done

log()  { printf '[PayDayIT] %s\n' "$*"; }
warn() { printf '[PayDayIT][WARN] %s\n' "$*" >&2; }
fail() { printf '[PayDayIT][ERROR] %s\n' "$*" >&2; exit 1; }

generate_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 24
  elif [ -r /dev/urandom ]; then
    LC_ALL=C tr -dc 'a-f0-9' </dev/urandom | head -c 48
  else
    fail "Neither openssl nor /dev/urandom is available to generate secure passwords."
  fi
}

is_port_in_use() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -ltn "sport = :$port" 2>/dev/null | grep -q ":$port"
  elif command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
  else
    return 1
  fi
}

check_preflight() {
  local os arch
  os="$(uname -s)"
  arch="$(uname -m)"

  case "$os" in
    Linux|Darwin) ;;
    *) fail "Unsupported OS: $os. Supported platforms: Linux, macOS." ;;
  esac

  case "$arch" in
    x86_64|amd64|arm64|aarch64) ;;
    *) fail "Unsupported CPU architecture: $arch. Supported: x86_64/amd64, arm64/aarch64." ;;
  esac

  log "Platform check passed: $os ($arch)"

  [ -f "$COMPOSE_FILE" ] || fail "Missing $COMPOSE_FILE"
  [ -f "$ENV_EXAMPLE" ] || fail "Missing $ENV_EXAMPLE"

  command -v docker >/dev/null 2>&1 || fail "Docker is not installed. Install Docker Engine 24+ first."
  docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 ('docker compose') is required."
  command -v curl >/dev/null 2>&1 || fail "'curl' is required for health verification."

  if ! docker info >/dev/null 2>&1; then
    fail "Docker daemon is not reachable. Start Docker and ensure your user has permission to access it."
  fi

  local compose_env="$ENV_EXAMPLE"
  if [ -f "$ENV_FILE" ]; then
    compose_env="$ENV_FILE"
  fi

  docker compose --env-file "$compose_env" -f "$COMPOSE_FILE" config -q \
    || fail "docker-compose.yml validation failed."

  log "Docker & Compose validation passed."

  local db_port backend_port frontend_port
  db_port="$(grep -E '^DB_PORT=' "$compose_env" 2>/dev/null | tail -n1 | cut -d= -f2 || true)"
  backend_port="$(grep -E '^BACKEND_PORT=' "$compose_env" 2>/dev/null | tail -n1 | cut -d= -f2 || true)"
  frontend_port="$(grep -E '^FRONTEND_PORT=' "$compose_env" 2>/dev/null | tail -n1 | cut -d= -f2 || true)"
  db_port="${db_port:-5435}"
  backend_port="${backend_port:-4005}"
  frontend_port="${frontend_port:-3005}"

  local existing_stack=false
  if docker compose -f "$COMPOSE_FILE" ps -q 2>/dev/null | grep -q .; then
    existing_stack=true
  fi

  if [ "$existing_stack" = false ]; then
    for p in "$db_port" "$backend_port" "$frontend_port"; do
      if is_port_in_use "$p"; then
        if [ "$SELF_TEST" = true ]; then
          warn "Local port $p is currently in use. Configure a free port in .env before installing."
        else
          fail "Local port $p is already in use. Free the port or override DB_PORT/BACKEND_PORT/FRONTEND_PORT in .env."
        fi
      fi
    done
  fi

  log "Pre-flight checks passed."
}

rollback() {
  local exit_code=$?
  if [ "$exit_code" -ne 0 ] && [ "$STACK_MODIFIED" = true ]; then
    warn "Deployment failed (exit code $exit_code). Rolling back application containers..."
    docker compose -f "$COMPOSE_FILE" stop backend worker frontend >/dev/null 2>&1 || true
    if [ -n "$ENV_BACKUP" ] && [ -f "$ENV_BACKUP" ]; then
      mv -f "$ENV_BACKUP" "$ENV_FILE"
      chmod 600 "$ENV_FILE"
      warn "Restored previous .env from backup."
    fi
    warn "Database volume (paydayit_pgdata) was NOT modified or removed."
  fi
  exit "$exit_code"
}

trap rollback EXIT

configure_env() {
  if [ -f "$ENV_FILE" ]; then
    ENV_BACKUP="$PROJECT_DIR/.env.backup.$(date +%Y%m%d%H%M%S)"
    cp "$ENV_FILE" "$ENV_BACKUP"
    chmod 600 "$ENV_BACKUP"
    log "Existing .env found (backup saved to $(basename "$ENV_BACKUP"))."
    return 0
  fi

  log "Creating new .env configuration..."
  local bot_token webapp_url api_url
  read -r -p "Telegram Bot Token (from @BotFather): " bot_token
  [ -n "$bot_token" ] || fail "TELEGRAM_BOT_TOKEN cannot be empty."

  read -r -p "Frontend HTTPS URL (e.g. https://paydayit.example.com): " webapp_url
  [[ "$webapp_url" == https://* ]] || fail "WEBAPP_URL must start with https:// (required by Telegram Mini Apps)."

  read -r -p "API HTTPS URL (e.g. https://api.paydayit.example.com): " api_url
  [[ "$api_url" == https://* ]] || fail "API_URL must start with https://."

  local pg_pass app_pass worker_pass
  pg_pass="$(generate_secret)"
  app_pass="$(generate_secret)"
  worker_pass="$(generate_secret)"

  umask 077
  cat >"$ENV_FILE" <<EOF
POSTGRES_USER=paydayit_admin
POSTGRES_PASSWORD=${pg_pass}
POSTGRES_DB=paydayit_db
APP_DB_PASSWORD=${app_pass}
WORKER_DB_PASSWORD=${worker_pass}

MIGRATION_DATABASE_URL=postgres://paydayit_admin:${pg_pass}@db:5432/paydayit_db
APP_DATABASE_URL=postgres://paydayit_app:${app_pass}@db:5432/paydayit_db
WORKER_DATABASE_URL=postgres://paydayit_worker:${worker_pass}@db:5432/paydayit_db

TELEGRAM_BOT_TOKEN=${bot_token}
WEBAPP_URL=${webapp_url}
API_URL=${api_url}

DB_PORT=5435
BACKEND_PORT=4005
FRONTEND_PORT=3005
EOF
  chmod 600 "$ENV_FILE"
  log "Generated .env with random database credentials (chmod 600)."
}

wait_for_http() {
  local url="$1"
  local label="$2"
  local attempts="${3:-30}"
  local i=1
  while [ "$i" -le "$attempts" ]; do
    if curl -fsS --max-time 3 "$url" >/dev/null 2>&1; then
      log "$label is healthy ($url)."
      return 0
    fi
    sleep 2
    i=$((i + 1))
  done
  warn "$label did not become healthy in time ($url)."
  return 1
}

main() {
  cd "$PROJECT_DIR"
  check_preflight

  if [ "$SELF_TEST" = true ]; then
    log "Self-test completed successfully. No files or services were modified."
    exit 0
  fi

  configure_env

  local backend_port frontend_port
  backend_port="$(grep -E '^BACKEND_PORT=' "$ENV_FILE" | tail -n1 | cut -d= -f2 || true)"
  frontend_port="$(grep -E '^FRONTEND_PORT=' "$ENV_FILE" | tail -n1 | cut -d= -f2 || true)"
  backend_port="${backend_port:-4005}"
  frontend_port="${frontend_port:-3005}"

  STACK_MODIFIED=true

  log "Building container images..."
  docker compose -f "$COMPOSE_FILE" build

  log "Starting PostgreSQL..."
  docker compose -f "$COMPOSE_FILE" up -d db

  log "Applying database migrations..."
  docker compose -f "$COMPOSE_FILE" --profile migrate run --rm migrate

  log "Starting backend, worker, and frontend..."
  docker compose -f "$COMPOSE_FILE" up -d backend worker frontend

  wait_for_http "http://127.0.0.1:${backend_port}/api/ready" "Backend API" 30
  wait_for_http "http://127.0.0.1:${frontend_port}/" "Frontend Mini App" 20

  if [ -n "$ENV_BACKUP" ] && [ -f "$ENV_BACKUP" ]; then
    rm -f "$ENV_BACKUP"
  fi
  STACK_MODIFIED=false

  log "PayDayIT is up and running!"
  log "Next step: point your HTTPS reverse proxy (see deploy/) to:"
  log "  Frontend -> 127.0.0.1:${frontend_port}"
  log "  API/MCP  -> 127.0.0.1:${backend_port}"
}

main "$@"
