# UI/UX PR 1: front page and one shared header

Base: `main` at **288a1b5b** (Customer Execution v1 Phase 8 merged). Branch: `feat/uiux-front-page-nav`.
Plan: `/workspace/shiyan-ui-ux-notes/plan.md` §1.1, §2 and §4 (PR 1). Copy follows the owner's commercial framing:
DAP = Declare, Assets & Proof; Aethel Node is a persistent optimization and evidence system; the path is
assessment → characterization → optimization → proof → pilot or license. The spelling is "Shiyan".

## What changed

### One shared header (`src/components/SiteHeader.tsx`)
- The same header on every page that renders `SiteHeader` (67 pages render it directly; the Level 4 client views get it through `Level4Shell`). Brand is always **Shiyan DAP** and links to `/`.
  The `brand` prop is still accepted, so no page had to change, but it is ignored.
- Primary nav: **Compute / Silicon** (`/#compute-stages`) · **Run a workload** (`/workbench#run-your-workload`) · **Proof** (`/workbench/proof`) · **Pilot** (`/workbench/pilot`).
- **Verticals** menu: the existing Domains select (`src/components/DomainsDropdown.tsx`), relabelled. All 43 menu links are kept, and so are the experience ranking,
  the Φ annotations and the reuse hand-off.
- The old per-path nav sets (SEMI_NAV and NAV) are gone. Every link they had is still reachable from the primary nav or the Verticals menu, which `check-uiux-pr1` H5 asserts.
- The `run-your-workload` anchor already exists on Workbench B: it is `RUNNER_PANEL_ID` on the runner panel. No edit was needed there, and `src/app/workbench/**` is untouched.
- Pages that render no header (46 of 114, e.g. `/workbench`, `/workbench/robotics*`, proof, acceptance, convert) are unchanged. Adding the header there is planned for later PRs.

### Verticals menu labels (`src/lib/domains/groups.ts`). Labels only; no route or page changed
| Before | After |
|---|---|
| Group "Telemetry / Governance" | "Telematics / Governance" |
| Group "Global Misdiagnosis" | "Global Health Evidence" |
| Item "Diagnostics" (`/workbench/diagnostic`) | "System checks" |
| Item "Global · misdiagnosis" (`/workbench/global`) | "Global health evidence" |
| Offer, Pilot, Acquisition agent under Telemetry / Governance | moved into Compute / Silicon (after "Deploy or hand off") |

The old header item "Diagnostics" no longer exists. Its link (`/workbench/diagnostic`) is in the Verticals menu as "System checks".

### Site title (`src/app/layout.tsx`)
The default title is now "Shiyan DAP", replacing "Shiyan — one loop", and the description comes from the framing.

### Front page `/` (`src/app/page.tsx`, `src/components/SemiconductorDoor.tsx`, new `src/components/front/FrontSections.tsx`)
Order:
1. **Hero** (`SemiconductorDoor` default export; the name is kept for existing checks and imports). It has the h1 "Compute / Silicon", the line "Measurable computational improvement, with proof you can check.",
   the framing sentences, and three buttons: Run a workload (`/workbench#run-your-workload`), Start an assessment (`/assess`) and See the proof (`/workbench/proof`).
2. **Live today: verified runs on CPU**: static copy (submit, run on CPU with arm selection, verify against the reference output with a hash-chained log, measured cost, operator usage statement CSV). It makes no API calls and shows no figures.
3. **Declare, Assets & Proof**: Workspace A / Workbench B.
4. **The customer path**: Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → back to Workspace A, followed by assessment → characterization → optimization → proof → pilot or license, and then the existing five-stage `CustomerJourney`.
5. **What you get**, ending with: "Commercial outcomes, including savings, retention and willingness to pay, remain hypotheses until demonstrated with external customers."
6. **Three compute stages**: 1 live on CPU; 2 simulation only, which holds the full former Compute / Silicon reference content (`SiliconReference`: moat line, business architecture, v0.1.31 Versa reference card, software/virtualware/hardware, CTA row, engineering table, steps), `VerifiedComputeWin` and Aethel Virtual Silicon; 3 bring your own board, planned and not built.
7. **Research standards**: Universal Improvement Engine and Capability framework (text kept).
8. **Other verticals**: links only, to Physical AI / Robotics, Telematics / Governance and Medicare.
9. **Evidence status and boundaries**: a clearly labelled lower section that keeps the former "Measured improvement" status lines (including the pinned bridge sentence, the robotics note, the Level 4 and Medicare line), the menu paragraph, the scope sentence and the Boundaries grid. These lines have no other home yet.
10. **Footer** with the seven-line boundary strip.

## What moved where (nothing deleted)
| Content | Before | Now |
|---|---|---|
| Compute / Silicon reference (Versa card, moat, business architecture, sw/vw/hw, engineering table, steps) | top of `/` | `/` stage 2 (`SiliconReference` in `SemiconductorDoor.tsx`) |
| Five-stage `CustomerJourney` | inside the old door | `/` customer path (`ComputeJourney`) |
| `SiliconRoboticsTransfer` note (silicon-to-robotics transfer) | `/` Universal Improvement section | off the front page. It already renders on `/workbench/robotics`, `/workbench/universal-improvement` and `/workbench/compute-proof` (asserted), and `/` keeps a sentence pointing there |
| Robotics, Level 4 and Medicare status lines; "Domain boundary" line naming Global Misdiagnosis and ACA | `/` "Measured improvement" and "Boundaries" | `/` "Evidence status and boundaries" (labelled lower section, text unchanged) |
| Offer, Pilot, Acquisition agent menu entries | Telemetry / Governance group | Compute / Silicon group |
| Front page metadata description (FPGA-led) | `/` metadata | rewritten from the framing; the same facts stay on the page |

## Checks
- New: `scripts/check-uiux-pr1.ts`. It covers structure and order, the hero, the nav, the Verticals menu (every base Domains link and every base header link still reachable), kept content (every base front-page and door line, apart from the declared heading-level and import moves), internal links, wording bans on new text, and scope (no frozen path changed vs 288a1b5b, no new route).
  It is not wired into `package.json` because `package*.json` is frozen. Run it with `npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr1.ts`.
- Minimal expectation updates:
  - `check-semiconductor-nav.ts`: Compute group list (+Offer, Pilot, Acquisition agent); group labels Telematics / Governance and Global Health Evidence. **The bridge-sentence assertion is unchanged.**
  - `check-domain-rank.ts`: the same list and labels in the live-menu assertions. The synthetic rank sample is unchanged.
  - `check-proof-to-pilot.ts`: the Compute group is now 13 items, and the "no offer/pilot in Compute" clause is dropped because the owner moved them there. The robotics exclusion is kept.
  - `check-universal-improvement.ts`: "workbench header lists the page" now accepts the header rendering the Verticals menu that lists the page.
  - Customer Execution Phase 1–8 checks: PR 1 files are added to the later-phase allowlists. Phases 7 and 8 also exclude `src/app/page.tsx`, `src/app/layout.tsx` and `src/components/SiteHeader.tsx` from their byte-identical customer-surface check (B3). Phase 8 gains the same later-phase list as Phase 7. The rest of the customer surfaces (`src/app/workspace`, `src/app/workbench`, the customer panels and `src/lib/customer-execution/`) stay byte-identical.
- Frozen areas untouched: `src/lib/level4/**`, `hw/scp4d/**`, `src/scp/**`, `/api/v1/runs`, `/api/v1/exec/**`, `src/lib/aethel-v1/**`, `src/lib/aethel-exec/**`, `src/core/**`, `reports/**`, `src/acv/**`, `fixtures/**`, `README.md`, `package*.json`, `db/migrations`, `src/lib/customer-execution/**`.
- No new endpoint, secret, migration or billing write.

## Not in this PR
`/workspace` (Workspace A page), the Workbench B layout, proof/acceptance/convert, vertical hubs, and headers on the 46 header-less pages are all later PRs.
The bridge sentence "…bridge the gap between silicon performance and real-world physical autonomy" stays for now. Its removal and the matching
`check-semiconductor-nav.ts` update are prepared on the local branch `feat/uiux-drop-silicon-sentence` for the owner's decision.

## Boundaries
- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY.
- Physical chip NOT_ESTABLISHED.
- Acquisition gate LOCKED (0 of 5).
- Physical board remains "needs real board".
