"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * M680 - Shows its children only on the /workbench index route. The /workbench layout wraps every
 * /workbench/* route, so the product intro and "What we've proven" must not leak onto sub-routes.
 * Server components can be passed through as children, so the results registry stays server-only.
 */
export function WorkbenchIndexOnly({
  children,
  placement,
}: {
  children: ReactNode;
  placement: "top" | "bottom";
}) {
  const pathname = usePathname();
  if (pathname !== "/workbench") return null;
  return (
    <div
      data-workbench-product-surface={placement}
      className="mx-auto w-full max-w-5xl px-4 text-zinc-300 sm:px-6"
    >
      {children}
    </div>
  );
}

export default WorkbenchIndexOnly;
