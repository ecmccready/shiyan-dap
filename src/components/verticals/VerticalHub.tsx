import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { BOUNDARY_LINES } from "@/components/front/FrontSections";
import { HUBS, type Hub } from "./hubs";

/**
 * One vertical hub page (UI/UX PR 5): shared header, dark styling, the vertical's status lines and links to its
 * existing pages. Links only; no data, no API calls, no figures.
 */
export default function VerticalHub({ hub }: { hub: Hub }) {
  return (
    <div className="min-h-screen bg-black text-white" data-vertical-hub={hub.key}>
      <SiteHeader section={hub.title} />
      <main className="mx-auto max-w-5xl min-w-0 space-y-10 px-4 py-10 sm:px-6">
        <section className="space-y-3">
          <p className="text-xs uppercase tracking-widest text-emerald-400">Vertical</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{hub.title}</h1>
          <p className="max-w-3xl text-zinc-300">{hub.lead}</p>
          <ul className="max-w-3xl space-y-1 text-sm text-zinc-400" data-vertical-status>
            {hub.status.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </section>

        {hub.sections.map((section) => (
          <section key={section.title} className="space-y-3" aria-label={section.title}>
            <h2 className="text-xl font-semibold">{section.title}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {section.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="flex h-full items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-sm hover:border-zinc-600"
                  >
                    <span className="min-w-0 font-medium text-white">{l.label}</span>
                    <span aria-hidden className="text-emerald-400">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="space-y-3 rounded-2xl border border-zinc-800 p-5 text-sm text-zinc-400">
          <h2 className="text-base font-semibold text-white">Working with us on this vertical</h2>
          <p>
            Compute / Silicon is the core on the <Link className="text-emerald-400 underline underline-offset-2" href="/">front page</Link>.
            This vertical is a separate track with its own pages. To discuss a workload or a pilot, start with an{" "}
            <Link className="text-emerald-400 underline underline-offset-2" href="/assess">assessment</Link> or read the{" "}
            <Link className="text-emerald-400 underline underline-offset-2" href="/workbench/pilot">pilot</Link> terms.
          </p>
        </section>

        <nav aria-label="Other verticals" className="flex flex-wrap gap-2 text-sm" data-vertical-hub-nav>
          {HUBS.map((h) => (
            <Link
              key={h.key}
              href={h.href}
              aria-current={h.key === hub.key ? "page" : undefined}
              className={"rounded-full border px-3 py-1 " + (h.key === hub.key ? "border-emerald-500 text-white" : "border-zinc-800 text-zinc-400 hover:text-white")}
            >
              {h.title}
            </Link>
          ))}
          <Link href="/" className="rounded-full border border-zinc-800 px-3 py-1 text-zinc-400 hover:text-white">Compute / Silicon</Link>
        </nav>

        <footer className="border-t border-zinc-900 pt-6">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500" data-boundary-strip>
            {BOUNDARY_LINES.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </footer>
      </main>
    </div>
  );
}
