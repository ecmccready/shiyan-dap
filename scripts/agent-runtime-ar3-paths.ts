/**
 * AR-3 — Multi-Agent Autonomous Optimization, building on AR-2: its new files. AR-3 adds no route; it adds one section to
 * the existing /workbench/agent-runtime page (an AR-1 file, additive lines only). Earlier checks import this list so the
 * AR-3 files do not count against their own milestone rules.
 */
export const AR3_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar3.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar3.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar3.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar3.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar3.ts",
  "src/lib/capability/engine/agent-runtime/view-ar3.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar3.ts",
  "scripts/agent-runtime-ar3.ts",
  "scripts/agent-runtime-ar3-view.ts",
  "scripts/agent-runtime-ar3-replay.ts",
  "scripts/agent-runtime-ar3-paths.ts",
  "scripts/check-agent-runtime-ar3.ts",
  "fixtures/capability/ar-3-prereg.json",
  "fixtures/capability/ar-3.json",
  "src/components/capability/agent-runtime-ar3-data.ts",
  "src/components/capability/AgentRuntimeAR3Section.tsx",
];
