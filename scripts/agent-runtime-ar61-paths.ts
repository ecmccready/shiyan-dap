/**
 * AR-6.1 Autonomous Reasoning and Decision Evaluation: its new files and its guard edits. AR-6.1 adds no route; it adds one
 * section beneath the AR-6 section on the existing /workbench/agent-runtime page (an AR-1 file, additive lines only).
 * Earlier checks import this list so the AR-6.1 files do not count against their own milestone rules.
 */
export const AR6_1_GUARD_EDITS: readonly string[] = [
  // Not new files: one import line and one AR6_1_PATHS line each, so these checks ignore the AR-6.1 files (as they do AR-6's).
  "scripts/check-agent-runtime.ts",
  // Not new files: seed-scan allowlist lines for the large AR-6.1 fixtures (measured floats happen to contain those seeds' digits), plus the two AR6_1_PATHS lines in V0.4-V1.4.
  "scripts/check-virtual-silicon-v0.ts",
  "scripts/check-virtual-silicon-v0.1.ts",
  "scripts/check-virtual-silicon-v0.2.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "scripts/check-virtual-silicon-v0.9.ts",
  "scripts/check-virtual-silicon-v1.0.ts",
  "scripts/check-virtual-silicon-v1.1.ts",
  "scripts/check-virtual-silicon-v1.1a.ts",
  "scripts/check-virtual-silicon-v1.2.ts",
  "scripts/check-virtual-silicon-v1.2a.ts",
  "scripts/check-virtual-silicon-v1.3.ts",
  "scripts/check-virtual-silicon-v1.3a.ts",
  "scripts/check-virtual-silicon-v1.4.ts",
  // Not a new file: the AR-6 check pins its own range rules to BASE..AR6_END (the AR-6 merge), as AR-6 did for AR-5a.
  "scripts/check-agent-runtime-ar6.ts",
];

export const AR6_1_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar61.ts",
  "src/lib/capability/engine/agent-runtime/routing-ar61.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar61.ts",
  "src/lib/capability/engine/agent-runtime/view-ar61.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar61.ts",
  "scripts/agent-runtime-ar61.ts",
  "scripts/agent-runtime-ar61-view.ts",
  "scripts/agent-runtime-ar61-paths.ts",
  "scripts/check-agent-runtime-ar61.ts",
  "fixtures/capability/ar-6.1-prereg.json",
  "fixtures/capability/ar-6.1-calibration.json",
  "fixtures/capability/ar-6.1-p1.json",
  "fixtures/capability/ar-6.1-durable-complete.json",
  "fixtures/capability/ar-6.1-durable-memory-only.json",
  "fixtures/capability/ar-6.1.json",
  "src/components/capability/agent-runtime-ar61-data.ts",
  "src/components/capability/AgentRuntimeAR61Section.tsx",
  ...AR6_1_GUARD_EDITS,
];
