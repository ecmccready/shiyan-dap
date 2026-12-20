"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

export type NextStep = { label: string; href: string; note: string; previous: { label: string; href: string }; carryWorkload: boolean };

export const NEXT_STEPS: Readonly<Record<string, NextStep>> = {
  "/workbench/proof": {
    label: "Acceptance",
    href: "/workbench/acceptance",
    note: "Review the measured evidence with the customer, then run the acceptance contract.",
    previous: { label: "Workbench B", href: "/workbench#run-your-workload" },
    carryWorkload: true,
  },
  "/workbench/acceptance": {
    label: "Paid conversion",
    href: "/workbench/convert",
    note: "Conversion stays a human decision, taken after the customer accepts the evidence.",
    previous: { label: "Proof", href: "/workbench/proof" },
    carryWorkload: true,
  },
  "/workbench/convert": {
    label: "back to Workspace A",
    href: "/workspace",
    note: "Declare the next workload and keep solving the compute cost problem, one verified run at a time.",
    previous: { label: "Acceptance", href: "/workbench/acceptance" },
    carryWorkload: false,
  },
};

const WORKLOAD_ID = /^wl-[0-9a-f]{32}$/;

export function withWorkload(href: string, workload: string | null): string {
  if (!workload || !WORKLOAD_ID.test(workload)) return href;
  return href + (href.includes("?") ? "&" : "?") + "workload=" + workload;
}

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}
const readSearch = () => window.location.search;
const readServerSearch = () => "";

export default function PipelineNextStep({ placement }: { placement: "top" | "bottom" }) {
  const pathname = usePathname();
  const step = NEXT_STEPS[pathname];
  const search = useSyncExternalStore(subscribeToLocation, readSearch, readServerSearch);
  const workload = new URLSearchParams(search).get("workload");
  if (!step) return null;
  const next = step.carryWorkload ? withWorkload(step.href, workload) : step.href;
  const previous = step.previous.href.startsWith("/workbench/") ? withWorkload(step.previous.href, workload) : step.previous.href;

  if (placement === "top") {
    return (
      <p className="text-xs text-[#7b8798]" data-pipeline-next="top">
        Next step:{" "}
        <Link href={next} className="font-medium text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]">
          {step.label} →
        </Link>
      </p>
    );
  }
  return (
    <nav aria-label="Next step in the customer pipeline" data-pipeline-next="bottom" className="bg-[#090b0e] text-[#f3f5f8]">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 border-t border-white/[0.08] px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#7b8798]">Next pipeline step</p>
          <p className="mt-1.5 text-sm text-[#b6c0ce]">{step.note}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Link
            href={previous}
            className="inline-flex h-10 items-center rounded-full border border-white/[0.12] px-4 text-sm text-[#b6c0ce] transition-colors hover:border-white/[0.24] hover:text-[#f3f5f8]"
          >
            ← {step.previous.label}
          </Link>
          <Link
            href={next}
            className="inline-flex h-10 items-center rounded-full bg-[#2dd4bf] px-5 text-sm font-medium text-[#061311] transition-colors hover:bg-[#5eead4]"
          >
            {step.label === "back to Workspace A" ? "Back to Workspace A" : "Continue to " + step.label} →
          </Link>
        </div>
      </div>
    </nav>
  );
}
