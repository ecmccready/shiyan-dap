import type { ReactNode } from "react";
import Link from "next/link";
import { buildCustomerSavings } from "@/lib/capability/customer-savings";

/**
 * Keeps /workbench/compute-proof rendering when the customer savings table cannot be read at request time.
 * Preserves the single #customer-savings anchor and points directly to the prerendered table on /workbench/virtual-silicon.
 */
function Unavailable() {
  return (
    <section
      id="customer-savings"
      className="scroll-mt-8 space-y-3 rounded-xl border border-white/[0.08] bg-[#11151c] p-6"
      data-customer-savings-unavailable
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8]">
          Customer savings and hardware table
        </h2>
        <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
          FIXTURE REFERENCE
        </span>
      </div>
      <p className="max-w-3xl text-sm leading-relaxed text-[#9aa6b8]">
        The full fixture-backed customer savings and hardware comparison table is prerendered on the Virtual Silicon
        page for direct inspection.
      </p>
      <p className="text-sm">
        <Link
          href="/workbench/virtual-silicon#customer-savings"
          className="text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]"
        >
          Open the table on the Virtual Silicon page
        </Link>
      </p>
    </section>
  );
}

export function CustomerSavingsBoundary({ children }: { children: ReactNode }) {
  try {
    buildCustomerSavings();
  } catch {
    return <Unavailable />;
  }
  return <>{children}</>;
}
