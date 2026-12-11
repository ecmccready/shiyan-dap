/**
 * ACV-2.2 seed provenance. Every eight-digit number in blocks 53000000-53019999 present at the tips of all local and remote
 * refs at base 1b06be9c (#126 merged) was collected before ACV-2.2 seeds were chosen (/workspace/acv22-notes): 59 numbers.
 * Listed per thousand-block as offsets for the blocks ACV-2.2 draws from (53007 held-out, 53008 control, 53009 development
 * and smoke). Earlier milestones drew from 5100x (ACV-2) and 5200x (ACV-2.1), so the ACV-2.2 blocks do not overlap them.
 */
export const TAKEN_TOTAL_53000_53019 = 59;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  53007: [195, 232, 283, 794],
  53008: [444, 780],
  53009: [320, 694, 818, 907],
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
