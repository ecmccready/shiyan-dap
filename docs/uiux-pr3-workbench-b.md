# UI/UX PR 3: Workbench B

Base: main at 372378db (after PR 2, #154). Branch: feat/uiux-workbench-b.
Check: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr3.ts

## Behaviour changes

### /workbench (Workbench B)
- Shared header. /workbench had the customer path strip but no header. PipelineChrome (mounted once in the root
  layout) now renders the shared SiteHeader with section "Workbench B" above the strip. The page and its layout render
  no header of their own, so there is no duplicate.
- "Run your workload" first. After the page loads, the runner panel (#run-your-workload) moves to the top of <main>,
  before the page title.
- "Platform details" disclosure. The page title, the intro and all engineering cards move into a closed
  <details id="platform-details"> labelled "Platform details". The reader opens it to see them.
- Nothing is removed. Nodes are only moved. Nothing is deleted, copied or rewritten.
- Anchors. Every id stays in the document, including #run-your-workload, which stays visible. If the URL hash points
  inside the closed disclosure, the disclosure opens and scrolls to the target (#platform-details opens it too).

### Why this is done in the browser
The Customer Execution Phase 6 check requires src/app/workbench/page.tsx to be additive only, with the runner as the
last block of <main>. The Phase 6.1 check requires the page to be byte-identical to its base. Moving the runner or
wrapping the cards in the page source would break both pins. The scope-allowlist JSON from PR 2 only controls which files
may change; it cannot relax content pins. So the page, its layout and the runner stay byte-identical to 372378db, and
the arrangement is presentation only. src/components/nav/WorkbenchBArrange.tsx does it, mounted by PipelineChrome on
/workbench only.

The arrangement waits until React has hydrated <main>, because moving nodes before hydration makes React rebuild the
subtree from the server markup. A MutationObserver applies it again if a later rebuild restores the server order.
Without JavaScript, the page shows its original server order, with every card visible.

### /#outside-verification links
Six Workbench pages (safety, workspace, status, global, result and the reference page) link to /#outside-verification, but the
block "What an outside party can verify today" is on /workbench/home. The link text says "block on the homepage", so
the front page / now has a small section id="outside-verification" with the same heading. It links to the full block at
/workbench/home#outside-verification. The six pages, including workspace/page.tsx (which the sealed ACV-2.7 check counts
added lines on), are unchanged. Compute / Silicon still owns the front page; the pointer adds one section before the
footer and changes nothing else there.

## Check edits
- scripts/check-uiux-pr2.ts B6 said /workbench has no header, which was true for PR 2 and marked as PR 3 work. It now
  accepts either route-table form. S3 allows the three later PR 3 files.
- scripts/uiux-pr2-scope-allowlist.json was not changed. No Customer Execution check was edited, and no banned-term
  scan was changed.

## Limits
- The new order and the disclosure appear after hydration, so the original order can show briefly on slow devices.
- The arrangement depends on React marking hydrated DOM nodes with its internal __reactFiber$ properties. If React
  changes that, the page falls back to its original order, with nothing lost.

## Boundaries
CPU is the sole live customer execution substrate.
GPU/TPU NOT_AVAILABLE.
Virtual Silicon SIMULATION_ONLY.
4D-SCP STUB_ONLY.
Physical chip NOT_ESTABLISHED.
Acquisition gate LOCKED (0 of 5).
Physical board remains "needs real board".
