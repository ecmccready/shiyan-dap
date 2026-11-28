import type { DomainGroup } from "./experience-rank";

/**
 * Domain selector for the Compute / Silicon front door.
 * Only the semiconductor journey and the two silicon evidence pages are listed.
 * Other routes stay in the app and are not deleted. The front door links /workbench once.
 */
export const DOMAIN_GROUPS: DomainGroup[] = [
  {
    label: "Semiconductor / FPGA (Core)",
    items: [
      { label: "Semiconductor / FPGA (Core)", href: "/" },
      { label: "Workload assessment · Discover", href: "/assess" },
      { label: "Characterize", href: "/journey/characterize" },
      { label: "Optimize", href: "/journey/optimize" },
      { label: "Prove", href: "/journey/prove" },
      { label: "Deploy or hand off", href: "/journey/deploy" },
      { label: "Computational Improvement Proof", href: "/workbench/compute-proof" },
      { label: "Reference Data Ledger", href: "/workbench/reference-ledger" },
    ],
  },
];

export const DOMAIN_ITEMS = DOMAIN_GROUPS.flatMap((group) => group.items);
