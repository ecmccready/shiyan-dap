/**
 * M683 Customer Proof Kit: pure proof-seal helpers shared by the local runner (Node)
 * and the Workbench proof viewer (browser). No Node built-ins, no network.
 *
 * Canonical JSON: object keys sorted by UTF-16 code unit order, arrays in order,
 * no whitespace. The seal is SHA-256 over the canonical JSON of the proof body
 * (every field except proofSha256).
 *
 * The seal detects later edits to the proof file. It does not prove who ran it.
 */

export const M683_PROOF_SCHEMA = "shiyan.m683.customer-proof.v1" as const;

export function m683Canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(m683Canonicalize);
  if (value !== null && typeof value === "object") {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(src).sort()) {
      const v = src[key];
      if (v === undefined) continue;
      out[key] = m683Canonicalize(v);
    }
    return out;
  }
  return value;
}

export function m683CanonicalJson(value: unknown): string {
  return JSON.stringify(m683Canonicalize(value));
}

export type M683Verdict = "BETTER" | "NO_CLEAR_DIFFERENCE" | "WORSE" | "INCONCLUSIVE";

export interface M683ProofLike {
  readonly schema?: unknown;
  readonly proofSha256?: unknown;
  readonly verdict?: unknown;
  readonly recommendation?: unknown;
  readonly [key: string]: unknown;
}

export function m683ProofBody(proof: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(proof)) {
    if (k === "proofSha256") continue;
    body[k] = v;
  }
  return body;
}

/** Structural checks that do not need cryptography. */
export function m683ProofShapeProblems(proof: unknown): string[] {
  const problems: string[] = [];
  if (proof === null || typeof proof !== "object" || Array.isArray(proof)) {
    return ["The file is not a JSON object."];
  }
  const p = proof as Record<string, unknown>;
  if (p.schema !== M683_PROOF_SCHEMA) problems.push("This is not a Shiyan M683 customer proof file.");
  if (typeof p.proofSha256 !== "string" || !/^[0-9a-f]{64}$/.test(p.proofSha256)) {
    problems.push("The proof has no valid SHA-256 seal.");
  }
  const verdicts = ["BETTER", "NO_CLEAR_DIFFERENCE", "WORSE", "INCONCLUSIVE"];
  if (typeof p.verdict !== "string" || !verdicts.includes(p.verdict)) {
    problems.push("The proof has no recognized verdict.");
  }
  if (p.recommendation !== "KEEP_CURRENT" && p.recommendation !== "CONSIDER_CANDIDATE") {
    problems.push("The proof has no recognized recommendation.");
  }
  if (p.verdict !== "BETTER" && p.recommendation === "CONSIDER_CANDIDATE") {
    problems.push("The proof recommends a candidate without a BETTER verdict.");
  }
  return problems;
}

/** Browser-side seal check using Web Crypto. Returns the recomputed hash too. */
export async function m683VerifySealInBrowser(
  proof: Record<string, unknown>
): Promise<{ matches: boolean; recomputed: string }> {
  const text = m683CanonicalJson(m683ProofBody(proof));
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const recomputed = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { matches: recomputed === proof.proofSha256, recomputed };
}
