<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## HomeCare Web Tech Stack Rules

- **Server Components**: Use Native `fetch` via `@/shared/api/gateway-client` (`gatewayFetch`).
- **Client Components HTTP**: Use Axios via `@/shared/api/http-client` (`requestGateway`) instead of raw `fetch`.
- **Client Data Fetching & Mutations**: Use `@tanstack/react-query` (`useQuery` / `useMutation`), never manual `useEffect` + `setLoading` fetching.
- **Client UI State**: Use `zustand` (`@/shared/store/*`) for shared UI state.
- **Forms & Tables**: Use `react-hook-form` + `zod` (`@hookform/resolvers/zod`) for validated forms and `DataTable` (`@tanstack/react-table`, `@/shared/ui/data-table`) for filterable/sortable/paginated tables. See `.agents/rules/frontend-web-stack.md`.

## Engineering principles (SOLID, KISS, DRY, YAGNI)

### SOLID
- **Single Responsibility (S)**: Keep App Router pages (`app/`), feature modules (`features/<domain>/`), API adapters/hooks (`shared/api/`, `features/*/api*`), and shared UI primitives (`shared/ui/`) cleanly separated. Do not mix raw HTTP requests, domain transformations, and large JSX trees in one component.
- **Open/Closed (O)**: Extend shared `shadcn/ui` primitives and feature components through explicit props and variants rather than copy-pasting per-page variants.
- **Liskov Substitution (L)**: Shared inputs, comboboxes, dialogs, and `DataTable` wrappers must preserve accessible HTML/ARIA/keyboard contracts and predictable `value`/`onChange`/loading/error behavior.
- **Interface Segregation (I)**: Keep component props, hook return shapes, and Zustand slices small and focused; avoid mega-props and monolithic global stores.
- **Dependency Inversion (D)**: Route all backend reads/writes through `@/shared/api/gateway-client` (`gatewayFetch`) and `@/shared/api/http-client` (`requestGateway`), never ad-hoc `fetch` or direct service URLs.

### KISS
- Prefer native HTML/browser features and existing `shadcn/ui` controls over custom inputs, time pickers, or tables.
- Keep Server Components for initial SSR reads and limit `'use client'` boundaries to interactive islands.
- Present one clear primary CTA per workflow stage; avoid nested cards, duplicate pricing blocks, or unnecessary multi-step modals when an inline section or single drawer suffices.

### DRY
- Centralize Vietnamese status labels, badge styles, error translations, currency formatting, 24h time formatting, and searchable province/ward comboboxes in shared modules. Never render raw backend enums (`OFFERED`, `PLANNED`, `UNFULFILLABLE`, `UNAUTHENTICATED`, etc.) in user-facing UI.
- Reuse `DESIGN.md` tokens and `shared/ui/`; never build a second design system.

### YAGNI
- Do not introduce Redux, Material UI, Ant Design, Bootstrap, or extra CSS/component frameworks.
- Do not duplicate backend authorization, pricing, or state-machine rules on the client; rely on authoritative backend capability flags and API responses.

## Anti-regression guardrails (do not repeat past bugs)

- **TypeScript strictness**: Always narrow nullable/undefined values before indexing records or maps (prevent `TS2538` and runtime `undefined` crashes). Verify changes with `pnpm.cmd exec tsc --noEmit`.
- **Auth & BFF proxy safety**: Never call auth-required gateway endpoints from unauthenticated SSR pages without session guards; handle `204 No Content` / empty delete responses cleanly in BFF handlers so `DELETE` calls never return `502`.
- **Query invalidation & truthful state**: After every mutation (`create`, `update`, `delete`, `assign`, schedule/service/product edits), invalidate all affected TanStack Query keys (lists, calendars, eligibility) so UI never shows stale drafts, deleted items, or outdated technician shifts.
- **Forms, 24h time & validation**: Normalize 24-hour (`HH:mm`) values consistently before sending to the backend; match Zod schemas to backend rules (e.g. allow `warrantyMonths = 0` when no warranty applies, use canonical dropdown/combobox options for categories and locations).
- **UI, Dark Mode & Layout**: Keep `DESIGN.md` light/dark contrast at WCAG AA; prevent single-line input/button label breakage (`whitespace-nowrap` or full-width row layout when text exceeds one line) and always provide proper image fallbacks.
- **Windows tooling**: Always run `pnpm.cmd` (`pnpm.cmd exec tsc --noEmit`, `pnpm.cmd lint`, `pnpm.cmd test`, `pnpm.cmd build`) from `homecare-web/` on Windows PowerShell.

## Commerce and dispatch regression checks

- For keyed mutations, preserve the caller's `Idempotency-Key` through the gateway client and BFF. Reuse the same key on transport retry. Respect personal versus organization scope on every attempt. Verify the forwarded method, path, body, key and organization header.
- Validate fulfillment quantities against the latest remaining quantity. Block blank, fractional, non-positive, excessive or stale input. Never turn invalid partial fulfillment into an implicit full shipment. Preserve explicit unit keys and refresh the line after a conflict.
- Reconcile payment, refund and assignment status from the server after mutations and uncertain responses. Ignore late responses for a previous order, organization or technician. Disable actions when the latest state no longer permits them.
- Run Node header-policy tests with `pnpm.cmd exec node --test shared/__tests__/org-header-policy.test.ts`. For BFF forwarding, use `pnpm.cmd exec vitest run --config vitest.e2e.config.mts tests/e2e/mvp0-gateway-bff.e2e.ts`. The default Vitest configuration excludes this suite.
