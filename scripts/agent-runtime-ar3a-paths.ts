/**
 * AR-3a — AR-3 Amendment A (bounded warm-memory pricing): its new files. AR-3a adds no route; it adds one section to the
 * existing /workbench/agent-runtime page (an AR-1 file, additive lines only). Earlier checks import this list so the
 * AR-3a files do not count against their own milestone rules.
 */
export const AR3A_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/view-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar3a.ts",
  "scripts/agent-runtime-ar3a.ts",
  "scripts/agent-runtime-ar3a-view.ts",
  "scripts/agent-runtime-ar3a-replay.ts",
  "scripts/agent-runtime-ar3a-paths.ts",
  "scripts/check-agent-runtime-ar3a.ts",
  "fixtures/capability/ar-3a-prereg.json",
  "fixtures/capability/ar-3a.json",
  "src/components/capability/agent-runtime-ar3a-data.ts",
  "src/components/capability/AgentRuntimeAR3aSection.tsx",
];
