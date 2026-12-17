"use client";

import { usePathname } from "next/navigation";
import SiteHeader from "../SiteHeader";

/**
 * Route chrome for the remaining pages that render no SiteHeader of their own (UI/UX PR 6), mounted once in the root
 * layout before VerticalChrome and PipelineChrome. Presentation only: the underlying page files stay untouched and
 * pages that already have SiteHeader (directly, via Level4Shell, via PipelineChrome, or via VerticalChrome) get null.
 */
export const HEADER_CHROME_ROUTES: Readonly<Record<string, string>> = {
  "/agents": "Agents",
  "/ledger": "Ledger",
  "/marketplace": "Marketplace",
  "/opportunity": "Opportunity",
  "/self": "Self",
  "/track/visual": "Track",
  "/upload": "Upload",
  "/validation": "Validation",
  "/workbench/customer-proof": "Customer proof",
  "/workbench/engine": "Engine",
  "/workbench/execute": "Execute",
  "/workbench/flywheel": "Flywheel",
  "/workbench/loop": "Loop",
  "/workbench/opportunity": "Opportunity",
  "/workbench/review": "Review",
  "/workbench/safety/loop": "Safety loop",
  "/workspace/channel": "Channels",
};

const CLIENT_RUN_RE = /^\/workbench\/client\/[^/]+$/;

export function headerSectionForPath(pathname: string): string | null {
  const exact = HEADER_CHROME_ROUTES[pathname];
  if (exact) return exact;
  if (CLIENT_RUN_RE.test(pathname)) return "Client";
  return null;
}

export default function SiteHeaderChrome() {
  const pathname = usePathname();
  const section = headerSectionForPath(pathname);
  if (!section) return null;
  return (
    <div data-site-header-chrome="dark" className="bg-black text-white">
      <SiteHeader section={section} />
    </div>
  );
}
