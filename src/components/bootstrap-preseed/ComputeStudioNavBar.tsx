import Link from "next/link";

/**
 * M541 - Calm Compute / Silicon Studio Navigation Bar.
 * Pass 3, PR 1 of 5 in the M531-M546 Compute / Silicon First-Vertical Shoring-Up,
 * Bootstrap -> Pre-Seed Commercial Trajectory & README sequence.
 *
 * A minimal, shared navigation strip across the Compute / Silicon Studio routes:
 *   /launch (Launch), /asset (Asset), /evaluate (Evaluate), /foundry (Foundry),
 *   /pre-seed (Bootstrap -> Pre-Seed), /workbench (Workbench).
 *
 * The optional activeRoute prop applies subtle active styling and aria-current.
 * Purely presentational, server-safe, zero dashboard clutter, zero data fetching.
 */

export const M541_MILESTONE = "M541" as const;

export type ComputeStudioRoute =
  | "/launch"
  | "/asset"
  | "/evaluate"
  | "/foundry"
  | "/pre-seed"
  | "/workbench"
  | "/e3-intelligence"
  | "/frontiers"
  | "/enterprise"
  | "/frontier-redefinition"
  | "/heterogeneous-compute";

export interface ComputeStudioNavItem {
  readonly href: ComputeStudioRoute;
  readonly label: string;
}

export const COMPUTE_STUDIO_NAV_ITEMS: readonly ComputeStudioNavItem[] = Object.freeze([
  { href: "/launch", label: "Launch" },
  { href: "/asset", label: "Asset" },
  { href: "/evaluate", label: "Evaluate" },
  { href: "/foundry", label: "Foundry" },
  { href: "/pre-seed", label: "Bootstrap → Pre-Seed" },
  { href: "/workbench", label: "Workbench" },
  { href: "/e3-intelligence", label: "E3 Intelligence" },
  { href: "/frontiers", label: "Frontiers" },
  { href: "/enterprise", label: "Enterprise" },
  { href: "/frontier-redefinition", label: "Frontier Redefinition" },
  { href: "/heterogeneous-compute", label: "Heterogeneous Compute" },
]);

export interface ComputeStudioNavBarProps {
  readonly activeRoute?: ComputeStudioRoute;
}

const BASE_LINK =
  "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2dd4bf]/40";
const ACTIVE_LINK = "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#f3f5f8]";
const IDLE_LINK =
  "border-transparent text-[#b6c0ce] hover:border-white/[0.12] hover:bg-[#161c25] hover:text-[#f3f5f8]";

export function ComputeStudioNavBar({ activeRoute }: ComputeStudioNavBarProps) {
  return (
    <nav
      aria-label="Compute / Silicon Studio"
      data-compute-studio-nav-bar={M541_MILESTONE}
      className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-full border border-white/[0.08] bg-[#11151c]/80 px-3 py-2">
        <span className="pl-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#7b8798]">
          Compute / Silicon Studio
        </span>
        <ul className="flex flex-wrap items-center gap-1">
          {COMPUTE_STUDIO_NAV_ITEMS.map((item) => {
            const active = item.href === activeRoute;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  data-studio-nav-item={item.href}
                  data-studio-nav-active={active ? "true" : "false"}
                  className={BASE_LINK + " " + (active ? ACTIVE_LINK : IDLE_LINK)}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

export default ComputeStudioNavBar;
