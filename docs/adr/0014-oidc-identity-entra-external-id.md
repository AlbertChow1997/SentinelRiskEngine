# ADR-0014: Provider-agnostic OIDC resource servers, with Microsoft Entra External ID in staging

| | |
|---|---|
| **Status** | Proposed — team sign-off required before the first implementation PR (RISK-111) |
| **Date** | 29 Nov 2026 |
| **Deciders** | Jiawei Zhou (owner: backend, gateway, infra); Jiajun Xiao (frontend sign-in) and Zheng Liu (`llm-insights`) must agree |
| **Related** | RISK-171 (this design change) · RISK-172 … RISK-180 · `TECH_DECISIONS.md` D07, D21, D22 · `DESIGN.md` §14 · amends ADR-0012 |

## Context

ADR slot 0014 was reserved for "Amazon Cognito as identity provider" (D07). It was never written, and no Cognito
resource exists: RISK-110 (`cognito` module) and RISK-111 (JWT validation) have not started. The contracts already
require Bearer JWTs (ADR-0012), but their descriptions name Cognito claims (`cognito:groups`, `token_use`).

The *Authentication & Authorization Change Brief* (owner, 29 Nov 2026) asks for standards-based identity rather than one
vendor's conventions, so the services work with any OpenID Connect issuer. It also asks for these additions:

- Microsoft Entra ID as the demo issuer
- OAuth 2.0 client credentials for machine callers
- HMAC request signing on merchant calls
- per-merchant isolation
- an auth audit log
- rate limiting
- a signup-risk endpoint

The repository differs from the brief's assumptions in several ways:

- Merchants call `payment-gateway` with `X-API-Key`; no HMAC signing exists yet.
- The Risk Engine is called by the gateway, not by merchants directly.
- The product needs merchant self-service sign-up as well as staff roles: `analyst`, `admin` and `developer`.

Forces:

- **Self-service sign-up:** a Microsoft Entra *workforce* tenant has no consumer-style self-service sign-up. Microsoft's
  customer-identity (CIAM) product is **Entra External ID** in an *external tenant*. It is free for the first
  50,000 monthly active users once the tenant is linked to an Azure subscription. Premium add-ons, such as SMS MFA, have
  no free tier. New sales of Azure AD B2C have stopped.
- **Secrets:** Microsoft's guidance prefers federated credentials (workload identity federation) or certificates over
  client secrets. Golden rule 3 forbids long-lived secrets in the repository.
- **Service-to-service authentication:** Q12 is still open: how the Risk Engine authenticates the gateway and
  `llm-insights` once its API requires a JWT.
- **Capacity:** each staging service runs as one task on a 2 GiB host (ADR-0017), and the project avoids paid add-ons
  such as ElastiCache.

## Options

1. **Cognito-specific integration (the previous plan)**
   - Pros: AWS-native and already costed.
   - Cons: groups arrive in a vendor-specific claim. Authorisation code would depend on Cognito conventions.
2. **Run our own authorization server (Spring Authorization Server or Keycloak)**
   - Pros: full control; works offline.
   - Cons: we would store passwords and run, patch and back up an IdP on a 2 GiB host. The brief rules this out.
3. **Provider-agnostic OIDC resource servers, with Entra External ID in staging (chosen)**
   - Pros: the services trust only standard OIDC discovery, JWKS, `iss`, `aud`, `exp`, `nbf` and a configurable roles
     claim. Entra External ID provides sign-up, sign-in, app roles and client credentials. Cognito stays a configuration
     example.
   - Cons: an Azure tenant becomes an external dependency of an AWS-hosted system, and teammates have a second portal to
     learn.
4. **Entra workforce tenant only**
   - Pros: closest to the brief's wording.
   - Cons: removes merchant self-service sign-up (`CLAUDE.md` §6).
5. **Two issuers: External ID for merchants, a workforce tenant for staff**
   - Pros: the most realistic enterprise split.
   - Cons: two issuers to trust, more configuration and more tests. Recorded as the production upgrade path.

## Decision

Choose option 3.

1. **Resource servers stay provider-agnostic.** `risk-engine` and `payment-gateway` use Spring Security's OAuth 2.0
   Resource Server (`spring-boot-starter-security-oauth2-resource-server` on Spring Boot 4); `llm-insights` uses an
   equivalent FastAPI dependency.
   - Each service validates the signature (JWKS by `kid`), issuer, audience, `exp` and `nbf`. With Entra it also
     checks the tenant (`tid`).
   - The roles claim, client-ID claim and subject claim are configuration. Entra defaults: `roles`, `azp`, `oid`.
   - No service has an "auth disabled" switch. Tests use Spring Security's `jwt()` post-processor or a locally
     generated key pair.
2. **Staging uses one Entra External ID external tenant** (option 3 above).
   - Merchants sign up through a self-service user flow (email and password, or email one-time passcode). The demo
     does not use SMS.
   - An admin assigns the **app roles** `Analyst`, `Admin` and `Developer` to staff users.
   - Applications receive the app roles `Merchant.Evaluate`, `Risk.Assess` and `Assessments.Read`.
   - Delegated (user) tokens must carry the scope `access_as_user`.
   - Application-only roles are accepted only when the token is app-only: optional claim `idtyp=app` and no `scp`.
3. **Machine callers use OAuth 2.0 client credentials without client secrets.**
   - **ECS tasks** (gateway → Risk Engine, `llm-insights` → Risk Engine) present an AWS-signed JWT from AWS IAM
     outbound identity federation (`sts:GetWebIdentityToken`, RS256) as a client assertion. An Entra **federated
     identity credential** trusts it.
   - **GitHub Actions** smoke tests use Entra's GitHub federated credential.
   - **Fallback:** a certificate (`private_key_jwt`) kept in SSM Parameter Store, used only if the RISK-173 spike
     shows the Free plan blocks outbound federation. Client secrets are not used.
4. **Merchant server calls to the gateway need a Bearer token and an HMAC signature.**
   - The token is a client-credentials token with role `Merchant.Evaluate`.
   - The signature uses HMAC-SHA256 with a key ID and a timestamp window.
   - The token's `azp` maps to a merchant through `merchant_clients`. `X-API-Key` is retired before the gateway
     contract freezes (H6).
   - This closes Q12, together with the service identities in point 3.
5. **Merchant web users** are linked to a merchant by their issuer and object ID on `POST /api/v1/merchants/me`.
   "Merchant" in the web app is a backend fact: a linked user without a staff role. It is not a token role, because
   External ID does not assign app roles at sign-up.
6. **Cognito stays documented** as a configuration example in `DESIGN.md` §14.9 only. Terraform creates no Cognito
   resources.

## Consequences

- **Easier:**
  - The services can move between issuers by configuration.
  - Q12 is answered with a standard pattern.
  - No client secret exists to leak or rotate.
  - The design matches the Microsoft identity platform guidance: app roles, v2 access tokens, `idtyp`, `oid` + `tid` as
    the user key, and workload identity federation.
- **Harder:**
  - An Azure subscription and External ID tenant must be set up and owned by Jiawei (manual portal steps in
    `DESIGN.md` §14.8).
  - The issuer string must be pinned from a real token: Microsoft Q&A reports `ciamlogin.com` versus
    `login.microsoftonline.com` mismatches.
  - Outbound identity federation on the AWS Free plan is unverified. Spike RISK-173 runs before anything depends on it.
- **Scope:** about 43 extra hours for Jiawei (`ROADMAP.md` §2). The holiday buffer is used for the first slice, and
  the signup-risk endpoint is the first item to cut.
- **Contracts:**
  - The Cognito wording and claim rules in three contracts are replaced (RISK-172).
  - `X-API-Key` is replaced on the gateway payment operations. This is a breaking change made before the contract
    freezes, handled as in ADR-0012.
- **Revisit if:** outbound federation and certificates both prove impractical, or External ID's free tier or features
  change, or the project moves to production. The production path is option 5, plus Continuous Access Evaluation.
