"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M306 - Additive /workbench Premium Compute Product Studio mount.
 * PR 19 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * Browser-safe "use client" mount. Imports only react and the landed M304 ComputeProductStudio shell.
 * On mount it reads the read-only product studio API:
 *   GET /api/v1/orchestrator/compute-product-studio
 * with cache: "no-store", validates data.studioPayload through M304's normalizeStudioPayload, and
 * passes { payload, loading, errorMessage } into <ComputeProductStudio />.
 *
 * The server-rendered frame is the calm loading state: eyebrow, headline, a neutral banner and the
 * single verbatim honesty footer, with zero numeric metrics. While the API route is not yet on this
 * deployment (M305, open PR #324), or on any non-200, network error, or invalid payload, the mount
 * fails closed with "Product Studio API unavailable — no metrics displayed." and shows no figures.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon is SIMULATION_ONLY
 * added evidence (evidenceOnly: true, canOverrideCpuGate: false). Customer savings remain
 * UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useEffect, useState } from "react";
import ComputeProductStudio, {
  COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER,
  normalizeStudioPayload,
  type ComputeProductStudioPayload,
} from "./ComputeProductStudio";

export const M306_MILESTONE = "M306" as const;
export const M306_CONTRACT = "aethel.product-studio.workbench-product-studio-mount/1" as const;
export const M306_PR_POSITION = "PR 19 of 20" as const;

export const PRODUCT_STUDIO_API_ROUTE = "/api/v1/orchestrator/compute-product-studio" as const;
export const PRODUCT_STUDIO_FETCH_CACHE = "no-store" as const;
export const PRODUCT_STUDIO_SECTION_LABEL = "Shiyan Compute Product Studio" as const;
export const PRODUCT_STUDIO_UNAVAILABLE_MESSAGE = "Product Studio API unavailable — no metrics displayed." as const;
export const M306_HONESTY_FOOTER = COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER;

export type ProductStudioMountRead =
  | { readonly ok: true; readonly payload: ComputeProductStudioPayload }
  | { readonly ok: false; readonly message: typeof PRODUCT_STUDIO_UNAVAILABLE_MESSAGE };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Pure, fail-closed reader for the product studio API response.
 * Accepts only an OK HTTP response whose studioPayload passes normalizeStudioPayload.
 */
export function readProductStudioApiResponse(httpOk: boolean, body: unknown): ProductStudioMountRead {
  if (!httpOk) return { ok: false, message: PRODUCT_STUDIO_UNAVAILABLE_MESSAGE };
  if (!isRecord(body)) return { ok: false, message: PRODUCT_STUDIO_UNAVAILABLE_MESSAGE };
  const candidate = body.studioPayload;
  const validation = normalizeStudioPayload(candidate);
  if (!validation.valid || !isRecord(candidate)) {
    return { ok: false, message: PRODUCT_STUDIO_UNAVAILABLE_MESSAGE };
  }
  return { ok: true, payload: candidate as unknown as ComputeProductStudioPayload };
}

export interface ComputeProductWorkbenchMountFrameProps {
  readonly payload: ComputeProductStudioPayload | null;
  readonly loading: boolean;
  readonly errorMessage: string | null;
}

/** Presentational bounded frame; the server-rendered output is this frame in its loading state. */
export function ComputeProductWorkbenchMountFrame(props: ComputeProductWorkbenchMountFrameProps) {
  const { payload, loading, errorMessage } = props;
  const failed = !loading && typeof errorMessage === "string" && errorMessage.length > 0;
  const state = loading ? "loading" : failed ? "error" : "ready";
  return (
    <section
      aria-label={PRODUCT_STUDIO_SECTION_LABEL}
      data-m306-compute-product-workbench-mount
      data-m306-state={state}
      className="mt-10 rounded-3xl border border-zinc-800 bg-zinc-950/40"
    >
      <ComputeProductStudio
        payload={loading || failed ? null : payload}
        loading={loading}
        errorMessage={failed ? errorMessage : null}
      />
    </section>
  );
}

export function ComputeProductWorkbenchMount() {
  const [payload, setPayload] = useState<ComputeProductStudioPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      try {
        const res = await fetch(PRODUCT_STUDIO_API_ROUTE, {
          cache: "no-store",
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readProductStudioApiResponse(res.ok, body);
        if (!read.ok) {
          setPayload(null);
          setErrorMessage(read.message);
        } else {
          setPayload(read.payload);
          setErrorMessage(null);
        }
        setLoading(false);
      } catch {
        if (!active || controller.signal.aborted) return;
        setPayload(null);
        setErrorMessage(PRODUCT_STUDIO_UNAVAILABLE_MESSAGE);
        setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return <ComputeProductWorkbenchMountFrame payload={payload} loading={loading} errorMessage={errorMessage} />;
}

export default isolateWorkbenchPanel(ComputeProductWorkbenchMount);
