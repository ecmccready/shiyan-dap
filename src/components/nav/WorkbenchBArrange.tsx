"use client";

import { useEffect } from "react";

/**
 * Workbench B arrangement (UI/UX PR 3), mounted by PipelineChrome only on /workbench.
 * Presentation only, applied in the browser after the page renders:
 * 1. "Run your workload" (the runner panel, #run-your-workload) moves to the top of <main>, before the page title.
 * 2. Everything else in <main> (the title, intro and all engineering cards) moves into a closed
 *    <details id="platform-details"> "Platform details" disclosure.
 * Nothing is removed or copied. The page source (src/app/workbench/page.tsx) stays byte-identical, because the
 * Customer Execution Phase 6 and 6.1 checks pin it (additive-only with the runner last, and byte-identical).
 * Every anchor id stays in the document. If the URL hash points inside the disclosure, it opens.
 * React never re-renders this server-rendered <main> on the client, so the arrangement stays in place.
 */
const ARRANGED = "data-workbench-b-arranged";

function openForHash() {
  const hash = window.location.hash.slice(1);
  if (!hash) return;
  let target: HTMLElement | null = null;
  try { target = document.getElementById(decodeURIComponent(hash)); } catch { target = document.getElementById(hash); }
  const details = target?.closest("details#platform-details") as HTMLDetailsElement | null;
  if (details && !details.open) {
    details.open = true;
    target?.scrollIntoView();
  }
}

export default function WorkbenchBArrange() {
  useEffect(() => {
    let cancelled = false;
    let observer: MutationObserver | null = null;

    const arrange = () => {
      const runner = document.getElementById("run-your-workload");
      const main = runner?.closest("main");
      if (!runner || !main || main.hasAttribute(ARRANGED)) return;
      main.setAttribute(ARRANGED, "1");

      const details = document.createElement("details");
      details.id = "platform-details";
      details.setAttribute("data-platform-details", "");
      details.className = "mt-8 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4";
      const summary = document.createElement("summary");
      summary.className = "cursor-pointer text-sm font-medium text-zinc-300 hover:text-white";
      summary.textContent = "Platform details";
      details.appendChild(summary);

      const rest = Array.from(main.children).filter((c) => c !== runner);
      main.insertBefore(runner, main.firstChild);
      main.appendChild(details);
      for (const child of rest) details.appendChild(child);
      runner.style.marginTop = "0";
      openForHash();
    };

    // The page is a server-rendered subtree that React hydrates. Moving nodes before hydration makes React see a
    // mismatch and rebuild the subtree from the server markup, which undoes the move. So wait until React has
    // hydrated <main> (it marks hydrated DOM nodes with internal "__reactFiber$" properties), then arrange, and
    // arrange again if a later rebuild restores the server order.
    const hydrated = (el: Element) => Object.keys(el).some((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
    const ready = () => {
      const main = document.getElementById("run-your-workload")?.closest("main");
      return !!main && hydrated(main);
    };
    const tick = () => {
      if (cancelled) return;
      if (ready()) {
        arrange();
        if (!observer) {
          observer = new MutationObserver(() => { if (!cancelled && ready()) arrange(); });
          observer.observe(document.body, { childList: true, subtree: true });
        }
      } else {
        window.setTimeout(tick, 30);
      }
    };
    tick();
    window.addEventListener("hashchange", openForHash);
    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener("hashchange", openForHash);
    };
  }, []);
  return null;
}
