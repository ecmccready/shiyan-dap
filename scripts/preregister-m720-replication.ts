/**
 * M720 confirmatory replication pre-registration. Written and committed BEFORE any replication seed is drawn.
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M720_HONESTY_LABELS,
  M720_PROTOCOL_REL_PATH,
  M720_REPLICATION_PREREG_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m720-protocol";

const sha = (rel: string) => createHash("sha256").update(readFileSync(path.join(process.cwd(), rel))).digest("hex");

const proto = JSON.parse(readFileSync(M720_PROTOCOL_REL_PATH, "utf8")) as { protocolSha256: string };
const primary = JSON.parse(readFileSync("src/lib/optimization-intelligence-plane/receipts/m720-sealed-heldout.json", "utf8")) as { seed: number; summary: { v21Wins100: number } };
const repeat = JSON.parse(readFileSync("src/lib/optimization-intelligence-plane/receipts/m720-sealed-heldout-repeat.json", "utf8")) as { seed: number; summary: { v21Wins100: number } };

const files = [
  "scripts/run-m720-heldout.ts",
  "src/lib/optimization-intelligence-plane/m720-decision-core.ts",
  "src/lib/optimization-intelligence-plane/m720-levers.ts",
  "src/lib/optimization-intelligence-plane/m720-experience-store.ts",
  "src/lib/optimization-intelligence-plane/m720-protocol.ts",
  "src/lib/optimization-intelligence-plane/m711-engine.ts",
  "src/lib/optimization-intelligence-plane/receipts/m720-experience-receipt.json",
  "hw/m686-intelligence-plane/shiyan_m720_gemm_variants.c",
  "hw/m686-intelligence-plane/shiyan_m720_fused.c",
];
const frozenHashes = Object.fromEntries(files.map((f) => [f, sha(f)]));
const changedSinceFreeze = String(execSync("git diff --name-only 5e690947 HEAD -- scripts src hw", { encoding: "utf8" })).trim();

const body = {
  milestone: "M720" as const,
  kind: "M720_CONFIRMATORY_REPLICATION_PREREGISTRATION" as const,
  preregisteredAtUtc: new Date().toISOString(),
  honestyLabels: M720_HONESTY_LABELS,
  frozenSystem: {
    freezeCommitSha: String(execSync("git rev-parse 5e690947", { encoding: "utf8" })).trim(),
    protocolSha256: proto.protocolSha256,
    changedSinceFreeze: changedSinceFreeze === "" ? [] : changedSinceFreeze.split("\n"),
    fileSha256: frozenHashes,
  },
  priorSealedResults: {
    primary: { seed: primary.seed, fullBuildV21Wins100: primary.summary.v21Wins100 },
    repeat: { seed: repeat.seed, fullBuildV21Wins100: repeat.summary.v21Wins100 },
  },
  plan: {
    seeds: 2,
    range: "72010000..72099999",
    method: "crypto.randomInt",
    drawnAfterThisCommit: true,
    secondSeedDrawnAfterFirstSeedSealed: true,
    runner: "npx tsx scripts/run-m720-heldout.ts --replication-slot=1|--replication-slot=2 --seed=<drawn>",
    disallowed: "all earlier seeds, all 706xxxxx-719xxxxx, M720 training/A-A/dev seeds, 72084960, 72043576",
    crashRule: "same-seed rerun only after a crash, disclosed; never redraw",
  },
  criterion: {
    primaryBilling: "FULL_BUILD",
    perSeed: "v2.1 N=100 full-build wins >= 3 of 4, all answers pass, zero inconclusive",
    replicationConfirmed: "BOTH replication seeds reach >= 3/4 under FULL-BUILD billing",
    amortizedReportedAlongside: true,
    noTuningAfterHeldout: true,
  },
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
writeFileSync(M720_REPLICATION_PREREG_REL_PATH, JSON.stringify(receipt, null, 2) + "\n");
console.log("PREREG", M720_REPLICATION_PREREG_REL_PATH, receipt.receiptSha256, "changedSinceFreeze=", JSON.stringify(body.frozenSystem.changedSinceFreeze));
