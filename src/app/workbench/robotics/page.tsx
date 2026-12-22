import { IsaacControllerSection } from "@/components/IsaacControllerSection";
import { IsaacFixtureCard } from "@/components/IsaacFixtureCard";
import { IsaacFollowupSection } from "@/components/IsaacFollowupSection";
import { AdaptiveModelDiscovery } from "@/components/AdaptiveModelDiscovery";
import { FeatureSelectedTransfer } from "@/components/FeatureSelectedTransfer";
import { SiliconRoboticsTransfer } from "@/components/SiliconRoboticsTransfer";
import { SiliconRoboticsTransferV2 } from "@/components/SiliconRoboticsTransferV2";
import { ISAACLAB_FIXTURE_LABEL } from "@/lib/trajectory/labels";
import { loadIsaacView } from "@/lib/trajectory/isaaclab-load";

export default function RoboticsPage() {
  const view = loadIsaacView();
  return (
    <main className="mx-auto max-w-4xl p-6 text-neutral-100" data-robotics-workbench>
      <h1 className="mb-2 text-2xl font-semibold text-white">Long-horizon robotics policies</h1>
      <p className="mb-4 text-sm text-neutral-400">
        {ISAACLAB_FIXTURE_LABEL} Know, know-how, show, and do stay on the same engine. j/k move, Enter expands, g copies the summary.
      </p>
      <p className="mb-4 text-sm">
        <a href="#adaptive-model-discovery" className="text-emerald-300 underline">Adaptive model discovery</a>
        {" · "}
        <a href="#silicon-robotics-transfer" className="text-emerald-300 underline">History: transfer v1</a>
        {" · "}
        <a href="#silicon-robotics-transfer-v2" className="text-emerald-300 underline">v2</a>
        {" · "}
        <a href="#feature-selected-transfer" className="text-emerald-300 underline">feature-selected</a>
        {" · "}
        <a href="/workbench/universal-improvement#improvement-mechanism" className="text-emerald-300 underline">Improvement mechanism</a>
      </p>
      <p className="mb-4 text-sm text-neutral-400">
        The mechanism reads these committed fixtures, including the rejected v2 result and the feature-selected log. {ISAACLAB_FIXTURE_LABEL}
      </p>
      <AdaptiveModelDiscovery tone="light" variant="full" />
      <h2 className="mb-2 text-lg font-medium text-white">Depth-8 history</h2>
      <p className="mb-4 text-sm text-neutral-400">
        Seed 21, look-back depth 8, profile seed-21.lateral-impulse-then-chirp. This rejection stays on the page. The acquisition gate stays locked.
      </p>
      <IsaacFixtureCard view={view} tone="light" interactive />
      <IsaacFollowupSection tone="light" />
      <IsaacControllerSection tone="light" />
      <h2 id="silicon-transfer-history" className="mb-2 text-lg font-medium text-white">History: silicon-class transfer attempts</h2>
      <p className="mb-4 text-sm text-neutral-400">
        v1 retained a narrow ΔΦ of +0.0001 versus always-look-back. v2 is REJECTED. The feature-selected log is REJECTED. Adaptive model discovery, above, is the current comparison.
      </p>
      <SiliconRoboticsTransfer tone="light" variant="full" />
      <SiliconRoboticsTransferV2 tone="light" variant="full" />
      <FeatureSelectedTransfer tone="light" variant="full" />
    </main>
  );
}
