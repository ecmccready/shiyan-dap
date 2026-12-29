// Demo program 2, candidate: same aggregation keeping records as objects and grouping with a plain object.
const n = Number(process.argv[2] ?? 600000);
let x = 987654321;
const records = [];
for (let i = 0; i < n; i++) {
  x = (1103515245 * x + 12345) % 2147483648;
  records.push({ key: "k" + ((x >> 7) % 2000), value: (x >> 11) % 1000 });
}
const sums = {};
for (const r of records) sums[r.key] = (sums[r.key] ?? 0) + r.value;
const rows = Object.entries(sums).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const total = records.reduce((s, r) => s + r.value, 0);
const digest = rows.slice(0, 10).map(([k, v]) => k + ":" + v).join(",");
console.log(`records=${n} groups=${rows.length} total=${total} top=${digest}`);
