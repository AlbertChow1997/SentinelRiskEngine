# CLAUDE.md — Frontend (`frontend/`)

Read the root `CLAUDE.md` first; this file only adds what is specific to this folder.
Owner: Jiajun Xiao. Design: `docs/DESIGN.md` §8 (§8.8 takes precedence for routes). Root `CLAUDE.md` §5 holds the same information architecture.

**This folder belongs to Jiajun.** Change it only when the user explicitly asks, and always through a PR that Jiajun reviews.

## Status

Scaffolded (RISK-30). The UI kit is decided in ADR-0010: design tokens live in `src/styles/index.css`, shadcn/ui components in `src/components/ui/`, and every component has a Storybook story.

API layer (RISK-31):

- `src/api/generated/*.ts` is generated from the risk engine, gateway and LLM insights contracts. Never edit it; run `npm run generate:api` after a contract change. `api-codegen.test.ts` fails when the files drift from `contracts/`.
- `src/api/client.ts` holds one `openapi-fetch` client per service (same origin, `X-Request-Id` on every call); `src/api/types.ts` gives short names to the generated schemas.
- `openapi-typescript` 7 declares a TypeScript 5 peer. `package.json` `overrides` lets it use our TypeScript 6; generation and the drift test prove it works. Remove the override once a release supports TypeScript 6.
- `src/mocks/` is the MSW mock risk engine: about 50 seeded fixtures and handlers that page, filter, sort and answer 404/409 like the contract. Tests call `startMockServer()` from `src/test/mockServer.ts`.
- `src/mocks/llmHandlers.ts` mocks llm-insights (RISK-128): invocations are derived from the same assessment fixtures (every REVIEW case, one in four of the others), so each insight links to a real assessment; `createInvocationFixtures` covers SUCCESS, INVALID_OUTPUT and ERROR.
- **`src/mocks/README.md` is the mock inventory for the backend owners**: every mocked operation, what the mock does, and what the frontend relies on. Add a row whenever you add or change a mock; `contractCoverage.test.ts` fails if a mock is not in a contract, a browser-facing contract operation has no mock, or a mock is missing from the inventory.
- The fixtures are spread over about 31 hours before an anchor time: tests use the fixed `FIXTURES_NOW`, the browser uses the current time so the dashboard's 24 h and 7 d windows always hold data.

Sign-in (RISK-124): `src/auth/`. `useSession()` gives the session, `signIn` and `signOut`; `RequireAuth` guards routes by role; `renderRoute(path, { roles })` renders signed in (default `analyst` + `developer`) or signed out (`roles: null`). Cognito is used only when the three `VITE_COGNITO_*` variables are set; otherwise demo sign-in.

## Stack

- React 19, TypeScript strict, Vite, React Router, TanStack Query.
- API types generated from `contracts/` with `openapi-typescript`; calls through `openapi-fetch`.
- UI kit (ADR-0010): Tailwind CSS v4 with our own design tokens (CSS variables), shadcn/ui components on Radix primitives in `src/components/ui/`, Motion (formerly Framer Motion) for animation, TanStack Table (+ TanStack Virtual) for tables. No MUI.
- Storybook is the component catalogue; axe checks accessibility on stories and in Playwright.
- React Hook Form + Zod, MSW for mocks.
- Charts: simple bar charts and histograms are plain HTML/CSS in `src/components/charts/` (Proposed in RISK-36); Recharts (ADR-0010) for charts that need more, such as time series.
- Auth: `react-oidc-context` / `oidc-client-ts`, Authorization Code + PKCE against Cognito.
- Vitest + React Testing Library; Playwright for end-to-end UI tests; ESLint + Prettier.
- **Check React 19, Vite and router APIs against official docs or `package.json`.** AI tools often produce older React patterns.

## Commands

```bash
npm ci
npm run dev                  # http://localhost:5173; /api routed like the staging nginx origin (api-proxy.ts)
npm run lint
npm run typecheck
npm test -- --run            # Vitest
npm run build
npm run generate:api         # regenerate src/api/generated from ../contracts/*.yaml
VITE_USE_MOCKS=true npm run dev   # serve /api from the MSW mocks instead of the local services
npm run test:e2e             # Playwright: smoke + real-browser axe on the preview build and every story
                             # (run `npm run build && npm run build-storybook` first)
npm run storybook            # component catalogue on :6006 (axe a11y panel)
docker build -t sentinel-frontend frontend   # from the repo root; `make up` serves it on :3000
```

The container (RISK-37) is for the local stack only: a Node build stage, then unprivileged nginx on
port 8080 with `nginx/default.conf.template`, which keeps the same `/api` routes as the staging
origin (`api-proxy.test.ts` checks both templates) and falls back to `index.html` for client routes.
Upstreams are env vars (`RISK_UPSTREAM`, `GATEWAY_UPSTREAM`, `LLM_UPSTREAM`) resolved per request.
Staging serves the same build from S3 + CloudFront, not from this image.

## Conventions

- **No `any`.** API types come only from the generated schema files; never write a duplicate type by hand.
- Server state lives in TanStack Query. Keep components small and testable.
- **Tokens stay in memory.** Never put a token in `localStorage` or `sessionStorage`.
- Role-based rendering is a convenience; the backend enforces access. Handle 401 (re-login), 403 and 404 explicitly.
- `/sample` runs fully client-side on a bundled mock dataset. It must never call the backend.
- AI summaries are always labelled *"AI-generated, advisory"*. A missing summary is a normal state, not an error.
- When `/api/health` does not answer within a short timeout, show the "Demo environment is sleeping" banner instead of error screens.
- Money: format with `Intl.NumberFormat` in the transaction currency; never do arithmetic on amounts in the UI. Use `formatMoney` / `formatDateTime` from `src/lib/format.ts`.
- Forms: React Hook Form with a Zod schema (`zodResolver`) that mirrors the contract's request schema, like `simulatorForm.ts`. The API stays the authority: map a 400's field errors onto the same fields with `setError`, and a 409 onto the field that caused it. Each input links its hint and error with `aria-describedby`, and the first invalid field gets focus.
- A page that brings a large library no other page needs loads lazily, like `LazySimulatorPage` (React Hook Form and Zod), so the main bundle stays small.
- Times: local time on screen, UTC in a tooltip.
- List pages page, filter and sort on the server. Their state lives in the URL query string (one parse/serialise module per page, like `assessmentSearch.ts`), and every input is part of the TanStack Query key. Tables use TanStack Table v9 (`useTable` + `tableFeatures`, `manualSorting`); sortable headers are buttons inside `<th aria-sort>`.
- Score bands match the backend: 0–39 Low (green), 40–69 Medium (amber), 70–100 High (red). Always show the text label as well as the colour.
- Charts: every bar or column is one keyboard stop (`useRovingFocus`, arrow keys, Home/End) with an accessible name; `ChartTooltip` shows the value first on hover and focus; every chart has a "Show as table" view. Bars, columns and meters fill with the `risk-*-mark` tokens (lighter emerald, amber and rose, checked with a colour-vision-deficiency palette validator); icons and text use the darker `risk-*` tokens, which keep text contrast. Risk colours always come with an icon and a text label.
- Accessibility target is WCAG 2.1 AA: keyboard navigation, contrast, alt text, `prefers-reduced-motion`.
- Colours, spacing, radius and motion come from the design tokens; never hard-code a hex value or a one-off size in a component.
- The visual style is *inspired by* modern fintech marketing sites. **Do not copy any third party's logo, wordmark, illustrations, copy, exact gradients or code.** Brand: "Sentinel Pay".
- Footer on every page: *"Portfolio project — not a real payment service."* Pricing is labelled as demo pricing.
- Never commit a real key. `.env.example` holds placeholders.

## Tests

- Component tests for score bands, breakdowns with a null ML score, and form validation.
- Page tests with MSW: filters build the right query string; review refreshes the queue; API validation errors appear next to fields.
- Playwright: homepage, sample flow, login redirect, role-based dashboard.
