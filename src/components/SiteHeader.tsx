"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import DomainsDropdown from "./DomainsDropdown";

/**
 * Shared top navigation across commercial and workbench surfaces.
 * Keeps primary links quiet and scannable while the Verticals menu reaches every vertical route.
 */
const NAV = [
  { href: "/#compute-stages", label: "Compute / Silicon" },
  { href: "/workbench#run-your-workload", label: "Run a workload" },
  { href: "/workbench/proof", label: "Proof" },
  { href: "/workbench/pilot", label: "Pilot" },
] as const;

function isCurrent(pathname: string, href: string): boolean {
  const path = href.split("#")[0]!.split("?")[0]!;
  if (path === "/") return false;
  return pathname === path;
}

export default function SiteHeader({ section }: { section?: string; brand?: string }) {
  const pathname = usePathname();
  const showSection = Boolean(section) && !(pathname === "/" && section === "Compute / Silicon");

  return (
    <header
      className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090b0e]/90 backdrop-blur-md"
      data-site-header
    >
      <div className="mx-auto flex max-w-6xl min-w-0 flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <Link
            href="/"
            className="whitespace-nowrap text-sm font-semibold tracking-tight text-[#f3f5f8] transition-colors hover:text-white"
            data-brand
          >
            Shiyan DAP
          </Link>
          {showSection ? (
            <span
              className="hidden truncate border-l border-white/[0.1] pl-3 text-xs tracking-wide text-[#8b96a6] md:inline"
              data-section
            >
              {section}
            </span>
          ) : null}
        </div>
        <nav
          aria-label="Primary"
          className="-mx-2 flex w-full min-w-0 items-center gap-1 overflow-x-auto whitespace-nowrap text-sm sm:mx-0 sm:w-auto"
          data-primary-nav
        >
          {NAV.map((n) => {
            const current = isCurrent(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={current ? "page" : undefined}
                className={
                  "rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm " +
                  (current
                    ? "bg-white/[0.07] text-[#f3f5f8]"
                    : "text-[#9aa6b8] hover:bg-white/[0.04] hover:text-[#f3f5f8]")
                }
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="w-full min-w-0 sm:ml-auto sm:w-auto">
          <DomainsDropdown />
        </div>
      </div>
    </header>
  );
}
