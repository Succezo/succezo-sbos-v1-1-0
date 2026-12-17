import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { persistence } from '../server/persistence';
import {
  BusReactiveEvent,
  CrossModuleEventBus,
  SPLIT_OWNERSHIP_EVENT_ROUTES,
} from '../server/services/crossModuleEventBus';
import {
  createBlueprintModuleRecord,
  listBlueprintModuleRecords,
  updateBlueprintModuleRecord,
} from '../server/services/blueprintDomainService';
import {
  ensureSeededAgenciesAndClients,
  getAgencyModulePolicy,
  resetClientModuleOverride,
  saveAgencyModulePolicy,
  saveClientModuleOverride,
} from '../server/services/moduleEntitlementService';
import {
  BLUEPRINT_32_MODULES,
  MODULE_OWNERSHIP_BOUNDARIES,
} from '../src/modules/moduleRegistry';
import {
  computeGbpReviewAnalytics,
  createGbpReviewRecord,
  deleteGbpReviewReply,
  dispatchGbpReviewCrossModuleHandoff,
  ensureGbpReviewSeeded,
  publishOrEditGbpReviewReply,
} from '../server/services/gbpReviewService';

async function runEventBusUnitTests() {
  let passed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    await fn();
    passed += 1;
    console.log(`PASS [${passed}]: ${name}`);
  }

  ensureSeededAgenciesAndClients();
  const origApexPolicy = getAgencyModulePolicy('agency-apex');

  try {
    // 1. Verify delivery across all 12 split ownership domains + Sales -> Accounting handoff
    await test('Delivers events across all 12 split ownership domains and Sales -> Accounting with materialized target records', async () => {
      const bus = new CrossModuleEventBus(true);
      assert.equal(MODULE_OWNERSHIP_BOUNDARIES.length, 12);
      assert.ok(SPLIT_OWNERSHIP_EVENT_ROUTES.length >= 13);

      const receivedByRoute = new Map<string, number>();
      const unsubscribers: Array<() => void> = [];

      for (const route of SPLIT_OWNERSHIP_EVENT_ROUTES) {
        const unsub = bus.subscribe(
          route.targetModule,
          route.canonicalEventType,
          (env) => {
            assert.equal(env.sourceModule, route.sourceModule);
            assert.equal(env.targetModule, route.targetModule);
            assert.equal(env.eventType, route.canonicalEventType);
            receivedByRoute.set(
              route.boundaryId,
              (receivedByRoute.get(route.boundaryId) || 0) + 1
            );
          },
          { name: `unit-spy:${route.boundaryId}` }
        );
        unsubscribers.push(unsub);
      }

      for (const route of SPLIT_OWNERSHIP_EVENT_ROUTES) {
        const res = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: route.sourceModule,
          targetModule: route.targetModule,
          eventType: route.canonicalEventType,
          summary: `Unit Test Handoff [${route.pairLabel}]`,
          payload: { amount: 125000, currency: 'INR', routeId: route.boundaryId },
          actorUid: 'unit-test-runner',
        });

        assert.equal(res.ok, true, `Expected ${route.pairLabel} delivery to succeed`);
        if (res.ok) {
          assert.equal(res.httpStatus, 201);
          assert.equal(res.deduplicated, false);
          assert.equal(res.event.status, 'delivered');
          assert.ok(res.event.correlationId.startsWith('corr-'));
          assert.ok(res.targetRecord, `Expected target record materialized in ${route.targetModule}`);
          assert.equal(res.targetRecord?.moduleId, route.targetModule);
          assert.equal(receivedByRoute.get(route.boundaryId), 1);
        }
      }

      unsubscribers.forEach((u) => u());
    });

    // 2. Reactive observable stream filtering (tenant isolation, wildcard patterns, packet kinds)
    await test('Reactive observe() stream emits live packets with wildcard pattern & tenant isolation', async () => {
      const bus = new CrossModuleEventBus(true);
      const salesPackets: BusReactiveEvent[] = [];
      const otherTenantPackets: BusReactiveEvent[] = [];

      const unsubDefault = bus.observe(
        {
          tenantId: 'default-workspace',
          eventPattern: 'sales.*',
        },
        (pkt) => salesPackets.push(pkt)
      );
      const unsubOtherTenant = bus.observe(
        {
          tenantId: 'client-meridian-studio',
          eventPattern: '*',
        },
        (pkt) => otherTenantPackets.push(pkt)
      );

      try {
        const res = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Reactive Stream Verification Deal',
          payload: { amount: 210000, currency: 'INR' },
          actorUid: 'reactive-test',
        });
        assert.equal(res.ok, true);

        // Expect both event:delivered and sync:materialized packets on default-workspace
        assert.ok(
          salesPackets.some((p) => p.kind === 'event:delivered'),
          'Expected event:delivered reactive packet'
        );
        assert.ok(
          salesPackets.some((p) => p.kind === 'sync:materialized'),
          'Expected sync:materialized reactive packet'
        );
        assert.equal(
          otherTenantPackets.length,
          0,
          'Other tenant observer must not receive events from default-workspace'
        );
      } finally {
        unsubDefault();
        unsubOtherTenant();
      }
    });

    // 3. Idempotent event-driven data synchronization (reconcile/update instead of duplicating records)
    await test('Synchronizes and reconciles target records idempotently by sourceRecordId without duplicating rows', async () => {
      const bus = new CrossModuleEventBus(true);
      const sourceRecordId = `src-deal-${Date.now()}`;
      const syncPackets: BusReactiveEvent[] = [];
      const unsub = bus.observe(
        {
          tenantId: 'default-workspace',
          targetModule: 'accounting',
          kinds: ['sync:materialized', 'sync:updated'],
        },
        (p) => syncPackets.push(p)
      );

      try {
        // First publish materializes the linked Accounting record (v1)
        const first = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Enterprise Deal #701 — Initial Value',
          payload: { sourceRecordId, amount: 500000, currency: 'INR' },
          actorUid: 'sales-ops',
        });
        assert.equal(first.ok, true);
        if (!first.ok) throw new Error('Expected first sync to succeed');
        assert.equal(first.syncAction, 'created');
        assert.equal(first.targetRecord?.metrics?.syncVersion, 1);

        // Second publish for the SAME sourceRecordId reconciles & updates the exact same Accounting record (v2)
        const second = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Enterprise Deal #701 — Amended Value',
          payload: { sourceRecordId, amount: 575000, currency: 'INR' },
          actorUid: 'sales-ops',
        });
        assert.equal(second.ok, true);
        if (!second.ok) throw new Error('Expected second sync to succeed');
        assert.equal(second.syncAction, 'updated');
        assert.equal(second.targetRecord?.id, first.targetRecord?.id);
        assert.equal(second.targetRecord?.amount, 575000);
        assert.equal(second.targetRecord?.metrics?.syncVersion, 2);

        const matchingAccountingRecords = listBlueprintModuleRecords(
          'default-workspace',
          'accounting'
        ).filter((r) => r.metrics?.sourceRecordId === sourceRecordId);
        assert.equal(
          matchingAccountingRecords.length,
          1,
          'Data synchronization must reconcile existing target record instead of creating duplicates'
        );
        assert.equal(syncPackets.filter((p) => p.kind === 'sync:materialized').length, 1);
        assert.equal(syncPackets.filter((p) => p.kind === 'sync:updated').length, 1);
      } finally {
        unsub();
      }
    });

    // 4. Multi-hop reactive propagation (CRM -> Sales -> Accounting -> Finance) + Infinite Loop Guard
    await test('Supports multi-hop reactive propagation across split domains and halts bidirectional sync cycles with 409', async () => {
      const bus = new CrossModuleEventBus(true);
      const chainEvents: string[] = [];

      // Wire reactive downstream cascade: Sales -> Accounting, then Accounting -> Finance
      const unsubSalesToAccounting = bus.subscribe(
        'sales',
        'crm.lead.qualified',
        async (env) => {
          chainEvents.push(`sales:${env.correlationId}`);
          await bus.publish({
            tenantId: env.tenantId,
            sourceModule: 'sales',
            targetModule: 'accounting',
            eventType: 'sales.deal.won',
            summary: `Cascaded Deal from ${env.summary}`,
            correlationId: env.correlationId,
            syncDepth: env.syncDepth,
            visitedModules: env.visitedModules,
            payload: { amount: 450000, currency: 'INR' },
            actorUid: env.actorUid,
          });
        },
        { name: 'cascade:sales-to-accounting' }
      );

      const unsubAccountingToFinance = bus.subscribe(
        'accounting',
        'sales.deal.won',
        async (env) => {
          chainEvents.push(`accounting:${env.correlationId}`);
          await bus.publish({
            tenantId: env.tenantId,
            sourceModule: 'accounting',
            targetModule: 'finance',
            eventType: 'accounting.period.closed',
            summary: `Cascaded Actuals from ${env.summary}`,
            correlationId: env.correlationId,
            syncDepth: env.syncDepth,
            visitedModules: env.visitedModules,
            payload: { amount: 450000, currency: 'INR' },
            actorUid: env.actorUid,
          });
        },
        { name: 'cascade:accounting-to-finance' }
      );

      const unsubFinanceSpy = bus.subscribe(
        'finance',
        'accounting.period.closed',
        (env) => {
          chainEvents.push(`finance:${env.correlationId}`);
        },
        { name: 'cascade:finance-sink' }
      );

      try {
        const root = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'crm',
          targetModule: 'sales',
          eventType: 'crm.lead.qualified',
          summary: 'Apex Enterprise Expansion Lead',
          actorUid: 'revops',
        });
        assert.equal(root.ok, true);
        assert.equal(chainEvents.length, 3);
        assert.ok(chainEvents[0].startsWith(`sales:${root.event.correlationId}`));
        assert.ok(chainEvents[1].startsWith(`accounting:${root.event.correlationId}`));
        assert.ok(chainEvents[2].startsWith(`finance:${root.event.correlationId}`));

        // Now verify cycle guard prevents Commerce -> Ecommerce -> Commerce infinite loop
        const loopResult = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'commerce',
          targetModule: 'ecommerce',
          eventType: 'commerce.order.updated',
          summary: 'Recursive Loop Attempt',
          syncDepth: 2,
          visitedModules: ['ecommerce', 'commerce'],
          actorUid: 'sync-worker',
        });
        assert.equal(loopResult.ok, false);
        if (!loopResult.ok) {
          assert.equal(loopResult.httpStatus, 409);
          assert.equal(loopResult.code, 'SYNC_LOOP_PREVENTED');
        }
      } finally {
        unsubSalesToAccounting();
        unsubAccountingToFinance();
        unsubFinanceSpy();
      }
    });

    // 5. Automatic record-lifecycle reactive trigger (Sales record -> won => Accounting AR sync)
    await test('Automatically syncs Accounting when a Sales opportunity transitions to won via syncRecordChange', async () => {
      const bus = new CrossModuleEventBus(true);
      const created = createBlueprintModuleRecord({
        tenantId: 'default-workspace',
        moduleId: 'sales',
        submoduleId: 'sales.pipeline',
        title: `Auto-Sync Deal ${Date.now()}`,
        status: 'proposal',
        amount: 640000,
        currency: 'INR',
        actorUid: 'ae-user',
      });
      assert.equal(created.ok, true);
      if (!created.ok) throw new Error('Failed to create sales test record');

      const updated = updateBlueprintModuleRecord({
        tenantId: 'default-workspace',
        moduleId: 'sales',
        recordId: created.record.id,
        patch: { status: 'won' },
        actorUid: 'ae-user',
      });
      assert.ok(updated);

      const syncResults = await bus.syncRecordChange({
        record: updated!,
        actorUid: 'ae-user',
        previousStatus: 'proposal',
        isUpdate: true,
      });

      assert.equal(syncResults.length, 1);
      assert.equal(syncResults[0].ok, true);
      if (syncResults[0].ok) {
        assert.equal(syncResults[0].event.sourceModule, 'sales');
        assert.equal(syncResults[0].event.targetModule, 'accounting');
        assert.equal(syncResults[0].event.eventType, 'sales.deal.won');
        assert.equal(syncResults[0].targetRecord?.amount, 640000);
        assert.equal(syncResults[0].targetRecord?.metrics?.sourceRecordId, created.record.id);
      }
    });

    // 6. Reliable delivery with automatic transient retries before succeeding
    await test('Automatically retries transient subscriber errors and succeeds within bounded retry budget', async () => {
      const bus = new CrossModuleEventBus(true);
      let attemptCounter = 0;
      const unsub = bus.subscribe(
        'food-restaurant',
        'dine.order.submitted',
        () => {
          attemptCounter += 1;
          if (attemptCounter < 3) {
            throw new Error(`Transient KDS socket busy (attempt ${attemptCounter})`);
          }
        },
        { name: 'transient-kds-subscriber' }
      );

      try {
        const res = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'dine',
          targetModule: 'food-restaurant',
          eventType: 'dine.order.submitted',
          summary: 'Table 08 Order — Transient Retry Check',
          maxRetries: 2,
          retryDelayMs: 5,
          actorUid: 'floor-host',
        });
        assert.equal(res.ok, true);
        assert.equal(attemptCounter, 3);
        const retryDelivery = res.deliveries.find(
          (d) => d.subscriberName === 'transient-kds-subscriber'
        );
        assert.ok(retryDelivery);
        assert.equal(retryDelivery?.ok, true);
        assert.equal(retryDelivery?.attempts, 3);
      } finally {
        unsub();
      }
    });

    // 7. Exhausted retries capture dead-letter event (502) and replay cleanly after recovery
    await test('Captures persistent subscriber errors in dead-letter queue (502) and emits event:replayed on recovery', async () => {
      const bus = new CrossModuleEventBus(true);
      let shouldFail = true;
      const replayPackets: BusReactiveEvent[] = [];
      const unsubObs = bus.observe(
        { tenantId: 'default-workspace', kinds: ['event:dead_lettered', 'event:replayed'] },
        (p) => replayPackets.push(p)
      );
      const unsub = bus.subscribe(
        'finance',
        'accounting.period.closed',
        () => {
          if (shouldFail) {
            throw new Error('Simulated Finance FP&A downstream timeout');
          }
        },
        { name: 'flaky-finance-subscriber' }
      );

      try {
        const failed = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'accounting',
          targetModule: 'finance',
          eventType: 'accounting.period.closed',
          summary: 'FY26-Q3 Close Actuals',
          maxRetries: 1,
          retryDelayMs: 2,
          actorUid: 'controller',
        });
        assert.equal(failed.ok, false);
        if (!failed.ok) {
          assert.equal(failed.httpStatus, 502);
          assert.equal(failed.code, 'SUBSCRIBER_DELIVERY_FAILED');
        }
        assert.ok(bus.listDeadLetters('default-workspace').some((e) => e.id === failed.event.id));
        assert.ok(replayPackets.some((p) => p.kind === 'event:dead_lettered'));

        // Recover downstream subscriber and replay
        shouldFail = false;
        const recovered = await bus.replayDeadLetterEvent(
          'default-workspace',
          failed.event.id,
          'superadmin'
        );
        assert.equal(recovered.ok, true);
        if (recovered.ok) {
          assert.equal(recovered.httpStatus, 201);
          assert.equal(recovered.event.status, 'delivered');
          assert.equal(recovered.event.replayCount, 1);
        }
        assert.ok(replayPackets.some((p) => p.kind === 'event:replayed'));
      } finally {
        unsub();
        unsubObs();
      }
    });

    // 8. Enforce 403 access-gate when TARGET microservice is disabled for one client (zero sibling bleed)
    await test('Enforces HTTP 403 TARGET_MODULE_DISABLED on Sales -> Accounting when Accounting is disabled for one client without spoiling siblings', async () => {
      const bus = new CrossModuleEventBus(true);
      let accountingSpyCalls = 0;
      const unsub = bus.subscribe('accounting', 'sales.deal.won', () => {
        accountingSpyCalls += 1;
      });

      saveClientModuleOverride({
        clientId: 'client-vanguard-retail',
        modules: { accounting: { enabled: false } },
        actorUid: 'unit-superadmin',
      });

      try {
        const blocked = await bus.publish({
          tenantId: 'client-vanguard-retail',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Enterprise Deal Won — Blocked Target Test',
          payload: { amount: 320000, currency: 'INR' },
          actorUid: 'sales-rep',
        });

        assert.equal(blocked.ok, false);
        if (!blocked.ok) {
          assert.equal(blocked.httpStatus, 403);
          assert.equal(blocked.code, 'TARGET_MODULE_DISABLED');
          assert.equal(blocked.event.status, 'blocked_target_disabled');
        }
        assert.equal(accountingSpyCalls, 0);
        assert.ok(
          bus.listDeadLetters('client-vanguard-retail').some((e) => e.id === blocked.event.id)
        );

        // Allowed for sibling client under the same agency
        const siblingOk = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Sibling Workspace Deal Won — Should Deliver',
          payload: { amount: 88000, currency: 'INR' },
          actorUid: 'sales-rep',
        });
        assert.equal(siblingOk.ok, true);
        assert.equal(accountingSpyCalls, 1);

        // Re-enable Accounting for Vanguard Retail & replay blocked event
        resetClientModuleOverride({
          clientId: 'client-vanguard-retail',
          actorUid: 'unit-superadmin',
        });

        const replayed = await bus.replayDeadLetterEvent(
          'client-vanguard-retail',
          blocked.event.id,
          'unit-superadmin'
        );
        assert.equal(replayed.ok, true);
        assert.equal(accountingSpyCalls, 2);
      } finally {
        unsub();
        resetClientModuleOverride({
          clientId: 'client-vanguard-retail',
          actorUid: 'unit-cleanup',
        });
      }
    });

    // 9. Enforce 403 access-gate when SOURCE microservice is locked off by Agency ceiling
    await test('Enforces HTTP 403 SOURCE_MODULE_DISABLED when source module is disabled at Agency ceiling while sparing other agencies', async () => {
      const bus = new CrossModuleEventBus(true);
      const nextModules = JSON.parse(JSON.stringify(origApexPolicy.modules));
      nextModules.sales.enabled = false;
      for (const k of Object.keys(nextModules.sales.submodules)) {
        nextModules.sales.submodules[k] = false;
      }

      saveAgencyModulePolicy({
        agencyId: 'agency-apex',
        modules: nextModules,
        actorUid: 'unit-superadmin',
      });

      try {
        const apexBlocked = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Blocked by Agency Apex Sales Ceiling',
          actorUid: 'sales-rep',
        });
        assert.equal(apexBlocked.ok, false);
        if (!apexBlocked.ok) {
          assert.equal(apexBlocked.httpStatus, 403);
          assert.equal(apexBlocked.code, 'SOURCE_MODULE_DISABLED');
        }

        const meridianOk = await bus.publish({
          tenantId: 'client-meridian-studio',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Meridian Agency Deal Won — Unaffected by Apex Ceiling',
          payload: { amount: 150000, currency: 'INR' },
          actorUid: 'meridian-rep',
        });
        assert.equal(meridianOk.ok, true);
      } finally {
        saveAgencyModulePolicy({
          agencyId: 'agency-apex',
          modules: origApexPolicy.modules,
          actorUid: 'unit-cleanup',
        });
      }
    });

    // 10. Idempotency deduplication + Reactive SSE / UI integration contracts
    await test('Deduplicates repeated idempotencyKey events and satisfies reactive SSE + UI contracts', async () => {
      const bus = new CrossModuleEventBus(true);
      let callCount = 0;
      const unsub = bus.subscribe('accounting', 'sales.deal.won', () => {
        callCount += 1;
      });

      try {
        const key = `idem-sales-${Date.now()}`;
        const first = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Idempotent Deal INV-100',
          idempotencyKey: key,
          actorUid: 'unit-runner',
        });
        const second = await bus.publish({
          tenantId: 'default-workspace',
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: 'Idempotent Deal INV-100',
          idempotencyKey: key,
          actorUid: 'unit-runner',
        });

        assert.equal(first.ok, true);
        assert.equal(second.ok, true);
        if (first.ok && second.ok) {
          assert.equal(first.deduplicated, false);
          assert.equal(second.deduplicated, true);
          assert.equal(second.httpStatus, 200);
          assert.equal(second.event.id, first.event.id);
        }
        assert.equal(callCount, 1);
      } finally {
        unsub();
      }

      // Verify full-stack SSE, GovernanceMatrix, and BlueprintModuleWorkspace contracts
      assert.equal(BLUEPRINT_32_MODULES.length, 32);
      const routerSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'server/services/moduleGatewayRouter.ts'),
        'utf-8'
      );
      assert.ok(routerSrc.includes("'/platform/event-bus/stream'"));
      assert.ok(routerSrc.includes('crossModuleEventBus.syncRecordChange'));

      const gmSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/GovernanceMatrix.tsx'),
        'utf-8'
      );
      assert.ok(gmSrc.includes('useCrossModuleEventStream'));
      assert.ok(gmSrc.includes('governance-matrix-event-monitor'));
      assert.ok(gmSrc.includes('/api/services/platform/event-bus/replay/'));

      const wsSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/modules/BlueprintModuleWorkspace.tsx'),
        'utf-8'
      );
      assert.ok(wsSrc.includes('useCrossModuleEventStream'));
      assert.ok(wsSrc.includes('workspace-event-bus-status'));
    });

    // 11. Persistent GBP Review Management lifecycle + Cross-Module Event Bus handoffs
    await test('Persists GBP reviews, applies auto-reply rules, supports publish/edit/delete replies, and executes CRM/Support/CMS handoffs', async () => {
      assert.ok(
        SPLIT_OWNERSHIP_EVENT_ROUTES.length >= 25,
        `Expected expanded universal routes (>=25), got ${SPLIT_OWNERSHIP_EVENT_ROUTES.length}`
      );

      // Create a 5-star review (should auto-reply via 5-star rule and sync to Reviews)
      const positiveCreated = await createGbpReviewRecord({
        tenantId: 'default-workspace',
        locationId: 'gbp-unit-loc-1',
        locationName: 'Downtown Flagship Clinic & Care',
        platformSource: 'Google Maps',
        reviewerName: 'Neha Deshmukh',
        starRating: 5,
        comment: 'Fast appointment check-in, clean facility, and very friendly staff!',
        language: 'English',
        actorUid: 'gbp-unit-test',
      });
      assert.equal(positiveCreated.review.replyStatus, 'auto_replied');
      assert.ok(positiveCreated.review.publishedReply?.includes('Neha Deshmukh'));
      assert.ok(
        positiveCreated.crossModuleEvents.some(
          (e) => e.targetModule === 'reviews' && e.eventType === 'gbp.review.synced' && e.ok
        )
      );

      // Promote 5-star review to CMS Testimonials & link reviewer to CRM
      const cmsHandoff = await dispatchGbpReviewCrossModuleHandoff({
        tenantId: 'default-workspace',
        reviewId: positiveCreated.review.id,
        action: 'promote_cms',
        actorUid: 'gbp-unit-test',
      });
      assert.equal(cmsHandoff.ok, true);
      if (cmsHandoff.ok) {
        assert.ok(cmsHandoff.review.linkedEntities?.cmsTestimonialId);
        assert.equal(cmsHandoff.event.targetModule, 'cms');
      }

      const crmHandoff = await dispatchGbpReviewCrossModuleHandoff({
        tenantId: 'default-workspace',
        reviewId: positiveCreated.review.id,
        action: 'link_crm',
        actorUid: 'gbp-unit-test',
      });
      assert.equal(crmHandoff.ok, true);
      if (crmHandoff.ok) {
        assert.ok(crmHandoff.review.linkedEntities?.crmRecordId);
        assert.equal(crmHandoff.event.targetModule, 'crm');
      }

      // Create a 1-star critical review (must queue for human approval & alert Notifications)
      const criticalCreated = await createGbpReviewRecord({
        tenantId: 'default-workspace',
        locationId: 'gbp-unit-loc-1',
        locationName: 'Downtown Flagship Clinic & Care',
        platformSource: 'Google Search',
        reviewerName: 'Arjun Malhotra',
        starRating: 1,
        comment: 'Long wait time and rude front desk response when asking about billing delay.',
        language: 'English',
        actorUid: 'gbp-unit-test',
      });
      assert.equal(criticalCreated.review.replyStatus, 'queued_approval');
      assert.equal(criticalCreated.review.escalated, true);
      assert.ok(
        criticalCreated.crossModuleEvents.some(
          (e) =>
            e.targetModule === 'notifications' &&
            e.eventType === 'gbp.review.critical_alert' &&
            e.ok
        )
      );

      // Publish owner reply, edit it, and then delete it cleanly with full audit history
      const pubRes = await publishOrEditGbpReviewReply({
        tenantId: 'default-workspace',
        reviewId: criticalCreated.review.id,
        replyText: 'Dear Arjun, we apologize for the wait and billing confusion. Our manager will call you today.',
        actorUid: 'ops-manager',
      });
      assert.ok(pubRes);
      assert.equal(pubRes?.action, 'published');
      assert.equal(pubRes?.review.replyStatus, 'manual_replied');

      const editRes = await publishOrEditGbpReviewReply({
        tenantId: 'default-workspace',
        reviewId: criticalCreated.review.id,
        replyText: 'Dear Arjun, we sincerely apologize for the wait. Our manager reached out and waived the late fee.',
        actorUid: 'ops-manager',
      });
      assert.equal(editRes?.action, 'edited');
      assert.equal(editRes?.review.replyHistory?.length, 2);

      const deletedReply = deleteGbpReviewReply({
        tenantId: 'default-workspace',
        reviewId: criticalCreated.review.id,
        actorUid: 'ops-manager',
      });
      assert.equal(deletedReply?.replyStatus, 'pending');
      assert.equal(deletedReply?.publishedReply, undefined);
      assert.equal(deletedReply?.replyHistory?.length, 3);

      // Escalate 1-star review to Support ticketing
      const supportHandoff = await dispatchGbpReviewCrossModuleHandoff({
        tenantId: 'default-workspace',
        reviewId: criticalCreated.review.id,
        action: 'escalate_support',
        actorUid: 'ops-manager',
      });
      assert.equal(supportHandoff.ok, true);
      if (supportHandoff.ok) {
        assert.ok(supportHandoff.review.linkedEntities?.supportTicketId);
        assert.equal(supportHandoff.event.targetModule, 'support');
      }

      const { reviews: seededReviews } = ensureGbpReviewSeeded('default-workspace');
      const analytics = computeGbpReviewAnalytics(seededReviews);
      assert.ok(analytics.totalReviews >= 2);
      assert.ok(analytics.avgRating > 0 && analytics.avgRating <= 5);
    });

    // 12. Enforce HTTP 403 entitlement gating on GBP cross-module handoffs with zero sibling bleed
    await test('Enforces HTTP 403 on GBP -> Support escalation when Support is disabled for one client without affecting siblings', async () => {
      const reviewOnVanguard = await createGbpReviewRecord({
        tenantId: 'client-vanguard-retail',
        locationId: 'gbp-vanguard-1',
        locationName: 'Vanguard Main Store',
        reviewerName: 'Ritu Verma',
        starRating: 2,
        comment: 'Item exchange took longer than promised.',
        actorUid: 'vanguard-ops',
      });

      saveClientModuleOverride({
        clientId: 'client-vanguard-retail',
        modules: { support: { enabled: false } },
        actorUid: 'unit-superadmin',
      });

      try {
        const blockedSupport = await dispatchGbpReviewCrossModuleHandoff({
          tenantId: 'client-vanguard-retail',
          reviewId: reviewOnVanguard.review.id,
          action: 'escalate_support',
          actorUid: 'vanguard-ops',
        });
        assert.equal(blockedSupport.ok, false);
        if (!blockedSupport.ok) {
          assert.equal(blockedSupport.httpStatus, 403);
          assert.equal(blockedSupport.code, 'TARGET_MODULE_DISABLED');
        }

        // Verify CRM link on same client still works when only Support is disabled
        const crmStillOpen = await dispatchGbpReviewCrossModuleHandoff({
          tenantId: 'client-vanguard-retail',
          reviewId: reviewOnVanguard.review.id,
          action: 'link_crm',
          actorUid: 'vanguard-ops',
        });
        assert.equal(crmStillOpen.ok, true);
      } finally {
        resetClientModuleOverride({
          clientId: 'client-vanguard-retail',
          actorUid: 'unit-cleanup',
        });
      }
    });
  } finally {
    saveAgencyModulePolicy({
      agencyId: 'agency-apex',
      modules: origApexPolicy.modules,
      actorUid: 'unit-cleanup',
    });
    resetClientModuleOverride({
      clientId: 'client-vanguard-retail',
      actorUid: 'unit-cleanup',
    });
  }

  console.log(`\nALL ${passed} REACTIVE CROSS-MODULE EVENT BUS & DATA SYNC UNIT TESTS PASSED.`);
}

runEventBusUnitTests()
  .then(async () => {
    await persistence.shutdown();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('EVENT BUS UNIT TEST FAILURE:', err);
    await persistence.shutdown();
    process.exit(1);
  });
