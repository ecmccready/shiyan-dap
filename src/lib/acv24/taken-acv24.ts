/**
 * ACV-2.4 seed provenance. Every eight-digit number in blocks 55000000-55019999 present at the tips of all local and remote
 * refs at base 149d3357 (#128 merged) was collected before the ACV-2.4 held-out seeds were fixed (/workspace/acv24-notes): 89 numbers.
 * Listed per thousand-block as offsets for the blocks ACV-2.4 draws from (55007 held-out, 55008 control, 55009 development
 * and smoke). Earlier milestones drew from 5100x (ACV-2), 5200x (ACV-2.1), 5300x (ACV-2.2) and 5400x (ACV-2.3), so the
 * ACV-2.4 blocks do not overlap them.
 */
export const TAKEN_TOTAL_55000_55019 = 89;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  55007: [363, 453, 676, 736, 972, 982],
  55008: [106, 170, 349, 412],
  55009: [92, 586, 784, 906],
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
