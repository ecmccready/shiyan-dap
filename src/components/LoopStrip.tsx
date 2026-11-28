import Link from "next/link";
import {
  ADVANTAGE_LIMIT,
  RETENTION_SENTENCE,
  type LoopLayerId,
  versa,
} from "@/lib/semiconductor/loop";

/** Short placement note for the engineering journey and the proof page. */
export default function LoopStrip({ here, note }: { here: LoopLayerId; note: string }) {
  return (
    <section data-loop-strip data-loop-here={here} aria-labelledby="loop-strip-title" className="scroll-mt-8 space-y-3 rounded-xl border border-zinc-800 p-4">
      <h2 id="loop-strip-title" className="text-base font-semibold">Where this step sits</h2>
      <p className="text-sm text-zinc-300">{note}</p>
      <p className="text-sm text-zinc-300">{RETENTION_SENTENCE}</p>
      <p className="text-xs text-zinc-500">{ADVANTAGE_LIMIT}</p>
      <p className="text-xs text-zinc-500">
        The front door leads with Compute / Silicon, the semiconductor and FPGA core.
        Silicon records are retained in the Reference Data Ledger. Not yet physically validated. Power: {versa.power}.
        Robotics fixtures on this path are synthetic, and next-run reuse of them is planned.
        The Level 4 plant reuses a qualifying experience. This note links the plant and does not modify it.{" "}
        <Link href="/#compute-silicon" className="text-emerald-400 underline">Front door</Link>.
      </p>
    </section>
  );
}
