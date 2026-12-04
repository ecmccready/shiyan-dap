/**
 * Virtual Silicon V0.8 child clusters.
 * Four V0.7 Level 1 units, 16 Level 0 cells. Children are sealed to the interface.
 * This module does not modify V0.7 and does not write Level 4.
 */
import type { VertexFeatures } from "./cell";
import { Level0Cell, Level1Cluster, type PortMessages, type TetrahedralUnit } from "./tetrahedral-unit-v07";

export const CHILD_COUNT = 4;
export const CELLS_PER_CHILD = 4;
export const CELL_COUNT = CHILD_COUNT * CELLS_PER_CHILD;
export const LEVEL2_PORT_WIDTH = CELLS_PER_CHILD * 4;

export const CHILD_LAYOUT =
  "Child c holds cells 4c through 4c+3. A Level 2 port carries 16 words: four features for each of those four cells, cell 0 first. The parent splits that port into the four Level 1 port messages. It does not read a child register.";

const INTERFACE_KEYS = new Set([
  "level",
  "portCount",
  "edgeCount",
  "load",
  "step",
  "commit",
  "accept",
  "fold",
  "accounting",
]);

export function sealUnit(unit: TetrahedralUnit): TetrahedralUnit {
  return new Proxy(unit, {
    get(target, prop, receiver) {
      if (typeof prop !== "string" || !INTERFACE_KEYS.has(prop)) {
        throw new Error(`child internal state is not readable: ${String(prop)}`);
      }
      const value = Reflect.get(target, prop, receiver) as unknown;
      return typeof value === "function" ? (value as (...args: never) => unknown).bind(target) : value;
    },
  }) as TetrahedralUnit;
}

export function childMessages(words: readonly number[]): PortMessages {
  if (words.length !== LEVEL2_PORT_WIDTH) throw new Error("a Level 2 port carries 16 feature words");
  return [
    [words[0]!, words[1]!, words[2]!, words[3]!],
    [words[4]!, words[5]!, words[6]!, words[7]!],
    [words[8]!, words[9]!, words[10]!, words[11]!],
    [words[12]!, words[13]!, words[14]!, words[15]!],
  ];
}

export function portWords(cells: readonly { readonly features: VertexFeatures }[]): number[] {
  if (cells.length !== CELLS_PER_CHILD) throw new Error("a child cluster has four cells");
  const words = cells.flatMap((cell) => [...cell.features]);
  if (words.length !== LEVEL2_PORT_WIDTH) throw new Error("cell features did not pack to 16 words");
  return words;
}

export type ChildQuad = readonly [Level1Cluster, Level1Cluster, Level1Cluster, Level1Cluster];

export function createLevel1Children(cells: readonly Level0Cell[]): ChildQuad {
  if (cells.length !== CELL_COUNT) throw new Error("a Level 2 supercluster addresses 16 cells");
  const children: Level1Cluster[] = [];
  for (let child = 0; child < CHILD_COUNT; child += 1) {
    const base = child * CELLS_PER_CHILD;
    children.push(new Level1Cluster([cells[base]!, cells[base + 1]!, cells[base + 2]!, cells[base + 3]!]));
  }
  return [children[0]!, children[1]!, children[2]!, children[3]!];
}

const FORBIDDEN_READS = ["witness", "executionTrace", "children", "state", "faces", "acceptedEdges"] as const;

export function assertSealRejectsPrivateRead(): { readonly rejected: true; readonly attempts: number } {
  const cells = [new Level0Cell(), new Level0Cell(), new Level0Cell(), new Level0Cell()] as [Level0Cell, Level0Cell, Level0Cell, Level0Cell];
  const sealed = sealUnit(new Level1Cluster(cells));
  let attempts = 0;
  for (const key of FORBIDDEN_READS) {
    attempts += 1;
    let threw = false;
    try {
      void (sealed as unknown as Record<string, unknown>)[key];
    } catch (error) {
      threw = error instanceof Error && error.message.startsWith("child internal state is not readable");
    }
    if (!threw) throw new Error(`sealed child exposed ${key}`);
  }
  if (sealed.level !== 1 || sealed.portCount !== 4 || sealed.edgeCount !== 6) {
    throw new Error("sealed child dropped the interface");
  }
  if (typeof sealed.load !== "function" || typeof sealed.step !== "function" || typeof sealed.commit !== "function") {
    throw new Error("sealed child dropped load, step, or commit");
  }
  if (typeof sealed.accept !== "function" || typeof sealed.fold !== "function" || typeof sealed.accounting !== "function") {
    throw new Error("sealed child dropped accept, fold, or accounting");
  }
  return { rejected: true, attempts };
}
