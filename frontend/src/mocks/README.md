# MSW mock inventory

The frontend was built before the backend services ran. Every API call the browser makes is
answered by a mock in this folder when `VITE_USE_MOCKS=true` (development) and in every test.
This page is for the **backend owners**: it lists each mocked operation, what the mock does, and
what the frontend relies on, so you can check that your real endpoint behaves the same way and the
mock can be switched off.

- Mocks follow `contracts/*.yaml`, and types come only from the generated schema files.
- `contractCoverage.test.ts` fails if a mock answers an operation that is not in a contract, if a
  browser-facing contract operation has no mock, or if a mocked operation is missing from the
  tables below.
- The ML scorer is not mocked: only the risk engine calls it.

## Switching a service from the mock to the real API

1. Run the service locally on its port (risk-engine 8081, payment-gateway 8080, llm-insights 8001),
   or point the dev proxy at it with `RISK_ENGINE_URL`, `GATEWAY_URL` or `LLM_INSIGHTS_URL`.
2. Start the frontend with `VITE_USE_MOCKS=false npm run dev` (the default in `.env.example`).
   `/api` then goes through the dev proxy (`api-proxy.ts`), which routes like the staging nginx.
3. Walk through the screens in the "Used by" column and compare with the "Frontend relies on"
   notes. If something differs, fix the service or raise an issue; don't change the mock alone.

Mocks are all-or-nothing today: one service can't be real while the others stay mocked. Ask
@jiajunxiao-work if you need that (a per-service switch is a small change).

## Shared behaviour

| Topic | Mock | Real API must |
|---|---|---|
| Auth | **Accepts every request.** No `Authorization` or `X-API-Key` check, no 401/403. | Validate the Cognito JWT and roles (root `CLAUDE.md` §6). The app signs the user out on 401 and shows a 403 page for missing roles. |
| Errors | RFC 9457 Problem Details with `application/problem+json`; 400 as `ValidationProblem` with `errors` keyed by request field. | Same shape. The forms put `errors.<field>` under that field and show `detail` otherwise; 409 `code` values are read (see below). |
| Paging | 0-based `page`, `size` (max 100), `page.totalElements` and `page.totalPages`. | Same. |
| Data | Fixed seed, about 50 assessments anchored at page load (tests: `2026-11-27T12:00:00Z`). Pseudonymous IDs `cust-001`…`cust-020`, `merch-001`…`merch-003`; no card numbers. | Seed data should use the same ID style so screenshots and e2e scenarios match. |
| State | In memory; a page reload starts again from the fixtures. | Persist. |

## Risk engine: `handlers.ts` (owner @AlbertChow1997)

Contract: `contracts/openapi-risk-engine-v1.yaml`. New assessments are scored by `riskModel.ts`
(rule table of DESIGN.md §7.3, score model §4.4, REVIEW from 40, DECLINE from 70). It is a stand-in,
not a fraud model.

| Method | Path | Used by | Mock behaviour | Frontend relies on |
|---|---|---|---|---|
| `GET` | `/api/health` | "Demo environment is sleeping" banner (RISK-127) | Always `{ "status": "UP" }`. | nginx rewrites it to `/actuator/health`; any non-answer within the timeout shows the banner. |
| `POST` | `/api/v1/risk-assessments` | Simulator | Validates like Bean Validation; scores with `riskModel.ts`; same `transactionId` + same body → 200 replay, different body → 409 `IDEMPOTENCY_CONFLICT`. Blocklisted IDs get a hard-stop `BLOCKLISTED_CUSTOMER` / `BLOCKLISTED_MERCHANT`. | 400 field names match the request fields; 409 `code` `IDEMPOTENCY_CONFLICT`. |
| `GET` | `/api/v1/risk-assessments` | Assessments list, review queue, product home | Filters `decision`, `status`, `customerId`, `minScore`, `from`, `to`; `sort` = `assessedAt`, `riskScore` or `amount` with `,asc`/`,desc`; default newest first. | Same filter names; the review queue uses `status=PENDING_REVIEW`; the home tile reads `page.totalElements`. |
| `GET` | `/api/v1/risk-assessments/{assessmentId}` | Assessment detail, review dialog | 404 Problem Details for an unknown ID. | `ruleHits`, `mlFactors`, `review` as in the contract. |
| `GET` | `/api/v1/risk-assessments/{assessmentId}/audit-events` | Assessment detail timeline | Derived from the assessment: `ASSESSED`, then `REVIEWED` when reviewed. | Oldest first. |
| `POST` | `/api/v1/risk-assessments/{assessmentId}/review` | Review dialog | 400 without `decision`/`reviewer`; 409 `INVALID_STATUS_TRANSITION` when not `PENDING_REVIEW`; sets `finalDecision` and `review`. | `reviewer` is the signed-in Cognito username; the 409 `code` shows "someone else reviewed it". |
| `GET` | `/api/v1/stats/summary` | Analytics dashboard | `from` inclusive, `to` exclusive. **Without them it summarises every fixture** (the real API defaults to the last 24 hours). | The dashboard always sends `from` and `to`. |
| `GET` | `/api/v1/blocklist` | Blocklist page | Seeded with `cust-blocked-001`, `merch-blocked-001`, `cust-blocked-002`; optional `type` filter. | A plain array, as in the contract. |
| `POST` | `/api/v1/blocklist` | Blocklist page | 201 with `Location`; 400 for a bad `type` or `value`; 409 `DUPLICATE_ENTRY` for the same type + value. A new entry applies to the next mock assessment. | 409 `detail` is shown to the analyst (the contract names no `code`; please use `DUPLICATE_ENTRY` or tell us). |
| `DELETE` | `/api/v1/blocklist/{entryId}` | Blocklist page | 204, or 404 for an unknown ID. | 404 is treated as "already removed". |

Seed hand-off: the simulator's "Blocklisted customer" preset uses `cust-blocked-001`; RISK-20's
seed data should block it too.

## Payment gateway: `gatewayHandlers.ts` (owner @AlbertChow1997)

Contract: `contracts/openapi-payment-gateway-v1.yaml`. Fixtures (`fixtures/payments.ts`): one
payment per assessment, following its decision (approve → authorised and captured, some manual
captures and refunds; review → held, then captured or declined after review; decline → declined),
with balanced ledger journals.

| Method | Path | Used by | Mock behaviour | Frontend relies on |
|---|---|---|---|---|
| `GET` | `/api/v1/ops/payments` | Payments list (analysts) | Filters `status`, `merchantId`, `customerId`; newest first. | Same filter names. |
| `GET` | `/api/v1/ops/payments/{paymentId}` | Payment detail | `statusHistory`, `refunds`, `ledgerEntries`; 404 Problem Details. | Every line of one journal shares `journalId`, so debits and credits can be grouped and checked in cents. |
| `GET` | `/api/v1/ops/stats/summary` | Not used by a screen yet | Default window: the last 24 hours. Volumes per currency. | — |
| `POST` | `/api/v1/merchants/me` | Product home (first visit of a merchant) | 201 the first time, then 200; always `merch-001`. | Idempotent on the JWT `sub` (RISK-112). |
| `GET` | `/api/v1/payments` | Product home, merchant dashboard | Only `merch-001`'s payments; `size` up to 100. | Scoped to the caller's merchant. The dashboard counts from the latest 100 because there is no merchant stats endpoint. |
| `GET` | `/api/v1/payments/{paymentId}` | Demo checkout | 404 for another merchant's payment. | Cross-tenant access is a 404 (root `CLAUDE.md` §6). |
| `POST` | `/api/v1/payments` | Demo checkout | Needs `Idempotency-Key`: same key + body → same answer with `Idempotent-Replayed: true`, changed body → 409 `IDEMPOTENCY_KEY_REUSED`. **Risk stand-in: 5,000 or more is held for review**; test tokens pick the outcome (`tok_insufficient_funds`, `tok_card_declined`, `tok_expired_card`, `tok_acquirer_timeout`). | The replay header and the 409 code. |
| `POST` | `/api/v1/payments/{paymentId}/capture` | Demo checkout | Idempotency as above; 409 `INVALID_PAYMENT_STATE` or `CAPTURE_EXCEEDS_AUTHORIZED`. | Those `code` values. |
| `POST` | `/api/v1/payments/{paymentId}/cancel` | Demo checkout | Idempotency as above; 409 `INVALID_PAYMENT_STATE`. | Same. |
| `POST` | `/api/v1/payments/{paymentId}/refunds` | Demo checkout | Idempotency as above; 409 `INVALID_PAYMENT_STATE` or `REFUND_EXCEEDS_CAPTURED`. | Same. |

Open question (draft issue RISK-171): the merchant endpoints accept only `X-API-Key` in the
contract, so the web pages send a local test key from `VITE_DEMO_MERCHANT_KEY`. DESIGN.md §14.4
says web requests carry the JWT; the mock doesn't check either.

## LLM insights: `llmHandlers.ts` (proposed owner @zliu-59)

Contract: `contracts/openapi-llm-insights-v1.yaml`. Invocations (`fixtures/invocations.ts`) are
derived from the assessment fixtures: every REVIEW case and one in four of the others, so each
insight links to a real assessment. Summaries are built from the case's own amount, score, rule
hits and ML factors. Some rows are `INVALID_OUTPUT` or `ERROR`; models are `stub-v1` and
`bedrock:claude-haiku-5-5`.

| Method | Path | Used by | Mock behaviour | Frontend relies on |
|---|---|---|---|---|
| `GET` | `/api/v1/insights/{assessmentId}` | AI summary on assessment detail and review dialog | 404 when there is no successful insight; 400 for a non-UUID. | **404 means "no summary yet"**, a normal state. Any other failure is shown as "unavailable" and never blocks the page. |
| `GET` | `/api/v1/llm/invocations` | LLM Console table | Filters `status`, `model`, `promptVersion`, `assessmentId`, `from`, `to`; 400 for a bad window, page or status. | Same filter names. |
| `GET` | `/api/v1/llm/invocations/{id}` | Invocation detail | Rendered prompt, raw response, parsed output, validation errors, feedback; 404. | `validationErrors` as in the contract. |
| `GET` | `/api/v1/llm/stats` | LLM Console overview | Window from `from`/`to`; rates, p50/p95 latency, tokens, cost, breakdowns, feedback ratio. | Rates as `NullableRatio` (0–1, `null` with no calls). |
| `POST` | `/api/v1/llm/invocations/{id}/feedback` | Thumbs up/down on the AI summary | 400 for a bad `rating` or a comment over 1,000 characters; 409 for a non-SUCCESS invocation. `userId` is `analyst-sub-mock`. | The user ID comes from the JWT, not the body. A comment is sent as a second feedback record. |
