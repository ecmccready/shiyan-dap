# UI/UX PR 6: shared header on the remaining pages and mobile layout fixes

Base: main at 54f35638 (after PR #157). Check: `scripts/check-uiux-pr6.ts`.

## What changes

### Shared header on all remaining public pages (zero duplicates)

A live audit of all 116 page routes on main at 54f35638 found:
- 18 public routes (17 static plus `/workbench/client/[id]`) still rendered no shared header (`SiteHeader`): `/agents`, `/ledger`, `/marketplace`, `/opportunity`, `/self`, `/track/visual`, `/upload`, `/validation`, `/workbench/client/[id]`, `/workbench/customer-proof`, `/workbench/engine`, `/workbench/execute`, `/workbench/flywheel`, `/workbench/loop`, `/workbench/opportunity`, `/workbench/review`, `/workbench/safety/loop`, and `/workspace/channel`.
- 2 Telematics routes (`/workbench/autonomous` and `/workbench/result`) rendered two shared headers because their child `Level4Shell` already rendered `SiteHeader` alongside `VerticalChrome`.

PR 6 fixes both without editing any pinned page file:
- `src/components/nav/SiteHeaderChrome.tsx` (mounted once in `src/app/layout.tsx` before `VerticalChrome`) renders `<SiteHeader section={...} />` on those 18 routes only, leaving every already-headered page untouched.
- `src/components/nav/VerticalChrome.tsx` skips rendering a second `SiteHeader` on `/workbench/autonomous` and `/workbench/result`, keeping the back-to-hub bar and leaving those pages with one shared header.
- The operator-only gated route `/ops/customer-execution` (404 locally when the operator gate is unset, explicitly outside customer-facing nav) is left untouched.

### Mobile layout and light-mode readability fixes

Appended to `src/app/globals.css` (all earlier rules kept byte-for-byte):
- **Dark canvas for newly headered pages:** `:root:has(body [data-site-header-chrome="dark"])` sets black background, white foreground and `color-scheme: dark`, fixing unreadable dark-on-dark text under light mode on workbench pages (`/workbench/safety/loop`, `/workbench/customer-proof`, `/workbench/client/[id]`) that sit inside `bg-zinc-950`.
- **Mobile layout (`@media (max-width: 639px)`, verified at 390px):**
  - `html, body { max-width: 100%; overflow-x: clip; }` prevents accidental horizontal page overflow.
  - Shared header (`[data-site-header]`): compact vertical spacing, 36px minimum touch height on brand and primary nav links, touch momentum scrolling on the nav row, and full-width 38px-tall Verticals select.
  - Customer path strip (`[data-customer-path-strip]`): smooth touch scrolling with scroll-snap and 36px tap targets.
  - Tables (`main table`), preformatted blocks (`main pre`) and long inline code (`main code`): contained within 100% width with horizontal touch scroll or clean wrapping, fixing the table overflow on `/workbench/safety/loop` and `<pre>` overflow on `/workbench/proof`.

## What does not change

- No route, API handler, migration, secret or billing write added.
- No frozen path touched. Every existing page file, `SiteHeader.tsx`, `CustomerPathStrip.tsx`, `PipelineChrome.tsx` and `groups.ts` is byte-identical to `54f35638`.
- No performance, savings or capability claims.

## Boundaries

CPU is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; 4D-SCP STUB_ONLY; Physical chip NOT_ESTABLISHED; Acquisition gate LOCKED (0 of 5); Physical board remains "needs real board".
