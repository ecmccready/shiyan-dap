/**
 * ACV-2 seed provenance. Every eight-digit number in blocks 51000000-51019999 already present in the repository (all refs,
 * full history and HEAD at base f4a58a74) was collected before ACV-2 seeds were chosen (/workspace/acv2-notes/taken.py):
 * 663 numbers. Listed here per thousand-block as offsets for the blocks ACV-2 draws from (51007 held-out, 51008 control,
 * 51009 development and smoke), so no taken eight-digit number appears in this file. ACV-1 drew from 41006-41009 only, so
 * the ACV-2 blocks do not overlap ACV-1. ACV-2 seeds are the first unused numbers counting up from each start.
 */
export const TAKEN_TOTAL_51000_51019 = 663;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  51007: [7, 11, 87, 117, 123, 125, 128, 141, 181, 241, 262, 286, 297, 317, 329, 341, 385, 441, 462, 498, 499, 530, 541, 547, 596, 599, 605, 625, 641, 690, 741, 749, 762, 787, 788, 844, 846, 875, 887, 900, 905, 937, 941],
  51008: [39, 41, 51, 60, 70, 141, 152, 168, 212, 241, 299, 310, 325, 341, 399, 429, 441, 446, 484, 522, 541, 605, 608, 634, 641, 713, 741, 743, 841, 869, 894, 941, 995],
  51009: [66, 280, 288, 338, 412, 522, 536, 553, 625, 629, 636, 668, 678, 699, 738, 750, 765, 804, 857, 861, 866, 879, 910, 913, 942, 969, 999],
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
