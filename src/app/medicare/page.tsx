import type { Metadata } from "next";
import VerticalHub from "@/components/verticals/VerticalHub";
import { hubFor } from "@/components/verticals/hubs";

export const metadata: Metadata = { title: "Medicare intelligence · Shiyan DAP" };

/** Medicare intelligence hub (UI/UX PR 5): links to the vertical's existing pages. */
export default function MedicareHubPage() {
  return <VerticalHub hub={hubFor("medicare")} />;
}
