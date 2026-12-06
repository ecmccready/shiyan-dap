/**
 * AR-5 Amendment A (AR-5a): its new files. AR-5a adds no route; it adds one section beneath the AR-5 section on the existing
 * /workbench/agent-runtime page (an AR-1 file, additive lines only). Earlier checks import this list so the AR-5a files do
 * not count against their own milestone rules.
 */
export const AR5A_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar5a.ts",
  "src/lib/capability/engine/agent-runtime/memory-ar5a.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar5a.ts",
  "src/lib/capability/engine/agent-runtime/view-ar5a.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar5a.ts",
  "scripts/agent-runtime-ar5a.ts",
  "scripts/agent-runtime-ar5a-view.ts",
  "scripts/agent-runtime-ar5a-paths.ts",
  "scripts/check-agent-runtime-ar5a.ts",
  "fixtures/capability/ar-5a-prereg.json",
  "fixtures/capability/ar-5a-calibration.json",
  "fixtures/capability/ar-5a.json",
  "src/components/capability/agent-runtime-ar5a-data.ts",
  "src/components/capability/AgentRuntimeAR5aSection.tsx",
  // Not a new file: one seed-scan allowlist entry for the AR-5a fixture in the V0.2 check (checked line-by-line by check:agent-runtime-ar5a).
  "scripts/check-virtual-silicon-v0.2.ts",
];
