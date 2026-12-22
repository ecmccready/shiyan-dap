import { IsaacFixtureCard } from "@/components/IsaacFixtureCard";
import { measureJsonl } from "@/lib/trajectory/measure";
import { AWAITING_REAL_LOGS, ISAACLAB_FIXTURE_LABEL, SYNTHETIC_FIXTURE_LABEL } from "@/lib/trajectory/labels";
import { loadIsaacView } from "@/lib/trajectory/isaaclab-load";
import { EXAMPLE_GENERIC_JSONL } from "@/lib/trajectory/synthetic-examples";

export default function RoboticsValuePage() {
  const isaac = loadIsaacView();
  const measured = measureJsonl(EXAMPLE_GENERIC_JSONL, "generic", { synthetic: true });
  return (
    <main className="p-6 max-w-4xl mx-auto" data-robotics-workbench>
      <h1 className="text-2xl font-semibold mb-2">Aethel Node · long-horizon robotics value</h1>
      <p className="text-sm text-neutral-300 mb-6">
        One verification and optimization architecture applied to whole-body persistent autonomy. Synthetic protocol today. Real robot control remains outside the engine until a hardware adapter is added.
      </p>

      <section className="mb-6">
        <h2 className="font-medium mb-2">What it measures</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>Whole-body coordination across locomotion and manipulation</li>
          <li>Predicted versus observed state</li>
          <li>Accumulated error and drift</li>
          <li>Failure detection and recovery</li>
          <li>Human intervention frequency</li>
          <li>Long-run task completion, uptime, and resource consumption</li>
          <li>Look-back policy performance against a greedy baseline</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="font-medium mb-2">Why it matters</h2>
        <p className="text-sm">
          Aethel Node does not replace a robot foundation model. It verifies the evidence pack, ranks the next policy, and keeps only the experience that reduces error. The same four-stage graph already runs on Medicare public data and on the synthetic robotics fixture.
        </p>
      </section>

      <section className="mb-6">
        <h2 className="font-medium mb-2">Protocol</h2>
        <ol className="list-decimal pl-5 text-sm space-y-1">
          <li>Define a long-horizon task with a clear terminal condition.</li>
          <li>Run the greedy baseline and the look-back policy under identical start conditions.</li>
          <li>Record predicted state, observed state, and intervention events at each step.</li>
          <li>Compute ΔΦ, recovery time, and intervention rate.</li>
          <li>Human reviewer signs the disposition. Evidence pack is exportable.</li>
        </ol>
      </section>

      <section>
        <h2 className="font-medium mb-2">Status</h2>
        <p className="text-sm">
          Architectural direction is live. Demonstrated physical performance is not yet established. No paid pilot. No independent attestation. The claim is reusable verification, not a working humanoid.
        </p>
      </section>

      <section className="mt-6">
        <h2 className="font-medium mb-2">Isaac Lab fixture</h2>
        <p className="text-sm mb-3">{ISAACLAB_FIXTURE_LABEL}</p>
        <IsaacFixtureCard view={isaac} tone="light" />
      </section>

      <section className="mt-6 border border-neutral-700 rounded p-4 text-sm" data-trajectory-metrics>
        <h2 className="font-medium mb-2">Trajectory measurement</h2>
        <p className="mb-2 text-amber-200">{SYNTHETIC_FIXTURE_LABEL}</p>
        <p className="mb-2">{AWAITING_REAL_LOGS}</p>
        {measured.ok ? (
          <div className="space-y-1">
            <p>MTBI: {measured.mtbi.report}</p>
            <p>ΔΦ look-back minus greedy: {measured.delta_phi.delta_phi === null ? "not reported" : measured.delta_phi.delta_phi}</p>
            <p>Failure-state ΔΦ: {measured.delta_phi.failure_state_delta_phi === null ? "not reported" : measured.delta_phi.failure_state_delta_phi}</p>
            <p>Existing look-back comparison: {measured.lookback.winner}, Δe gain {measured.lookback.delta_e_gain}</p>
            <p>{measured.integration}</p>
          </div>
        ) : (
          <p>{measured.error}</p>
        )}
        <p className="mt-2 text-neutral-400">Computed from the synthetic schema example. Not a measured robot result.</p>
      </section>
    </main>
  );
}