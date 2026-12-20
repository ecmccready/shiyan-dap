"use client";

import { useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DOMAIN_ITEMS } from "@/lib/domains/groups";
import { useRankedDomainGroups } from "@/lib/domains/use-ranked-groups";
import { hrefFor, phiSuffix } from "@/lib/domains/experience-rank";

const ROE_HREF = "/workbench/autonomous?roe_drive=1";

function domainFor(pathname: string, search: string): string {
  if (pathname === "/workbench/autonomous" && new URLSearchParams(search).get("roe_drive") === "1") return ROE_HREF;
  let best = "";
  for (const i of DOMAIN_ITEMS) {
    if (i.href.includes("?") || i.href.includes("#") || i.href.startsWith("/api/")) continue;
    if ((pathname === i.href || pathname.startsWith(i.href + "/")) && i.href.length > best.length) best = i.href;
  }
  return best;
}

export default function DomainsDropdown() {
  const pathname = usePathname();
  const router = useRouter();
  const search = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => "",
  );
  const selectedDomain = domainFor(pathname, search);
  const groups = useRankedDomainGroups();
  const activeGroup = groups.find((g) => g.items.some((i) => i.href === selectedDomain));
  const verticalLabel = activeGroup ? activeGroup.label : "Select a vertical";

  return (
    <label className="flex w-full min-w-0 items-center gap-2.5 text-xs text-[#8b96a6] sm:w-auto">
      <span className="shrink-0 uppercase tracking-wider">Verticals</span>
      <select
        data-domain-select
        aria-label="Verticals menu"
        value=""
        onChange={(e) => {
          const v = e.target.value;
          if (!v || v.startsWith("planned:")) return;
          const item = groups.flatMap((g) => g.items).find((i) => i.href === v);
          const target = item ? hrefFor(item) : v;
          if (target.startsWith("/api/")) window.location.assign(target);
          else router.push(target);
        }}
        className="h-9 min-w-0 w-full max-w-full flex-1 rounded-full border border-white/[0.1] bg-[#11151c] px-3.5 text-xs text-[#f3f5f8] transition-colors hover:border-white/[0.18] focus:border-[#2dd4bf]/50 focus:outline-none sm:w-auto sm:flex-none sm:text-sm"
      >
        <option value="" disabled>
          {verticalLabel}
        </option>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((i) => (
              <option
                key={i.planned ? `planned:${i.label}` : `${i.label}|${i.href}`}
                value={i.planned ? `planned:${i.label}` : i.href}
                disabled={i.planned === true}
                data-phi={i.phi ?? undefined}
                data-reuse-run={i.reuseRunId ?? undefined}
              >
                {i.label}
                {phiSuffix(i)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
