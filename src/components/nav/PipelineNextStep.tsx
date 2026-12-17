"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

/**
 * Next-step call to action along the customer pipeline (UI/UX PR 4):
 * Proof → Acceptance → Paid conversion → back to Workspace A.
 * Rendered by PipelineChrome above the page (compact) and by the root layout after the page (full), on these three
 * exact paths only. The pages, their layouts and the evidence panels stay unchanged. A valid ?workload= id is carried
 * to the next pipeline step (never a key).
 */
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

// The query string is read from the browser location (empty on the server), so the root layout needs no Suspense boundary.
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
      <p className="text-xs text-zinc-400" data-pipeline-next="top">
        Next step:{" "}
        <Link href={next} className="font-medium text-emerald-400 underline underline-offset-2 hover:text-emerald-300">
          {step.label} →
        </Link>
      </p>
    );
  }
  return (
    <nav aria-label="Next step in the customer pipeline" data-pipeline-next="bottom" className="bg-black text-white">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 border-t border-zinc-900 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-emerald-400">Next step</p>
          <p className="mt-1 text-sm text-zinc-300">{step.note}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Link href={previous} className="rounded border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:border-zinc-500">
            ← {step.previous.label}
          </Link>
          <Link href={next} className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500">
            {step.label === "back to Workspace A" ? "Back to Workspace A" : "Continue to " + step.label} →
          </Link>
        </div>
      </div>
    </nav>
  );
}
