import { Suspense, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { PanelLoading, Unavailable as WorkbenchPanelUnavailable, WorkbenchPanelBoundary } from "@/components/commercial/WorkbenchPanelBoundary";

/** Runs a synchronous server panel and isolates both its own errors and its children's errors. */
export function renderIsolatedWorkbenchPanel(
  name: string,
  render: () => ReactNode,
  results = false
): ReactNode {
  let content: ReactNode;
  try {
    content = render();
  } catch (error) {
    unstable_rethrow(error);
    console.error("Workbench panel unavailable: " + name, error);
    return <WorkbenchPanelUnavailable results={results} />;
  }
  const fallback = <PanelLoading results={results} />;
  return (
    <WorkbenchPanelBoundary results={results}>
      <Suspense fallback={fallback}>{content}</Suspense>
    </WorkbenchPanelBoundary>
  );
}
