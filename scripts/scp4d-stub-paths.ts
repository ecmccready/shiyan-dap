/**
 * aethel.scp-stub/1 — 4D-SCP engine-reference stub (after aethel.scp-shadow/1, base origin/main a665ed6c #137): its new files and its
 * additive edits. scripts/scp4d-shadow-paths.ts spreads SCP4D_STUB_ALL into its declared new paths (one added line), so every earlier
 * check that already drops declared SCP4D_SHADOW paths drops these too; no earlier gate is relaxed. Checked by
 * scripts/check-scp4d-engine-stub.ts.
 */
export const SCP4D_STUB_BASE_COMMIT = "a665ed6c";
export const SCP4D_STUB_PANEL = "src/components/virtual-silicon/ScpShadowAdvisoryPanel.tsx";
export const SCP4D_STUB_NEW_PATHS: readonly string[] = [
  "src/lib/aethel-scp-stub/index.ts",
  "src/components/virtual-silicon/ScpEngineReferenceStrip.tsx",
  "docs/scp4d-engine-reference-stub.md",
  "scripts/check-scp4d-engine-stub.ts",
  "scripts/scp4d-stub-paths.ts",
  "docs/virtual-silicon-4d-scp-evidence-suture-design.md", // SCP4D_STUB: later docs-only design doc (owner-approved Option A)
  "docs/software-native-autonomous-convergence.md", // SCP4D_STUB: later software-native autonomous convergence foundation
  "src/lib/autonomous-convergence/barrier-node.ts", // SCP4D_STUB: later software-native autonomous convergence foundation
  "src/lib/autonomous-convergence/memory.ts", // SCP4D_STUB: later software-native autonomous convergence foundation
  "src/lib/autonomous-convergence/decision-engine.ts", // SCP4D_STUB: later software-native autonomous convergence foundation
  "src/lib/autonomous-convergence/loop.ts", // SCP4D_STUB: later software-native autonomous convergence foundation
  "src/lib/autonomous-convergence/index.ts", // SCP4D_STUB: later software-native autonomous convergence foundation
  "scripts/benchmark-cpu-convergence.ts", // SCP4D_STUB: later software-native autonomous convergence foundation
  "src/lib/autonomous-convergence/evidence.ts", // SCP4D_STUB: later software-native autonomous convergence Phase 2 evidence
  "src/components/proof/ConvergenceEvidenceCard.tsx", // SCP4D_STUB: later software-native autonomous convergence Phase 2 evidence
  "scripts/check-convergence-evidence-phase2.ts", // SCP4D_STUB: later software-native autonomous convergence Phase 2 evidence
  "src/lib/vs-scp-evidence/index.ts", // SCP4D_STUB: later evidence-only suture
  "src/components/proof/VsScpEvidenceCard.tsx", // SCP4D_STUB: later evidence-only suture
  "scripts/check-vs-scp-evidence-suture.ts", // SCP4D_STUB: later evidence-only suture
  "src/lib/software-models/virtual-silicon-exec.ts", // SCP4D_STUB: later software-model cross-validation
  "src/lib/software-models/scp4d-processor.ts", // SCP4D_STUB: later software-model cross-validation
  "src/lib/software-models/cross-validator.ts", // SCP4D_STUB: later software-model cross-validation
  "src/lib/software-models/index.ts", // SCP4D_STUB: later software-model cross-validation
  "scripts/check-software-model-cross-validation.ts", // SCP4D_STUB: later software-model cross-validation
  "docs/software-model-cross-validation.md", // SCP4D_STUB: later software-model cross-validation
  "src/lib/sierpinski-tetrix/topology.ts", // SCP4D_STUB: later recursive Sierpinski tetrix compute fabric
  "src/lib/sierpinski-tetrix/partitioner.ts", // SCP4D_STUB: later recursive Sierpinski tetrix compute fabric
  "src/lib/sierpinski-tetrix/coordinator.ts", // SCP4D_STUB: later recursive Sierpinski tetrix compute fabric
  "src/lib/sierpinski-tetrix/workspace-a-selector.ts", // SCP4D_STUB: later recursive Sierpinski tetrix compute fabric
  "src/lib/sierpinski-tetrix/index.ts", // SCP4D_STUB: later recursive Sierpinski tetrix compute fabric
  "scripts/check-sierpinski-tetrix-fabric.ts", // SCP4D_STUB: later recursive Sierpinski tetrix compute fabric
  "docs/recursive-sierpinski-tetrix-fabric.md", // SCP4D_STUB: later recursive Sierpinski tetrix compute fabric
  "src/lib/tetrahedral-fabric/topology.ts", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "src/lib/tetrahedral-fabric/chip-node.ts", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "src/lib/tetrahedral-fabric/partitioner.ts", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "src/lib/tetrahedral-fabric/coordinator.ts", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "src/lib/tetrahedral-fabric/workspace-a-selector.ts", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "src/lib/tetrahedral-fabric/index.ts", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "scripts/check-tetrahedral-compute-fabric.ts", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "docs/replicated-tetrahedral-compute-foundation.md", // SCP4D_STUB: later replicated tetrahedral compute & interconnect foundation
  "src/lib/scp4d-hw-proof/oracle.ts", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "src/lib/scp4d-hw-proof/exhaustive.ts", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "src/lib/scp4d-hw-proof/formal-properties.ts", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "src/lib/scp4d-hw-proof/differential.ts", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "src/lib/scp4d-hw-proof/bundle.ts", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "src/lib/scp4d-hw-proof/index.ts", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "scripts/check-scp4d-hw-proof.ts", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "docs/scp4d-independent-hardware-proof-spec.md", // SCP4D_STUB: later 4D-SCP independent hardware proof and synthesis
  "src/lib/v15-virtual-sufficiency/contract.ts", // SCP4D_STUB: later V1.5 4D-SCP virtual sufficiency proof
  "src/lib/v15-virtual-sufficiency/virtual-chip.ts", // SCP4D_STUB: later V1.5 4D-SCP virtual sufficiency proof
  "src/lib/v15-virtual-sufficiency/workloads.ts", // SCP4D_STUB: later V1.5 4D-SCP virtual sufficiency proof
  "src/lib/v15-virtual-sufficiency/gates.ts", // SCP4D_STUB: later V1.5 4D-SCP virtual sufficiency proof
  "src/lib/v15-virtual-sufficiency/index.ts", // SCP4D_STUB: later V1.5 4D-SCP virtual sufficiency proof
  "scripts/check-v15-virtual-sufficiency.ts", // SCP4D_STUB: later V1.5 4D-SCP virtual sufficiency proof
  "docs/v15-4dscp-virtual-sufficiency-proof.md", // SCP4D_STUB: later V1.5 4D-SCP virtual sufficiency proof
  "src/lib/execution-protocol/contract.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/cpu-kernels.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/characterizer.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/adapter.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/receipt.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/workspace-a-self.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/protocol.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/certification.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol/index.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "scripts/check-execution-protocol-v1.ts", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "docs/aethel-execution-v1-generalization.md", // SCP4D_STUB: later aethel.execution/1 core and Generalization v1
  "src/lib/execution-protocol-store/repository.ts", // SCP4D_STUB: later M173 production persistence and operator protocol integration
  "src/lib/execution-protocol-store/accounting.ts", // SCP4D_STUB: later M173 production persistence and operator protocol integration
  "src/lib/execution-protocol-store/limits.ts", // SCP4D_STUB: later M173 production persistence and operator protocol integration
  "src/lib/customer-execution-operator/execution-protocol-bridge.ts", // SCP4D_STUB: later M173 production persistence and operator protocol integration
  "scripts/check-m173-production-persistence.ts", // SCP4D_STUB: later M173 production persistence and operator protocol integration
  "docs/m173-execution-persistence-operator-bridge.md", // SCP4D_STUB: later M173 production persistence and operator protocol integration
  "src/lib/unified-proof-evidence/contract.ts", // SCP4D_STUB: later M174 unified Proof & Acceptance evidence surface
  "src/lib/unified-proof-evidence/snapshot.ts", // SCP4D_STUB: later M174 unified Proof & Acceptance evidence surface
  "src/lib/unified-proof-evidence/index.ts", // SCP4D_STUB: later M174 unified Proof & Acceptance evidence surface
  "src/components/UnifiedProofEvidenceCard.tsx", // SCP4D_STUB: later M174 unified Proof & Acceptance evidence surface
  "scripts/check-m174-unified-proof-evidence.ts", // SCP4D_STUB: later M174 unified Proof & Acceptance evidence surface
  "docs/m174-unified-proof-acceptance-evidence.md", // SCP4D_STUB: later M174 unified Proof & Acceptance evidence surface
  "src/lib/execution-generalization-v2/contract.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "src/lib/execution-generalization-v2/oracles.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "src/lib/execution-generalization-v2/workloads.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "src/lib/execution-generalization-v2/transfer.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "src/lib/execution-generalization-v2/calibration.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "src/lib/execution-generalization-v2/verify.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "src/lib/execution-generalization-v2/index.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "scripts/check-m175-generalization-v2.ts", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "docs/m175-cross-family-generalization-v2.md", // SCP4D_STUB: later M175 cross-family generalization v2 and host CPU calibration
  "src/lib/unified-proof-evidence-v2/contract.ts", // SCP4D_STUB: later M177 unified Proof & Acceptance evidence v2 surface
  "src/lib/unified-proof-evidence-v2/snapshot.ts", // SCP4D_STUB: later M177 unified Proof & Acceptance evidence v2 surface
  "src/lib/unified-proof-evidence-v2/index.ts", // SCP4D_STUB: later M177 unified Proof & Acceptance evidence v2 surface
  "src/components/UnifiedProofEvidenceV2Card.tsx", // SCP4D_STUB: later M177 unified Proof & Acceptance evidence v2 surface
  "scripts/check-m177-unified-proof-evidence-v2.ts", // SCP4D_STUB: later M177 unified Proof & Acceptance evidence v2 surface
  "docs/m177-unified-proof-acceptance-evidence-v2.md", // SCP4D_STUB: later M177 unified Proof & Acceptance evidence v2 surface
];
/** Existing files edited by strictly added lines: the panel mount (2 lines) and SCP4D_STUB guard lines in the shadow path list and check. */
export const SCP4D_STUB_EDITED_FILES: readonly string[] = [
  SCP4D_STUB_PANEL,
  "scripts/scp4d-shadow-paths.ts",
  "scripts/check-scp4d-shadow-wiring.ts",
];
/** Lines the stub adds to existing files (the panel mount and the guard lines). */
export const SCP4D_STUB_LINE = /SCP4D_STUB|scp4d-stub|ScpEngineReferenceStrip/;
export const SCP4D_STUB_ALL: readonly string[] = [...SCP4D_STUB_NEW_PATHS, ...SCP4D_STUB_EDITED_FILES];
/** True for a path declared by the stub (new file or additive edit). */
export function isScp4dStubPath(p: string): boolean {
  return SCP4D_STUB_ALL.includes(p.split(" (")[0]);
}
/** Guard helpers for earlier checks: drop declared stub paths, and the one declared panel import of the strip. */
export const SCP4D_STUB_GUARD = {
  dropPaths: (touched: string[]): void => {
    touched.splice(0, touched.length, ...touched.filter((t) => !isScp4dStubPath(t)));
  },
  dropImports: (specifiers: string[]): void => {
    specifiers.splice(0, specifiers.length, ...specifiers.filter((s) => s !== "./ScpEngineReferenceStrip"));
  },
};

/** Hardening step (feat/scp4d-stub-hardening, base origin/main 9db6eeeb): existing files it may modify. The doc gains a section; the libs and this check are hardened in place. */
export const SCP4D_STUB_HARDENED_FILES: readonly string[] = [
  "src/lib/aethel-scp-shadow/index.ts",
  "src/lib/aethel-scp-stub/index.ts",
  "docs/scp4d-engine-reference-stub.md",
  "scripts/check-scp4d-engine-stub.ts",
  "scripts/scp4d-stub-paths.ts",
  "scripts/uiux-pr2-scope-allowlist.json", // SCP4D_STUB: later scope allowlist entry, added lines only
  "src/app/layout.tsx", // SCP4D_STUB: later evidence-only suture mount, added lines only
  "src/lib/autonomous-convergence/index.ts", // SCP4D_STUB: later software-native autonomous convergence Phase 2 barrel export, added lines only
];
/** The only files whose existing lines the hardening may rewrite (the two libs and the stub check); removals anywhere else still fail. */
export const SCP4D_STUB_HARDENED_REWRITES: readonly string[] = [
  "src/lib/aethel-scp-shadow/index.ts",
  "src/lib/aethel-scp-stub/index.ts",
  "scripts/check-scp4d-engine-stub.ts",
];
/** git pathspec excludes for removed-line checks: rewrites are tolerated only in SCP4D_STUB_HARDENED_REWRITES. */
export const SCP4D_STUB_HARDENED_EXCLUDES: readonly string[] = SCP4D_STUB_HARDENED_REWRITES.map((p) => ":(exclude)" + p);
/** Base of the hardening step (origin/main 9db6eeeb, the merge of PR #138). */
export const SCP4D_STUB_HARDENING_BASE_COMMIT = "9db6eeeb";
