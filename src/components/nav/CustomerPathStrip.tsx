import Link from "next/link";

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
      <ol className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap py-1 text-xs sm:flex-wrap">
        {CUSTOMER_PATH_STEPS.map((step, i) => {
          const active = step.key === current;
          return (
            <li key={step.key} className="flex items-center gap-1.5">
              {i > 0 ? (
                <span aria-hidden="true" className="text-[#8b96a6]">
                  →
                </span>
              ) : null}
              <Link
                href={step.href}
                aria-current={active ? "step" : undefined}
                data-step={step.key}
                className={
                  "inline-flex h-8 items-center rounded-full border px-3 transition-colors " +
                  (active
                    ? "border-[#2dd4bf]/40 bg-[#2dd4bf]/12 font-medium text-[#f3f5f8]"
                    : "border-white/[0.08] bg-[#11151c] text-[#9aa6b8] hover:border-white/[0.16] hover:text-[#f3f5f8]")
                }
              >
                {step.label}
              </Link>
            </li>
          );
        })}
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="text-[#8b96a6]">
            →
          </span>
          <Link
            href="/workspace"
            data-step="back"
            className="inline-flex h-8 items-center rounded-full border border-dashed border-white/[0.12] px-3 text-[#9aa6b8] transition-colors hover:border-white/[0.22] hover:text-[#f3f5f8]"
          >
            back to Workspace A
          </Link>
        </li>
      </ol>
    </nav>
  );
}
