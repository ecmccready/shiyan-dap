/**
 * ACV-2.6 seed provenance. Every eight-digit number in blocks 57000000-57019999 present at the tips of all local and remote
 * refs at base 16eb92c4 (#130 merged) was collected before the ACV-2.6 held-out seeds were fixed (/workspace/acv26-notes): 53 numbers.
 * Listed per thousand-block as offsets for the blocks ACV-2.6 draws from (57007 held-out, 57008 control, 57009 development
 * and smoke). Earlier milestones drew from 5100x (ACV-2), 5200x (ACV-2.1), 5300x (ACV-2.2), 5400x (ACV-2.3), 5500x
 * (ACV-2.4) and 5600x (ACV-2.5), so the ACV-2.6 blocks do not overlap them.
 */
export const TAKEN_TOTAL_57000_57019 = 53;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  57007: [345, 828],
  57008: [146, 369, 744, 765],
  57009: [197, 579],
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
