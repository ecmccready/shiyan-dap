import type { Metadata } from "next";
import VerticalHub from "@/components/verticals/VerticalHub";
import { hubFor } from "@/components/verticals/hubs";

export const metadata: Metadata = { title: "Telematics / Governance · Shiyan DAP" };

/** Telematics / Governance hub (UI/UX PR 5): links to the vertical's existing pages. */
export default function TelematicsHubPage() {
  return <VerticalHub hub={hubFor("telematics")} />;
}
