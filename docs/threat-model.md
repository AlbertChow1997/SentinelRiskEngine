# Sentinel Pay — Threat model (STRIDE)

| | |
|---|---|
| **Status** | Skeleton. The first full pass is due with the authentication work (M3), and it is reviewed again in the ORR before release (M5) |
| **Method** | Microsoft SDL threat modelling with STRIDE: Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege |
| **Update when** | A PR adds an entry point, a data store or an external dependency — in that same PR |

## 1. Scope and assets

| Asset | Why it matters |
|---|---|
| Payment and ledger records | Integrity of money movements, even though the money is simulated |
| Risk decisions and audit trail | Must be attributable and tamper-evident |
| Merchant credentials: client registrations and HMAC signing keys (encrypted at rest; ADR-0014 replaces API keys) | Allow creating payments on a merchant's behalf |
| User identities and app roles (Entra External ID; ADR-0014, Proposed) | Control who can review, administer and inspect |
| Signup-risk records (domains, prefixes and keyed hashes only) | Must not become a store of raw emails, phone numbers or IPs |
| Auth audit events | Evidence for investigations; must not contain tokens |
| LLM prompts and responses | Must contain no personal data; reveal risk logic |
| AWS account and deploy pipeline | Full control of the environment and its cost |

Out of scope: real card data (never accepted — cards are test tokens), a production environment.

## 2. Trust boundaries and entry points

```text
Internet ──▶ CloudFront ──▶ [boundary: security group + secret header] ──▶ nginx ──▶ services on the EC2 host
Browser  ──▶ Entra External ID user flow (external issuer, outside AWS)
Merchant server / ECS task / GitHub Actions ──▶ [boundary: federated credential] ──▶ Entra token endpoint
GitHub Actions ──▶ [boundary: OIDC role] ──▶ AWS APIs
llm-insights ──▶ [boundary: instance role] ──▶ Bedrock
```

| # | Entry point | Authentication | Added in |
|---|---|---|---|
| EP1 | `POST/GET /api/v1/payments/**` | Bearer (`Merchant.Evaluate`) + HMAC signature, or a linked merchant user's token (ADR-0014; was `X-API-Key`) | M2, secured in M3 |
| EP2 | `/api/v1/ops/**`, analytics | JWT (`analyst` / `admin`) | M2, secured in M3 |
| EP3 | Risk Engine analyst APIs | JWT (`analyst` / `admin`); **none yet** for the RISK-116 stub (T18) | M1, secured in M3 |
| EP4 | `POST /api/v1/merchants/me`, `/api/v1/merchants/me/signing-keys`, `/api/v1/ops/merchant-clients` | Delegated JWT (merchant link) / `Admin` | M3 |
| EP5 | `/api/v1/insights/**`, `/api/v1/llm/**` | JWT (`analyst` / `developer` / `admin`) | M4 |
| EP6 | Kafka topics | Network-internal only | M2 |
| EP7 | Deploy pipeline | GitHub OIDC + environment approval | M0 |
| EP8 | SSM Session Manager | IAM | M0 |
| EP9 | `/actuator/health` and its liveness/readiness groups | None; status only, no component details | M0 (RISK-11) |
| EP10 | Cross-account VPC peering between hosts A, B and C (service ports 8000, 8001, 8080, 8081, 5432, 9092) | Network only: one port per flow from the peer host's `/32`; PostgreSQL per-service logins | M1–M2 (ADR-0017) |
| EP12 | `POST /api/v1/signup-assessments` (gateway edge → Risk Engine, private network) | Bearer (`Merchant.Evaluate`) + HMAC at the gateway; `Risk.Assess` at the Risk Engine | M1–M3 (ADR-0014) |
| EP13 | `GET /api/v1/auth-audit-events`, `GET /api/v1/ops/auth-audit-events` | JWT (`Admin`) | M1–M3 (ADR-0014) |
| EP14 | Entra federated identity credentials (AWS outbound federation issuers, GitHub OIDC) | Exact issuer, subject and audience match | M1–M2 (RISK-173) |
| EP11 | Cross-account ECR pulls and per-account OIDC deploy roles | IAM: repository policies per account; roles trust only this repository's `staging` environment | M1 (ADR-0017) |

## 3. Threats and mitigations

Seed entries from the design. Each row needs an owner and a status once the component exists.

| ID | STRIDE | Threat | Mitigation | Status |
|---|---|---|---|---|
| T01 | Spoofing | A request reaches the origin without passing through CloudFront | Security group limited to the CloudFront prefix list; nginx rejects requests without the secret header | Planned (M0) |
| T02 | Spoofing | Forged or expired JWT | Signature (JWKS by `kid`), `iss` (pinned), `tid`, `aud`, `exp`, `nbf` validated in every backend; ID tokens rejected by audience | Planned (M1 Risk Engine, M3 gateway) |
| T03 | Spoofing | Stolen merchant credential | No static API key: short-lived client-credentials token **and** HMAC signature required; signing secrets shown once, encrypted at rest, two-key rotation; the key must belong to the token's merchant | Planned (M3) |
| T04 | Tampering | Replayed or altered payment request | `Idempotency-Key` with a request hash; state machine rejects invalid transitions | Planned (M2) |
| T05 | Tampering | Forged event on a Kafka topic | Broker reachable only inside the host; consumers validate the envelope and dedupe on `eventId` | Planned (M2) |
| T06 | Repudiation | An analyst denies a review decision | Reviewer taken from the JWT; append-only audit events | Planned (M3) |
| T07 | Information disclosure | A merchant reads another merchant's data | Every query scoped by merchant; cross-tenant access returns 404 | Planned (M2–M3) |
| T08 | Information disclosure | Personal data leaks into LLM prompts or logs | Prompt input built from a field allow-list; prompts and responses never logged | Planned (M4) |
| T09 | Information disclosure | Traffic between CloudFront and the origin is read in transit | Accepted risk for staging (ADR-0007); path stays on the AWS network edge; no real personal or card data exists | Accepted |
| T10 | Information disclosure | Secrets committed to Git or baked into images | SSM Parameter Store, `.env.example` only, CodeQL, Trivy, review | In place (process) |
| T11 | Denial of service | Public endpoints flooded; LLM cost driven up | CloudFront in front; LLM calls are triggered only by internal events and capped by a daily budget | Planned (M0, M4) |
| T12 | Denial of service | AWS bill run up | Budgets alerts, scheduled stop, resource tags | Planned (M0) |
| T13 | Elevation of privilege | A user grants themself a role | Roles are Entra app roles assigned only by an admin; backends trust only the signed claim | Planned (M3) |
| T14 | Elevation of privilege | Prompt injection through transaction fields makes the LLM output misleading text | Output schema validation; the LLM is advisory and cannot act; fields are typed and length-limited before rendering | Planned (M4) |
| T15 | Elevation of privilege | A compromised workflow deploys to AWS | OIDC role limited to this repository and branch; environment approval gate; least-privilege IAM policy | Planned (M0) |
| T16 | Information disclosure | Actuator leaks environment variables or configuration | Only health exposed; details disabled; HTTP test verifies `/actuator/env` is unavailable | Implemented (RISK-11) |
| T17 | Tampering | Caller-controlled request IDs inject log content or leak into another request | Restrict to 1–64 safe ASCII characters; generate a UUID otherwise; restore MDC in `finally`; do not log payloads | Implemented (RISK-11) |
| T18 | Elevation of privilege | The RISK-116 `POST /api/v1/risk-assessments` stub is reachable without a JWT through CloudFront until RISK-111 (now in the holiday slice; the endpoint will require `Risk.Assess`) | Temporary, accepted for staging: the stub stores nothing, reads no data, calls nothing, returns a fixed APPROVE for the caller's own input, and validates every field (nginx caps the body at 1 MB). RISK-111 must add JWT validation before RISK-13/17 make the endpoint persist or read assessments | Accepted until RISK-111 |
| T19 | Information disclosure / Tampering | Traffic between the three hosts (HTTP, Kafka `PLAINTEXT`, PostgreSQL without TLS) is read or altered | Confined to peered VPCs; security groups allow one port per flow from the peer `/32`; no internet path to hosts A and C; no real personal or card data. Mandatory TLS/`SASL_SSL` if the public fallback is used | Accepted for staging (ADR-0017) |
| T20 | Elevation of privilege | A compromised teammate account or deploy role reaches another account | Peering admits only listed ports; each OIDC role can deploy only its own cluster; ECR policies grant pull, not push; database logins reach only their own database; no shared AWS credentials | Planned (RISK-165, RISK-167) |
| T21 | Information disclosure | A database credential leaks while being handed to another account | Generated in the consuming account's SSM; handed over by a password manager's one-time share; never GitHub, chat or email; rotate after any doubt | Planned (RISK-170) |
| T22 | Spoofing / Elevation | A user's delegated token is used where an app-only role is required, or the reverse | Application roles accepted only with `idtyp=app` and no `scp`; user roles only with `scp` containing `access_as_user`; negative tests | Planned (RISK-111) |
| T23 | Tampering / Spoofing | A captured merchant request is replayed or altered | HMAC over method, path, timestamp, idempotency key and body hash; ±300 s window; seen-signature cache; `Idempotency-Key` | Planned (RISK-177) |
| T24 | Spoofing | A service or CI credential leaks | No client secrets exist: federated credentials with exact issuer/subject/audience; minutes-long assertions; certificate fallback rotated before expiry | Planned (RISK-173, RISK-178) |
| T25 | Denial of service | Credential stuffing or token floods exhaust a service or the audit table | IP block after repeated failures before token work; per-client/IP buckets; audit rows collapsed per IP and reason; 429 + `Retry-After` | Planned (RISK-174, RISK-175) |
| T26 | Information disclosure | Signup-risk inputs (email, phone, IP) leak through storage, logs or events | Raw values used in memory only; stored as domain, prefix and keyed hash (pepper in SSM); never logged or published | Planned (RISK-176) |
| T27 | Spoofing | An attacker-controlled issuer or a token from another tenant is accepted | Single configured issuer pinned from a real token; `tid` check; JWKS fetched only from the configured discovery document | Planned (RISK-111, RISK-173) |
| T28 | Information disclosure | Tokens, assertions or `Authorization` headers end up in logs | Log context holds only `client_id` and subject; a test fails if output contains a JWT or `Authorization` value | Planned (RISK-111) |

## 4. Review log

| Date | Change | Reviewer |
|---|---|---|
| 11 Nov 2026 | Skeleton created with seed threats from `DESIGN.md` | — |
| 16 Nov 2026 | RISK-11 adds health-only HTTP entry point and request-ID safeguards | Pending teammate review |
| 23 Nov 2026 | RISK-116 adds the unauthenticated assessment stub (T18, accepted until RISK-111) | Pending teammate review |
| 23 Nov 2026 | ADR-0017: three hosts in three accounts; EP10, EP11, T19–T21 | Pending Jiajun and Zheng |
| 29 Nov 2026 | ADR-0014 (Proposed): Entra External ID, Bearer + HMAC merchant calls, federated service credentials, signup-risk and audit endpoints; EP1/EP4 updated, EP12–EP14 and T22–T28 added | Pending Jiajun and Zheng |
