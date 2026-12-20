/**
 * Nine-stage run lifecycle (aethel.execution/1), shown as a scannable strip.
 * Presentation only: stage names match the protocol order. No run figures.
 */
const STAGES = [
  { id: "DECLARE", plane: "Workspace A" },
  { id: "CHARACTERIZE", plane: "Workspace A" },
  { id: "SELECT", plane: "Workspace A" },
  { id: "EXECUTE", plane: "Workbench B" },
  { id: "VERIFY", plane: "Evidence" },
  { id: "MEASURE", plane: "Evidence" },
  { id: "COMMIT", plane: "Evidence" },
  { id: "GENERALIZE", plane: "Workspace A" },
  { id: "RECURSE", plane: "Workspace A" },
] as const;

export default function NineStageLifecycle({ compact = false }: { compact?: boolean }) {
  return (
    <section
      data-nine-stage-lifecycle
      aria-label="Nine-stage run lifecycle"
      className={compact ? "space-y-2" : "scroll-mt-8 space-y-3"}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={compact ? "text-sm font-semibold text-zinc-100" : "text-xl font-semibold text-zinc-50"}>
          Nine-stage run lifecycle
        </h2>
        <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">aethel.execution/1</p>
      </div>
      <ol className="grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-9">
        {STAGES.map((stage, i) => (
          <li
            key={stage.id}
            className="min-w-0 rounded-lg border border-white/[0.08] bg-[#11151c] px-2 py-2"
          >
            <p className="font-mono text-[10px] text-[#2dd4bf]">{String(i + 1).padStart(2, "0")}</p>
            <p className="mt-1 truncate font-mono text-[11px] font-medium text-zinc-100">{stage.id}</p>
            {compact ? null : <p className="mt-1 truncate text-[10px] text-zinc-500">{stage.plane}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
