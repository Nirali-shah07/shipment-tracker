# Shipment Tracker API

Node.js API that tracks courier shipments for sellers. Built with **Express** and **PostgreSQL**.

## Why PostgreSQL

| Concern | Why Postgres fits |
| --- | --- |
| Idempotency | Unique composite key `(idempotency_key, seller_id)` prevents duplicate creates under retries/concurrency |
| Webhook ordering | Row-level `FOR UPDATE` + transactions make “never overwrite newer status” safe under concurrent webhooks |
| Seller isolation | Indexed filters on `seller_id` + `status` keep list queries efficient |
| Auditability | `shipment_events` records every webhook for debugging duplicates and out-of-order delivery |
| Domain shape | Shipments have a fixed schema and strong invariants (`payment_mode`, `status`) enforced at the DB layer |

## Features

1. **`POST /shipments`** — create a shipment (`BOOKED`); retries with the same `Idempotency-Key` return the original row.
2. **`GET /shipments`** — list with `status` filter + pagination; scoped to `x-seller-id`.
3. **`POST /webhooks/courier`** — apply courier status updates; duplicates and older `eventTime` values are ignored.

## Project structure

```text
src/
  config/           # env-driven configuration
  constants/        # status ranks / update decision rules
  controllers/      # HTTP layer
  db/               # pool, migrations
  middleware/       # seller header, validation, errors
  repositories/     # SQL access
  routes/
  services/         # business rules + transactions
  utils/
  validators/       # Joi schemas
  app.js            # Express app factory
  server.js         # process entrypoint
tests/
  unit/             # pure logic tests (no DB)
  integration/      # API + Postgres tests
```

## Prerequisites

- Node.js 18+
- Docker (recommended) **or** a local PostgreSQL 14+ instance

## Quick start

```bash
# 1) Install dependencies
npm install

# 2) Start Postgres
docker compose up -d

# 3) Configure env
cp .env.example .env

# 4) Run migrations
npm run migrate

# 5) Start API
npm run dev
```

API listens on `http://localhost:3000`.

Postgres is exposed on host port **55432** (to avoid conflicts with other local Postgres instances).

For tests, create a separate DB once:

```bash
docker compose exec postgres psql -U postgres -c "CREATE DATABASE shipment_tracker_test;"
```

```bash
npm test
```

## API reference

### Auth / tenancy

Seller identity is passed as:

```http
x-seller-id: seller-a
```

A seller can only list their own shipments. On create, `sellerId` in the body must match the header.

### Create shipment

```http
POST /shipments
Content-Type: application/json
x-seller-id: seller-a
Idempotency-Key: create-order-1001
```

```json
{
  "orderId": "ORD-1001",
  "sellerId": "seller-a",
  "courier": "Delhivery",
  "pincode": "400001",
  "paymentMode": "PREPAID"
}
```

`paymentMode`: `COD` | `PREPAID`  
Initial `status`: `BOOKED`  
Response: `201` on first create, `200` on idempotent replay.

### List shipments

```http
GET /shipments?status=BOOKED&page=1&limit=20
x-seller-id: seller-a
```

### Courier webhook

```http
POST /webhooks/courier
Content-Type: application/json
```

```json
{
  "shipmentId": "uuid",
  "status": "IN_TRANSIT",
  "eventTime": "2026-03-16T12:00:00.000Z"
}
```

Statuses: `BOOKED` | `IN_TRANSIT` | `DELIVERED` | `RTO`

Ordering rules:

1. Compare `eventTime` — an older event never overwrites a newer one.
2. Exact duplicates (`shipmentId` + `status` + `eventTime`) are acknowledged and ignored.
3. Equal timestamps use status rank as a tie-break (no regression).

### Health

```http
GET /health
```

## Assumptions

- `x-seller-id` is a stand-in for authenticated seller identity. JWT or session auth would replace this in production.
- `Idempotency-Key` is optional. When present, it is scoped per seller.
- The webhook endpoint is unauthenticated for this assignment. Production would verify a courier signature/HMAC.
- The primary conflict rule for status updates is **`eventTime`**: an older update must never overwrite a newer status.
- `DELIVERED` and `RTO` are both terminal ranks. A strictly newer event can still move state if the courier sends a correction.

## What is not finished

- JWT/API-key auth and courier webhook signature verification
- Rate limiting and an OpenAPI spec
- Background retry or dead-letter handling for failed downstream notifications

## One thing I would improve next

Add an explicit **status state machine** (allowed transitions) on top of `eventTime` ordering, plus courier webhook HMAC verification and structured request IDs for observability.

## Tech choices

- **Express** — HTTP framework
- **`pg` + SQL migrations** — explicit schema and queries
- **Joi** — request validation with clear 400 payloads
- **Jest + Supertest** — unit and HTTP integration coverage
- **Helmet / Morgan** — baseline hardening and request logging

## License

MIT
