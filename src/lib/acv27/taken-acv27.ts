/**
 * ACV-2.7 seed provenance. Every eight-digit number in blocks 58000000-58019999 present at the tips of all local and remote
 * refs at base 56599770 (#131 merged) was collected before the ACV-2.7 held-out seeds were fixed (/workspace/acv27-notes): 81 numbers.
 * Listed per thousand-block as offsets for the blocks ACV-2.7 draws from (58007 held-out, 58008 control, 58009 development
 * and smoke). Earlier milestones drew from 5100x (ACV-2), 5200x (ACV-2.1), 5300x (ACV-2.2), 5400x (ACV-2.3), 5500x
 * (ACV-2.4), 5600x (ACV-2.5) and 5700x (ACV-2.6), so the ACV-2.7 blocks do not overlap them.
 */
export const TAKEN_TOTAL_58000_58019 = 81;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  58007: [16, 238, 312, 747, 916],
  58008: [122, 596],
  58009: [107, 268, 531],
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
