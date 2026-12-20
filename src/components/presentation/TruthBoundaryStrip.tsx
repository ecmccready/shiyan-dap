/**
 * Fail-closed truth boundaries. Always visible on executive surfaces.
 * Wording matches the existing seven-line strip.
 */
export const TRUTH_BOUNDARY_LINES = [
  "CPU is the sole live customer execution substrate.",
  "GPU/TPU NOT_AVAILABLE.",
  "Virtual Silicon SIMULATION_ONLY.",
  "4D-SCP STUB_ONLY.",
  "Physical chip NOT_ESTABLISHED.",
  "Acquisition gate LOCKED (0 of 5).",
  'Physical board remains "needs real board".',
] as const;

export default function TruthBoundaryStrip() {
  return (
    <ul
      aria-label="Truth boundaries"
      data-boundary-strip
      data-truth-boundary
      className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-[11px] text-zinc-400"
    >
      {TRUTH_BOUNDARY_LINES.map((line) => (
        <li key={line} className="font-mono">
          {line}
        </li>
      ))}
    </ul>
  );
}
