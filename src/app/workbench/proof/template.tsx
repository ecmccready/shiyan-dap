import type { ReactNode } from "react";

/**
 * Server-rendered label directly above the proof page in every state.
 * The proof layout keeps the customer proof-file viewer first.
 */
export default function ProofTemplate({ children }: { children: ReactNode }) {
  return (
    <>
      <section aria-label="About Shiyan's demonstration" data-proof-demonstration-notice className="bg-[#090b0e] text-[#f3f5f8]">
        <div className="mx-auto max-w-5xl px-4 pt-8 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Shiyan&apos;s own demonstration, not your result</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
            The proof pack and zero-shot transfer figure in these demonstrations come from Shiyan&apos;s own tests.
            The transfer figure compares against Shiyan&apos;s own scalar scan, not strong libraries.
            It does not show how your own workload will perform.
          </p>
          <a href="#measured-execution-evidence" className="mt-2 inline-flex min-h-10 items-center text-sm text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]">
            See your measured execution evidence
          </a>
        </div>
      </section>
      {children}
    </>
  );
}
