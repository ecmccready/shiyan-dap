import type { ReactNode } from "react";
import Link from "next/link";
import { buildCustomerSavings } from "@/lib/capability/customer-savings";

/**
 * Keeps /workbench/compute-proof rendering when the customer savings table cannot be read (UI/UX PR 2).
 * The table is read from the evidence fixtures at request time. On the production deployment that read fails
 * on this force-dynamic route. Before this guard, the failure took the whole page down: the server HTML fell
 * back to "Loading workbench…", so no section anchor existed on load and every /workbench/compute-proof#… link
 * landed nowhere.
 * Server component: it tries the same read first. If the read fails, it renders this fallback instead of the
 * table, so the rest of the page renders on the server. The fallback keeps the #customer-savings anchor and
 * points to the same table on the Virtual Silicon page, which is prerendered. Nothing is removed. Where the read
 * works (locally, in checks), the table renders exactly as before.
 */
function Unavailable() {
  return (
    <section id="customer-savings" className="scroll-mt-8 space-y-2 rounded-xl border border-zinc-700 p-5" data-customer-savings-unavailable>
      <h2 className="text-xl font-semibold">Customer savings and hardware table</h2>
      <p className="text-sm text-zinc-400">
        This table is read from the evidence fixtures when the page is requested, and that read is not available on this deployment.
        The same table is on the Virtual Silicon page.
      </p>
      <p className="text-sm">
        <Link href="/workbench/virtual-silicon#customer-savings" className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300">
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
