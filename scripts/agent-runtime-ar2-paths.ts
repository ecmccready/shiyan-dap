/**
 * AR-2 — Autonomous Agent Intelligence, building on AR-1: its new files. AR-2 adds no route; it adds one section to the
 * existing /workbench/agent-runtime page (an AR-1 file, additive lines only). Earlier checks import this list so the
 * AR-2 files do not count against their own milestone rules.
 */
export const AR2_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar2.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar2.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar2.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar2.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar2.ts",
  "src/lib/capability/engine/agent-runtime/view-ar2.ts",
  "src/lib/capability/engine/agent-runtime/amendment-ar2.ts",
  "scripts/agent-runtime-ar2.ts",
  "scripts/agent-runtime-ar2-replay.ts",
  "scripts/agent-runtime-ar2-paths.ts",
  "scripts/check-agent-runtime-ar2.ts",
  "fixtures/capability/ar-2-prereg.json",
  "fixtures/capability/ar-2.json",
  "src/components/capability/agent-runtime-ar2-data.ts",
  "src/components/capability/AgentRuntimeAR2Section.tsx",
];
