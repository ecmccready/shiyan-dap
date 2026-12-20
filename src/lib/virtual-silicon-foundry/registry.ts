/**
 * Reusable Design Network Registry — In-Memory & Atomic File-Backed Persistence (M176).
 *
 * Stores cryptographically sealed PublishedDesignAsset records with commercial licensing
 * metadata and verifiable fork/composition lineage DAGs.
 *
 * Fail-closed invariants:
 *   - Rejects uncertified assets or tampered proof certificates.
 *   - Rejects tampered asset SHA-256 seals or broken parent lineage links.
 *   - Rejects any asset attempting to cross into CPU_LIVE or claim physical-board status.
 *   - FileSystemDesignNetworkRegistry writes atomically (temp file + fsync + rename) with
 *     a SHA-256 sealed manifest and re-verifies every asset & lineage link on cold restart.
 */
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { canonicalJson } from "../aethel-v1/sha256";
import {
  FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
  FOUNDRY_PHYSICAL_BOARD_REQUIRED,
  FOUNDRY_PHYSICAL_CHIP_STATUS,
  FOUNDRY_REGISTRY_MANIFEST_SCHEMA,
  FOUNDRY_SUBSTRATE_CLASS,
  FoundryError,
  deepFreeze,
  hashOf,
  verifyArchitectureSpecSeal,
  type DesignLineage,
  type DesignNetworkRegistrySnapshot,
  type FoundryVertical,
  type FoundryWorkloadKernel,
  type IndependentDesignProofCertificate,
  type LicenseTerms,
  type PublishedDesignAsset,
  type RecursiveEvolutionTrajectory,
  type RegistryManifestEntry,
} from "./contract";
import { verifyProofCertificateSeal } from "./oracle";

export const REGISTRY_MANIFEST_FILE = "registry-manifest.json" as const;
export const REGISTRY_ASSETS_DIR = "assets" as const;

export interface PublishDesignAssetInput {
  readonly assetId: string;
  readonly version: string;
  readonly authorHandle: string;
  readonly licenseTerms: LicenseTerms;
  readonly trajectory: RecursiveEvolutionTrajectory;
  readonly proofCertificate: IndependentDesignProofCertificate;
  readonly parentAssetId?: string | null;
}

export interface DesignNetworkRegistry {
  publish(input: PublishDesignAssetInput): PublishedDesignAsset;
  getById(assetId: string): PublishedDesignAsset | undefined;
  listAll(): readonly PublishedDesignAsset[];
  listByVertical(vertical: FoundryVertical): readonly PublishedDesignAsset[];
  searchByWorkloadKernel(kernel: FoundryWorkloadKernel): readonly PublishedDesignAsset[];
  verifyLineage(assetId: string): {
    readonly valid: boolean;
    readonly ancestryChain: readonly string[];
    readonly forkDepth: number;
  };
  verifyIntegrity(): {
    readonly valid: boolean;
    readonly assetCount: number;
    readonly manifestSha256: string;
  };
  exportSnapshot(): DesignNetworkRegistrySnapshot;
}

export function verifyPublishedAssetSeal(asset: PublishedDesignAsset): boolean {
  const { assetSha256, ...unsigned } = asset;
  return hashOf(unsigned) === assetSha256;
}

function validateAssetInvariants(asset: PublishedDesignAsset): void {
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
      "REJECTED_ASSET_SEAL_MISMATCH",
      "Asset SHA-256 seal mismatch for " + asset.assetId,
    );
  }
}

function buildSnapshotFromAssets(
  assets: readonly PublishedDesignAsset[],
): DesignNetworkRegistrySnapshot {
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

export class InMemoryDesignNetworkRegistry implements DesignNetworkRegistry {
  protected readonly assets = new Map<string, PublishedDesignAsset>();
  protected seq = 0;

  publish(input: PublishDesignAssetInput): PublishedDesignAsset {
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

    const parentAssetId = input.parentAssetId ?? input.trajectory.parentAssetId ?? null;
    let lineage: DesignLineage;
    if (parentAssetId !== null) {
      const parent = this.assets.get(parentAssetId);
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

    if (this.assets.has(input.assetId)) {
      throw new FoundryError(
        "REJECTED_ASSET_SEAL_MISMATCH",
        "Duplicate assetId already published: " + input.assetId,
      );
    }

    this.seq += 1;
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
      publishedAtSeq: this.seq,
      substrateClass: FOUNDRY_SUBSTRATE_CLASS,
      liveCustomerExecutionEligible: FOUNDRY_LIVE_CUSTOMER_ELIGIBLE,
      physicalBoardRequired: FOUNDRY_PHYSICAL_BOARD_REQUIRED,
      physicalChipStatus: FOUNDRY_PHYSICAL_CHIP_STATUS,
    } as const;

    const sealed: PublishedDesignAsset = deepFreeze({
      ...unsignedAsset,
      assetSha256: hashOf(unsignedAsset),
    });

    validateAssetInvariants(sealed);
    this.assets.set(sealed.assetId, sealed);
    return sealed;
  }

  getById(assetId: string): PublishedDesignAsset | undefined {
    return this.assets.get(assetId);
  }

  listAll(): readonly PublishedDesignAsset[] {
    return deepFreeze(
      [...this.assets.values()].sort((a, b) => a.publishedAtSeq - b.publishedAtSeq),
    );
  }

  listByVertical(vertical: FoundryVertical): readonly PublishedDesignAsset[] {
    return deepFreeze(this.listAll().filter((a) => a.vertical === vertical));
  }

  searchByWorkloadKernel(kernel: FoundryWorkloadKernel): readonly PublishedDesignAsset[] {
    return deepFreeze(this.listAll().filter((a) => a.workloadKernel === kernel));
  }

  verifyLineage(assetId: string): {
    readonly valid: boolean;
    readonly ancestryChain: readonly string[];
    readonly forkDepth: number;
  } {
    const start = this.assets.get(assetId);
    if (!start) {
      return { valid: false, ancestryChain: [], forkDepth: -1 };
    }
    const visited = new Set<string>();
    const walkedAncestors: string[] = [];
    let current: PublishedDesignAsset | undefined = start;

    while (current) {
      if (visited.has(current.assetId)) {
        return { valid: false, ancestryChain: [], forkDepth: -1 };
      }
      visited.add(current.assetId);
      try {
        validateAssetInvariants(current);
      } catch {
        return { valid: false, ancestryChain: [], forkDepth: -1 };
      }
      const pId = current.lineage.parentAssetId;
      if (pId === null) break;
      const parent = this.assets.get(pId);
      if (!parent) {
        return { valid: false, ancestryChain: [], forkDepth: -1 };
      }
      walkedAncestors.unshift(parent.assetId);
      current = parent;
    }

    const expectedChain = start.lineage.ancestryChain;
    const chainMatches =
      walkedAncestors.length === expectedChain.length &&
      walkedAncestors.every((id, idx) => id === expectedChain[idx]) &&
      start.lineage.forkDepth === walkedAncestors.length;

    return {
      valid: chainMatches,
      ancestryChain: deepFreeze(walkedAncestors),
      forkDepth: walkedAncestors.length,
    };
  }

  verifyIntegrity(): {
    readonly valid: boolean;
    readonly assetCount: number;
    readonly manifestSha256: string;
  } {
    const all = this.listAll();
    for (const asset of all) {
      validateAssetInvariants(asset);
      const lineage = this.verifyLineage(asset.assetId);
      if (!lineage.valid) {
        throw new FoundryError(
          "REJECTED_LINEAGE_BROKEN",
          "Broken lineage DAG for asset " + asset.assetId,
        );
      }
    }
    const snapshot = buildSnapshotFromAssets(all);
    return {
      valid: true,
      assetCount: snapshot.assetCount,
      manifestSha256: snapshot.manifestSha256,
    };
  }

  exportSnapshot(): DesignNetworkRegistrySnapshot {
    return buildSnapshotFromAssets(this.listAll());
  }
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  const tmpPath = filePath + ".tmp";
  const text = canonicalJson(payload) + "\n";
  writeFileSync(tmpPath, text, "utf8");
  const fd = openSync(tmpPath, "r+");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmpPath, filePath);
}

export class FileSystemDesignNetworkRegistry extends InMemoryDesignNetworkRegistry {
  readonly rootDir: string;
  readonly assetsDir: string;
  readonly manifestPath: string;

  constructor(rootDir: string) {
    super();
    this.rootDir = rootDir;
    this.assetsDir = join(rootDir, REGISTRY_ASSETS_DIR);
    this.manifestPath = join(rootDir, REGISTRY_MANIFEST_FILE);
    mkdirSync(this.assetsDir, { recursive: true });
    this.loadAndVerifyFromDisk();
  }

  private loadAndVerifyFromDisk(): void {
    if (!existsSync(this.manifestPath)) {
      return;
    }

    let manifestRaw: DesignNetworkRegistrySnapshot;
    try {
      manifestRaw = JSON.parse(readFileSync(this.manifestPath, "utf8")) as DesignNetworkRegistrySnapshot;
    } catch {
      throw new FoundryError(
        "REJECTED_STORAGE_TAMPER_DETECTED",
        "Failed to parse registry-manifest.json",
      );
    }

    const { manifestSha256, ...unsignedManifest } = manifestRaw;
    if (hashOf(unsignedManifest) !== manifestSha256) {
      throw new FoundryError(
        "REJECTED_STORAGE_TAMPER_DETECTED",
        "Manifest SHA-256 mismatch on cold load",
      );
    }

    if (
      manifestRaw.schema !== FOUNDRY_REGISTRY_MANIFEST_SCHEMA ||
      manifestRaw.substrateClass !== FOUNDRY_SUBSTRATE_CLASS ||
      manifestRaw.liveCustomerExecutionEligible !== FOUNDRY_LIVE_CUSTOMER_ELIGIBLE
    ) {
      throw new FoundryError(
        "REJECTED_STORAGE_TAMPER_DETECTED",
        "Manifest schema or substrate boundary tampered",
      );
    }

    const loaded: PublishedDesignAsset[] = [];
    for (const entry of manifestRaw.entries) {
      const assetPath = join(this.assetsDir, entry.assetId + ".json");
      if (!existsSync(assetPath)) {
        throw new FoundryError(
          "REJECTED_STORAGE_TAMPER_DETECTED",
          "Missing asset file referenced by manifest: " + entry.assetId,
        );
      }
      let parsed: PublishedDesignAsset;
      try {
        parsed = JSON.parse(readFileSync(assetPath, "utf8")) as PublishedDesignAsset;
      } catch {
        throw new FoundryError(
          "REJECTED_STORAGE_TAMPER_DETECTED",
          "Corrupt asset JSON on disk: " + entry.assetId,
        );
      }
      validateAssetInvariants(parsed);
      if (parsed.assetSha256 !== entry.assetSha256) {
        throw new FoundryError(
          "REJECTED_STORAGE_TAMPER_DETECTED",
          "Asset hash on disk does not match sealed manifest for " + entry.assetId,
        );
      }
      loaded.push(deepFreeze(parsed));
    }

    for (const asset of loaded) {
      this.assets.set(asset.assetId, asset);
      if (asset.publishedAtSeq > this.seq) {
        this.seq = asset.publishedAtSeq;
      }
    }

    const recomputed = buildSnapshotFromAssets(loaded);
    if (recomputed.manifestSha256 !== manifestSha256) {
      throw new FoundryError(
        "REJECTED_STORAGE_TAMPER_DETECTED",
        "Recomputed manifest SHA-256 does not match disk manifest",
      );
    }

    this.verifyIntegrity();
  }

  override publish(input: PublishDesignAssetInput): PublishedDesignAsset {
    const asset = super.publish(input);
    const assetPath = join(this.assetsDir, asset.assetId + ".json");
    atomicWriteJson(assetPath, asset);
    const snapshot = this.exportSnapshot();
    atomicWriteJson(this.manifestPath, snapshot);
    return asset;
  }
}
