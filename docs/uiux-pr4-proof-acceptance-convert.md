# UI/UX PR 4: Proof, acceptance and paid conversion

Base: main at 068f2f6e (after PR 3, #155). Branch: feat/uiux-proof-acceptance.
Check: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr4.ts

## Behaviour changes

### Header and customer path strip
PR 2 already gave /workbench/proof, /workbench/acceptance and /workbench/convert the shared header and the strip through
PipelineChrome, with the current step highlighted (Proof, Acceptance, Paid conversion). PR 4 keeps that. On narrow
screens the strip scrolls sideways, so the chrome now scrolls the highlighted step into view. The strip component itself
stays presentational and hook-free.

### Next step along the pipeline
Each of the three steps now shows its next step: Proof → Acceptance → Paid conversion → back to Workspace A.
- A compact "Next step: ..." link sits under the strip in the chrome.
- A full "Next step" bar follows the page, rendered by the root layout after the page content. It shows one sentence on
  what happens next, a back link to the previous step, and the main button ("Continue to Acceptance", "Continue to Paid
  conversion", "Back to Workspace A").
- A well-formed ?workload= id (wl- followed by 32 hex characters) is carried to the next and previous pipeline steps, as
  the evidence panels already do. Nothing else from the URL is carried, and never a key.
- Paid conversion stays a human decision. The bar makes no purchase, no fetch and no API call.
- On the convert step the wording names the problem being worked on: keep solving the compute cost problem, one verified
  run at a time. The core metric stays Verified useful outcomes / Total compute cost, as defined on proof.

### Consistent dark styling
The acceptance step rendered light content inside the dark workbench frame: the heading took the light-scheme text colour
(near black on near black), the description and button used light neutrals, and the measured execution summary sat in a
white panel. PR 4 adds scoped rules to src/app/globals.css, applied only when the route chrome for proof, acceptance or
convert is on the page:
- black page background and white base text on the three steps;
- on acceptance, the neutral text becomes zinc, the dark button becomes the emerald primary button used elsewhere, and
  the white summary panel becomes a zinc-950 panel with a zinc border and emerald links.
The rules only change colours. Nothing is hidden or removed.

### Virtual Silicon
Unchanged: the note "Virtual Silicon results appear here only as added evidence. They are simulation only
(SIMULATION_ONLY); the measured result is the verified run on CPU." stays on proof and acceptance only. The next-step bar
never mentions it, and convert carries none.

### Why the pages are not edited
Customer Execution Phases 7 and 8 hold src/app/workbench byte-identical (apart from the files earlier UI/UX PRs
excluded), and the earlier phases pin the evidence panels on these pages. So the step pages, their layouts and the
evidence panels stay byte-identical to 068f2f6e. All changes live in the route chrome, the root layout (excluded since
PR 1) and the global stylesheet. No check exception was needed.

## Check edits
- scripts/uiux-pr2-scope-allowlist.json gains the PR 4 files (PipelineNextStep.tsx, globals.css, check-uiux-pr4.ts and this
  doc), so the Customer Execution checks and check-uiux-pr1 accept them in scope. No banned-term scan changed.
- scripts/check-uiux-pr2.ts and scripts/check-uiux-pr3.ts allow the PR 4 files in their scope lists (S3) only.

## Vertical content
Physical AI / Robotics, Telematics / Governance and Medicare pages are untouched and stay separate.

## Boundaries
CPU is the sole live customer execution substrate.
GPU/TPU NOT_AVAILABLE.
Virtual Silicon SIMULATION_ONLY.
4D-SCP STUB_ONLY.
Physical chip NOT_ESTABLISHED.
Acquisition gate LOCKED (0 of 5).
Physical board remains "needs real board".
