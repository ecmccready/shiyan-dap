# UI/UX PR 2: Workspace A and the customer path strip

Base: `main` at **db8c0f12** (UI/UX PR 1 merged as #153). Branch: `feat/uiux-workspace-a-path-strip`.
Plan: `/workspace/shiyan-ui-ux-notes/plan.md` §4 (PR 2). Copy follows the owner's commercial framing; no figures, no API calls.

## Behaviour changes
| Route | Before | Now |
|---|---|---|
| `/workspace` | client component that immediately replaced the URL with `/` (HTTP 200, then a client redirect) | **Workspace A**, a real server page (HTTP 200, no redirect) |
| `/workbench/start` | redirect to `/workbench#guided-run`, an anchor that does not exist on `/workbench` | redirect to `/workbench#run-your-workload` (the runner panel, `RUNNER_PANEL_ID`) |
| `/emergence` | redirect to `/workbench/music`, a page removed with the music scope (404) | redirect to `/workbench` (still a redirect; `next.config.ts` is not touched) |
| `LatestVerified` "Start a run" | `/workbench#guided-run` (missing anchor) | `/workbench#run-your-workload` |
| `/workbench` | no strip | customer path strip above the page (Workbench B is otherwise unchanged; its layout work is PR 3) |
| `/workbench/proof`, `/workbench/acceptance`, `/workbench/convert` | no header | shared header, the strip, and on proof and acceptance a Virtual Silicon note: simulation results are added evidence only |
| `/` hero actions | three actions in a wrapping row; "See the proof" wrapped alone on phones | stacked full width on phones, a row from `sm` up |

## Core metric (owner, 2026-12-16)
The block leads with the problem statement (owner, 2026-12-16): **"The problem: compute cost. Our measure: verified useful outcomes ÷ total compute cost."** It is stated as the problem
Shiyan DAP works on and how it is measured, never as achieved savings; `check-uiux-pr2` W3 bans "save X%", "cut costs by" and "N% cheaper" style claims in the new copy.

Shiyan DAP is built around one metric: **Verified useful outcomes / Total compute cost**. PR 2 introduces it as the defining metric, as a definition only.
- Numerator: verified runs, meaning the hash chain is VERIFIED and the exact outputs were checked against the reference.
- Denominator: metered CPU time at the configured rate (USD per CPU-second), the same formula as the Phase 8 operator usage statement.
- Unverified runs still use compute, so they add to the cost but never count as outcomes (and they are never charged).
- No value is shown anywhere; there are no new API calls. Values exist only for real verified runs.
- Where: `src/components/metric/CoreMetric.tsx`, shown in the front page live-proof block (one added line in `FrontSections.tsx`), on Workspace A, and in compact form on `/workbench/proof` through `PipelineChrome`.

## What was added
- `src/components/nav/CustomerPathStrip.tsx`: one reusable, presentational strip: Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → back to Workspace A.
  The current step is highlighted (`aria-current="step"`). Labels and order match `PIPELINE_LINKS` in the customer-execution evidence view (imported by the check, not edited).
- `src/components/nav/PipelineChrome.tsx`: a small client component mounted once in the root layout. It renders only on the exact paths `/workbench`, `/workbench/proof`,
  `/workbench/acceptance` and `/workbench/convert`. This is how the strip and header reach those pages **without editing them**: their pages and layouts are pinned byte-identical
  by the Customer Execution Phase 4, 5, 6 and 6.1 checks, and the runner block keeps its position and logic.
- `src/app/workspace/page.tsx`: Workspace A. Declare (the goal, the workload, what counts as correct), run history and reuse of verified experience, the intended path
  (assessment → characterization → optimization → proof → pilot or license), the hypothesis sentence and the boundary strip. Links: Workbench B (`/workbench#run-your-workload`), Proof,
  Acceptance, Paid conversion, Pilot, Assessment, and the existing `/workspace/channel` page.
- The front page path section gains the strip above the existing customer path and journey (nothing replaced).

## Checks
- New: `scripts/check-uiux-pr2.ts`. Not wired into `package.json` (frozen). Run: `npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr2.ts`.
- Minimal allowlist updates, and why:
  - Customer Execution Phase 1–8 checks: the PR 2 files are added to their later-phase allowlists (file scope only).
  - Phase 6.1 protects every path under `src/app/workbench/` and, unlike Phase 4, had no later-phase exclusion on that test. Its S1 line gains the same
    `&& !LATER_PHASE_FILES.includes(p)` exclusion Phase 4 uses, so only the allowlisted `src/app/workbench/start/page.tsx` (dead-anchor fix) is let through; the Phase 7 and 8
    allowlist audits accept exactly that form.
  - Phases 7 and 8 hold `src/app/workspace` and `src/app/workbench` byte-identical. They now exclude exactly `src/app/workspace/page.tsx` (the old redirect is replaced by Workspace A on purpose)
    and `src/app/workbench/start/page.tsx` (the dead anchor fix). Everything else under those folders stays byte-identical.
  - `check-uiux-pr1.ts`: S3 and S4 allowlist the PR 2 files (S4 had pinned Workspace A as "untouched until a later PR").
- Nothing pinned the old `/workspace` redirect itself; `next.config.ts` has no redirects and is not touched.

## Not in this PR
- Workbench B layout and the shared header on `/workbench` (PR 3); restyling the white proof/acceptance panels (PR 4); vertical hubs (PR 5).
- The bridge-sentence removal stays on the local branch `feat/uiux-drop-silicon-sentence`.

## Boundaries
- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY.
- Physical chip NOT_ESTABLISHED.
- Acquisition gate LOCKED (0 of 5).
- Physical board remains "needs real board".
