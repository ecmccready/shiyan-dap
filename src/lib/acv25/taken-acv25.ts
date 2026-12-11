/**
 * ACV-2.5 seed provenance. Every eight-digit number in blocks 56000000-56019999 present at the tips of all local and remote
 * refs at base cda853b2 (#129 merged) was collected before the ACV-2.5 held-out seeds were fixed (/workspace/acv25-notes): 64 numbers.
 * Listed per thousand-block as offsets for the blocks ACV-2.5 draws from (56007 held-out, 56008 control, 56009 development
 * and smoke). Earlier milestones drew from 5100x (ACV-2), 5200x (ACV-2.1), 5300x (ACV-2.2), 5400x (ACV-2.3) and 5500x
 * (ACV-2.4), so the ACV-2.5 blocks do not overlap them.
 */
export const TAKEN_TOTAL_56000_56019 = 64;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  56007: [136],
  56008: [199, 227, 614, 825, 890],
  56009: [233, 371, 653],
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
