import type { DomainGroup } from "./experience-rank";

/**
 * Domain selector (shown as the Verticals menu in the header). Compute / Silicon is the first group and keeps the
 * semiconductor links and its commercial pages (offer, pilot, acquisition agent), then the capability standard,
 * then the Universal Improvement Engine.
 * Later groups are routes that already exist as pages.
 * ACA reference and International healthcare have no page, so they are not listed.
 * Telemetry and proof API handlers are not pages, so they are not listed.
 * /workbench/status is listed once, under Telematics / Governance.
 */
export const DOMAIN_GROUPS: DomainGroup[] = [
  {
    label: "Compute / Silicon",
    items: [
      { label: "Semiconductor / FPGA (Core)", href: "/" },
      { label: "Workload assessment · Discover", href: "/assess" },
      { label: "Characterize", href: "/journey/characterize" },
      { label: "Optimize", href: "/journey/optimize" },
      { label: "Prove", href: "/journey/prove" },
      { label: "Deploy or hand off", href: "/journey/deploy" },
      { label: "Offer", href: "/workbench/offer" },
      { label: "Pilot", href: "/workbench/pilot" },
      { label: "Acquisition agent", href: "/workbench/acquisition" },
      { label: "Computational Improvement Proof", href: "/workbench/compute-proof" },
      { label: "Reference Data Ledger", href: "/workbench/reference-ledger" },
      { label: "Capability & Evidence Standard", href: "/workbench/capability-standard" },
      { label: "Universal Improvement Engine", href: "/workbench/universal-improvement" },
    ],
  },
  {
    label: "Physical AI / Robotics",
    items: [
      { label: "Long-horizon robotics policies", href: "/workbench/robotics" },
      { label: "Robotics benchmark", href: "/workbench/robotics/benchmark" },
      { label: "Robotics value", href: "/workbench/robotics/value" },
      { label: "Robotics experiment", href: "/workbench/robotics/experiment" },
      { label: "Robotics policies", href: "/workbench/robotics/policies" },
    ],
  },
  {
    label: "Telematics / Governance",
    items: [
      { label: "Level 4 run", href: "/workbench/autonomous", experience: { reuse: true } },
      { label: "Level 4 status", href: "/workbench/status" },
      { label: "End-to-end proof journey", href: "/workbench/journey" },
      { label: "Proof", href: "/workbench/proof" },
      { label: "Result", href: "/workbench/result" },
      { label: "History", href: "/workbench/history" },
      { label: "Five evidence conditions", href: "/workbench/conditions" },
      { label: "Proof contract", href: "/workbench/contract" },
      { label: "Authoritative evidence", href: "/workbench/evidence" },
    ],
  },
  {
    label: "Medicare intelligence",
    items: [
      { label: "Medicare · Public Data Intelligence", href: "/workbench/medicare" },
    ],
  },
  {
    label: "Global Health Evidence",
    items: [
      { label: "System checks", href: "/workbench/diagnostic" },
      { label: "Safety", href: "/workbench/safety" },
      { label: "Global health evidence", href: "/workbench/global" },
    ],
  },
  {
    label: "AI / Computational workloads",
    items: [
      { label: "Workbench", href: "/workbench" },
      { label: "Marketplace", href: "/workbench/marketplace", experience: { reuse: true } },
      { label: "Loop · closed loop", href: "/loop" },
      { label: "Recursive improvement", href: "/workbench/loop" },
      { label: "ROE · Reciprocal Optimization Engine", href: "/workbench/autonomous?roe_drive=1" },
      { label: "Proof-to-Payment Engine", href: "/workbench/engine" },
      { label: "Customer opportunity", href: "/workbench/opportunity" },
      { label: "Workbench execution", href: "/workbench/execute" },
      { label: "Human disposition", href: "/workbench/review" },
      { label: "Conversion", href: "/workbench/convert" },
      { label: "Founder Reference Flywheel", href: "/workbench/flywheel" },
      { label: "Start a durable run", href: "/workbench/home#guided-run" },
    ],
  },
];

export const DOMAIN_ITEMS = DOMAIN_GROUPS.flatMap((group) => group.items);
