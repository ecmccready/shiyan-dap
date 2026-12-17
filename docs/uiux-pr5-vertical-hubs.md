# UI/UX PR 5: vertical hubs and the light-mode fix

Base: main at 425cb8c5 (after PR #156). Check: `scripts/check-uiux-pr5.ts`.

## What changes

### Vertical hubs

Each vertical outside Compute / Silicon now has a hub route:

| Route | Vertical | Pages it links |
| --- | --- | --- |
| /robotics | Physical AI / Robotics | the five robotics pages |
| /telematics | Telematics / Governance | the Level 4 run and status, journey, proof, result, history, conditions, contract and evidence pages, plus the global health evidence pages |
| /medicare | Medicare intelligence | the Medicare public data page |

- Every hub has the shared header (with the vertical named), a black page with white text, the vertical's status lines, a link grid, links to the other hubs and back to Compute / Silicon on the front page, and the boundary strip.
- The link lists come from the Verticals menu (DOMAIN_GROUPS), so a hub and the header menu always list the same pages.
- The existing vertical pages are unchanged and keep their routes and anchors. The root layout mounts a small vertical chrome that adds a "← hub" link on them. It also adds the shared header on the pages that render none of their own; pages that already have the header do not get a second one.
- The front page vertical cards gain a hub link as their first link. Every earlier link is kept. Compute / Silicon keeps the front page, and the verticals stay links, never page headlines.

### Light-mode fix

Under prefers-color-scheme: light the global stylesheet set the page background to white and the text to #171717. That showed white behind the front page's black sections (page edges, overscroll) and gave inherited text the wrong colour.
The stylesheet now sets the background and text variables to black and white, plus color-scheme: dark, only when the page carries one of these markers:

- the front page (data-front-stages)
- Workspace A (data-workspace-a)
- the pipeline pages (data-pipeline-chrome)
- the hubs (data-vertical-hub)

Other pages are unchanged. The robotics pages use light panels by design, so they are not forced dark. The rule is appended; the earlier rules are kept.

## What does not change

- No page, route or anchor is removed or renamed; the only routes added are the three hubs.
- No new API handler, migration, secret or billing write.
- The vertical pages, the pipeline pages and chrome, the shared header and the Verticals menu are byte-identical to the base.
- No performance, savings or capability claim. Robotics stays synthetic, the Level 4 plant is linked and not modified, and Medicare stays a public-data fixture with no PHI.

## Checks

- `scripts/check-uiux-pr5.ts` (offline, files and git only).
- The earlier uiux checks change only so they accept the PR 5 files (the three hub routes and the new files); `scripts/uiux-pr2-scope-allowlist.json` lists them for the Customer Execution scope checks.
- Browser behaviour (light and dark screenshots, route and anchor sweeps) is checked separately against a production build.

## Boundaries

CPU is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; 4D-SCP STUB_ONLY; Physical chip NOT_ESTABLISHED; Acquisition gate LOCKED (0 of 5); Physical board remains "needs real board".
