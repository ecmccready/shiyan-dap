/**
 * Platform details control. The Workbench page keeps its original server-rendered tree;
 * globals.css places the customer runner first and shows the remaining panels when this opens.
 */
export function WorkbenchPlatformDetails() {
  return (
    <details id="platform-details" data-platform-details className="mt-8 rounded-xl border border-zinc-800 bg-zinc-950/60">
      <summary className="cursor-pointer px-4 py-4 text-sm font-medium text-zinc-300">Platform details</summary>
    </details>
  );
}
