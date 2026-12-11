# PayDayIT

[English](README.md) | **Русский**

Self-hosted Telegram-бот и Telegram Mini App для учёта сроков оплаты и расходов на серверы, домены, SSL-сертификаты, VPN, хостинг и SaaS/AI-подписки.

> **Готовая версия:** Полностью функциональный бот уже запущен в Telegram по адресу [t.me/paydayitbot/start](https://t.me/paydayitbot/start) — можно пользоваться сразу или развернуть собственную приватную копию на своём сервере по инструкции ниже.

---

## Скриншоты

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/dashboard.webp" alt="Дашборд PayDayIT" width="260" /><br /><sub>Дашборд</sub></td>
    <td align="center"><img src="docs/screenshots/calendar.webp" alt="Календарь продлений PayDayIT" width="260" /><br /><sub>Календарь продлений</sub></td>
    <td align="center"><img src="docs/screenshots/add-service.webp" alt="Добавление сервиса" width="260" /><br /><sub>Добавление сервиса</sub></td>
  </tr>
</table>

## Возможности

- **Напоминания в Telegram**: автоматические уведомления за 30, 7 и 1 день до даты оплаты, а также в день списания, с быстрыми кнопками продления (`+1 мес` / `+1 год`) и переноса напоминания.
- **Дашборд Telegram Mini App**: сводка расходов, обзор статусов, список по месяцам, интерактивный календарь и архив неактивных сервисов.
- **Автопроверка доменов**: встроенный поиск дат окончания доменов через RDAP/WHOIS.
- **Мультивалютность**: поддержка 13 валют (`RUB`, `USD`, `EUR`, `GBP`, `TRY`, `KZT`, `BYN`, `AED`, `CNY`, `CHF`, `JPY`, `CAD`, `PLN`) с ежедневным обновлением курсов валют.
- **Интеграция с ИИ-агентами и MCP**: встроенный Streamable HTTP MCP-эндпоинт (`/mcp`), REST API (`/api/services`) и локальный stdio MCP-сервер (`mcp/`) с персональными токенами (`services:read` / `services:write`).
- **Двуязычный интерфейс**: полная поддержка русского и английского языков в боте и Mini App.
- **Без готовых бинарников**: всё собирается из исходного кода через Docker или Node.js.

## Архитектура

| Сервис | Стек | Назначение |
| :--- | :--- | :--- |
| `db` | PostgreSQL 19 (`alpine`) | Основная БД с Row-Level Security (RLS) и ролями с минимальными правами |
| `backend` | Node.js 26, Fastify, TypeScript | REST API и Streamable HTTP MCP-сервер (`/mcp`) |
| `worker` | Node.js 26, grammY | Telegram-бот, планировщик напоминаний и синхронизация курсов валют |
| `frontend` | Next.js 16 (static export), unprivileged Nginx | Веб-интерфейс Mini App в read-only контейнере |
| `mcp` | TypeScript, `@modelcontextprotocol/sdk` | Опциональный локальный stdio MCP-мост для десктопных ИИ-клиентов |

Все контейнеры по умолчанию слушают только `127.0.0.1` (`DB_PORT=5435`, `BACKEND_PORT=4005`, `FRONTEND_PORT=3005`) и работают за обратным прокси (Caddy или Nginx) с HTTPS.

## Требования

- Сервер Linux (Ubuntu/Debian/Alpine и др.) или macOS с архитектурой `x86_64` (`amd64`) или `arm64` (`aarch64`)
- Docker Engine 24+ и Docker Compose v2 (`docker compose`)
- Токен Telegram-бота от [@BotFather](https://t.me/BotFather)
- Два HTTPS-домена (или поддомена), направленных на ваш сервер (Telegram Mini Apps требуют валидный HTTPS):
  - Фронтенд (Mini App): например, `https://paydayit.example.com`
  - API и MCP: например, `https://api.paydayit.example.com`

## Быстрый старт (рекомендуется)

1. Клонируйте репозиторий:

```bash
git clone https://github.com/vldks/paydayit.git
cd paydayit
```

2. Проверьте окружение без изменения каких-либо настроек:

```bash
./scripts/install.sh --self-test
```

3. Запустите интерактивный установщик:

```bash
./scripts/install.sh
```

Что делает установщик:
- Проверяет ОС, архитектуру процессора, работу Docker, наличие Compose v2 и свободные локальные порты до внесения любых изменений.
- Создаёт `.env` с криптографически стойкими случайными паролями БД (`chmod 600 .env`).
- Собирает Docker-образы, запускает PostgreSQL, применяет миграции и поднимает `backend`, `worker`, `frontend`.
- Проверяет готовность `/api/ready` и фронтенда; при сбое автоматически откатывает контейнеры и резервную копию `.env`, не затрагивая данные БД.

## Ручная установка (Docker Compose)

1. Скопируйте `.env.example` в `.env` и заполните надёжные пароли, `TELEGRAM_BOT_TOKEN`, `WEBAPP_URL` и `API_URL`:

```bash
cp .env.example .env
chmod 600 .env
```

2. Соберите образы и запустите PostgreSQL:

```bash
docker compose build
docker compose up -d db
```

3. Примените миграции базы данных (обязательно при первом запуске и обновлениях):

```bash
docker compose --profile migrate run --rm migrate
```

4. Запустите остальные сервисы:

```bash
docker compose up -d backend worker frontend
```

5. Проверьте статус:

```bash
docker compose ps
curl -fsS http://127.0.0.1:4005/api/ready
```

## Настройка обратного прокси (HTTPS)

Готовые шаблоны конфигураций лежат в папке `deploy/`:

- **Caddy** (автоматический Let's Encrypt): [`deploy/Caddyfile.example`](deploy/Caddyfile.example)
- **Nginx**: [`deploy/nginx-reverse-proxy.conf.example`](deploy/nginx-reverse-proxy.conf.example)

## Настройка Telegram-бота

1. Откройте [@BotFather](https://t.me/BotFather) и создайте бота командой `/newbot`, чтобы получить `TELEGRAM_BOT_TOKEN`.
2. Укажите URL вашего Mini App (`WEBAPP_URL`, например `https://paydayit.example.com`) через `/setmenubutton`.
3. Отправьте `/start` вашему боту в Telegram и нажмите **Открыть Дашборд**.

## Подключение ИИ-агента (MCP и API)

Создайте персональный токен в Mini App в разделе **Настройки -> ИИ-агент / MCP и API**.

### Вариант 1: Streamable HTTP MCP (рекомендуется)

- **Endpoint**: `https://api.paydayit.example.com/mcp`
- **Заголовок**: `Authorization: Bearer <ваш-pdit-токен>`

### Вариант 2: Локальный stdio MCP-сервер

```bash
cd mcp
npm ci && npm run build
PAYDAYIT_API_URL="https://api.paydayit.example.com" \
PAYDAYIT_API_TOKEN="<ваш-pdit-токен>" \
node dist/index.js
```

Доступные инструменты MCP: `list_services`, `get_service`, `get_account_summary`, `lookup_domains`, `create_service`, `update_service`, `bulk_sync_domains`, `archive_service`, `unarchive_service`, `delete_service`.

## Локальная разработка и проверка

Требуется Node.js 26+:

```bash
npm run install:all
npm run verify
```

Команда `npm run verify` запускает ESLint фронтенда, сборку TypeScript для `backend`, `frontend` и `mcp`, а также модульные тесты `backend` и `mcp`.

## Безопасность

Подробное описание модели угроз, PostgreSQL RLS, ролей БД, хеширования токенов и порядка сообщения об уязвимостях приведено в [`SECURITY.md`](SECURITY.md).

## Частые вопросы (FAQ)

### Как работает авторизация? Хранит ли PayDayIT пароли?
Вход в Mini App выполняется через криптографически подписанный `initData` от Telegram (проверка HMAC-SHA256 с помощью `TELEGRAM_BOT_TOKEN`). Пароли пользователей не используются и не хранятся. Персональные токены для ИИ-агентов (`pdit_...`) хранятся в базе только в виде SHA-256 хешей.

### Хватит ли недорогого VPS для PayDayIT?
Да. У всех четырёх контейнеров заданы жёсткие лимиты памяти (`db`: 256 МБ, `backend`: 256 МБ, `worker`: 256 МБ, `frontend`: 64 МБ) — стек стабильно работает на VPS с 1 vCPU и 1 ГБ RAM.

### Отправляет ли сервис телеметрию или аналитику?
Нет. Исходящие сетевые запросы идут только к Telegram Bot API, публичному API курсов валют (ECB/Frankfurter) и серверам RDAP/WHOIS при явном сканировании доменов.

### Как сделать резервную копию базы данных?
Все данные хранятся в Docker-томе `paydayit_pgdata`. Для дампа выполните:

```bash
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-paydayit_admin}" "${POSTGRES_DB:-paydayit_db}" > backup.sql
```

### Как обновиться без потери данных?
Получите свежую версию кода и повторно запустите `./scripts/install.sh` (либо `docker compose build`, `docker compose --profile migrate run --rm migrate`, `docker compose up -d`). Не используйте флаг `-v` с `docker compose down`, чтобы не удалить том базы данных.

## Лицензия

Проект распространяется по лицензии **PolyForm Noncommercial License 1.0.0**. Полный текст приведён в файле [`LICENSE`](LICENSE).

Кратко: вы можете свободно использовать, устанавливать на свой сервер, изменять и распространять PayDayIT для личных, образовательных и любых некоммерческих целей без ограничений. Коммерческое использование данной лицензией не допускается.
