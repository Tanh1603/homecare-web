# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Organization Operators (`Tổ chức` — `/org/*`)**: Service business owners and coordinators who manage service offerings, service category credentials, coverage areas, technician rosters/schedules, incoming service requests, diagnostic/repair bookings, initial & revised quotations, spare parts approvals, on-site payments, returns, disputes, and warranties.
- **Platform Administrators (`Quản trị viên` — `/admin/*`)**: Internal HomeCare operators who verify partner organizations and category credentials, configure dynamic service categories & qualification policies, inspect scoped organization workspaces (`/admin/organizations/[orgId]/*`), moderate customer reviews, adjust governance thresholds, and adjudicate SLA disputes & warranty claims.

> Customer and Field Technician workflows are out of scope for `homecare-web` and live in `homecare-mobile` (`Platform: android`).

## Product Purpose

Deliver a fast, auditable desktop and responsive web workspace (`HomeCare Portal — Admin & Organization`) for operating home-service businesses and governing the HomeCare marketplace in real time.

## Positioning

A **Service-First, backend-authoritative operational workspace**: `homecare-web` keeps Request triage and Booking execution as distinct operational queues backed by URL-selectable split/detail workspaces (`?requestId=` / `?bookingId=`), rather than generic CRUD tables or multi-step global wizards.

## Operating Context

- Next.js 16 (App Router) + React 19 + TypeScript portal communicating with `homecare-api` through `/api/gateway/*` and Supabase Auth sessions (`/login`, `/register/org`, `/reset-password`).
- Heavy daily keyboard/mouse desktop operations alongside responsive mobile/tablet fallback (`<1024px` stacked cards / single-pane detail routes).
- Inspection of private legal/qualification documents and work evidence via Media Service signed URLs.

## Capabilities and Constraints

- **Scope lock**: Restricted strictly to `/`, `/admin/*`, `/org/*`, and `/login` / `/register/org` / `/reset-password` flows for Admin & Organization users.
- **Stack invariants**: Server Components use `gatewayFetch`; Client Components use `requestGateway` (Axios) + `@tanstack/react-query`; shared UI state uses `zustand`; validated forms use `react-hook-form` + `zod`; tables use `DataTable` (`@tanstack/react-table`); styling uses Tailwind CSS v4 + shadcn/ui (Radix / Base UI).
- **Authoritative rules**: Category credential requirements, eligibility evaluation, pricing/quotation bounds, and booking state transitions come from `homecare-api` — never duplicate business eligibility formulas on the client.
- **Copy rule**: Plain Vietnamese UI copy only; never render raw enum tokens (`AC_CLEANING_MAINTENANCE (DIAGNOSTIC)`, `PENDING`), raw ISO UTC strings (`Z`), or internal IDs (`Supabase`, `D-07`) as user-facing labels.

## Brand Commitments

- HomeCare Emerald identity (`/homecare-logo.svg`), sage-tinted light neutrals (`#f6f8f7`), dark obsidian surfaces (`#090c0b`), and WCAG AA primary emerald (`#0f7a3a` light, `#15803d` approved dark target).
- Preserves existing `homecare-web/AGENTS.md` and shared V2 principles in `../PRODUCT.md`.

## Evidence on Hand

- Implemented portal source: `app/`, `features/admin/`, `features/org-ops/`, `features/organizations/`, `features/disputes/`, `features/reviews/`, `features/warranties/`, and `shared/ui/`.
- Shared backend contracts and V2 audit benchmarks in `../docs/product/prd.md` and `../docs/audit/ui-ux-v2/UI_UX_REAUDIT_V2.md`.

## Product Principles

1. **Operate Mode Clarity**: Surface current lifecycle stage, waiting owner (`Khách hàng` / `Tổ chức` / `Kỹ thuật viên`), and one obvious primary authorized action per case.
2. **Queue + URL-Backed Detail**: Preserve list filters and queue position when opening `?requestId=` / `?bookingId=` panes or scoped `[orgId]` workspaces; allow at most one active overlay drawer at a time.
3. **Preflight & Draft Resilience**: Guard forbidden backend transitions visibly, preserve user inputs on `409`/validation/network failures, and clean up cancelled media uploads cleanly.
4. **Plain Vietnamese Operator Vocabulary**: Always map category codes, purpose enums, statuses, and UTC timestamps through shared Vietnamese formatters.

## Accessibility & Inclusion

- **WCAG 2.1 AA**: Normal text contrast `>= 4.5:1`, large text & non-text UI indicators `>= 3:1` in both Light and Dark themes.
- **Semantics & Keyboard**: One `<main>` landmark, one visible `<h1>`, non-skipping `h1 -> h2 -> h3` hierarchy, and visible focus rings (`focus-visible:ring-2`).
- **Target Sizing & Responsive Parity**: Interactive controls `>= 24x24 CSS px` with adequate spacing; `<640px` layouts switch wide data tables to compact cards so actions never overflow off-screen.
