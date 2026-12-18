import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { OperatorWorkloadsPanel } from "@/components/customer-execution/OperatorWorkloadsPanel";
import { operatorGateConfigured } from "@/lib/customer-execution-operator/operator-read";
import { unlockOperatorView } from "./actions";
import { prepareUsageStatement } from "./statement-action";
import { OperatorByobPanel } from "@/components/customer-execution/OperatorByobPanel";
import { readByobOperatorSummary, revokeByobRunnerAsOperator } from "./byob-action";

/**
 * Customer Execution v1, Phase 7 — read-only operator page. Not linked from any customer-facing navigation.
 * Fails closed: without the existing operator credential configured (LEDGER_ADMIN_SECRET) this route is a 404. When it is
 * configured the server HTML holds only the locked form; tenant data reaches the browser only after the server action
 * accepts the credential, and lives in React state only.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Operator — customer workloads (read-only)",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
};

export default async function OperatorCustomerExecutionPage() {
  await connection();
  if (!operatorGateConfigured(process.env)) notFound();
  return (
    <main className="min-h-screen bg-zinc-950 px-6 py-10 text-zinc-100">
      <div className="mx-auto max-w-6xl">
        <OperatorWorkloadsPanel unlock={unlockOperatorView} prepareStatement={prepareUsageStatement} />
        <OperatorByobPanel readSummary={readByobOperatorSummary} revokeRunner={revokeByobRunnerAsOperator} />
      </div>
    </main>
  );
}
