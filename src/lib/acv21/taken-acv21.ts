/**
 * ACV-2.1 seed provenance. Every eight-digit number in blocks 52000000-52019999 already present in the repository (all refs,
 * full history and HEAD at base 329d8c7f) was collected before ACV-2.1 seeds were chosen (/workspace/acv21-notes): 90
 * numbers. Listed per thousand-block as offsets for the blocks ACV-2.1 draws from (52007 held-out, 52008 control, 52009
 * development and smoke), so no taken eight-digit number appears in this file. ACV-2 drew from 51007-51009 only, so the
 * ACV-2.1 blocks do not overlap ACV-2 or ACV-1. ACV-2.1 seeds are the first unused numbers counting up from each start.
 */
export const TAKEN_TOTAL_52000_52019 = 90;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  52007: [671],
  52008: [399, 752],
  52009: [366, 425, 681, 747],
};

/** First `count` numbers at or above `start` whose offset is not taken in its thousand-block. */
export function freshSeeds(start: number, count: number): number[] {
  const out: number[] = [];
  for (let x = start; out.length < count; x += 1) {
    const taken = TAKEN_OFFSETS_BY_BLOCK[Math.floor(x / 1000)] ?? [];
    if (!taken.includes(x % 1000)) out.push(x);
  }
  return out;
}
