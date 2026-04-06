# Finance Dashboard API

Backend for a finance dashboard: **users & roles**, **financial entries** (income/expense), **JWT auth**, **RBAC**, and **aggregated analytics** for charts and summaries.

## Stack

- **Node.js** + **TypeScript** + **Express**
- **Prisma** + **SQLite** (local dev)
- **Zod** (request validation), **bcryptjs** (passwords), **jsonwebtoken** (JWT)

## Prerequisites

- **Node.js** 20+ (LTS recommended)
- **npm**

## Setup

```bash
git clone <your-repo-url>
cd finance-dashboard-api
npm install
cp .env.example .env
# Edit .env if needed (JWT_SECRET should be non-trivial for real use)
npx prisma migrate dev
npm run db:seed
npm run dev
```

The API listens on **http://localhost:4000** (or the `PORT` in `.env`).

**Production-style run:**

```bash
npm run build
npm start
```

## Environment variables

| Variable       | Description                          |
|----------------|--------------------------------------|
| `DATABASE_URL` | SQLite file URL (default in `.env.example`) |
| `JWT_SECRET`   | Secret for signing JWTs (required)   |
| `PORT`         | HTTP port (default `4000`)           |

## Demo accounts (after seed)

All accounts use password **`demo1234`**.

| Email                 | Role             | Typical use                          |
|-----------------------|------------------|--------------------------------------|
| `admin@demo.local`    | `ADMIN`          | Full access, user management         |
| `manager@demo.local`  | `FINANCE_MANAGER`| Org-wide entries + analytics         |
| `analyst@demo.local`  | `ANALYST`        | All records + insights; own entry CRUD |
| `viewer@demo.local`   | `VIEWER`         | Dashboard summary only (scoped)      |

## Authentication

1. `POST /api/auth/login` with JSON `{ "email", "password" }`.
2. Use the returned **`token`** on protected routes:

   `Authorization: Bearer <token>`

Tokens expire after **8 hours** (see `authService`).

## Roles & access (summary)

- **VIEWER** — `GET /api/analytics/summary` only (data scoped to that user). **No** `/api/entries` access.
- **ANALYST** — Read all entries, full analytics; create/update/delete **own** entries.
- **FINANCE_MANAGER** — Org-wide entry CRUD + full analytics; **no** user admin.
- **ADMIN** — Everything, including `GET/POST/PATCH` under `/api/users`.

## API reference

Base URL: `http://localhost:4000`

### Health

| Method | Path      | Auth | Description        |
|--------|-----------|------|--------------------|
| GET    | `/health` | No   | Liveness check     |

### Auth

| Method | Path            | Auth | Description                    |
|--------|-----------------|------|--------------------------------|
| POST   | `/api/auth/login` | No | Login; returns `token` + `user` |
| GET    | `/api/auth/me`  | Bearer | Current user profile       |

### Financial entries

All routes require **Bearer** token.

| Method | Path               | Description |
|--------|--------------------|-------------|
| GET    | `/api/entries`     | List with filters (see query params) |
| GET    | `/api/entries/:id` | Get one (404 if not found or not allowed) |
| POST   | `/api/entries`     | Create entry |
| PATCH  | `/api/entries/:id` | Partial update |
| DELETE | `/api/entries/:id` | Delete (204 on success) |

**List query params (optional):**

- `page`, `pageSize` (capped server-side)
- `category`, `type` (`INCOME` | `EXPENSE`)
- `from`, `to` — filter `occurredAt` (ISO date strings)
- `userId` — only for roles that can read all entries

**Create / update body (JSON):**

- `type`: `INCOME` | `EXPENSE` (required on create)
- `amount`: positive number
- `currency`: optional string (default `USD`)
- `category`: string
- `description`: optional string or `null`
- `occurredAt`: ISO 8601 datetime string (e.g. `2026-04-01T12:00:00.000Z`)
- `userId`: optional on create; only roles that may write for others can set it

### Analytics

| Method | Path                     | Auth   | Description |
|--------|--------------------------|--------|-------------|
| GET    | `/api/analytics/summary` | Bearer | Dashboard aggregates |

**Query params (optional):**

- `from`, `to` — date range on `occurredAt`
- `recentLimit` — `1`–`50`, default `10` (length of `recentActivity`)

**Response shape (high level):**

- `totals` — `income`, `expense`, `net`, `entryCount`
- `byCategory` — `{ category, type, sum }[]`
- `byMonth` — `{ month, income, expense }[]`
- `byWeek` — `{ week, income, expense }[]` (ISO week key, e.g. `2026-W14`)
- `recentActivity` — recent entries with basic fields + `user` summary

Scope: **VIEWER** sees only their data; roles with full analytics see org-wide data.

### Users (admin)

All routes require **Bearer** + **`USERS_MANAGE`** (effectively **ADMIN**).

| Method | Path                    | Description |
|--------|-------------------------|-------------|
| GET    | `/api/users`            | List users (no password hashes) |
| POST   | `/api/users`            | Create user (`email`, `password` min 8, `name`, `role`) |
| PATCH  | `/api/users/:id/role`   | Body: `{ "role": "ADMIN" \| ... }` |
| PATCH  | `/api/users/:id/active` | Body: `{ "isActive": true \| false }` |

## curl examples

Replace `TOKEN` with the value from login.

**Health**

```bash
curl -s http://localhost:4000/health
```

**Login**

```bash
curl -s -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.local","password":"demo1234"}'
```

**Save token (bash)**

```bash
export TOKEN="$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.local","password":"demo1234"}' \
  | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).token")"
```

**Current user**

```bash
curl -s http://localhost:4000/api/auth/me \
  -H "Authorization: Bearer $TOKEN"
```

**List entries (first page)**

```bash
curl -s "http://localhost:4000/api/entries?page=1&pageSize=10" \
  -H "Authorization: Bearer $TOKEN"
```

**Create entry**

```bash
curl -s -X POST http://localhost:4000/api/entries \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "EXPENSE",
    "amount": 42.5,
    "category": "Software",
    "description": "Demo line item",
    "occurredAt": "2026-04-01T10:00:00.000Z"
  }'
```

**Dashboard summary**

```bash
curl -s "http://localhost:4000/api/analytics/summary?recentLimit=5" \
  -H "Authorization: Bearer $TOKEN"
```

**List users (admin only)**

```bash
curl -s http://localhost:4000/api/users \
  -H "Authorization: Bearer $TOKEN"
```

## Error responses

- **400** — Validation failed (often `{ "error": { ... zod flatten ... } }`)
- **401** — Missing/invalid token, inactive user, or stale token vs DB role
- **403** — Authenticated but not allowed (RBAC)
- **404** — Unknown route (`{ "error": "Not found" }`) or missing resource
- **409** — Duplicate email on user create
- **500** — Unhandled server error (`{ "error": "Internal server error" }`)

## Project layout

```
src/
  index.ts          # HTTP server entry
  app.ts            # Express app + routes + error handling
  config/           # Env loading
  routes/           # HTTP handlers (thin)
  services/         # Business logic + Prisma calls
  middleware/       # JWT auth, permission checks
  lib/              # Prisma client, permissions map, helpers
prisma/
  schema.prisma     # Data model
  migrations/       # SQL migrations
  seed.cjs          # Demo users + sample entries
```

## Assumptions

- **Single-tenant** org: all “global” analytics are over the whole database, not separate tenants.
- **SQLite** is sufficient for the assignment and local demos; production would likely use Postgres and connection pooling.
- **Roles are enum-backed** in the DB; fine-grained per-user overrides are out of scope.
- **VIEWER** is intentionally limited to **summary APIs** only (no entry CRUD/list), to match “dashboard-only” access.

## Tradeoffs

- **JWT in Authorization header** — simple and stateless; revoked sessions are not instant unless you add a blocklist or very short TTL (current TTL is a pragmatic balance for a demo).
- **Permission checks in middleware and services** — some duplication, but services enforce row-level rules (own vs all) even if a route changes.
- **Aggregates load matching rows for trends** — acceptable for small/medium SQLite datasets; at scale you’d use SQL aggregations only, materialized views, or a warehouse.
- **`dist/` is gitignored** — reviewers run `npm run build` or use `npm run dev` (which compiles via `tsx` from `src/`).

## Scripts

| Script            | Command              |
|-------------------|----------------------|
| Dev server        | `npm run dev`        |
| Build             | `npm run build`      |
| Start (after build)| `npm start`         |
| Prisma generate   | `npm run db:generate`|
| Migrate (dev)     | `npm run db:migrate` |
| Seed              | `npm run db:seed`    |

---

If anything fails after clone, confirm **Node version**, that `.env` exists, and that `npx prisma migrate dev` completed without errors before seeding.
