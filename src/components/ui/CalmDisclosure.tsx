import type { ReactNode } from "react";

export type DisclosureTone = "neutral" | "verified" | "simulation";

interface CalmDisclosureProps {
  title: string;
  meta?: string;
  badge?: string;
  tone?: DisclosureTone;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}

const BADGE_STYLE: Record<DisclosureTone, string> = {
  neutral: "border-white/[0.1] bg-white/[0.04] text-[#b6c0ce]",
  verified: "border-[#2dd4bf]/35 bg-[#2dd4bf]/12 text-[#2dd4bf]",
  simulation: "border-white/[0.12] bg-white/[0.04] text-[#9aa6b8]",
};

/**
 * Progressive disclosure drawer for raw hashes, full tables, and deep technical artifacts.
 * Pure presentational wrapper over native <details> so content remains accessible without JS.
 */
export function CalmDisclosure({
  title,
  meta,
  badge,
  tone = "neutral",
  defaultOpen = false,
  children,
  className = "",
}: CalmDisclosureProps) {
  return (
    <details open={defaultOpen} className={`calm-disclosure ${className}`}>
      <summary className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-[#161c25]/70">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="calm-disclosure-chevron inline-flex h-5 w-5 shrink-0 items-center justify-center text-[#8b96a6] transition-transform duration-150"
          >
            ›
          </span>
          <span className="text-sm font-medium text-[#f3f5f8]">{title}</span>
          {badge ? (
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${BADGE_STYLE[tone]}`}
            >
              {badge}
            </span>
          ) : null}
        </div>
        {meta ? (
          <span className="font-mono text-xs text-[#8b96a6]">{meta}</span>
        ) : null}
      </summary>
      <div className="border-t border-white/[0.08] px-5 py-5">{children}</div>
    </details>
  );
}
