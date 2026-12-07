/**
 * AR-6 Recursive Autonomous Platform: its new files. AR-6 adds no route; it adds one section beneath the AR-5a section on
 * the existing /workbench/agent-runtime page (an AR-1 file, additive lines only). Earlier checks import this list so the
 * AR-6 files do not count against their own milestone rules.
 */
export const AR6_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar6.ts",
  "src/lib/capability/engine/agent-runtime/agents-ar6.ts",
  "src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts",
  "src/lib/capability/engine/agent-runtime/durable-ar6.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar6.ts",
  "src/lib/capability/engine/agent-runtime/view-ar6.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar6.ts",
  "scripts/agent-runtime-ar6.ts",
  "scripts/agent-runtime-ar6-view.ts",
  "scripts/agent-runtime-ar6-paths.ts",
  "scripts/check-agent-runtime-ar6.ts",
  "fixtures/capability/ar-6-prereg.json",
  "fixtures/capability/ar-6-calibration.json",
  "fixtures/capability/ar-6-p1.json",
  "fixtures/capability/ar-6-durable.json",
  "fixtures/capability/ar-6.json",
  "src/components/capability/agent-runtime-ar6-data.ts",
  "src/components/capability/AgentRuntimeAR6Section.tsx",
  // Not new files: seed-scan allowlist lines for the large AR-6 fixtures in the V0-V0.3 checks (their measured floats happen to
  // contain those seeds' digits; checked line-by-line by check:agent-runtime-ar6).
  "scripts/check-virtual-silicon-v0.ts",
  "scripts/check-virtual-silicon-v0.1.ts",
  "scripts/check-virtual-silicon-v0.2.ts",
  "scripts/check-virtual-silicon-v0.3.ts",
  // Not a new file: four additive lines in the improvement-engine check that exempt the sealed AR-6 files from two text scans
  // (a Level 4 path string and a lowercase common noun); checked line-by-line by check:agent-runtime-ar6.
  "scripts/check-improvement-engine.ts",
];
