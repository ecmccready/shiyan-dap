import { DOMAIN_GROUPS } from "@/lib/domains/groups";

/**
 * Vertical hubs (UI/UX PR 5). Each vertical outside Compute / Silicon gets one hub route that groups its existing
 * pages. The page lists come from the Verticals menu (DOMAIN_GROUPS), so a hub always links the same pages as the
 * header menu; no page is moved, renamed or removed. Compute / Silicon keeps the front page.
 */
export type HubKey = "robotics" | "telematics" | "medicare";
export type HubLink = { label: string; href: string };
/** pagesWithOwnHeader: the section's pages that already render the shared header ("all" or exact paths). */
export type HubSection = { title: string; group: string; links: readonly HubLink[]; pagesWithOwnHeader: "all" | readonly string[] };
export type Hub = {
  key: HubKey;
  href: string;
  title: string;
  lead: string;
  status: readonly string[];
  sections: readonly HubSection[];
};

const groupLinks = (label: string): readonly HubLink[] =>
  (DOMAIN_GROUPS.find((g) => g.label === label)?.items ?? []).map((i) => ({ label: i.label, href: i.href }));

export const HUBS: readonly Hub[] = [
  {
    key: "robotics",
    href: "/robotics",
    title: "Physical AI / Robotics",
    lead: "A separate vertical for long-horizon robotics policies: the policy pages, the benchmark, the value view and the experiment record, grouped in one place.",
    status: [
      "Status: synthetic. These pages use synthetic fixtures; there is no field metric.",
      "Real robot control remains outside the engine.",
    ],
    sections: [{ title: "Robotics pages", group: "Physical AI / Robotics", links: groupLinks("Physical AI / Robotics"), pagesWithOwnHeader: [] }],
  },
  {
    key: "telematics",
    href: "/telematics",
    title: "Telematics / Governance",
    lead: "A separate vertical for governed runs: Level 4 runs and status, the end-to-end proof journey, the evidence conditions and the proof contract, plus the global health evidence pages.",
    status: [
      "The Level 4 plant is linked, not modified.",
      "Global health evidence pages show our own constructed cases; no outside party has reviewed them.",
    ],
    sections: [
      { title: "Telematics / Governance pages", group: "Telematics / Governance", links: groupLinks("Telematics / Governance"), pagesWithOwnHeader: ["/workbench/history"] },
      { title: "Global health evidence pages", group: "Global Health Evidence", links: groupLinks("Global Health Evidence"), pagesWithOwnHeader: "all" },
    ],
  },
  {
    key: "medicare",
    href: "/medicare",
    title: "Medicare intelligence",
    lead: "A separate vertical for public-data intelligence over a synthetic fixture.",
    status: ["Medicare intelligence is a public-data fixture.", "No PHI. No clinical claims."],
    sections: [{ title: "Medicare pages", group: "Medicare intelligence", links: groupLinks("Medicare intelligence"), pagesWithOwnHeader: "all" }],
  },
];

export const hubFor = (key: HubKey): Hub => HUBS.find((h) => h.key === key)!;

/** Which hub an existing vertical page belongs to (exact path match on the hub's links; pipeline pages excluded),
 * and whether that page already renders the shared header. */
export function hubForPath(pathname: string): { hub: Hub; ownHeader: boolean } | null {
  if (pathname === "/workbench/proof") return null;
  for (const hub of HUBS) for (const s of hub.sections) {
    if (!s.links.some((l) => l.href.split("?")[0] === pathname)) continue;
    return { hub, ownHeader: s.pagesWithOwnHeader === "all" || s.pagesWithOwnHeader.includes(pathname) };
  }
  return null;
}
