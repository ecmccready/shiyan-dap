/**
 * ACV-2.3 seed provenance. Every eight-digit number in blocks 54000000-54019999 present at the tips of all local and remote
 * refs at base f292d53f (#127 merged) was collected before the ACV-2.3 held-out seeds were fixed (/workspace/acv23-notes): 66 numbers.
 * Listed per thousand-block as offsets for the blocks ACV-2.3 draws from (54007 held-out, 54008 control, 54009 development
 * and smoke). Earlier milestones drew from 5100x (ACV-2), 5200x (ACV-2.1) and 5300x (ACV-2.2), so the ACV-2.3 blocks do not
 * overlap them. Disclosed: development drives dev-1..dev-6 ran before this list was corrected from the copied ACV-2.2 offsets.
 */
export const TAKEN_TOTAL_54000_54019 = 66;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  54007: [289, 593, 723, 795],
  54008: [47],
  54009: [40, 230, 926],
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
