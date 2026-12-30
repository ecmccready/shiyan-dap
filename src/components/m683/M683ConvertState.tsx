import type { ReactNode } from "react";
import Link from "next/link";
import { M692_PRICING_PLAIN_RULE } from "@/lib/autonomous-heterogeneous-compute/m692-customer-pricing";

/**
 * Convert step framing. The original Convert page is a fixed Robotics illustration,
 * preserved unchanged under a collapsed, non-interactive disclosure.
 */
export function M683ConvertState({ children }: { children: ReactNode }) {
  return (
    <div className="bg-black text-white">
      <div className="mx-auto max-w-3xl px-6 pb-8 pt-16">
        <p className="mb-4 text-xs uppercase tracking-widest text-emerald-400">Aethel Node · Conversion</p>
        <h1 className="mb-6 text-4xl font-semibold">Prove the outcome. Then decide.</h1>

        <section id="convert-no-result" className="mb-8 rounded-xl border border-zinc-800 bg-zinc-950 p-6">
          <h2 className="mb-3 text-xl font-semibold">No accepted result yet</h2>
          <p className="mb-5 text-zinc-300">
            Run your own workload or open your proof file, then review the result on the acceptance step.
            There is nothing to purchase from this page.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/workbench#run-your-workload" className="rounded bg-emerald-600 px-6 py-2 text-white hover:bg-emerald-500">
              Run a workload
            </Link>
            <Link href="/workbench/proof#customer-proof-file" className="rounded border border-zinc-700 px-6 py-2 text-white hover:border-zinc-500">
              Open a customer proof file
            </Link>
            <Link href="/workbench/acceptance" className="rounded border border-zinc-700 px-6 py-2 text-white hover:border-zinc-500">
              Go to acceptance
            </Link>
          </div>
        </section>

        <section id="convert-pricing-rule" className="mb-8 rounded-xl border border-zinc-800 bg-zinc-950 p-6">
          <h2 className="mb-3 text-xl font-semibold">Proposed pricing rule</h2>
          <ul className="list-disc space-y-2 pl-5 text-zinc-300">
            {M692_PRICING_PLAIN_RULE.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-zinc-400">
            This is a proposed rule, not a contract and not existing revenue. Customer savings stay unmeasured until a customer run.
            When a proof shows no improvement, there is no success fee and no change to adopt.
          </p>
        </section>

        <details id="convert-robotics-example" className="mb-6 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
          <summary className="cursor-pointer px-6 py-4 text-sm text-zinc-300">
            Example only · Robotics vertical · not your result
          </summary>
          <p className="px-6 text-sm text-zinc-400">
            The content below is a fixed illustration from the Robotics vertical. It is not a verified or accepted
            result for you, it is not a Compute/Silicon result, and its controls are disabled.
          </p>
          <div id="convert-robotics-example-content" inert className="select-none [&_main]:py-8 [&>div]:min-h-0">
            {children}
          </div>
        </details>

        <nav aria-label="Related conversion pages" className="flex flex-wrap gap-4 text-sm text-zinc-400">
          <Link href="/workbench/journey" className="underline hover:text-white">Workbench journey</Link>
          <Link href="/workbench/flywheel" className="underline hover:text-white">Founder Reference Flywheel (Live)</Link>
        </nav>
      </div>
    </div>
  );
}
