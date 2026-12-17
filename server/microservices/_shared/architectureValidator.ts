import { MODULE_SERVICE_CATALOG } from '../../../src/modules/moduleRegistry';
import type { CentralModuleRegistry } from '../../platform/registry/ModuleRegistry';
import { parseSemVer, satisfiesSemVer } from '../../platform/registry/semver';

export const ARCHITECTURE_STANDARD_VERSION = '2.0.0';

export const CANONICAL_MICROSERVICE_FILES = [
  'manifest.ts',
  'contract.ts',
  'repository.ts',
  'service.ts',
  'controller.ts',
  'index.ts',
  'README.md',
] as const;

export interface ArchitectureConformanceReport {
  readonly compliant: boolean;
  readonly standardVersion: string;
  readonly canonicalFileStandard: readonly string[];
  readonly totalMicroservices: number;
  readonly activeMicroservices: number;
  readonly blueprintCoverage: {
    readonly totalCatalogModules: number;
    readonly coveredCatalogModules: number;
    readonly missingModuleIds: string[];
    readonly duplicateOwnerModuleIds: string[];
  };
  readonly bucketOwnershipConflicts: Array<{
    bucket: string;
    modules: string[];
  }>;
  readonly mountPrefixConflicts: Array<{
    prefix: string;
    modules: string[];
  }>;
  readonly violations: string[];
  readonly warnings: string[];
  readonly checkedAt: string;
}

/**
 * Runtime & CI Architecture Conformance Validator.
 * Verifies that all registered microservices adhere strictly to ONE unified architecture standard:
 *  - Valid SemVer & v1 contract metadata
 *  - Acyclic & satisfied SemVer dependency graph
 *  - Exclusive single-owner data bucket boundaries (zero bucket ownership collisions)
 *  - Unique non-colliding API gateway mount prefixes
 *  - 100% single-owner coverage of all 39 Blueprint + Add-On catalog modules
 */
export function validateMicroservicesArchitecture(
  registry: CentralModuleRegistry
): ArchitectureConformanceReport {
  const modules = registry.list();
  const violations: string[] = [];
  const warnings: string[] = [];

  const bucketOwners = new Map<string, string[]>();
  const prefixOwners = new Map<string, string[]>();
  const blueprintOwners = new Map<string, string[]>();
  const byId = new Map(modules.map((m) => [m.id, m]));

  for (const mod of modules) {
    // 1. Validate SemVer & contract metadata
    try {
      parseSemVer(mod.version);
      parseSemVer(mod.contract.contractVersion);
    } catch (err: any) {
      violations.push(`Module '${mod.id}' has invalid SemVer metadata: ${err?.message || err}`);
    }

    if (mod.contract.apiVersion !== 'v1') {
      violations.push(
        `Module '${mod.id}' declares non-standard apiVersion '${mod.contract.apiVersion}' (expected 'v1').`
      );
    }

    if (!mod.ownerTeam || !mod.domain) {
      violations.push(`Module '${mod.id}' is missing required governance metadata (domain/ownerTeam).`);
    }

    if (mod.contract.mountPrefixes.length === 0) {
      warnings.push(`Module '${mod.id}' declares zero API mountPrefixes.`);
    }

    // 2. Validate dependency graph existence & SemVer compatibility
    for (const dep of mod.dependencies) {
      const target = byId.get(dep.moduleId);
      if (!target) {
        if (!dep.optional) {
          violations.push(
            `Module '${mod.id}' declares missing required dependency '${dep.moduleId}'.`
          );
        }
        continue;
      }
      if (!satisfiesSemVer(target.version, dep.versionRange)) {
        violations.push(
          `Module '${mod.id}' requires '${dep.moduleId}@${dep.versionRange}', found '${target.version}'.`
        );
      }
    }

    // 3. Track strict single-owner bucket ownership
    for (const bucket of mod.ownedBuckets) {
      const list = bucketOwners.get(bucket) || [];
      list.push(mod.id);
      bucketOwners.set(bucket, list);
    }

    // 4. Track exact mount prefix collisions
    for (const prefix of mod.contract.mountPrefixes) {
      const list = prefixOwners.get(prefix) || [];
      list.push(mod.id);
      prefixOwners.set(prefix, list);
    }

    // 5. Track Blueprint catalog ownership
    for (const bpId of mod.blueprintModuleIds) {
      const list = blueprintOwners.get(bpId) || [];
      list.push(mod.id);
      blueprintOwners.set(bpId, list);
    }
  }

  // Detect dependency cycles via DFS
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const detectCycle = (id: string, trail: string[]): void => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      violations.push(`Circular microservice dependency detected: ${[...trail, id].join(' -> ')}`);
      return;
    }
    visiting.add(id);
    const node = byId.get(id);
    if (node) {
      for (const dep of node.dependencies) {
        if (byId.has(dep.moduleId)) {
          detectCycle(dep.moduleId, [...trail, id]);
        }
      }
    }
    visiting.delete(id);
    visited.add(id);
  };
  for (const mod of modules) {
    detectCycle(mod.id, []);
  }

  const bucketOwnershipConflicts: Array<{ bucket: string; modules: string[] }> = [];
  for (const [bucket, owners] of bucketOwners.entries()) {
    if (owners.length > 1) {
      bucketOwnershipConflicts.push({ bucket, modules: owners });
      violations.push(
        `Data bucket '${bucket}' has conflicting multi-module ownership: [${owners.join(', ')}].`
      );
    }
  }

  const mountPrefixConflicts: Array<{ prefix: string; modules: string[] }> = [];
  for (const [prefix, owners] of prefixOwners.entries()) {
    if (owners.length > 1) {
      mountPrefixConflicts.push({ prefix, modules: owners });
      violations.push(
        `API mount prefix '${prefix}' collides across microservices: [${owners.join(', ')}].`
      );
    }
  }

  const catalogIds = MODULE_SERVICE_CATALOG.map((m) => m.id);
  const missingModuleIds = catalogIds.filter((id) => !blueprintOwners.has(id));
  const duplicateOwnerModuleIds: string[] = [];

  for (const [bpId, owners] of blueprintOwners.entries()) {
    if (owners.length > 1) {
      duplicateOwnerModuleIds.push(bpId);
      violations.push(
        `Blueprint module '${bpId}' is claimed by multiple microservices: [${owners.join(', ')}].`
      );
    }
  }

  if (missingModuleIds.length > 0) {
    violations.push(
      `Blueprint catalog modules missing microservice ownership: [${missingModuleIds.join(', ')}].`
    );
  }

  return {
    compliant: violations.length === 0,
    standardVersion: ARCHITECTURE_STANDARD_VERSION,
    canonicalFileStandard: CANONICAL_MICROSERVICE_FILES,
    totalMicroservices: modules.length,
    activeMicroservices: modules.filter((m) => m.state === 'active').length,
    blueprintCoverage: {
      totalCatalogModules: catalogIds.length,
      coveredCatalogModules: catalogIds.length - missingModuleIds.length,
      missingModuleIds,
      duplicateOwnerModuleIds,
    },
    bucketOwnershipConflicts,
    mountPrefixConflicts,
    violations,
    warnings,
    checkedAt: new Date().toISOString(),
  };
}
