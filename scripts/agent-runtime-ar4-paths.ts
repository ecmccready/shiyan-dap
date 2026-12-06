/**
 * AR-4 — Autonomous Agent Deployment and Verified Learning: its new files. AR-4 adds no route; it adds one section to the
 * existing /workbench/agent-runtime page (an AR-1 file, additive lines only). Earlier checks import this list so the
 * AR-4 files do not count against their own milestone rules.
 */
export const AR4_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar4.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar4.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar4.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar4.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar4.ts",
  "src/lib/capability/engine/agent-runtime/view-ar4.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar4.ts",
  "scripts/agent-runtime-ar4.ts",
  "scripts/agent-runtime-ar4-view.ts",
  "scripts/agent-runtime-ar4-replay.ts",
  "scripts/agent-runtime-ar4-paths.ts",
  "scripts/check-agent-runtime-ar4.ts",
  "fixtures/capability/ar-4-prereg.json",
  "fixtures/capability/ar-4.json",
  "src/components/capability/agent-runtime-ar4-data.ts",
  "src/components/capability/AgentRuntimeAR4Section.tsx",
];
