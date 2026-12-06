/**
 * Agent Runtime milestone (AR-1), the software milestone after V1.4: its new files and its one new route.
 * The earlier virtual-silicon checks import this list to allowlist AR-1 without touching their own milestone rules.
 */
export const AR1_ROUTE = "src/app/workbench/agent-runtime/page.tsx";

export const AR1_PATHS: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/runtime-ar1.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar1.ts",
  "scripts/agent-runtime-demo.ts",
  "scripts/check-agent-runtime.ts",
  "scripts/agent-runtime-paths.ts",
  "fixtures/agent-runtime/agent-runtime-ar1-prereg.json",
  "fixtures/agent-runtime/agent-runtime-ar1.json",
  "src/components/capability/agent-runtime-ar1-data.ts",
  "src/components/capability/AgentRuntimeSection.tsx",
  AR1_ROUTE,
];
