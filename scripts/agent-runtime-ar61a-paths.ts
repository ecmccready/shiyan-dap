/**
 * AR-6.1 Amendment A (controlled depth-selection experiment): its new files, its two edits of AR-6.1 files and its guard edits.
 * Amendment A adds no route; it renders inside the AR-6.1 section on the existing /workbench/agent-runtime page.
 * Earlier checks import this list so the AR-6.1a files do not count against their own milestone rules.
 */
export const AR6_1A_GUARD_EDITS: readonly string[] = [
  // Not new files: one import line and one AR6_1A_PATHS line each, so these checks ignore the AR-6.1a files (as they do AR-6.1's).
  "scripts/check-agent-runtime.ts",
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
  // Seed-scan allowlists (one line each) for the AR-6.1a measured fixtures, whose floats and checksums contain other milestones' seed digits; and the Level-4-write scan allowlist for demo-ar61a.ts.
  "scripts/check-virtual-silicon-v0.ts",
  "scripts/check-virtual-silicon-v0.1.ts",
  "scripts/check-virtual-silicon-v0.2.ts",
  "scripts/check-superlinear-leverage.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v1.1a.ts",
  "scripts/check-virtual-silicon-v1.2a.ts",
  "scripts/check-improvement-engine.ts",
  // Not a new file: the AR-6.1 check pins its own range rules to BASE..AR61_END (the AR-6.1 head), as AR-6.1 did for AR-6.
  "scripts/check-agent-runtime-ar61.ts",
];

/** The two AR-6.1 files Amendment A edits (both additive / pin-only; listed again in the guard edits where they are checks). */
export const AR6_1A_EDITED_AR61_FILES: readonly string[] = [
  "src/components/capability/AgentRuntimeAR61Section.tsx", // + import and render of the Amendment A section (2 lines)
  "scripts/check-agent-runtime-ar61.ts", // + AR61_END pin
];

export const AR6_1A_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar61a.ts",
  "src/lib/capability/engine/agent-runtime/depth-chooser-ar61a.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar61a.ts",
  "src/lib/capability/engine/agent-runtime/view-ar61a.ts",
  "src/lib/capability/engine/agent-runtime/commits-ar61a.ts",
  "scripts/agent-runtime-ar61a.ts",
  "scripts/agent-runtime-ar61a-view.ts",
  "scripts/agent-runtime-ar61a-paths.ts",
  "scripts/check-agent-runtime-ar61a.ts",
  // Addendum 1 (redo on the current machine, fresh 3220 seeds): new files only; no sealed file edited.
  "src/lib/capability/engine/agent-runtime/suite-ar61a-r1.ts",
  "src/lib/capability/engine/agent-runtime/addendum-ar61a-r1.ts",
  "scripts/agent-runtime-ar61a-r1.ts",
  "fixtures/capability/ar-6.1a-addendum-1.json",
  "fixtures/capability/ar-6.1a-r1-calibration.json",
  "fixtures/capability/ar-6.1a-r1-p1.json",
  "fixtures/capability/ar-6.1a-r1-durable-current.json",
  "fixtures/capability/ar-6.1a-r1-durable-memory-only.json",
  "fixtures/capability/ar-6.1a-r1-durable-adaptive.json",
  "fixtures/capability/ar-6.1a-prereg.json",
  "fixtures/capability/ar-6.1a-calibration.json",
  "fixtures/capability/ar-6.1a-p1.json",
  "fixtures/capability/ar-6.1a-durable-current.json",
  "fixtures/capability/ar-6.1a-durable-memory-only.json",
  "fixtures/capability/ar-6.1a-durable-adaptive.json",
  "fixtures/capability/ar-6.1a.json",
  "src/components/capability/agent-runtime-ar61a-data.ts",
  "src/components/capability/AgentRuntimeAR61ASection.tsx",
  ...AR6_1A_EDITED_AR61_FILES,
  ...AR6_1A_GUARD_EDITS,
];
