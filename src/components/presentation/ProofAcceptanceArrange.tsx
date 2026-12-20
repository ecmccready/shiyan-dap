"use client";

import { useEffect } from "react";

/**
 * Progressive disclosure for proof and acceptance.
 * After hydration, verbose audit cards, hashes, and stage logs move into closed drawers.
 * Nothing is removed. Boundary lines stay visible.
 */
const ARRANGED = "data-proof-acceptance-arranged";

function makeDrawer(id: string, label: string): HTMLDetailsElement {
  const details = document.createElement("details");
  details.id = id;
  details.setAttribute("data-audit-drawer", id);
  details.className = "mt-6 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4";
  const summary = document.createElement("summary");
  summary.className = "cursor-pointer text-sm font-medium text-zinc-200 hover:text-white";
  summary.textContent = label;
  details.appendChild(summary);
  return details;
}

function hydrated(el: Element) {
  return Object.keys(el).some((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
}

function arrangeProof(main: HTMLElement) {
  if (main.hasAttribute(ARRANGED)) return;
  const heading = Array.from(main.querySelectorAll("h1")).find((el) => (el.textContent ?? "").includes("proof pack"));
  if (!heading) return;
  main.setAttribute(ARRANGED, "1");

  const hashLabel = Array.from(main.querySelectorAll("div")).find((el) => (el.textContent ?? "").trim() === "Hash");
  const hashValue = hashLabel?.parentElement?.querySelector(".font-mono") as HTMLElement | null;
  if (hashValue) {
    const drawer = makeDrawer("proof-hash-drawer", "Raw hash");
    const copy = document.createElement("p");
    copy.className = "mt-3 break-all font-mono text-xs text-zinc-300";
    copy.textContent = hashValue.textContent;
    drawer.appendChild(copy);
    hashValue.parentElement?.appendChild(drawer);
    hashValue.style.visibility = "hidden";
    hashValue.style.height = "0";
    hashValue.style.overflow = "hidden";
  }

  const cards = Array.from(main.children).filter((el) => {
    const text = el.textContent ?? "";
    return (
      text.includes("Platform contract") ||
      text.includes("Live telemetry") ||
      text.includes("Drift review") ||
      text.includes("Automated proof") ||
      text.includes("Live middleware") ||
      text.includes("Auto proof") ||
      text.includes("Stream harness")
    );
  });
  if (cards.length) {
    const drawer = makeDrawer("proof-audit-drawer", "Audit notes and stage logs");
    for (const card of cards) drawer.appendChild(card);
    main.appendChild(drawer);
  }
}

function arrangeAcceptance(main: HTMLElement) {
  if (main.hasAttribute(ARRANGED)) return;
  const log = main.querySelector("ul");
  if (!log) return;
  main.setAttribute(ARRANGED, "1");
  const logDrawer = makeDrawer("acceptance-log-drawer", "Acceptance stage log");
  log.parentElement?.insertBefore(logDrawer, log);
  logDrawer.appendChild(log);

  const vs = Array.from(main.children).find((el) => (el.textContent ?? "").includes("Virtual Silicon"));
  if (vs && vs !== logDrawer) {
    const vsDrawer = makeDrawer("acceptance-sim-drawer", "Simulation-only added evidence");
    vs.parentElement?.insertBefore(vsDrawer, vs);
    vsDrawer.appendChild(vs);
  }
}

export default function ProofAcceptanceArrange({ mode }: { mode: "proof" | "acceptance" }) {
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const mains = Array.from(document.querySelectorAll("main"));
      const main = mains.find((el) => hydrated(el)) as HTMLElement | undefined;
      if (!main) {
        window.setTimeout(tick, 40);
        return;
      }
      if (mode === "proof") arrangeProof(main);
      else arrangeAcceptance(main);
      if (!main.hasAttribute(ARRANGED)) window.setTimeout(tick, 80);
    };
    tick();
    return () => {
      cancelled = true;
    };
  }, [mode]);
  return null;
}
