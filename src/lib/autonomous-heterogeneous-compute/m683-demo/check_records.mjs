// Demo program 2 answer check: recompute the expected aggregate independently.
const n = Number(process.argv[2] ?? 600000);
let x = 987654321;
const sums = new Map();
let total = 0;
for (let i = 0; i < n; i++) {
  x = (1103515245 * x + 12345) % 2147483648;
  const k = "k" + ((x >> 7) % 2000);
  const v = (x >> 11) % 1000;
  sums.set(k, (sums.get(k) ?? 0) + v);
  total += v;
}
const rows = [...sums.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const expected = `records=${n} groups=${sums.size} total=${total} top=${rows.slice(0, 10).map(([k, v]) => k + ":" + v).join(",")}`;
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => process.exit(input.trim() === expected ? 0 : 1));
