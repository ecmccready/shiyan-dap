import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import { IntelligencePlaneView } from "@/components/m690/IntelligencePlaneView";

export const metadata: Metadata = {
  title: "Optimization intelligence plane · Workspace A",
  description: "Read-only view of the Shiyan optimization intelligence plane.",
};

export default function WorkspaceIntelligencePage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader section="Workspace A" />
      <IntelligencePlaneView />
    </div>
  );
}
