/**
 * Integration point for whole-body measurement and ROE optimization.
 *
 * The Level 4 plant (src/lib/level4) is not modified. Normalized steps are
 * adapted into the existing ExperienceEntry shape and passed to
 * scoreSealedPaths, the look-back versus greedy comparison already in
 * src/lib/level4/roe-lookback.ts.
 *
 * /workbench/robotics/value reads this module. The Level 4 loop, eligibility,
 * next-action selection, and durable self do not. Wiring those would mean
 * editing Level 4. Stored trajectory archive records stay ineligible, so
 * recommendNextAction does not treat them as reusable experience.
 */
import type { ExperienceEntry } from "@/lib/level4/experience-client";
import { scoreSealedPaths, type LookbackCompare } from "@/lib/level4/roe-lookback";
import type { NormalizedTrajectoryStep } from "./schema";

const r4 = (n: number) => Number(n.toFixed(4));

export const ROE_INTEGRATION_NOTE =
  "Whole-body measurement calls this adapter. scoreSealedPaths is reused and not modified. The Level 4 loop does not import this module.";

function episodeKey(step: NormalizedTrajectoryStep): string {
  return `${step.policy ?? "unlabeled"}:${step.episode_index ?? 0}`;
}

/** Experience entries in the Level 4 archive shape. Error is the negation of progress. */
export function trajectoryToExperienceEntries(steps: NormalizedTrajectoryStep[]): ExperienceEntry[] {
  const groups = new Map<string, NormalizedTrajectoryStep[]>();
  for (const step of steps) {
    if (step.policy !== "look-back" && step.policy !== "greedy") continue;
    const list = groups.get(episodeKey(step)) ?? [];
    list.push(step);
    groups.set(episodeKey(step), list);
  }
  const entries: ExperienceEntry[] = [];
  for (const list of groups.values()) {
    const ordered = [...list].sort((a, b) => (a.frame_index ?? 0) - (b.frame_index ?? 0) || a.timestamp.localeCompare(b.timestamp));
    const run_id = `${ordered[0]!.policy}-ep${ordered[0]!.episode_index ?? 0}`;
    const errors = ordered.map((step) => -step.reward_or_subgoal_progress);
    const e0 = errors[0] ?? 0;
    ordered.forEach((step, index) => {
      const e = errors[index] ?? e0;
      const last = index === ordered.length - 1;
      entries.push({
        run_id,
        iteration: index + 1,
        e: r4(e),
        e0: r4(e0),
        delta_e: r4(e0 - e),
        phi: r4(e0 - e),
        verified_at: step.timestamp.startsWith("t=") ? "2026-01-01T00:00:00.000Z" : step.timestamp,
        eligible: last,
        y: step.intervention_flag === "none" ? "step" : step.intervention_flag,
        state: last ? "COMPLETE" : "STEP",
        system: "generic",
      });
    });
  }
  return entries;
}

export function trajectoryLookback(steps: NormalizedTrajectoryStep[]): LookbackCompare {
  return scoreSealedPaths(trajectoryToExperienceEntries(steps));
}
