process.env.SUCCEZO_DISABLE_AUTO_LISTEN = 'true';
process.env.NODE_ENV = 'test';

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Router } from 'express';
import {
  compareSemVer,
  isContractBackwardCompatible,
  parseSemVer,
  satisfiesSemVer,
} from '../server/platform/registry/semver';
import { CentralModuleRegistry } from '../server/platform/registry/ModuleRegistry';
import {
  bootstrapMicroservicesRegistry,
  PLATFORM_MICROSERVICE_MODULES,
} from '../server/platform/registry/bootstrapRegistry';
import type { MicroserviceModuleDefinition } from '../server/platform/registry/types';
import {
  InMemoryCacheAdapter,
  InProcessJobQueue,
  issueServiceToken,
  LocalObjectStorageAdapter,
  ModuleOwnershipViolationError,
  ScopedModuleRepository,
  verifyServiceToken,
} from '../server/infrastructure';
import { sanitizeUntrustedValue } from '../server/middleware/inputSanitizer';
import { createPlatformApp } from '../server';
import { centralModuleRegistry } from '../server/platform/registry/ModuleRegistry';
import { MODULE_SERVICE_CATALOG } from '../src/modules/moduleRegistry';
import {
  getModuleCustomization,
  listAllModuleCustomizations,
  resetModuleCustomization,
  saveModuleCustomization,
} from '../server/services/blueprintDomainService';
import {
  CANONICAL_MICROSERVICE_FILES,
  validateMicroservicesArchitecture,
} from '../server/microservices/_shared/architectureValidator';
import { validateProductionReadiness } from '../server/config/env';

async function httpRequest(
  server: http.Server,
  method: string,
  reqPath: string,
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; headers: http.IncomingHttpHeaders; json: any; text: string }> {
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Server not listening');
  const payload = body !== undefined ? JSON.stringify(body) : undefined;

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path: reqPath,
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json: any = null;
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode || 0, headers: res.headers, json, text });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

let passed = 0;

async function runCheck(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

async function main() {
  // 1. SemVer & Contract Compatibility
  await runCheck('SemVer parser, comparator, range evaluation & backward contract checks', () => {
    assert.deepEqual(parseSemVer('2.1.4'), { major: 2, minor: 1, patch: 4, prerelease: undefined });
    assert.equal(compareSemVer('2.1.0', '2.0.9'), 1);
    assert.equal(satisfiesSemVer('2.3.1', '^2.0.0'), true);
    assert.equal(satisfiesSemVer('3.0.0', '^2.0.0'), false);
    assert.equal(satisfiesSemVer('2.1.9', '~2.1.0'), true);
    assert.equal(satisfiesSemVer('2.2.0', '~2.1.0'), false);
    assert.equal(isContractBackwardCompatible('2.0.0', '2.1.0'), true);
    assert.equal(isContractBackwardCompatible('2.0.0', '3.0.0'), false);
  });

  // 2. Centralized Module Registry: Dependency Validation, Upgrade, Migration, Auto-Rollback & Hot Replacement
  await runCheck('Module Registry enforces dependency checks, migrations, rollback & contract-safe hot replacement', async () => {
    const reg = new CentralModuleRegistry({ platformVersion: '2.0.0' });
    const migrationEvents: string[] = [];

    const makeMod = (
      id: string,
      version: string,
      opts?: {
        deps?: Array<{ moduleId: string; versionRange: string }>;
        contractVersion?: string;
        mountPrefixes?: string[];
        failMigration?: boolean;
        tag?: string;
      }
    ): MicroserviceModuleDefinition => ({
      manifest: {
        id,
        name: `Test ${id}`,
        version,
        description: 'Test microservice',
        domain: 'platform-core',
        ownerTeam: 'qa',
        platformCompatibility: '^2.0.0',
        blueprintModuleIds: [],
        dependencies: opts?.deps || [],
        permissions: [`${id}.read`],
        ownedBuckets: ['tasks'],
        contract: {
          apiVersion: 'v1',
          contractVersion: opts?.contractVersion || '1.0.0',
          mountPrefixes: opts?.mountPrefixes || [`/${id}`],
          publishedEvents: [],
          consumedEvents: [],
        },
        configSchema: [
          { key: 'maxItems', type: 'number', defaultValue: 50, description: 'Limit' },
        ],
      },
      migrations: [
        {
          version,
          name: `mig-${version}`,
          up: () => {
            migrationEvents.push(`up:${id}@${version}`);
            if (opts?.failMigration) throw new Error('Simulated migration failure');
          },
          down: () => {
            migrationEvents.push(`down:${id}@${version}`);
          },
        },
      ],
      createRouter: () => {
        const r = Router();
        r.get(`/${id}/ping`, (_req, res) => res.json({ ok: true, version, tag: opts?.tag || 'default' }));
        return r;
      },
    });

    // Register & activate base service
    reg.register(makeMod('base-svc', '1.0.0'), 'qa');
    await reg.activate('base-svc', 'qa');

    // Dependent service missing dependency must fail install
    reg.register(
      makeMod('orphan-svc', '1.0.0', { deps: [{ moduleId: 'non-existent', versionRange: '^1.0.0' }] }),
      'qa'
    );
    await assert.rejects(() => reg.install('orphan-svc', 'qa'), /not registered\/installed/);

    // Valid dependent service installs & activates
    reg.register(
      makeMod('child-svc', '1.0.0', { deps: [{ moduleId: 'base-svc', versionRange: '^1.0.0' }] }),
      'qa'
    );
    await reg.activate('child-svc', 'qa');

    // Deactivating base-svc while child-svc is active must be blocked!
    await assert.rejects(() => reg.deactivate('base-svc', 'qa'), /active modules depend on it/);

    // Failed upgrade automatically rolls back migration
    await assert.rejects(
      () => reg.upgrade('child-svc', makeMod('child-svc', '1.1.0', {
        deps: [{ moduleId: 'base-svc', versionRange: '^1.0.0' }],
        failMigration: true,
      }), 'qa'),
      /Simulated migration failure/
    );
    assert.equal(reg.get('child-svc')?.version, '1.0.0');

    // Successful upgrade + manual rollback
    await reg.upgrade(
      'child-svc',
      makeMod('child-svc', '1.2.0', { deps: [{ moduleId: 'base-svc', versionRange: '^1.0.0' }] }),
      'qa'
    );
    assert.equal(reg.get('child-svc')?.version, '1.2.0');
    assert.ok(migrationEvents.includes('up:child-svc@1.2.0'));

    await reg.rollback('child-svc', 'qa');
    assert.equal(reg.get('child-svc')?.version, '1.0.0');
    assert.ok(migrationEvents.includes('down:child-svc@1.2.0'));

    // Hot replacement rejects incompatible major contract version
    await assert.rejects(
      () =>
        reg.replaceModule(
          'child-svc',
          makeMod('child-svc', '1.3.0', {
            deps: [{ moduleId: 'base-svc', versionRange: '^1.0.0' }],
            contractVersion: '2.0.0',
          }),
          'qa'
        ),
      /Incompatible contract replacement/
    );

    // Hot replacement accepts compatible contract version without modifying base-svc
    await reg.replaceModule(
      'child-svc',
      makeMod('child-svc', '1.3.0', {
        deps: [{ moduleId: 'base-svc', versionRange: '^1.0.0' }],
        contractVersion: '1.1.0',
        tag: 'hot-swapped',
      }),
      'qa'
    );
    assert.equal(reg.get('child-svc')?.version, '1.3.0');
    assert.equal(reg.get('base-svc')?.state, 'active');

    // Config validation rejects wrong type & accepts valid type
    assert.throws(() => reg.updateConfig('child-svc', { maxItems: 'not-a-number' }, 'qa'));
    const updatedCfg = reg.updateConfig('child-svc', { maxItems: 120 }, 'qa');
    assert.equal(updatedCfg.config.maxItems, 120);
    assert.ok(reg.getAuditLogs('child-svc').length >= 5);
  });

  // 3. Strict Module Data Ownership Enforcement
  await runCheck('ScopedModuleRepository enforces strict bucket ownership boundaries', () => {
    const repo = new ScopedModuleRepository('crm-engagement', ['customers', 'timeline']);
    assert.equal(repo.canAccess('customers'), true);
    assert.equal(repo.canAccess('journals'), false);

    // Allowed bucket read works
    assert.ok(Array.isArray(repo.list('customers', 'test-tenant-ownership')));

    // Unowned bucket read/write throws ModuleOwnershipViolationError
    assert.throws(
      () => repo.list('journals', 'test-tenant-ownership'),
      (err: unknown) => err instanceof ModuleOwnershipViolationError && err.statusCode === 403
    );
  });

  // 4. Service-to-Service HMAC-SHA256 Authentication
  await runCheck('Service-to-Service auth verifies audience, scopes, tamper & expiry', () => {
    const secret = 'test-s2s-secret-key-at-least-32-chars!!';
    const token = issueServiceToken(
      {
        callerModuleId: 'commerce-orders',
        targetModuleId: 'accounting-finance',
        tenantId: 'tenant-s2s',
        scopes: ['journals:write'],
        ttlSeconds: 60,
      },
      secret
    );

    const claims = verifyServiceToken(token, {
      expectedAudience: 'accounting-finance',
      requiredScopes: ['journals:write'],
      secretOverride: secret,
    });
    assert.equal(claims.iss, 'commerce-orders');
    assert.equal(claims.tenantId, 'tenant-s2s');

    // Wrong audience rejected
    assert.throws(
      () => verifyServiceToken(token, { expectedAudience: 'hrms-payroll', secretOverride: secret }),
      /audience mismatch/
    );
    // Missing scope rejected
    assert.throws(
      () =>
        verifyServiceToken(token, {
          expectedAudience: 'accounting-finance',
          requiredScopes: ['admin:delete'],
          secretOverride: secret,
        }),
      /missing required scopes/
    );
    // Tampered token rejected
    assert.throws(
      () => verifyServiceToken(`${token}tamper`, { secretOverride: secret }),
      /Invalid service-to-service token signature/
    );
    // Expired token rejected
    assert.throws(
      () =>
        verifyServiceToken(token, {
          nowSeconds: claims.exp + 10,
          secretOverride: secret,
        }),
      /expired/
    );
  });

  // 5. Pluggable Infrastructure Adapters & Input Sanitization
  await runCheck('Pluggable cache, path-confined storage, async job queue & prototype sanitizer', async () => {
    const cache = new InMemoryCacheAdapter(100);
    await cache.set('crm', 'lead-1', { score: 92 }, 60);
    assert.deepEqual(await cache.get('crm', 'lead-1'), { score: 92 });
    assert.equal(await cache.invalidateNamespace('crm'), 1);
    assert.equal(await cache.get('crm', 'lead-1'), null);

    const storage = new LocalObjectStorageAdapter();
    await assert.rejects(
      () => storage.getObject({ tenantId: 'tenant-sec', objectKey: '../../etc/passwd' }),
      /Path traversal attempt blocked/
    );

    const queue = new InProcessJobQueue();
    let handled = 0;
    queue.registerHandler('accounting-finance', 'reconcile', () => {
      handled += 1;
    });
    const job = await queue.enqueue({
      moduleId: 'accounting-finance',
      tenantId: 'tenant-job',
      jobType: 'reconcile',
      payload: { batchId: 'b-1' },
    });
    assert.equal(job.status, 'completed');
    assert.equal(handled, 1);

    const sanitized = sanitizeUntrustedValue(
      JSON.parse('{"name":"Acme\\u0000","__proto__":{"polluted":true},"nested":{"constructor":"bad","ok":1}}')
    ) as Record<string, any>;
    assert.equal(sanitized.name, 'Acme');
    assert.equal(Object.prototype.hasOwnProperty.call(sanitized, '__proto__'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(sanitized.nested, 'constructor'), false);
    assert.equal(sanitized.nested.ok, 1);
  });

  // 6. Full Platform Bootstrap, Versioned Gateway (/api/v1/* + /api/*), 15 Services, 39/39 Coverage, Live Experience Contracts & 503 Deactivation Gate
  await runCheck('Live API Gateway serves 15 services with 39/39 module coverage, Landing/Ecommerce/Booking contracts & 503 deactivation gate', async () => {
    assert.equal(PLATFORM_MICROSERVICE_MODULES.length, 15);

    // Verify 100% (39/39) Blueprint + Add-On module ownership coverage with zero gaps (including compliance)
    const coveredBlueprintIds = new Set<string>();
    for (const svc of PLATFORM_MICROSERVICE_MODULES) {
      for (const mid of svc.manifest.blueprintModuleIds) {
        coveredBlueprintIds.add(mid);
      }
    }
    assert.equal(MODULE_SERVICE_CATALOG.length, 39);
    const missingModuleIds = MODULE_SERVICE_CATALOG.map((m) => m.id).filter(
      (id) => !coveredBlueprintIds.has(id)
    );
    assert.deepEqual(missingModuleIds, [], `Uncovered blueprint modules: ${missingModuleIds.join(', ')}`);
    assert.ok(coveredBlueprintIds.has('compliance'));
    assert.ok(coveredBlueprintIds.has('landing-cms'));
    assert.ok(coveredBlueprintIds.has('ecommerce'));
    assert.ok(coveredBlueprintIds.has('booking'));

    const app = await createPlatformApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      // Versioned /api/v1/health & legacy /api/health both work with contract headers
      const v1Health = await httpRequest(server, 'GET', '/api/v1/health', {
        'X-Correlation-Id': 'corr-arch-test-1',
        Origin: 'https://evil-untrusted-origin.example',
      });
      assert.equal(v1Health.status, 200);
      assert.equal(v1Health.json?.ok, true);
      assert.equal(v1Health.headers['x-correlation-id'], 'corr-arch-test-1');
      assert.equal(v1Health.headers['x-api-version'], 'v1');
      assert.equal(v1Health.headers['x-module-id'], 'core-platform');
      assert.equal(v1Health.headers['x-module-version'], '2.0.0');
      assert.equal(v1Health.headers['access-control-allow-origin'], undefined);

      const legacyHealth = await httpRequest(server, 'GET', '/api/health');
      assert.equal(legacyHealth.status, 200);
      assert.equal(legacyHealth.json?.ok, true);

      // Registry catalog exposes all 15 active microservices
      const catalogRes = await httpRequest(server, 'GET', '/api/v1/registry/catalog');
      assert.equal(catalogRes.status, 200);
      assert.equal(catalogRes.json?.totalModules, 15);
      assert.equal(catalogRes.json?.activeModules, 15);

      // Landing Experience Microservice public routes + auth protection on mutations
      const landingCfg = await httpRequest(server, 'GET', '/api/v1/landing/config');
      assert.equal(landingCfg.status, 200);
      assert.equal(landingCfg.headers['x-module-id'], 'landing-experience');
      assert.ok(Array.isArray(landingCfg.json?.config?.sections));
      assert.ok(landingCfg.json.config.sections.some((s: any) => s.id === 'booking'));

      const unauthLandingSave = await httpRequest(server, 'PUT', '/api/v1/landing/config', {}, { brandName: 'Hacked' });
      assert.equal(unauthLandingSave.status, 401);

      const leadCapture = await httpRequest(server, 'POST', '/api/v1/landing/lead-capture', {}, {
        name: 'Aarav Mehta',
        email: 'aarav@example.in',
        phone: '+91 9820012345',
        message: 'Interested in enterprise onboarding',
      });
      assert.equal(leadCapture.status, 201);
      assert.equal(leadCapture.json?.ok, true);

      // Ecommerce Storefront Microservice public catalog, config & coupon validation + auth guard
      const ecomCfg = await httpRequest(server, 'GET', '/api/v1/ecommerce/config');
      assert.equal(ecomCfg.status, 200);
      assert.equal(ecomCfg.headers['x-module-id'], 'ecommerce-storefront');
      assert.ok(Array.isArray(ecomCfg.json?.config?.productCustomizerGroups));

      const ecomCatalog = await httpRequest(server, 'GET', '/api/v1/ecommerce/catalog');
      assert.equal(ecomCatalog.status, 200);
      assert.ok(Array.isArray(ecomCatalog.json?.items) && ecomCatalog.json.items.length > 0);

      const couponCheck = await httpRequest(server, 'POST', '/api/v1/ecommerce/coupons/validate', {}, {
        code: 'SUZ-VCH-10',
        subtotalINR: 15000,
      });
      assert.equal(couponCheck.status, 200);
      assert.equal(couponCheck.json?.ok, true);
      assert.equal(couponCheck.json?.discountAmountINR, 1500);

      const unauthEcomSave = await httpRequest(server, 'PUT', '/api/v1/ecommerce/config', {}, { storefrontHeadline: 'Unauthorized' });
      assert.equal(unauthEcomSave.status, 401);

      // Booking & Scheduling Microservice public config, live availability & 409 conflict-checked slot lock
      const bookCfg = await httpRequest(server, 'GET', '/api/v1/booking/config');
      assert.equal(bookCfg.status, 200);
      assert.equal(bookCfg.headers['x-module-id'], 'booking-scheduling');
      const firstBranch = bookCfg.json.config.branches[0];
      const firstService = bookCfg.json.config.services[0];
      const firstHost = bookCfg.json.config.hosts[0];
      assert.ok(firstBranch && firstService && firstHost);

      const bookingTenantHeader = { 'X-Tenant-ID': `arch-book-${Date.now()}` };
      const testDate = '2026-12-14'; // Monday (working day)
      const availRes = await httpRequest(
        server,
        'GET',
        `/api/v1/booking/availability?date=${testDate}&branchId=${encodeURIComponent(firstBranch.id)}&serviceId=${encodeURIComponent(firstService.id)}&host=${encodeURIComponent(firstHost.name)}`,
        bookingTenantHeader
      );
      assert.equal(availRes.status, 200);
      assert.ok(Array.isArray(availRes.json?.slots) && availRes.json.slots.length > 0);

      const targetSlot = availRes.json.slots.find((s: any) => s.available);
      assert.ok(targetSlot);

      const reserve1 = await httpRequest(server, 'POST', '/api/v1/booking/public/reserve', bookingTenantHeader, {
        branchId: firstBranch.id,
        serviceId: firstService.id,
        hostId: firstHost.id,
        appointmentDate: testDate,
        appointmentTime: targetSlot.time,
        customerName: 'Priya Nair',
        customerEmail: 'priya@example.in',
      });
      assert.equal(reserve1.status, 201);
      assert.equal(reserve1.json?.ok, true);

      // Same branch + host + slot must return 409 Conflict (double-booking lock)
      const reserveConflict = await httpRequest(server, 'POST', '/api/v1/booking/public/reserve', bookingTenantHeader, {
        branchId: firstBranch.id,
        serviceId: firstService.id,
        hostId: firstHost.id,
        appointmentDate: testDate,
        appointmentTime: targetSlot.time,
        customerName: 'Duplicate Client',
        customerEmail: 'dup@example.in',
      });
      assert.equal(reserveConflict.status, 409);

      const unauthBookSave = await httpRequest(server, 'PUT', '/api/v1/booking/config', bookingTenantHeader, { widgetHeadline: 'Unauthorized' });
      assert.equal(unauthBookSave.status, 401);

      // Live Module Deactivation Gate: deactivate growth-reputation -> /api/v1/social/feeds returns 503
      const beforeSocial = await httpRequest(server, 'GET', '/api/v1/social/feeds');
      assert.equal(beforeSocial.status, 200);

      await centralModuleRegistry.deactivate('growth-reputation', 'arch-test');
      const blockedSocial = await httpRequest(server, 'GET', '/api/v1/social/feeds');
      assert.equal(blockedSocial.status, 503);
      assert.equal(blockedSocial.json?.code, 'MODULE_INACTIVE');
      assert.equal(blockedSocial.json?.moduleId, 'growth-reputation');

      // Reactivate -> immediately returns 200 again without server restart!
      await centralModuleRegistry.activate('growth-reputation', 'arch-test');
      const restoredSocial = await httpRequest(server, 'GET', '/api/v1/social/feeds');
      assert.equal(restoredSocial.status, 200);

      // Strict auth guard on unknown private /api/v1 route
      const missingRes = await httpRequest(server, 'GET', '/api/v1/non-existent-route');
      assert.equal(missingRes.status, 401);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  // 7. All 32 Blueprint Modules + 7 Add-Ons Deep Customization Engine
  await runCheck('Per-module customization studio persists custom fields, statuses, terminology & resets across all 39 modules', () => {
    const tenantId = `test-mod-custom-${Date.now()}`;
    const allDefaults = listAllModuleCustomizations(tenantId);
    assert.equal(Object.keys(allDefaults).length, 39);

    const saved = saveModuleCustomization({
      tenantId,
      moduleId: 'crm',
      patch: {
        displayNameOverride: 'Enterprise Deal Desk',
        recordSingularLabel: 'Deal',
        recordPluralLabel: 'Deals',
        codePrefix: 'DEAL',
        workflowStatuses: [
          { id: 'discovery', label: 'Discovery', tone: 'neutral' },
          { id: 'proposal', label: 'Proposal', tone: 'amber' },
          { id: 'negotiation', label: 'Negotiation', tone: 'corenge' },
          { id: 'closed_won', label: 'Closed Won', tone: 'teal', isTerminal: true },
        ],
        customFields: [
          { key: 'deal_tier', label: 'Deal Tier', type: 'select', required: true, options: ['SMB', 'Mid-Market', 'Enterprise'] },
          { key: 'renewal_date', label: 'Renewal Date', type: 'date', required: false },
        ],
        governance: {
          approvalThresholdINR: 150000,
          slaTargetHours: 8,
          autoEmitCrossModuleEvents: true,
          requireOwnerAssignment: true,
        },
        viewPreferences: {
          defaultView: 'records',
          tableDensity: 'compact',
          showKpiStrip: true,
          showWorkbench: true,
        },
      },
      actorUid: 'arch-test',
    });
    assert.equal(saved.displayNameOverride, 'Enterprise Deal Desk');
    assert.equal(saved.codePrefix, 'DEAL');
    assert.equal(saved.customFields.length, 2);
    assert.equal(saved.workflowStatuses.length, 4);

    const fetched = getModuleCustomization(tenantId, 'crm');
    assert.equal(fetched.displayNameOverride, 'Enterprise Deal Desk');
    assert.equal(fetched.governance.approvalThresholdINR, 150000);
    assert.equal(fetched.viewPreferences.tableDensity, 'compact');

    const reset = resetModuleCustomization(tenantId, 'crm', 'arch-test');
    assert.notEqual(reset.displayNameOverride, 'Enterprise Deal Desk');
    assert.equal(reset.workflowStatuses.length, 5);
  });

  // 8. Isolated bootstrap on a fresh registry instance
  await runCheck('Isolated bootstrapMicroservicesRegistry activates all 15 modules cleanly', async () => {
    const freshRegistry = new CentralModuleRegistry({ platformVersion: '2.0.0' });
    await bootstrapMicroservicesRegistry(freshRegistry);
    const health = await freshRegistry.checkAllHealth();
    assert.equal(health.healthy, true);
    assert.equal(health.totalModules, 15);
    assert.equal(health.activeModules, 15);
  });

  // 9. Client-Side 32-Module Registry (Manifests, Lifecycle Hooks, DAG, Cycle Guard, Config) & Interface-Only Service Container DI
  await runCheck('Client ModuleRegistry manages all 32 manifests with lifecycle hooks/DAG/config & ServiceContainer wires domains strictly via interfaces', async () => {
    const { ModuleRegistry } = await import('../src/platform/ModuleRegistry');
    const { BLUEPRINT_32_MANIFESTS, bootstrapClientModuleRegistry } = await import('../src/platform/moduleManifests');
    const { createServiceContainer } = await import('../src/services/ServiceContainer');

    // 1. Verify all 32 Blueprint modules register, activate topologically, enforce dependency guard, and persist config
    assert.equal(BLUEPRINT_32_MANIFESTS.length, 32);
    const reg = new ModuleRegistry();
    const activationOrder = await bootstrapClientModuleRegistry(reg);
    assert.equal(activationOrder.length, 32);
    assert.equal(reg.getStatus('database'), 'active');
    assert.equal(reg.getStatus('education'), 'active');
    assert.ok(activationOrder.indexOf('accounting') < activationOrder.indexOf('finance'));
    assert.ok(activationOrder.indexOf('commerce') < activationOrder.indexOf('ecommerce'));

    // Dependency guard rejects deactivating 'crm' while 'sales', 'booking', etc. are active
    await assert.rejects(() => reg.deactivate('crm'), /active dependents rely on it/);

    // Leaf module deactivation + config update + reset
    await reg.deactivate('education');
    assert.equal(reg.getStatus('education'), 'deactivated');
    await reg.activate('education');
    assert.equal(reg.getStatus('education'), 'active');

    const updatedCfg = await reg.updateConfig('education', { autoSyncEnabled: false, maxCohortSize: 250 });
    assert.equal(updatedCfg.autoSyncEnabled, false);
    assert.equal(updatedCfg.maxCohortSize, 250);
    const resetCfg = await reg.resetConfig('education');
    assert.equal(resetCfg.autoSyncEnabled, true);

    // 2. Lifecycle hooks & circular dependency detection on an isolated registry
    const hookEvents: string[] = [];
    const customReg = new ModuleRegistry();
    customReg.register({
      id: 'mod-alpha',
      blueprintNumber: '91',
      name: 'Alpha',
      shortName: 'Alpha',
      version: '1.0.0',
      category: 'platform_data',
      description: 'Alpha test module',
      serviceContainerId: 'operations',
      dependencies: [],
      workspaceTabs: [],
      apiPrefixes: [],
      defaultConfig: { flag: true },
      lifecycle: {
        onRegister: () => { hookEvents.push('register'); },
        onInit: () => { hookEvents.push('init'); },
        onActivate: () => { hookEvents.push('activate'); },
        onConfigChange: () => { hookEvents.push('config'); },
        onDeactivate: () => { hookEvents.push('deactivate'); },
        onDestroy: () => { hookEvents.push('destroy'); },
      },
    });
    await customReg.activate('mod-alpha');
    await customReg.updateConfig('mod-alpha', { flag: false });
    await customReg.unregister('mod-alpha');
    assert.deepEqual(hookEvents, ['register', 'init', 'activate', 'config', 'deactivate', 'destroy']);

    const cycleReg = new ModuleRegistry();
    cycleReg.register({
      id: 'cyc-a',
      blueprintNumber: '92',
      name: 'Cycle A',
      shortName: 'A',
      version: '1.0.0',
      category: 'platform_data',
      description: 'Cycle A',
      serviceContainerId: 'operations',
      dependencies: ['cyc-b'],
      workspaceTabs: [],
      apiPrefixes: [],
      defaultConfig: {},
      lifecycle: {},
    });
    cycleReg.register({
      id: 'cyc-b',
      blueprintNumber: '93',
      name: 'Cycle B',
      shortName: 'B',
      version: '1.0.0',
      category: 'platform_data',
      description: 'Cycle B',
      serviceContainerId: 'operations',
      dependencies: ['cyc-a'],
      workspaceTabs: [],
      apiPrefixes: [],
      defaultConfig: {},
      lifecycle: {},
    });
    const validation = cycleReg.validateDependencies('cyc-a');
    assert.equal(validation.valid, false);
    assert.ok(Array.isArray(validation.circularPath) && validation.circularPath.length >= 3);
    await assert.rejects(() => cycleReg.activateAll(), /circular dependency/);

    // 3. Interface-only DI swap test: CommerceService collaborates with a stubbed ICrmService without touching concrete CrmService
    let crmStubInvoked = false;
    const stubCrm: import('../src/services/contracts').ICrmService = {
      serviceId: 'crm',
      getSampleLeads: () => [],
      getSampleCustomers: () => [],
      loadInitialLeads: () => [],
      loadInitialCustomers: () => [],
      hydrateFromSnapshots: async () => ({}),
      persistLocalAndSnapshots: () => {},
      updateCustomerStage: () => [],
      addCustomerTimelineEvent: () => [],
      upsertCustomerProfile: () => [],
      recordStorefrontOrderCustomer: () => {
        crmStubInvoked = true;
        return [];
      },
      submitLead: async () => ({
        id: 'lead-stub',
        name: 'Stub',
        email: 'stub@example.com',
        message: 'Stub',
        interest: 'General',
        budget: 'Standard',
        templateId: 'sz_glassed',
        status: 'new',
        submittedAt: new Date().toISOString(),
      }),
      deleteLead: async () => {},
      updateLeadStatus: async () => {},
      subscribeCollections: () => () => {},
    };

    const diContainer = createServiceContainer({ crm: stubCrm });
    assert.equal(diContainer.crm, stubCrm);
    assert.equal(diContainer.getDomainService('crm'), stubCrm);
    assert.equal(typeof diContainer.finance.computeStatements, 'function');
    assert.equal(typeof diContainer.lms.loadState, 'function');
    diContainer.crm.recordStorefrontOrderCustomer({
      tenantId: 'di-tenant',
      baseCurrency: 'INR',
      customers: [],
      clientName: 'DI Test',
      clientEmail: 'di@example.com',
      shippingAddress: 'BKC Mumbai',
      orderNumber: 'ORD-DI-1',
      serverTotal: 5000,
      paymentMethod: 'upi_qr',
      lineItems: [{ title: 'Item', quantity: 1 }],
    });
    assert.equal(crmStubInvoked, true);
  });

  // 10. Canonical Cross-Module Event Bus (orderCreated -> Finance & CRM, Fault Isolation, DLQ Replay) & 32-Module Health Probes
  await runCheck('Canonical EventBus fans out orderCreated to Finance & CRM with fault isolation/DLQ replay and ModuleRegistry executes 32-module health probes', async () => {
    const { CanonicalEventBus } = await import('../src/platform/EventBus');
    const { FinanceService } = await import('../src/services/FinanceService');
    const { CrmService } = await import('../src/services/CrmService');
    const { PersistencePortService } = await import('../src/services/PersistencePortService');
    const { ModuleRegistry } = await import('../src/platform/ModuleRegistry');
    const { bootstrapClientModuleRegistry } = await import('../src/platform/moduleManifests');

    const bus = new CanonicalEventBus();
    const persistencePort = new PersistencePortService();
    const finance = new FinanceService(persistencePort, bus);
    const crm = new CrmService(persistencePort, bus);

    // Register a failing subscriber to verify fault isolation & DLQ replay
    let shouldFail = true;
    let recoveredCount = 0;
    bus.subscribe(
      'orderCreated',
      () => {
        if (shouldFail) throw new Error('Simulated analytics sink timeout');
        recoveredCount += 1;
      },
      { subscriberModule: 'analytics-sink' }
    );

    const env = bus.publish(
      'orderCreated',
      {
        orderId: 'ord-arch-10',
        orderNumber: 'ORD-ARCH-10',
        tenantId: 'tenant-arch-10',
        baseCurrency: 'INR',
        clientName: 'Vikram Rao',
        clientEmail: 'vikram.rao@example.in',
        shippingAddress: 'Indiranagar, Bengaluru 560038',
        paymentMethod: 'card',
        totalAmount: 23600,
        lineItems: [{ title: 'Multi-Branch License', quantity: 1, price: 23600 }],
      },
      { sourceModule: 'commerce', tenantId: 'tenant-arch-10' }
    );

    // Finance and CRM both succeeded despite analytics-sink throwing (fault isolation)
    assert.equal(env.status, 'partial');
    assert.equal(finance.getAutoPostedOrderJournals().length, 1);
    assert.ok(crm.getLastEventUpdatedCustomers().some((c) => c.email === 'vikram.rao@example.in'));

    const dlq = bus.getDeadLetters();
    assert.equal(dlq.length, 1);
    assert.equal(dlq[0].subscriberModule, 'analytics-sink');

    // Recover failing subscriber and replay from DLQ
    shouldFail = false;
    const replayed = bus.replayDeadLetter(dlq[0].id);
    assert.equal(replayed, true);
    assert.equal(recoveredCount, 1);
    assert.equal(bus.getMetrics().dlqSize, 0);

    // 32-module health probes in ModuleRegistry
    const reg = new ModuleRegistry();
    await bootstrapClientModuleRegistry(reg);
    const probes = reg.runAllHealthChecks();
    assert.equal(Object.keys(probes).length, 32);
    assert.equal(probes.commerce.healthy, true);
    assert.equal(probes.crm.healthy, true);
    assert.equal(probes.accounting.healthy, true);
  });

  // 11. Uniform 7-File Microservice Structure Standard, Zero Collisions, Live /gateway/architecture & S2S Gateway Auth
  await runCheck('All 15 microservices conform to ONE canonical 7-file standard, zero ownership/prefix collisions, S2S gateway auth & production readiness checks', async () => {
    const msRoot = path.resolve(process.cwd(), 'server/microservices');
    const serviceDirs = fs
      .readdirSync(msRoot)
      .filter((entry) => entry !== '_shared' && fs.statSync(path.join(msRoot, entry)).isDirectory())
      .sort();

    assert.equal(serviceDirs.length, 15, `Expected 15 microservice directories, found ${serviceDirs.length}`);

    for (const dir of serviceDirs) {
      const fullDir = path.join(msRoot, dir);
      const files = fs.readdirSync(fullDir);
      for (const requiredFile of CANONICAL_MICROSERVICE_FILES) {
        assert.ok(
          files.includes(requiredFile),
          `Microservice '${dir}' is missing canonical standard file '${requiredFile}'`
        );
      }

      const controllerSrc = fs.readFileSync(path.join(fullDir, 'controller.ts'), 'utf8');
      assert.equal(
        controllerSrc.includes('_ctx: ModuleRuntimeContext'),
        false,
        `Microservice '${dir}/controller.ts' must actively bind ctx to its service layer instead of ignoring _ctx`
      );
      assert.ok(
        controllerSrc.includes('X-Service-Layer'),
        `Microservice '${dir}/controller.ts' must emit X-Service-Layer header from its domain service`
      );

      // Verify zero direct internal imports into sibling microservices
      for (const otherDir of serviceDirs) {
        if (otherDir === dir) continue;
        for (const codeFile of ['controller.ts', 'service.ts', 'repository.ts', 'index.ts']) {
          const content = fs.readFileSync(path.join(fullDir, codeFile), 'utf8');
          assert.equal(
            content.includes(`../${otherDir}/controller`) ||
              content.includes(`../${otherDir}/service`) ||
              content.includes(`../${otherDir}/repository`),
            false,
            `Microservice '${dir}/${codeFile}' must not directly import internal layers of '${otherDir}'`
          );
        }
      }
    }

    // Run live conformance validator across all 15 microservices & 39 catalog modules
    const report = validateMicroservicesArchitecture(centralModuleRegistry);
    assert.equal(report.compliant, true, `Architecture violations: ${report.violations.join('; ')}`);
    assert.equal(report.totalMicroservices, 15);
    assert.equal(report.activeMicroservices, 15);
    assert.equal(report.blueprintCoverage.totalCatalogModules, 39);
    assert.equal(report.blueprintCoverage.coveredCatalogModules, 39);
    assert.deepEqual(report.blueprintCoverage.missingModuleIds, []);
    assert.deepEqual(report.blueprintCoverage.duplicateOwnerModuleIds, []);
    assert.deepEqual(report.bucketOwnershipConflicts, []);
    assert.deepEqual(report.mountPrefixConflicts, []);

    // Live HTTP test of GET /api/v1/gateway/architecture with unauth (401), tampered S2S (403), and valid S2S (200)
    const app = await createPlatformApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const unauthArch = await httpRequest(server, 'GET', '/api/v1/gateway/architecture');
      assert.equal(unauthArch.status, 401);

      const tamperedArch = await httpRequest(server, 'GET', '/api/v1/gateway/architecture', {
        'X-Service-Token': 'tampered.invalid.token',
      });
      assert.equal(tamperedArch.status, 403);
      assert.equal(tamperedArch.json?.code, 'SERVICE_AUTH_INVALID');

      const validToken = issueServiceToken({
        callerModuleId: 'core-platform',
        targetModuleId: '*',
        tenantId: 'tenant-arch-verify',
        scopes: ['admin:*'],
      });
      const okArch = await httpRequest(server, 'GET', '/api/v1/gateway/architecture', {
        'X-Service-Token': validToken,
      });
      assert.equal(okArch.status, 200);
      assert.equal(okArch.json?.ok, true);
      assert.equal(okArch.json?.compliant, true);
      assert.equal(okArch.json?.totalMicroservices, 15);
      assert.equal(okArch.json?.blueprintCoverage?.coveredCatalogModules, 39);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // Production readiness env audit flags ephemeral secrets in production mode cleanly
    const prodCheck = validateProductionReadiness({
      nodeEnv: 'production',
      isProduction: true,
      port: 3000,
      appUrl: '',
      platformVersion: '2.0.0',
      apiVersion: 'v1',
      dbProvider: 'hybrid',
      corsAllowedOrigins: [],
      logLevel: 'info',
      serviceAuthSecret: 'ephemeral',
      serviceAuthSecretPersistent: false,
      maxJsonBodyLimit: '3mb',
      maxUrlEncodedLimit: '256kb',
    });
    assert.equal(prodCheck.ready, false);
    assert.ok(prodCheck.warnings.length >= 2);
  });

  // 12. Periodic Background State Snapshot Safety Service & LandingBlockShell Framer Motion Stagger Contracts
  await runCheck('Periodic state snapshot safety service indexes sanitized snapshots with SHA-256 verification, retention pruning, protected API & LandingBlockShell Framer Motion stagger', async () => {
    const { PeriodicSnapshotService } = await import('../server/infrastructure/snapshotService');
    const { persistence } = await import('../server/persistence');
    const os = await import('os');
    const tempBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'succezo-snap-test-'));

    try {
      const isolatedStorage = new LocalObjectStorageAdapter(path.join(tempBaseDir, 'objects'));
      const isolatedQueue = new InProcessJobQueue();
      const isolatedSnapshotSvc = new PeriodicSnapshotService({
        intervalMs: 300,
        maxRetention: 2,
        indexDir: path.join(tempBaseDir, 'index'),
        storageProvider: () => isolatedStorage,
        jobQueueProvider: () => isolatedQueue,
      });

      // Seed a record containing a secret-like field and confirm redaction + secret bucket exclusion
      persistence.upsertInTenant('customers', {
        id: 'cust-snap-test-1',
        tenantId: 'tenant-snap-test',
        name: 'Snapshot Test Customer',
        apiSecret: 'super-secret-value-must-not-leak',
      });

      const snap1 = await isolatedSnapshotSvc.triggerSnapshot({
        trigger: 'manual',
        actorUid: 'admin-test',
        reason: 'initial-safety-check',
      });
      assert.ok(snap1.snapshotId.startsWith('snap-'));
      assert.equal(snap1.sequence, 1);
      assert.equal(snap1.redactedSecrets, true);
      assert.ok(snap1.sizeBytes > 0);
      assert.equal(snap1.sha256.length, 64);

      const verification = await isolatedSnapshotSvc.verifySnapshot(snap1.snapshotId);
      assert.ok(verification && verification.ok, 'Expected snapshot SHA-256 verification to succeed');
      assert.equal(verification.exists, true);
      assert.equal(verification.checksumMatch, true);
      assert.equal(verification.secretsStripped, true);

      // Confirm raw object payload redacted apiSecret and omitted credentials/oauthSessions
      const rawBuf = await isolatedStorage.getObject({
        tenantId: '__system_snapshots__',
        objectKey: snap1.objectKey,
      });
      assert.ok(rawBuf, 'Expected snapshot object bytes to exist in storage');
      const rawText = rawBuf.toString('utf8');
      assert.equal(rawText.includes('super-secret-value-must-not-leak'), false);
      assert.ok(rawText.includes('[REDACTED]'));

      // Verify retention pruning keeps only maxRetention=2 latest snapshots and deletes pruned objects
      const snap2 = await isolatedSnapshotSvc.triggerSnapshot({ trigger: 'manual', reason: 'snap-2' });
      const snap3 = await isolatedSnapshotSvc.triggerSnapshot({ trigger: 'manual', reason: 'snap-3' });
      assert.equal(snap2.sequence, 2);
      assert.equal(snap3.sequence, 3);
      const indexed = isolatedSnapshotSvc.listSnapshots(10);
      assert.equal(indexed.length, 2, 'Retention pruning must cap snapshots at maxRetention=2');
      assert.equal(indexed[0].snapshotId, snap3.snapshotId);
      assert.equal(indexed[1].snapshotId, snap2.snapshotId);
      const prunedObj = await isolatedStorage.getObject({
        tenantId: '__system_snapshots__',
        objectKey: snap1.objectKey,
      });
      assert.equal(prunedObj, null, 'Pruned snapshot object must be deleted from storage');

      // Verify periodic timer fires automatically and stops cleanly
      isolatedSnapshotSvc.start(260, { runInitialSnapshot: false });
      assert.equal(isolatedSnapshotSvc.getStatus().running, true);
      await new Promise((resolve) => setTimeout(resolve, 360));
      isolatedSnapshotSvc.stop();
      assert.equal(isolatedSnapshotSvc.getStatus().running, false);
      assert.ok(
        isolatedSnapshotSvc.listSnapshots(10)[0].sequence >= 4,
        'Expected periodic background timer to capture an automated snapshot'
      );
    } finally {
      fs.rmSync(tempBaseDir, { recursive: true, force: true });
    }

    // Verify live HTTP snapshot endpoints on core-platform (401 unauth, 200/201 authorized)
    const app = await createPlatformApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const unauthList = await httpRequest(server, 'GET', '/api/v1/persistence/snapshots');
      assert.equal(unauthList.status, 401);

      const adminToken = issueServiceToken({
        callerModuleId: 'core-platform',
        targetModuleId: '*',
        tenantId: 'default-workspace',
        scopes: ['admin:*'],
      });

      const trigRes = await httpRequest(
        server,
        'POST',
        '/api/v1/persistence/snapshots/trigger',
        { 'X-Service-Token': adminToken },
        { reason: 'arch-test-safety-trigger' }
      );
      assert.equal(trigRes.status, 201);
      assert.equal(trigRes.json?.ok, true);
      const createdId = trigRes.json?.snapshot?.snapshotId;
      assert.ok(typeof createdId === 'string' && createdId.startsWith('snap-'));

      const listRes = await httpRequest(server, 'GET', '/api/v1/persistence/snapshots', {
        'X-Service-Token': adminToken,
      });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.json?.ok, true);
      assert.ok(Array.isArray(listRes.json?.snapshots));
      assert.ok(listRes.json.snapshots.some((s: any) => s.snapshotId === createdId));

      const verifyRes = await httpRequest(
        server,
        'GET',
        `/api/v1/persistence/snapshots/${createdId}/verify`,
        { 'X-Service-Token': adminToken }
      );
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.json?.ok, true);
      assert.equal(verifyRes.json?.checksumMatch, true);
      assert.equal(verifyRes.json?.secretsStripped, true);

      // Verify hardened HTTP security & rate-limit response headers
      assert.equal(verifyRes.headers['x-powered-by'], undefined);
      assert.equal(verifyRes.headers['cross-origin-opener-policy'], 'same-origin-allow-popups');
      assert.equal(verifyRes.headers['cross-origin-resource-policy'], 'same-site');
      assert.equal(verifyRes.headers['x-permitted-cross-domain-policies'], 'none');
      assert.ok(String(verifyRes.headers['cache-control'] || '').includes('no-store'));

      const pubHealth = await httpRequest(server, 'GET', '/api/v1/health');
      assert.equal(pubHealth.status, 200);
      assert.ok(Number(pubHealth.headers['x-ratelimit-limit']) > 0);
      assert.ok(pubHealth.headers['x-ratelimit-remaining'] !== undefined);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // Verify LandingBlockShell Framer Motion staggered entrance animation contracts
    const shellSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LandingBlockShell.tsx'),
      'utf8'
    );
    assert.ok(shellSrc.includes('LUXURY_ENTRANCE_EASE'));
    assert.ok(shellSrc.includes('buildStaggeredEntranceVariants'));
    assert.ok(shellSrc.includes('staggerChildren'));
    assert.ok(shellSrc.includes('delayChildren'));
    assert.ok(shellSrc.includes('data-motion-engine="framer-motion-stagger"'));
    assert.ok(shellSrc.includes('data-block-stagger-item="true"'));
    assert.ok(shellSrc.includes('variants={entranceVariants.container}'));
    assert.ok(shellSrc.includes('variants={entranceVariants.item}'));

    // Verify React fault isolation (AppErrorBoundary root + workspace module) and SnapshotSafetyPanel wiring
    const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
    assert.ok(mainSrc.includes('AppErrorBoundary'));
    const workspaceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/BusinessOsWorkspace.tsx'),
      'utf8'
    );
    assert.ok(workspaceSrc.includes('<AppErrorBoundary variant="module"'));
    const healthDashSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ModuleHealthDashboard.tsx'),
      'utf8'
    );
    assert.ok(healthDashSrc.includes('<SnapshotSafetyPanel />'));
  });

  console.log(`\nALL ${passed} MODULAR MICROSERVICES ARCHITECTURE TESTS PASSED.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('ARCHITECTURE TEST FAILED:', err);
  process.exit(1);
});
