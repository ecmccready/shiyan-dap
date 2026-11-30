/**
 * Small schema checker in the same style as the hand-rolled fixture parsers
 * already in this repository. Zod is not a dependency. This module does not
 * write into Level 4.
 */

export class SchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchemaError";
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw new SchemaError(`${path} must be an object`);
  return value;
}

export function asString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length === 0) throw new SchemaError(`${path} must be a non-empty string`);
  return value;
}

export function asFinite(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new SchemaError(`${path} must be a finite number`);
  return value;
}

export function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new SchemaError(`${path} must be a boolean`);
  return value;
}

export function asStringOrNull(value: unknown, path: string): string | null {
  if (value === null) return null;
  return asString(value, path);
}

export function asFiniteOrNull(value: unknown, path: string): number | null {
  if (value === null) return null;
  return asFinite(value, path);
}

export function asBooleanOrNull(value: unknown, path: string): boolean | null {
  if (value === null) return null;
  return asBoolean(value, path);
}

export function asArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new SchemaError(`${path} must be an array`);
  return value;
}

export function oneOf<T extends string>(value: unknown, path: string, allowed: readonly T[]): T {
  const text = asString(value, path);
  if (!allowed.includes(text as T)) throw new SchemaError(`${path} must be one of ${allowed.join(", ")}`);
  return text as T;
}

export function hasOnlyChannel(kind: string, path: string): "measured" | "predicted" {
  if (kind !== "measured" && kind !== "predicted") {
    throw new SchemaError(`${path} must be measured or predicted, not both and not neither`);
  }
  return kind;
}

export function resolvePointer(root: unknown, pointer: string): unknown {
  if (pointer === "") return root;
  let cur: unknown = root;
  for (const part of pointer.split(".")) {
    if (Array.isArray(cur)) {
      const index = Number(part);
      if (!Number.isInteger(index) || index < 0 || index >= cur.length) {
        throw new SchemaError(`pointer ${pointer} misses array index ${part}`);
      }
      cur = cur[index];
      continue;
    }
    if (!isRecord(cur) || !Object.prototype.hasOwnProperty.call(cur, part)) {
      throw new SchemaError(`pointer ${pointer} misses ${part}`);
    }
    cur = cur[part];
  }
  return cur;
}
