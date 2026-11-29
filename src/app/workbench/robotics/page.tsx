import { IsaacFixtureCard } from "@/components/IsaacFixtureCard";
import { ISAACLAB_FIXTURE_LABEL } from "@/lib/trajectory/labels";
import { loadIsaacView } from "@/lib/trajectory/isaaclab-load";

export default function RoboticsPage() {
  const view = loadIsaacView();
  return (
    <main className="mx-auto max-w-4xl p-6 text-neutral-100">
      <h1 className="mb-2 text-2xl font-semibold text-white">Long-horizon robotics policies</h1>
      <p className="mb-4 text-sm text-neutral-400">
        {ISAACLAB_FIXTURE_LABEL} Know, know-how, show, and do stay on the same engine. j/k move, Enter expands, g copies the summary.
      </p>
      <IsaacFixtureCard view={view} tone="light" interactive />
    </main>
  );
}
