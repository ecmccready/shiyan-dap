import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import PipelineChrome from "@/components/nav/PipelineChrome";
import SiteHeaderChrome from "@/components/nav/SiteHeaderChrome";
import VerticalChrome from "@/components/nav/VerticalChrome";
import PipelineNextStep from "@/components/nav/PipelineNextStep";
import { VsScpEvidenceCard } from "@/components/proof/VsScpEvidenceCard";
import { ConvergenceEvidenceCard } from "@/components/proof/ConvergenceEvidenceCard";
import { UnifiedProofEvidenceCard } from "@/components/UnifiedProofEvidenceCard";
import { UnifiedProofEvidenceV2Card } from "@/components/UnifiedProofEvidenceV2Card";
import { AutonomousOptimizationEvidenceCard } from "@/components/proof/AutonomousOptimizationEvidenceCard";
import { EnterpriseOrchestrationEvidenceCard } from "@/components/EnterpriseOrchestrationEvidenceCard";
import { FirstVerticalEvidenceCard } from "@/components/FirstVerticalEvidenceCard";
import { MultiscaleVirtualChipEvidenceCard } from "@/components/MultiscaleVirtualChipEvidenceCard";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Shiyan DAP",
  description:
    "Shiyan DAP (Declare, Assets & Proof): measurable computational improvement with verifiable execution.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#090b0e] font-sans text-[#f3f5f8] selection:bg-[#2dd4bf]/20 selection:text-[#f3f5f8]">
        <SiteHeaderChrome />
        <VerticalChrome />
        <PipelineChrome />
        {children}
        <PipelineNextStep placement="bottom" />
        <VsScpEvidenceCard />
        <ConvergenceEvidenceCard />
        <UnifiedProofEvidenceCard />
        <UnifiedProofEvidenceV2Card />
        <AutonomousOptimizationEvidenceCard />
        <EnterpriseOrchestrationEvidenceCard />
        <FirstVerticalEvidenceCard />
        <MultiscaleVirtualChipEvidenceCard />
      </body>
    </html>
  );
}
