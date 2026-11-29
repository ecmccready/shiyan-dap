import { createHash } from "node:crypto";

/** SHA-256 hex of a UTF-8 string. Matches Web Crypto SHA-256 of the same bytes. */
export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
