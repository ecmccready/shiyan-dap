/**
 * aethel.postgres-adapters/1 — PostgresDesignNetworkRegistry (async Postgres adapter for M176).
 *
 * Injectable over any SqlQueryExecutor (Neon Postgres / pg / InProcessSqlTestHarness).
 * Zero edits to M176; strictly enforces:
 *   - VIRTUAL_SILICON_SIMULATION_ONLY substrate boundary (liveCustomerExecutionEligible: false,
 *     physicalBoardRequired: false, physicalChipStatus: NOT_ESTABLISHED)
 *   - Architecture spec, proof certificate, and published asset SHA-256 verification on write & read
 *   - Fork lineage DAG integrity verification
 *   - Deterministic manifest SHA-256 matching M176 DesignNetworkRegistrySnapshot
 *   - Fail-closed rejection on any row tampering
 */
import { canonicalLine } from "../aethel-v1/sha256";
import { deepFreeze, hashOf } from "../execution-protocol/contract";
import {
  FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
  FOUNDRY_PHYSICAL_BOARD_REQUIRED,
  FOUNDRY_PHYSICAL_CHIP_STATUS,
  FOUNDRY_REGISTRY_MANIFEST_SCHEMA,
  FOUNDRY_SUBSTRATE_CLASS,
  FoundryError,
  verifyArchitectureSpecSeal,
  type DesignLineage,
  type DesignNetworkRegistrySnapshot,
  type FoundryVertical,
  type FoundryWorkloadKernel,
  type PublishedDesignAsset,
  type RegistryManifestEntry,
} from "../virtual-silicon-foundry/contract";
import { verifyProofCertificateSeal } from "../virtual-silicon-foundry/oracle";
import {
  verifyPublishedAssetSeal,
  type PublishDesignAssetInput,
} from "../virtual-silicon-foundry/registry";
import { type SqlQueryExecutor } from "./sql-executor";

export interface AsyncDesignNetworkRegistry {
  readonly persistenceEngine: "postgres";
  publish(input: PublishDesignAssetInput): Promise<PublishedDesignAsset>;
  getById(assetId: string): Promise<PublishedDesignAsset | undefined>;
  listAll(): Promise<readonly PublishedDesignAsset[]>;
  listByVertical(vertical: FoundryVertical): Promise<readonly PublishedDesignAsset[]>;
  searchByWorkloadKernel(kernel: FoundryWorkloadKernel): Promise<readonly PublishedDesignAsset[]>;
  verifyLineage(assetId: string): Promise<{
    readonly valid: boolean;
    readonly ancestryChain: readonly string[];
    readonly forkDepth: number;
  }>;
  verifyIntegrity(): Promise<{
    readonly valid: boolean;
    readonly assetCount: number;
    readonly manifestSha256: string;
  }>;
  exportSnapshot(): Promise<DesignNetworkRegistrySnapshot>;
}

function assertPersistedAssetValid(asset: PublishedDesignAsset): void {
  if (
    asset.substrateClass !== FOUNDRY_SUBSTRATE_CLASS ||
    asset.liveCustomerExecutionEligible !== FOUNDRY_LIVE_CUSTOMER_ELIGIBLE ||
    asset.physicalBoardRequired !== FOUNDRY_PHYSICAL_BOARD_REQUIRED ||
    asset.physicalChipStatus !== FOUNDRY_PHYSICAL_CHIP_STATUS
  ) {
    throw new FoundryError(
      "REJECTED_SUBSTRATE_BOUNDARY_VIOLATION",
      "Asset " + asset.assetId + " violates VIRTUAL_SILICON_SIMULATION_ONLY boundary",
    );
  }
  if (!verifyArchitectureSpecSeal(asset.architectureSpec)) {
    throw new FoundryError(
      "REJECTED_ASSET_SEAL_MISMATCH",
      "Architecture spec seal mismatch for asset " + asset.assetId,
    );
  }
  if (!asset.proofCertificate.certified || !verifyProofCertificateSeal(asset.proofCertificate)) {
    throw new FoundryError(
      "REJECTED_UNCERTIFIED_ASSET",
      "Proof certificate invalid or uncertified for asset " + asset.assetId,
    );
  }
  if (asset.proofCertificate.specSha256 !== asset.architectureSpec.specSha256) {
    throw new FoundryError(
      "REJECTED_ASSET_SEAL_MISMATCH",
      "Proof certificate specSha256 does not match architectureSpec for " + asset.assetId,
    );
  }
  if (!verifyPublishedAssetSeal(asset)) {
    throw new FoundryError(
      "REJECTED_STORAGE_TAMPER_DETECTED",
      "Asset SHA-256 seal mismatch on read for " + asset.assetId,
    );
  }
}

function parseAndVerifyAssetRow(payloadJson: string): PublishedDesignAsset {
  let parsed: PublishedDesignAsset;
  try {
    parsed = JSON.parse(payloadJson) as PublishedDesignAsset;
  } catch {
    throw new FoundryError(
      "REJECTED_STORAGE_TAMPER_DETECTED",
      "Corrupted JSON in foundry_design_assets row",
    );
  }
  assertPersistedAssetValid(parsed);
  return deepFreeze(parsed);
}

function buildSnapshot(assets: readonly PublishedDesignAsset[]): DesignNetworkRegistrySnapshot {
  const sorted = [...assets].sort((a, b) => a.publishedAtSeq - b.publishedAtSeq);
  const entries: RegistryManifestEntry[] = sorted.map((a) => ({
    assetId: a.assetId,
    assetSha256: a.assetSha256,
    publishedAtSeq: a.publishedAtSeq,
    vertical: a.vertical,
    parentAssetId: a.lineage.parentAssetId,
  }));
  const unsigned = {
    schema: FOUNDRY_REGISTRY_MANIFEST_SCHEMA,
    substrateClass: FOUNDRY_SUBSTRATE_CLASS,
    liveCustomerExecutionEligible: FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
    physicalBoardRequired: FOUNDRY_PHYSICAL_BOARD_REQUIRED,
    assetCount: entries.length,
    entries,
  } as const;
  return deepFreeze({
    ...unsigned,
    manifestSha256: hashOf(unsigned),
  });
}

export class PostgresDesignNetworkRegistry implements AsyncDesignNetworkRegistry {
  readonly persistenceEngine = "postgres" as const;

  constructor(private readonly db: SqlQueryExecutor) {}

  async publish(input: PublishDesignAssetInput): Promise<PublishedDesignAsset> {
    if (!input.proofCertificate.certified || !verifyProofCertificateSeal(input.proofCertificate)) {
      throw new FoundryError(
        "REJECTED_UNCERTIFIED_ASSET",
        "Cannot publish uncertified design asset: " + input.assetId,
      );
    }

    const spec = input.trajectory.championEvaluation.architectureSpec;
    if (
      spec.substrateClass !== FOUNDRY_SUBSTRATE_CLASS ||
      spec.liveCustomerExecutionEligible !== FOUNDRY_LIVE_CUSTOMER_ELIGIBLE ||
      spec.physicalBoardRequired !== FOUNDRY_PHYSICAL_BOARD_REQUIRED
    ) {
      throw new FoundryError(
        "REJECTED_SUBSTRATE_BOUNDARY_VIOLATION",
        "Cannot publish asset outside VIRTUAL_SILICON_SIMULATION_ONLY: " + input.assetId,
      );
    }

    const existing = await this.getById(input.assetId);
    if (existing) {
      throw new FoundryError(
        "REJECTED_ASSET_SEAL_MISMATCH",
        "Duplicate assetId already published: " + input.assetId,
      );
    }

    const parentAssetId = input.parentAssetId ?? input.trajectory.parentAssetId ?? null;
    let lineage: DesignLineage;
    if (parentAssetId !== null) {
      const parent = await this.getById(parentAssetId);
      if (!parent) {
        throw new FoundryError(
          "REJECTED_LINEAGE_BROKEN",
          "Parent asset not found in registry: " + parentAssetId,
        );
      }
      lineage = {
        parentAssetId: parent.assetId,
        forkDepth: parent.lineage.forkDepth + 1,
        ancestryChain: [...parent.lineage.ancestryChain, parent.assetId],
      };
    } else {
      lineage = {
        parentAssetId: null,
        forkDepth: 0,
        ancestryChain: [],
      };
    }

    const seqRes = await this.db.query<{ max_seq: number | string }>(
      "SELECT COALESCE(MAX(published_at_seq), 0) AS max_seq FROM foundry_design_assets",
    );
    const nextSeq = Number(seqRes.rows[0]?.max_seq ?? 0) + 1;

    const unsignedAsset = {
      assetId: input.assetId,
      version: input.version,
      authorHandle: input.authorHandle,
      vertical: input.trajectory.vertical,
      workloadId: input.trajectory.workloadId,
      workloadKernel: input.trajectory.kernel,
      licenseTerms: input.licenseTerms,
      commercialReuseAllowed: input.licenseTerms === "SHIYAN-COMMERCIAL-ROYALTY-1.0",
      architectureSpec: spec,
      proofCertificate: input.proofCertificate,
      championEfficiencyScore: input.trajectory.championEvaluation.efficiencyScore,
      baselineEfficiencyScore: input.trajectory.baselineEvaluation.efficiencyScore,
      efficiencyRatioVsBaseline: input.trajectory.efficiencyRatioVsBaseline,
      lineage,
      publishedAtSeq: nextSeq,
      substrateClass: FOUNDRY_SUBSTRATE_CLASS,
      liveCustomerExecutionEligible: FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
      physicalBoardRequired: FOUNDRY_PHYSICAL_BOARD_REQUIRED,
      physicalChipStatus: FOUNDRY_PHYSICAL_CHIP_STATUS,
    } as const;

    const sealed: PublishedDesignAsset = deepFreeze({
      ...unsignedAsset,
      assetSha256: hashOf(unsignedAsset),
    });

    assertPersistedAssetValid(sealed);

    const payloadJson = canonicalLine(sealed);
    await this.db.query(
      "INSERT INTO foundry_design_assets (asset_id, published_at_seq, vertical, workload_kernel, parent_asset_id, asset_sha256, substrate_class, payload_json) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [
        sealed.assetId,
        sealed.publishedAtSeq,
        sealed.vertical,
        sealed.workloadKernel,
        sealed.lineage.parentAssetId,
        sealed.assetSha256,
        sealed.substrateClass,
        payloadJson,
      ],
    );

    return sealed;
  }

  async getById(assetId: string): Promise<PublishedDesignAsset | undefined> {
    const res = await this.db.query<{ payload_json: string }>(
      "SELECT payload_json FROM foundry_design_assets WHERE asset_id = $1",
      [assetId],
    );
    if (res.rows.length === 0) return undefined;
    return parseAndVerifyAssetRow(res.rows[0].payload_json);
  }

  async listAll(): Promise<readonly PublishedDesignAsset[]> {
    const res = await this.db.query<{ payload_json: string }>(
      "SELECT payload_json FROM foundry_design_assets ORDER BY published_at_seq ASC",
    );
    return deepFreeze(res.rows.map((r) => parseAndVerifyAssetRow(r.payload_json)));
  }

  async listByVertical(vertical: FoundryVertical): Promise<readonly PublishedDesignAsset[]> {
    const res = await this.db.query<{ payload_json: string }>(
      "SELECT payload_json FROM foundry_design_assets WHERE vertical = $1 ORDER BY published_at_seq ASC",
      [vertical],
    );
    return deepFreeze(res.rows.map((r) => parseAndVerifyAssetRow(r.payload_json)));
  }

  async searchByWorkloadKernel(kernel: FoundryWorkloadKernel): Promise<readonly PublishedDesignAsset[]> {
    const res = await this.db.query<{ payload_json: string }>(
      "SELECT payload_json FROM foundry_design_assets WHERE workload_kernel = $1 ORDER BY published_at_seq ASC",
      [kernel],
    );
    return deepFreeze(res.rows.map((r) => parseAndVerifyAssetRow(r.payload_json)));
  }

  async verifyLineage(assetId: string): Promise<{
    readonly valid: boolean;
    readonly ancestryChain: readonly string[];
    readonly forkDepth: number;
  }> {
    const asset = await this.getById(assetId);
    if (!asset) {
      return deepFreeze({ valid: false, ancestryChain: [], forkDepth: 0 });
    }
    const visited = new Set<string>([asset.assetId]);
    const chain: string[] = [];
    let currentParentId = asset.lineage.parentAssetId;

    while (currentParentId !== null) {
      if (visited.has(currentParentId)) {
        return deepFreeze({ valid: false, ancestryChain: chain, forkDepth: chain.length });
      }
      visited.add(currentParentId);
      const parent = await this.getById(currentParentId);
      if (!parent) {
        return deepFreeze({ valid: false, ancestryChain: chain, forkDepth: chain.length });
      }
      chain.unshift(parent.assetId);
      currentParentId = parent.lineage.parentAssetId;
    }

    const matchesStored =
      chain.length === asset.lineage.forkDepth &&
      chain.length === asset.lineage.ancestryChain.length &&
      chain.every((id, idx) => id === asset.lineage.ancestryChain[idx]);

    return deepFreeze({
      valid: matchesStored,
      ancestryChain: chain,
      forkDepth: chain.length,
    });
  }

  async verifyIntegrity(): Promise<{
    readonly valid: boolean;
    readonly assetCount: number;
    readonly manifestSha256: string;
  }> {
    const all = await this.listAll();
    const snapshot = buildSnapshot(all);
    return deepFreeze({
      valid: true,
      assetCount: all.length,
      manifestSha256: snapshot.manifestSha256,
    });
  }

  async exportSnapshot(): Promise<DesignNetworkRegistrySnapshot> {
    const all = await this.listAll();
    return buildSnapshot(all);
  }
}
