/**
 * TRC-1 + ACVR-2 Amendment G — enterprise track execution. #115's enterprise code (enterprise-c.ts: packet schedule, PLAIN
 * full re-verification, REUSE verified-prefix store, outputs, tamper probes) is imported read-only and used unchanged. G2
 * (measurement hygiene, both arms alike): before EVERY enterprise arm the Workbench runs #117's untimed E1 collection
 * (conditional full collection, then D1's minor collection), as every workload arm has had since #114 — the enterprise
 * arms never had it, and #118's packet differences showed a first-position timing penalty. Timing, price and output are
 * recorded exactly as in runEnterpriseC.
 */
import { plainC, prefixTextC, outputOfC, VerifiedPrefixStoreC, type EnterpriseRunC, type PacketC } from "@/lib/capability/engine/trc1c/enterprise-c";
import { shuffledACVR2 } from "@/workbench/execution/executor";
import { collectE } from "@/workbench/execution-e/executor-e";

/** runEnterpriseC with G2's untimed E1 collection before each arm (seeded random arm order per packet, hrtime timing). */
export function runEnterpriseG(texts: ReadonlyMap<string, string>, packets: readonly PacketC[], seed: number, price: number) {
  const lines = new Map([...texts].map(([k, v]) => [k, v.split("\n").filter(Boolean)]));
  const store = new VerifiedPrefixStoreC();
  const runs: (EnterpriseRunC & { collected: true })[] = [];
  packets.forEach((p, i) => {
    const text = prefixTextC(lines.get(p.journal)!, p.batches);
    const arms = shuffledACVR2(["PLAIN", "REUSE"] as const, seed + 100 + i);
    arms.forEach((arm, order) => {
      collectE();
      const t0 = process.hrtime.bigint();
      const v = arm === "PLAIN" ? { ...plainC(text), reused: 0 } : store.run(p.journal, text);
      const ns = Number(process.hrtime.bigint() - t0);
      runs.push({ packet: p.id, journal: p.journal, batches: p.batches, arm, order, ns, priced: (ns * price) / 1e9, output: outputOfC(v), reusedBatches: v.reused, collected: true });
    });
  });
  return { runs, reuseHits: store.reuseHits, fallbacks: store.fallbacks, cold: store.cold };
}
