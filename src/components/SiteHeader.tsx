"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import DomainsDropdown from "./DomainsDropdown";

/**
 * One shared header (UI/UX PR 1). The same primary nav on every page that renders it; the Verticals menu
 * (DomainsDropdown) keeps every existing domain link reachable. The brand is always "Shiyan DAP".
 * The brand prop is accepted for compatibility with existing pages and ignored.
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
  return (
    <header className="border-b border-zinc-800/80 bg-[#0c0d10]/95" data-site-header>
      <div className="mx-auto flex max-w-6xl min-w-0 flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <Link href="/" className="whitespace-nowrap font-semibold tracking-tight text-[#f4f1ea]" data-brand>
            Shiyan DAP
          </Link>
          {section ? <span className="hidden truncate text-sm text-zinc-500 md:inline" data-section>{section}</span> : null}
        </div>
        <nav aria-label="Primary" className="-mx-2 flex w-full min-w-0 items-center gap-1 overflow-x-auto whitespace-nowrap text-sm sm:mx-0 sm:w-auto" data-primary-nav>
          {NAV.map((n) => {
            const current = isCurrent(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={current ? "page" : undefined}
                className={"rounded-full px-2 py-1 hover:text-white " + (current ? "text-white" : "text-zinc-400")}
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
