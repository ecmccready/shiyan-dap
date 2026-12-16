import Link from "next/link";

/**
 * The customer path as one strip (UI/UX PR 2): Commercial Entry → Workspace A → Workbench B → Proof → Acceptance →
 * Paid conversion → back to Workspace A. Presentational only: no data, no hooks, no API calls.
 * The current step is highlighted and marked with aria-current="step".
 */
export type PathStep = "entry" | "workspace" | "workbench" | "proof" | "acceptance" | "convert";

export const CUSTOMER_PATH_STEPS: readonly { key: PathStep; label: string; href: string }[] = [
  { key: "entry", label: "Commercial Entry", href: "/" },
  { key: "workspace", label: "Workspace A", href: "/workspace" },
  { key: "workbench", label: "Workbench B", href: "/workbench#run-your-workload" },
  { key: "proof", label: "Proof", href: "/workbench/proof" },
  { key: "acceptance", label: "Acceptance", href: "/workbench/acceptance" },
  { key: "convert", label: "Paid conversion", href: "/workbench/convert" },
];

export default function CustomerPathStrip({ current, className = "" }: { current?: PathStep; className?: string }) {
  return (
    <nav aria-label="Customer path" data-customer-path-strip className={"w-full " + className}>
      <ol className="flex items-center gap-1 overflow-x-auto whitespace-nowrap py-1 text-xs sm:flex-wrap sm:text-sm">
        {CUSTOMER_PATH_STEPS.map((step, i) => {
          const active = step.key === current;
          return (
            <li key={step.key} className="flex items-center gap-1">
              {i > 0 ? <span aria-hidden className="text-zinc-600">→</span> : null}
              <Link
                href={step.href}
                aria-current={active ? "step" : undefined}
                data-step={step.key}
                className={
                  "inline-flex h-8 items-center rounded-full border px-3 " +
                  (active ? "border-emerald-500 bg-emerald-500/10 font-medium text-white" : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-white")
                }
              >
                {step.label}
              </Link>
            </li>
          );
        })}
        <li className="flex items-center gap-1">
          <span aria-hidden className="text-zinc-600">→</span>
          <Link href="/workspace" data-step="back" className="inline-flex h-8 items-center rounded-full border border-dashed border-zinc-800 px-3 text-zinc-500 hover:text-white">
            back to Workspace A
          </Link>
        </li>
      </ol>
    </nav>
  );
}
