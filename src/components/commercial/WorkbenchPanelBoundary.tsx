"use client";

import { Component, Suspense, createElement, type ComponentType, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";

export function Unavailable({ results }: { results: boolean }) {
  if (results) {
    return (
      <section
        id="proven-results"
        data-panel-unavailable="results"
        className="scroll-mt-8 rounded-2xl border border-white/[0.1] bg-[#11151c] p-5 sm:p-8"
      >
        <h2 className="text-2xl font-semibold text-[#f3f5f8]">What we&apos;ve proven</h2>
        <p className="mt-3 text-sm text-[#b6c0ce]">
          Recorded results are currently unavailable. You can still run a workload above.
        </p>
      </section>
    );
  }
  return (
    <p
      data-panel-unavailable="panel"
      role="status"
      className="mt-6 rounded-xl border border-white/[0.1] bg-[#11151c] p-4 text-sm text-[#b6c0ce]"
    >
      This section is currently unavailable. The rest of this page is still available.
    </p>
  );
}

class PanelErrorBoundary extends Component<
  { children: ReactNode; results: boolean },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(error: unknown) {
    unstable_rethrow(error);
    return { failed: true };
  }

  render() {
    return this.state.failed ? <Unavailable results={this.props.results} /> : this.props.children;
  }
}

export function PanelLoading({ results = false }: { results?: boolean }) {
  return (
    <p className="mt-4 text-xs text-[#8b96a6]" data-panel-loading={results ? "results" : "panel"}>
      {results ? "Loading recorded results…" : "Loading additional details…"}
    </p>
  );
}

export function WorkbenchPanelBoundary({
  children,
  results = false,
}: {
  children: ReactNode;
  results?: boolean;
}) {
  return (
    <PanelErrorBoundary results={results}>
      <Suspense fallback={<PanelLoading results={results} />}>{children}</Suspense>
    </PanelErrorBoundary>
  );
}

export function isolateWorkbenchPanel(Panel: ComponentType): ComponentType {
  function IsolatedWorkbenchPanel() {
    return (
      <WorkbenchPanelBoundary>{createElement(Panel)}</WorkbenchPanelBoundary>
    );
  }
  IsolatedWorkbenchPanel.displayName = "Isolated(" + (Panel.displayName || Panel.name) + ")";
  return IsolatedWorkbenchPanel;
}
