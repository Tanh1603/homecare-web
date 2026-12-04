---
name: HomeCare Web
description: Incumbent emerald design system and V2 Operate-mode portal specifications for HomeCare Web (Next.js 16 + Tailwind CSS v4)
colors:
  sage-paper: "#f6f8f7"
  pure-surface: "#ffffff"
  sage-wash: "#f1f5f3"
  forest-ink: "#111815"
  sage-slate: "#52625a"
  obsidian-canvas: "#090c0b"
  obsidian-surface: "#111614"
  obsidian-elevated: "#1a221e"
  mist-ink: "#f1f5f3"
  mist-muted: "#94a39b"
  emerald-primary: "#0f7a3a"
  emerald-dark-approved: "#15803d"
  emerald-ring: "#16a34a"
  emerald-accent-bg: "#e8f7ee"
  forest-rail: "#0c1713"
  sage-border: "#e2e8e4"
  obsidian-border: "#232d28"
  crimson-destructive: "#dc2626"
  amber-warning: "#b45309"
typography:
  display:
    fontFamily: "Inter, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Inter, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
  title:
    fontFamily: "Inter, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Inter, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  base: "16px"
  lg: "20px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.emerald-primary}"
    textColor: "{colors.pure-surface}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
    height: "36px"
  button-outline:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
    height: "36px"
  input-field:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.sm}"
    padding: "4px 12px"
    height: "36px"
  card-surface:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.md}"
    padding: "20px"
  status-badge:
    backgroundColor: "{colors.emerald-accent-bg}"
    textColor: "{colors.emerald-primary}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: HomeCare Web

## Overview

**Creative North Star: "The Emerald Dispatch Desk"**

HomeCare Web pairs a disciplined emerald brand accent (`{colors.emerald-primary}`), sage-tinted neutral papers (`{colors.sage-paper}` light / `{colors.obsidian-canvas}` dark), and crisp hairline structure (`{colors.sage-border}`) to keep high-density **Operate-mode** portals calm and scannable across Admin and Organization workflows.

Token authority lives in CSS custom properties inside `app/globals.css` consumed by Tailwind CSS v4 and `shared/ui/` primitives (Radix UI and Base UI). Do not introduce a separate CSS-in-JS runtime or parallel token generator.

**Key Characteristics:**
- High-contrast Vietnamese operational typography anchored on `Inter` (`--font-geist-sans`) with `JetBrains Mono` (`--font-geist-mono`) reserved strictly for scannable codes and identifiers.
- Hairline-bordered tonal layering instead of heavy drop shadows or stacked modal overlays.
- Queue + URL-backed Detail workspaces (`?requestId=` / `?bookingId=`) preserving list context across deep inspections.

## Colors

Sage-tinted light surfaces and deep obsidian-emerald dark surfaces keep emerald strictly functional for primary commitments, active navigation indicators, and verified states.

### Primary
- **Emerald Primary** (`{colors.emerald-primary}`): Light-mode primary CTA background paired with white ink (`5.43:1` WCAG AA), active focus state accents, and brand identity (`--primary`).
- **Emerald Dark Approved** (`{colors.emerald-dark-approved}`): Approved V2 dark-mode primary filled CTA target (`5.02:1` with white ink; note `app/globals.css` `.dark` currently defines `--primary: #16a34a` (`3.30:1`), tracked for V2 remediation) and light-mode `--success` semantic foreground.
- **Emerald Focus Ring** (`{colors.emerald-ring}`): Focus rings (`--ring`, `--focus-ring`), cursor caret, and active rail highlights (`--rail-active`); keep non-text only on dark backgrounds.

### Neutral
- **Sage Paper & Obsidian Canvas** (`{colors.sage-paper}` / `{colors.obsidian-canvas}`): Base page backgrounds (`--background`); avoid pure `#000000` blackouts.
- **Pure & Obsidian Surfaces** (`{colors.pure-surface}` / `{colors.obsidian-surface}` / `{colors.obsidian-elevated}`): Cards, popovers, drawers, and sidebar surfaces (`--surface`, `--card`, `--surface-elevated`).
- **Forest Ink & Sage Slate** (`{colors.forest-ink}` / `{colors.sage-slate}`): Primary and muted text in light mode (`--foreground`, `--muted-foreground`); paired with Mist Ink & Mist Muted (`{colors.mist-ink}` / `{colors.mist-muted}`) in dark mode.
- **Destructive & Amber Warning** (`{colors.crimson-destructive}` / `{colors.amber-warning}`): Rejection, revocation, suspension, and SLA/expiry warning semantics; always paired with Vietnamese labels and waiting owner text.

### Named Rules
**The AA Primary Ink Rule.** Never ship white text on `#16a34a` (`3.30:1`, fails AA); keep dark primary CTA fills at `#15803d` (`5.02:1`) and reserve brighter greens for non-text focus rings and indicators.
**The Text-Plus-Tint Rule.** Never communicate booking, qualification, or dispute state by color alone; always pair status tint with plain Vietnamese copy and waiting party ownership.

## Typography

**Display Font:** `Inter` (`--font-geist-sans`, Latin & Vietnamese subsets) with system sans fallback.
**Body Font:** `Inter` (`--font-geist-sans`).
**Label/Mono Font:** `JetBrains Mono` (`--font-geist-mono`) strictly for booking codes, tax IDs (`MST`), and category/credential codes (`ELECTRICAL_SAFETY_CERT`).

### Hierarchy
- **Display** (`600`, `1.5rem`, `1.3` line-height, `-0.02em` tracking): Top-level page `<h1>` headers inside `PageHeader`.
- **Headline** (`600`, `1.125rem`, `1.35` line-height): Drawer titles and workspace section headings (`<h2>`).
- **Title** (`600`, `1rem`, `1.4` line-height): Card titles (`CardTitle`) and subsection headings (`<h3>`).
- **Body** (`400`, `0.875rem`, `1.5` line-height): Table cells, form descriptions, and operational copy (keep prose columns `65–75ch`).
- **Label / Mono** (`500`, `0.75rem`, `1.35` line-height): Copyable IDs, badge labels, and compact metadata.

### Named Rules
**The Sequential Landmark Rule.** Every route renders exactly one `<main>` landmark, one visible `<h1>`, and sequential `<h2>` → `<h3>` headings without skipping levels.
**The Human Copy Rule.** Never render raw backend enum composites (`AC_CLEANING_MAINTENANCE (DIAGNOSTIC)`), raw ISO UTC timestamps (`Z`), or internal decision tags (`D-07`, `Supabase`) in visible UI copy.

## Layout

- **Portal Shell (`PortalShell` + `Sidebar`)**: Fixed desktop sidebar chrome with fluid main workspace (`p-5` / `20px` card rhythm) and `max-w` operational tables.
- **Queue + Detail Split**: On `>=1024px` (`lg`), keep Request and Booking queues beside `?requestId=` / `?bookingId=` detail panes; on `<640px`, switch wide `DataTable` views to stacked responsive cards so status and primary actions remain visible without horizontal scroll.
- **Interactive Density**: Minimum `>= 24x24 CSS px` interactive target size (`36px` / `h-9` standard controls, `32px` / `h-8` compact table/drawer actions) with clear separation (`8px–12px` gaps).

## Elevation & Depth

- **Tonal & Hairline Layering**: Surfaces stay flat at rest (`--background` → `--surface` → `--surface-elevated`) separated by `1px` structural borders (`#e2e8e4` light / `#232d28` dark). Cards use only subtle `shadow-xs` (`0 1px 2px rgba(0, 0, 0, 0.05)`).

### Named Rules
**The Single-Overlay Rule.** Never stack a `FormDrawer` or `Dialog` on top of another read-only detail drawer; read-only inspection belongs in URL-backed split panes or dedicated routes, leaving drawers strictly for focused transactional forms.

## Shapes

- **Standard Corner (`12px` / `0.75rem`)**: Cards, drawers, alerts, and main content panels via `--radius` (`rounded-xl`).
- **Control Corner (`8px` / `0.5rem`)**: Primary buttons, inputs, selects, and inline containers (`rounded-lg`, `--radius-sm`).
- **Status Pills (`9999px`)**: Reserved strictly for `Badge` and `StatusBadge` (`rounded-full`); avoid mixing pill buttons with `8px` toolbar buttons.

## Components

### Buttons (`shared/ui/button.tsx`)
- **Shape**: Gently curved `8px` (`rounded-lg`), `36px` (`h-9`) default height, `16px` horizontal padding; compact `sm` uses `32px` (`h-8`) and `6px` radius (`rounded-md`).
- **Primary**: `{colors.emerald-primary}` fill with white ink, `hover:bg-primary/90`, `active:scale-[0.98]`, `focus-visible:ring-2` in `--ring`, inline `<Loader2>` spinner + `aria-busy` when loading.
- **Outline / Secondary / Ghost**: Subtle border (`border-primary/30`) or sage wash (`--secondary`) for subordinate actions (`Sửa`, `Hủy`, `Xem chính sách cấu hình`).

### Badges (`shared/ui/badge.tsx`, `shared/ui/status-badge.tsx`)
- **Style**: Pill silhouette (`rounded-full`), `12px` (`text-xs`) medium type, `2px 10px` padding; soft tinted semantic containers (`--success-bg`, `--warning-bg`, `destructive/10`) avoiding color-only states.

### Cards (`shared/ui/card.tsx`)
- **Corner & Surface**: `12px` radius (`rounded-xl`), `1px` `--border`, `--card` fill, `20px` (`p-5`) internal padding, `shadow-xs`.

### Inputs & Forms (`shared/ui/input.tsx`, `shared/ui/form-drawer.tsx`)
- **Style**: `36px` (`h-9`) height, `8px` radius (`rounded-lg`), `1px` `--input` border (`#cbd5cf` / `#2e3b34`), `--card` fill; shifts to `--ring` (`focus-visible:ring-2`) on focus and `--destructive` when `aria-invalid="true"`.
- **Resilience**: `FormDrawer` guards dirty dismissal and focuses the first invalid field on validation failure while keeping drafts intact.

### Evidence & State Surfaces (`shared/ui/evidence-documents-list.tsx`, `error-state.tsx`, `empty-state.tsx`)
- **Signed Preview & Fallbacks**: Resolve `/api/v1/...` media URLs through `/api/gateway/...` with explicit error/retry states distinct from genuine empty states (`EmptyState`).

## Do's and Don'ts

### Do:
- **Do** reuse `DataTable`, `FormDrawer`, `RowActionsMenu`, `StatusBadge`, and feature drawers (`OrgQuotationDrawer`, `OrgBookingAssignDialog`, `OrgBookingPaymentsDrawer`, `OrgPartsReviewDrawer`) instead of building duplicate drawers.
- **Do** verify color/contrast and DOM structure with `impeccable detect --json` on touched `.tsx`/`.css` files before finishing Web UI work.
- **Do** preserve user form drafts on validation, `409` conflict, and network retry errors.

### Don't:
- **Don't** render disabled action buttons cleanly as enabled when backend preconditions forbid the action, or recalculate credential eligibility independently from `QualificationEligibilityService`.
- **Don't** leak raw backend enum strings, UTC `Z` timestamps, or internal terms (`Supabase`, `D-07`) into visible Vietnamese copy.
- **Don't** apply these CSS/Tailwind rules to `homecare-mobile` (native Android follows `homecare-mobile/DESIGN.md`).
