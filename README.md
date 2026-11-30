# Supplier Order & Procurement Tracker

A role-based REST API for managing suppliers and purchase orders: three
JWT-authenticated roles (Admin, Buyer, Supplier) with different permissions,
a purchase-order status workflow, paginated/filterable list endpoints, S3
invoice uploads, and CloudWatch logging.

## Features

- **Data models (Mongoose):** `User`, `Supplier`, `PurchaseOrder` — see `src/models/`.
- **JWT auth, three roles:** register/login issue a signed JWT; `requireAuth` +
  `requireRole` middleware gate every route. Admin manages suppliers and can
  do anything; Buyers create/manage orders; Suppliers are scoped to their own
  orders only (enforced server-side, not just hidden in the UI).
- **Order workflow:** `Pending → Approved → Shipped → Delivered` (or
  `Cancelled`), with each transition restricted to specific roles — e.g. only
  the owning Supplier (or an Admin) can mark an order `Shipped`. See
  `src/services/orderWorkflow.js`.
- **Pagination + filtering:** `GET /api/orders` and `GET /api/suppliers`
  support `page`, `limit`, and filters (`status`, `supplier`, `buyer`,
  `dateFrom`/`dateTo`, text search).
- **Invoice uploads:** `POST /api/orders/:id/invoice` streams a multipart
  file straight to S3 via `@aws-sdk/client-s3` (no temp files on disk).
- **Logging:** Winston logs to the console always, and additionally to
  CloudWatch Logs when `CLOUDWATCH_LOG_GROUP` is set (i.e. in production).
- **Tests:** Jest + Supertest, run against a real `mongod` spun up per test
  run by `mongodb-memory-server` — not mocks of Mongoose itself.
- **Postman collection:** `postman/procurement-tracker.postman_collection.json`
  — runnable top-to-bottom; each setup request captures tokens/ids into
  collection variables for the requests after it.

## Quick start

```bash
npm install
cp .env.example .env   # set MONGO_URI and JWT_SECRET at minimum
npm start
```

Needs a MongoDB instance reachable at `MONGO_URI` (local `mongod`, Docker, or
Atlas). `npm test` doesn't need one — it starts its own ephemeral instance.

## API overview

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/register` | public |
| POST | `/api/auth/login` | public |
| GET | `/api/suppliers` | Admin, Buyer |
| POST | `/api/suppliers` | Admin |
| GET/PUT/DELETE | `/api/suppliers/:id` | Admin (GET also: the Supplier themself) |
| GET | `/api/orders` | any role (Supplier is auto-scoped to their own) |
| POST | `/api/orders` | Admin, Buyer |
| GET/PUT | `/api/orders/:id` | any role (ownership-checked for Supplier) |
| PATCH | `/api/orders/:id/status` | role- and transition-dependent, see above |
| POST | `/api/orders/:id/invoice` | Admin, Buyer, or the owning Supplier |
| DELETE | `/api/orders/:id` | Admin |

## Testing

```bash
npm test
```

## Deployment

See `deploy/README.md` for a full walkthrough: EC2 (free tier), S3 for
invoices, CloudWatch for logs, systemd + nginx.
