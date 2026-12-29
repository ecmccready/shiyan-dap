"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

const primary = "inline-flex min-h-11 items-center justify-center rounded-full bg-[#2dd4bf] px-5 py-2 text-sm font-medium text-[#061311] hover:bg-[#5eead4]";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-full border border-white/[0.12] px-5 py-2 text-sm text-[#f3f5f8] hover:border-white/[0.24]";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}
const readSearch = () => window.location.search;
const serverSearch = () => "";

export function FirstCustomerAcceptance() {
  const workload = new URLSearchParams(useSyncExternalStore(subscribe, readSearch, serverSearch)).get("workload");
  const selected = workload !== null && /^wl-[0-9a-f]{32}$/.test(workload);
  const query = selected ? "?workload=" + workload : "";

  return (
    <div className="bg-[#090b0e] text-[#f3f5f8]">
      <section data-first-customer-acceptance className="mx-auto max-w-5xl px-4 pb-6 pt-8 sm:px-6">
        <div className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-5 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            {selected ? "Review your workload" : "No customer run to accept yet"}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
            {selected
              ? "Your workload link does not by itself mean the result is verified or accepted. Look up its measured evidence with your access key before deciding."
              : "There is nothing for you to accept until you run a workload or create a proof file with the customer proof kit."}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {selected ? (
              <>
                <a href="#acceptance-measured-evidence" className={primary}>Look up measured evidence</a>
                <Link href={"/workbench/proof" + query} className={secondary}>Back to Proof</Link>
              </>
            ) : (
              <>
                <Link href="/workbench#run-your-workload" className={primary}>Run your workload</Link>
                <Link href="/workbench/proof#customer-proof-file" className={secondary}>Open your proof file</Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
