"use client";

import { useEffect } from "react";

/** Scrolls to a late-rendered section. It never changes page content. */
export default function WorkbenchHashScroll() {
  useEffect(() => {
    let timer = 0;
    let stopped = true;
    let started = 0;

    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
    };

    const attempt = (smooth: boolean) => {
      if (stopped) return;
      const elapsed = Date.now() - started;
      const id =
        window.location.hash === "#proven-results"
          ? "proven-results"
          : window.location.hash === "#run-your-workload"
            ? "run-your-workload"
            : null;
      if (!id) return stop();

      const target = document.getElementById(id);
      if (target && !target.closest("[hidden]") && target.getClientRects().length > 0) {
        const header = document.querySelector<HTMLElement>("header[data-site-header]");
        const offset = (header?.getBoundingClientRect().height ?? 0) + 12;
        const top = target.getBoundingClientRect().top;
        const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
        const aligned = Math.abs(top - offset) <= 4 || (atEnd && top >= offset && top < window.innerHeight);
        if (!aligned) {
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({
            top: Math.max(0, window.scrollY + top - offset),
            behavior: smooth && !reduce ? "smooth" : "instant",
          });
        }
      }

      if (elapsed >= 4000) return stop();
      timer = window.setTimeout(() => attempt(false), smooth ? 1000 : 200);
    };

    const start = (smooth: boolean) => {
      stop();
      stopped = false;
      started = Date.now();
      timer = window.setTimeout(() => attempt(smooth), 100);
    };
    const onHash = () => start(true);

    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", stop);
    window.addEventListener("pointerdown", stop, { passive: true });
    window.addEventListener("hashchange", onHash);
    start(false);

    return () => {
      stop();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", stop);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  return null;
}
