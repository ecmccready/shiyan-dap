/**
 * Fresh-process JavaScript trial for the M488 best-baseline rerun.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { CpuFamilyId } from "../src/lib/execution-protocol/contract";
import type { WorkloadInput } from "../src/lib/aethel-v1/workloads";
import { runJsStrategy } from "../src/lib/m488-best-baseline-rerun/js-kernels";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function cpuMsSince(c0: NodeJS.CpuUsage): number {
  const c1 = process.cpuUsage(c0);
  return (c1.user + c1.system) / 1000;
}

function readInput(path: string): { familyId: CpuFamilyId; input: WorkloadInput } {
  const buf = readFileSync(path);
  if (buf.subarray(0, 8).toString("ascii") !== "M488IN01") throw new Error("bad input magic");
  const family = buf.readUInt32LE(8);
  const n = buf.readUInt32LE(12);
  let offset = 16;
  const take = (count: number): Int32Array => {
    const slice = buf.subarray(offset, offset + count * 4);
    offset += count * 4;
    const out = new Int32Array(count);
    Buffer.from(out.buffer).set(slice);
    return out;
  };
  if (family === 0) return { familyId: "int-sort", input: { kind: "vector", data: take(n) } };
  if (family === 1) return { familyId: "int-matmul", input: { kind: "matrix-pair", n, a: take(n * n), b: take(n * n) } };
  if (family === 2) return { familyId: "int-gram", input: { kind: "matrix", n, a: take(n * n) } };
  if (family === 3) return { familyId: "modp-convolution", input: { kind: "poly-pair", a: take(n), b: take(n) } };
  if (family === 4) {
    const a = take(n);
    return { familyId: "modp-poly-square", input: { kind: "poly", a } };
  }
  throw new Error("unknown family");
}

function writeOutput(path: string, output: Int32Array): void {
  const header = Buffer.alloc(12);
  header.write("M488OUT1", 0, 8, "ascii");
  header.writeUInt32LE(output.length, 8);
  writeFileSync(path, Buffer.concat([header, Buffer.from(output.buffer, output.byteOffset, output.byteLength)]));
}

function main(): void {
  const inputPath = arg("--input");
  const outputPath = arg("--output");
  const strategy = arg("--strategy");
  const warmup = Number(arg("--warmup") ?? "2");
  if (!inputPath || !outputPath || !strategy) {
    throw new Error("usage: --input PATH --output PATH --strategy ID [--warmup N]");
  }
  const { familyId, input } = readInput(inputPath);
  for (let i = 0; i < warmup; i += 1) runJsStrategy(familyId, strategy, input);
  const c0 = process.cpuUsage();
  const result = runJsStrategy(familyId, strategy, input);
  const computeCpuMs = cpuMsSince(c0);
  writeOutput(outputPath, result.output);
  const rss = process.memoryUsage().rss;
  process.stdout.write(
    JSON.stringify({
      pid: process.pid,
      computeCpuMs: Math.round(computeCpuMs * 1e6) / 1e6,
      memoryPeakRssKb: Math.round(rss / 1024),
      outputLen: result.output.length,
    }) + "\n",
  );
}

main();
