"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import SiteHeader from "../SiteHeader";
import { hubForPath } from "../verticals/hubs";

/**
 * Route chrome for existing vertical pages (UI/UX PR 5), mounted once in the root layout before the pipeline chrome.
 * On a page that belongs to a vertical hub it shows a link back to that hub, and the shared header on the pages that
 * render none of their own. Presentation only: the vertical pages themselves are unchanged.
 */
export default function VerticalChrome() {
  const pathname = usePathname();
  const match = hubForPath(pathname);
  if (!match) return null;
  const { hub, ownHeader } = match;
  return (
    <div data-vertical-chrome={hub.key} className="bg-black text-white">
      {ownHeader ? null : <SiteHeader section={hub.title} />}
      <div className="mx-auto max-w-6xl border-b border-zinc-900 px-4 py-2 text-xs sm:px-6">
        <Link href={hub.href} className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">
          ← {hub.title} hub
        </Link>
      </div>
    </div>
  );
}
