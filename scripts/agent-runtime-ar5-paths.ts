/**
 * AR-5 — Real Resource Dispatch: its new files. AR-5 adds no route; it adds one section to the existing
 * /workbench/agent-runtime page (an AR-1 file, additive lines only). Earlier checks import this list so the AR-5 files do
 * not count against their own milestone rules.
 */
export const AR5_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/kernels-ar5.ts",
  "src/lib/capability/engine/agent-runtime/suite-ar5.ts",
  "src/lib/capability/engine/agent-runtime/dispatch-ar5.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar5.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar5.ts",
  "src/lib/capability/engine/agent-runtime/view-ar5.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar5.ts",
  "scripts/agent-runtime-ar5.ts",
  "scripts/agent-runtime-ar5-view.ts",
  "scripts/agent-runtime-ar5-paths.ts",
  "scripts/check-agent-runtime-ar5.ts",
  "fixtures/capability/ar-5-prereg.json",
  "fixtures/capability/ar-5-calibration.json",
  "fixtures/capability/ar-5.json",
  "src/components/capability/agent-runtime-ar5-data.ts",
  "src/components/capability/AgentRuntimeAR5Section.tsx",
  // Not a new file: one allowlist entry for the AR-5 fixture in the V0.1 seed scan (checked line-by-line by check:agent-runtime-ar5).
  "scripts/check-virtual-silicon-v0.1.ts",
];
