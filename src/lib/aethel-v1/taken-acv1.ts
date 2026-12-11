/**
 * ACV-1 seed provenance. Every eight-digit number in blocks 41000000-41019999 already present in the repository (all refs,
 * full history and HEAD at base 6a9b1935) was collected before ACV-1 seeds were chosen (/workspace/acv1-notes/taken.py):
 * 718 numbers. Listed here per thousand-block as offsets for the four blocks ACV-1 draws from (41006 smoke, 41007 held-out, 41008 control, 41009 development), so no taken
 * eight-digit number appears in this file. ACV-1 seeds are the first unused numbers counting up from each block start.
 */
export const TAKEN_TOTAL_41000_41019 = 718;
export const TAKEN_OFFSETS_BY_BLOCK: Readonly<Record<number, readonly number[]>> = {
  41006: [64, 75, 101, 107, 138, 141, 200, 241, 257, 283, 329, 389, 437, 449, 456, 537, 551, 585, 699, 702, 735, 741, 762, 773, 778, 803, 841, 856, 918, 999],
  41007: [104, 117, 122, 141, 194, 259, 287, 288, 294, 341, 400, 407, 441, 449, 525, 527, 537, 538, 549, 584, 641, 692, 695, 720, 741, 764, 768, 774, 811, 837, 841, 863, 872, 875, 902, 931, 956, 995],
  41008: [0, 2, 26, 41, 61, 70, 122, 141, 145, 150, 241, 246, 307, 341, 380, 399, 424, 429, 441, 509, 523, 541, 587, 641, 684, 741, 745, 750, 790, 801, 823, 835, 841, 875, 941, 947, 972, 986, 988],
  41009: [0, 51, 63, 87, 125, 160, 185, 207, 237, 257, 311, 317, 318, 344, 348, 583, 637, 642, 652, 698, 748, 755, 785, 788, 799, 813, 875, 879, 895, 999],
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
