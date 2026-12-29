import Link from "next/link";
import { OWNER_CONTACT_URL } from "@/lib/licensing";

const link = "inline-flex min-h-10 items-center text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]";

export function FirstCustomerAccess() {
  return (
    <div data-first-customer-access className="rounded-lg border border-white/[0.08] bg-[#11151c] p-4 text-sm font-normal leading-relaxed text-[#b6c0ce]">
      <p className="font-medium text-[#f3f5f8]">Running on our server needs an access key issued to pilot customers.</p>
      <p className="mt-1">
        If you have one, enter it in the &ldquo;Tenant API key&rdquo; field below. There is no self-serve sign-up.
      </p>
      <div className="mt-3 border-t border-white/[0.08] pt-3">
        <p>
          <span className="font-medium text-[#f3f5f8]">No key?</span> Use the customer proof kit on your own Linux computer
          to compare your current program with a new version, then open the proof file here.
        </p>
        <div className="mt-1 flex flex-wrap gap-x-5">
          <a className={link} href="https://github.com/ecmccready/shiyan-dap/blob/main/docs/M683_CUSTOMER_PROOF_KIT.md">
            Proof kit instructions
          </a>
          <Link className={link} href="/workbench/proof#customer-proof-file">Open your proof file</Link>
          <a className={link} href={OWNER_CONTACT_URL}>Contact Shiyan on GitHub about a pilot</a>
        </div>
      </div>
    </div>
  );
}
