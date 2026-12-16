"use client";

import { Component, Suspense, type ReactNode } from "react";
import Link from "next/link";

/**
 * Keeps /workbench/compute-proof rendering when the customer savings table cannot be read (UI/UX PR 2).
 * The table is read from the evidence fixtures at request time. On the production deployment that read fails
 * on this force-dynamic route. Without a boundary the failure took the whole page down (server HTML fell back
 * to "Loading workbench…"), so no section anchor on the page existed on load and every
 * /workbench/compute-proof#… link landed nowhere.
 * The Suspense boundary keeps the server failure local to this table. The error boundary does the same in the browser.
 * The fallback keeps the #customer-savings anchor and points to the same table on the Virtual Silicon page,
 * which is prerendered. Nothing is removed. Where the read works (locally, in checks), the table renders as before.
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

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Unavailable /> : this.props.children;
  }
}

export function CustomerSavingsBoundary({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Unavailable />}>
      <Boundary>{children}</Boundary>
    </Suspense>
  );
}
