import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "./m686-protocol";
import { HW_DIR } from "./m687-runtime";
import type { LeverSpace } from "./m695-levers";
import { readM711HostProfile, type M711HostProfile } from "./m711-levers";
import { M712_BIN_PATH, selectM712CandidatesForWorkload } from "./m712-archive";

export type M712HostProfile = M711HostProfile;

export function readM712HostProfile(): M712HostProfile {
  return readM711HostProfile();
}

export function ensureM712Binaries(): void {
  if (!existsSync(M712_BIN_PATH)) {
    execFileSync(path.join(HW_DIR, "build-m712.sh"), { stdio: "inherit" });
  }
}

export function m712KernelSourceSha256(): string {
  return createHash("sha256")
    .update(readFileSync(path.join(HW_DIR, "shiyan_m712_kernels.c")))
    .digest("hex");
}

export function m712MatrixLeverSpace(w: MatrixWorkload, _host: M712HostProfile): { readonly workloadId: string; readonly candidates: readonly import('./m686-protocol').CandidateSpec[] } {
  const candidates = selectM712CandidatesForWorkload(w);
  return {
    workloadId: w.workloadId,
    candidates: [...candidates],
  };
}
