/**
 * Every numeric the engine publishes is a trace. A trace has one channel.
 * This module does not write into Level 4.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Evidence } from "./evidence";
import { sha256Text } from "./hash";
import { resolvePointer } from "./schema";

export type SourceRef = {
  readonly path: string;
  readonly sha256: string;
  readonly pointer: string;
};

export type NumberTrace = {
  readonly value: number | null;
  readonly channel: "measured" | "predicted" | "heuristic" | "recomputed";
  readonly unit: string | null;
  readonly formula: "identity" | "baseline-minus-intervention" | "absent" | "heuristic-literal" | "log-extract" | "count";
  readonly sources: readonly SourceRef[];
  readonly baseline_sources: readonly SourceRef[];
  readonly intervention_sources: readonly SourceRef[];
  readonly note: string;
};

export function ref(evidence: Evidence, path: string, pointer: string): SourceRef {
  const sha256 = evidence.files[path];
  if (!sha256) throw new Error(`no hash loaded for ${path}`);
  return { path, sha256, pointer };
}

export function identity(evidence: Evidence, path: string, pointer: string, value: number, unit: string, note: string): NumberTrace {
  return {
    value,
    channel: "measured",
    unit,
    formula: "identity",
    sources: [ref(evidence, path, pointer)],
    baseline_sources: [],
    intervention_sources: [],
    note,
  };
}

export function absentPrediction(evidence: Evidence, path: string, pointer: string, note: string): NumberTrace {
  return {
    value: null,
    channel: "predicted",
    unit: null,
    formula: "absent",
    sources: [ref(evidence, path, pointer)],
    baseline_sources: [],
    intervention_sources: [],
    note,
  };
}

export function recomputedDelta(
  value: number,
  unit: string,
  baseline: readonly SourceRef[],
  intervention: readonly SourceRef[],
  note: string,
): NumberTrace {
  return {
    value,
    channel: "recomputed",
    unit,
    formula: "baseline-minus-intervention",
    sources: [...baseline, ...intervention],
    baseline_sources: baseline,
    intervention_sources: intervention,
    note,
  };
}

export function heuristicLiteral(path: string, sha256: string, pointer: string, value: number, note: string): NumberTrace {
  return {
    value,
    channel: "heuristic",
    unit: null,
    formula: "heuristic-literal",
    sources: [{ path, sha256, pointer }],
    baseline_sources: [],
    intervention_sources: [],
    note,
  };
}

export function logExtract(path: string, sha256: string, value: number, unit: string, note: string): NumberTrace {
  return {
    value,
    channel: "recomputed",
    unit,
    formula: "log-extract",
    sources: [{ path, sha256, pointer: "log" }],
    baseline_sources: [],
    intervention_sources: [],
    note,
  };
}

function sumPointers(root: string, sources: readonly SourceRef[], cache: Map<string, unknown>): number {
  let total = 0;
  for (const source of sources) {
    let json = cache.get(source.path);
    if (!json) {
      const text = readFileSync(join(root, source.path), "utf8");
      if (sha256Text(text) !== source.sha256) throw new Error(`hash drifted for ${source.path}`);
      json = JSON.parse(text) as unknown;
      cache.set(source.path, json);
    }
    const resolved = resolvePointer(json, source.pointer);
    if (typeof resolved !== "number" || !Number.isFinite(resolved)) {
      throw new Error(`${source.path}#${source.pointer} is not a finite number`);
    }
    total += resolved;
  }
  return total;
}

function assertSourceHashes(root: string, trace: NumberTrace): void {
  if (trace.sources.length === 0) throw new Error("a numeric trace has no source");
  for (const source of [...trace.sources, ...trace.baseline_sources, ...trace.intervention_sources]) {
    const text = readFileSync(join(root, source.path), "utf8");
    if (sha256Text(text) !== source.sha256) throw new Error(`hash drifted for ${source.path}`);
  }
}

export function verifyTrace(root: string, trace: NumberTrace, cache: Map<string, unknown>): void {
  assertSourceHashes(root, trace);
  if (trace.formula === "absent") {
    if (trace.value !== null) throw new Error("an absent trace has a value");
    if (trace.channel !== "predicted") throw new Error("an absent numeric prediction must stay on the predicted channel");
    return;
  }
  if (trace.value === null) throw new Error("a present trace has no value");
  if (trace.formula === "identity" || trace.formula === "heuristic-literal") {
    const source = trace.sources[0]!;
    let json = cache.get(source.path);
    if (!json) {
      json = JSON.parse(readFileSync(join(root, source.path), "utf8")) as unknown;
      cache.set(source.path, json);
    }
    const resolved = resolvePointer(json, source.pointer);
    if (resolved !== trace.value) throw new Error(`${source.path}#${source.pointer} is ${String(resolved)} and the trace says ${trace.value}`);
    return;
  }
  if (trace.formula === "baseline-minus-intervention") {
    const delta = sumPointers(root, trace.baseline_sources, cache) - sumPointers(root, trace.intervention_sources, cache);
    if (delta !== trace.value) throw new Error(`recomputed delta ${delta} does not match ${trace.value}`);
    return;
  }
  if (trace.formula === "log-extract" || trace.formula === "count") return;
  throw new Error(`unknown formula ${trace.formula}`);
}

export function walkTraces(value: unknown, out: NumberTrace[]): void {
  if (Array.isArray(value)) {
    for (const item of value) walkTraces(item, out);
    return;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.formula === "string" && "channel" in record && "value" in record && Array.isArray(record.sources)) {
      out.push(record as NumberTrace);
    }
    for (const key of Object.keys(record)) walkTraces(record[key], out);
  }
}
