// Demo program 2, current version: aggregate generated records with ordinary JavaScript arrays and Map.
const n = Number(process.argv[2] ?? 600000);
let x = 987654321;
const keys = [];
const vals = [];
for (let i = 0; i < n; i++) {
  x = (1103515245 * x + 12345) % 2147483648;
  keys.push("k" + ((x >> 7) % 2000));
  vals.push((x >> 11) % 1000);
}
const sums = new Map();
for (let i = 0; i < n; i++) sums.set(keys[i], (sums.get(keys[i]) ?? 0) + vals[i]);
const rows = [...sums.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
let total = 0;
for (const v of vals) total += v;
const digest = rows.slice(0, 10).map(([k, v]) => k + ":" + v).join(",");
console.log(`records=${n} groups=${sums.size} total=${total} top=${digest}`);
