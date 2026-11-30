/**
 * Deterministic hashing for the read-only improvement engine.
 * This module does not write into Level 4.
 */
import { createHash } from "node:crypto";

export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(src).sort()) out[key] = sortKeys(src[key]);
    return out;
  }
  return value;
}

export function stableJson(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

export function seal(body: Record<string, unknown>, field: string): { text: string; hash: string } {
  if (field in body) throw new Error(`${field} is already set`);
  const hash = sha256Text(stableJson(body));
  const text = stableJson({ ...body, [field]: hash });
  const parsed = JSON.parse(text) as Record<string, unknown>;
  const recorded = parsed[field];
  delete parsed[field];
  if (recorded !== hash || sha256Text(stableJson(parsed)) !== hash) {
    throw new Error(`${field} did not round-trip`);
  }
  return { text, hash };
}
