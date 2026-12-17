import type { Metadata } from "next";
import VerticalHub from "@/components/verticals/VerticalHub";
import { hubFor } from "@/components/verticals/hubs";

export const metadata: Metadata = { title: "Physical AI / Robotics · Shiyan DAP" };

/** Physical AI / Robotics hub (UI/UX PR 5): links to the vertical's existing pages. */
export default function RoboticsHubPage() {
  return <VerticalHub hub={hubFor("robotics")} />;
}
