"use client";

import { useEffect } from "react";

/**
 * Progressive disclosure helper for /workbench/proof and /workbench/acceptance.
 * Folds the sealed v1 UnifiedProofEvidenceCard from the outside into a closed calm-disclosure drawer
 * so v2 unified evidence remains primary without repeating v1 above it or modifying sealed files.
 * Never double-nests existing CalmDisclosure drawers and runs immediately on acceptance even before a trace exists.
 */
const ARRANGED = "data-proof-acceptance-arranged";
const V1_FOLDED = "data-v1-evidence-folded";

function buildCalmDrawer(id: string, title: string, meta: string, badge: string): HTMLDetailsElement {
  const details = document.createElement("details");
  details.id = id;
  details.setAttribute("data-audit-drawer", id);
  details.className = "calm-disclosure";

  const summary = document.createElement("summary");
  summary.className =
    "flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-[#161c25]/70";

  const left = document.createElement("div");
  left.className = "flex min-w-0 items-center gap-3";

  const chevron = document.createElement("span");
  chevron.setAttribute("aria-hidden", "true");
  chevron.className =
    "calm-disclosure-chevron inline-flex h-5 w-5 shrink-0 items-center justify-center text-[#8b96a6] transition-transform duration-150";
  chevron.textContent = "›";

  const label = document.createElement("span");
  label.className = "text-sm font-medium text-[#f3f5f8]";
  label.textContent = title;

  const pill = document.createElement("span");
  pill.className =
    "rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]";
  pill.textContent = badge;

  left.appendChild(chevron);
  left.appendChild(label);
  left.appendChild(pill);
  summary.appendChild(left);

  if (meta) {
    const metaSpan = document.createElement("span");
    metaSpan.className = "font-mono text-xs text-[#8b96a6]";
    metaSpan.textContent = meta;
    summary.appendChild(metaSpan);
  }

  details.appendChild(summary);
  return details;
}

function hydrated(el: Element) {
  return Object.keys(el).some((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
}

function foldSealedV1Evidence(): (() => void) | null {
  const host = document.querySelector<HTMLElement>('[data-unified-proof-evidence="snapshot"]');
  if (!host || host.hasAttribute(V1_FOLDED)) return null;
  const innerSection = host.querySelector<HTMLElement>(":scope > section");
  if (!innerSection) return null;

  host.setAttribute(V1_FOLDED, "1");
  host.className = "bg-[#090b0e] text-[#f3f5f8]";

  const wrapper = document.createElement("div");
  wrapper.className = "mx-auto max-w-5xl px-6 pb-4";
  wrapper.setAttribute("data-v1-disclosure-wrapper", "1");

  const drawer = buildCalmDrawer(
    "unified-proof-v1-drawer",
    "Unified Proof & Acceptance Evidence (v1 · M174)",
    "Superseded by v2 below · preserved verbatim",
    "READ_ONLY · V1",
  );
  const body = document.createElement("div");
  body.className = "border-t border-white/[0.08] px-4 py-4";

  innerSection.className = "space-y-3 text-sm text-[#b6c0ce]";
  body.appendChild(innerSection);
  drawer.appendChild(body);
  wrapper.appendChild(drawer);
  host.appendChild(wrapper);

  return () => {
    if (innerSection.parentElement === body) {
      host.appendChild(innerSection);
    }
    wrapper.remove();
    host.removeAttribute(V1_FOLDED);
  };
}

function arrangeProof(main: HTMLElement) {
  if (main.hasAttribute(ARRANGED)) return;
  const heading = Array.from(main.querySelectorAll("h1")).find((el) => (el.textContent ?? "").includes("proof pack"));
  if (!heading) return;
  main.setAttribute(ARRANGED, "1");

  // Only wrap legacy flat cards that are not already inside CalmDisclosure / <details>
  const cards = Array.from(main.children).filter((el) => {
    if (el.matches("details") || el.querySelector("details, .calm-disclosure")) return false;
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
    const drawer = buildCalmDrawer("proof-audit-drawer", "Audit notes and stage logs", "", "AUDIT");
    const body = document.createElement("div");
    body.className = "space-y-4 border-t border-white/[0.08] px-5 py-5";
    for (const card of cards) body.appendChild(card);
    drawer.appendChild(body);
    main.appendChild(drawer);
  }
}

function arrangeAcceptance(main: HTMLElement) {
  if (main.hasAttribute(ARRANGED)) return;
  const heading = Array.from(main.querySelectorAll("h1")).find((el) => (el.textContent ?? "").includes("Acceptance"));
  if (!heading) return;
  main.setAttribute(ARRANGED, "1");

  // Only fold un-disclosed Virtual Silicon blocks if not already wrapped in a drawer
  const vs = Array.from(main.children).find(
    (el) =>
      !el.matches("details") &&
      !el.querySelector("details, .calm-disclosure") &&
      (el.textContent ?? "").includes("Virtual Silicon"),
  );
  if (vs) {
    const drawer = buildCalmDrawer(
      "acceptance-sim-drawer",
      "Simulation-only added evidence",
      "Not live CPU execution",
      "SIMULATION_ONLY",
    );
    const body = document.createElement("div");
    body.className = "border-t border-white/[0.08] px-5 py-5";
    vs.parentElement?.insertBefore(drawer, vs);
    body.appendChild(vs);
    drawer.appendChild(body);
  }
}

export default function ProofAcceptanceArrange({ mode }: { mode: "proof" | "acceptance" }) {
  useEffect(() => {
    let cancelled = false;
    let restoreV1: (() => void) | null = null;
    let timer: number | undefined;

    const tick = () => {
      if (cancelled) return;
      if (!restoreV1) {
        restoreV1 = foldSealedV1Evidence();
      }
      const mains = Array.from(document.querySelectorAll("main"));
      const main = mains.find((el) => hydrated(el)) as HTMLElement | undefined;
      if (main) {
        if (mode === "proof") arrangeProof(main);
        else arrangeAcceptance(main);
      }
      if (!restoreV1 || !main?.hasAttribute(ARRANGED)) {
        timer = window.setTimeout(tick, 60);
      }
    };

    tick();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      if (restoreV1) restoreV1();
    };
  }, [mode]);
  return null;
}
