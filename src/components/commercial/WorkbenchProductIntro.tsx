import WorkbenchHashScroll from "@/components/m685/WorkbenchHashScroll";

const CUSTOMER_WORKFLOW_STEPS = [
  ["1. Bring a workload", "Choose a workload and its correctness check."],
  ["2. See its baseline", "Measure its current CPU cost before changing anything."],
  ["3. Try improvements", "Run a few bounded alternative setups on live CPU."],
  ["4. Check the proof", "Read the verified receipt, with the full cost of searching and running counted."],
  ["5. Keep whichever version is better", "Keep the improved setup, or keep your original if nothing beat it."],
] as const;

/**
 * M680 - Customer-first Workbench intro. Rendered by the /workbench layout ahead of the page,
 * because src/app/workbench/page.tsx is pinned by existing checks and stays byte-identical to main.
 */
export function WorkbenchProductIntro() {
  return (
    <header
      data-workbench-product-hero
      className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#2dd4bf]">
          Shiyan Workbench
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          Bring a workload. We test it. You see the proof.
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#b6c0ce]">
          Bring a workload, and we test alternative setups against its current baseline on live CPU.
          You see the proof, including what the search itself cost, and you keep whichever version is
          better. If nothing beats your baseline, you keep your original.
        </p>
      </div>

      <ol
        aria-label="How the Workbench works"
        className="grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-5"
      >
        {CUSTOMER_WORKFLOW_STEPS.map(([stepTitle, stepBody]) => (
          <li
            key={stepTitle}
            className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-3.5"
          >
            <p className="text-xs font-medium text-[#f3f5f8]">{stepTitle}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#9aa6b8]">{stepBody}</p>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <a
          href="#run-your-workload"
          className="inline-flex items-center justify-center rounded-xl border border-[#2dd4bf]/50 bg-[#2dd4bf]/15 px-5 py-2.5 text-sm font-medium text-[#f3f5f8] transition-colors hover:bg-[#2dd4bf]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
        >
          Run your workload
        </a>
        <a
          href="#proven-results"
          className="inline-flex items-center justify-center text-sm text-[#b6c0ce] underline underline-offset-4 transition-colors hover:text-white"
        >
          See what we&apos;ve proven
        </a>
      </div>
      <WorkbenchHashScroll />
    </header>
  );
}

export default WorkbenchProductIntro;
