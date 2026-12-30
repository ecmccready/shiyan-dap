import type { Metadata } from "next";
import { IntelligencePlaneView } from "@/components/m690/IntelligencePlaneView";

export const metadata: Metadata = {
  title: "Optimization intelligence plane · Workbench B",
  description: "Read-only view of the Shiyan optimization intelligence plane.",
};

export default function WorkbenchIntelligencePage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <IntelligencePlaneView />
    </div>
  );
}
