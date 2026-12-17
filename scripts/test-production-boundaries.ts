import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac, generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import { createPlatformApp } from '../server';
import { persistence } from '../server/persistence';
import { getFirebaseAppletConfig } from '../server/security';
import { receivePurchaseOrderGoods } from '../server/erpOperations';
import { executeGovernedCapability } from '../server/capabilities';
import { issueServiceToken } from '../server/infrastructure/serviceAuth';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) =>
  typeof input === 'string' && input.includes('robot/v1/metadata/x509/securetoken')
    ? Promise.resolve(Response.json({ 'audit-key': publicKey.export({ format: 'pem', type: 'spki' }) }))
    : realFetch(input, init);

function bearer(tenantId: string, role: string) {
  const now = Math.floor(Date.now() / 1000);
  const project = getFirebaseAppletConfig().projectId;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = encode({ alg: 'RS256', kid: 'audit-key' }) + '.' + encode({
    sub: 'boundary-user', email: 'boundary@example.invalid', email_verified: true,
    role, tenant_id: tenantId, aud: project, iss: 'https://securetoken.google.com/' + project,
    iat: now - 1, auth_time: now - 1, exp: now + 600,
  });
  return 'Bearer ' + unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url');
}

const app = await createPlatformApp();
const server = http.createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address() as import('node:net').AddressInfo;
const base = 'http://127.0.0.1:' + address.port;
try {
  const read = (path: string, role = 'staff', tenant = 'boundary-a', extra: Record<string,string> = {}) =>
    fetch(base + path, { headers: { authorization: bearer(tenant, role), ...extra } });
  assert.equal((await read('/api/auth/session', 'staff', 'boundary-a', { 'x-tenant-id': 'boundary-b' })).status, 401);
  const session = await read('/api/v1/auth/session');
  assert.equal(session.status, 200);
  assert.equal((await session.json()).user.tenantId, 'boundary-a');
  for (const route of ['/api/hrms/employees', '/api/v1/HRMS/employees/', '/api/platform/backups', '/api/finance/invoices']) {
    assert.equal((await read(route)).status, 403, route);
    assert.equal((await read(route, 'agency')).status, 403, route);
  }
  assert.equal((await fetch(base + '/api/hrms/terminals/webhook', { method: 'POST',
    headers: { 'x-terminal-secret': 'SUC-BIO-TERM-2026' } })).status, 403);
  const wrongAudience = issueServiceToken({ callerModuleId: 'audit', targetModuleId: 'crm', tenantId: 'boundary-a', scopes: ['read'] });
  assert.equal((await fetch(base + '/api/auth/session', { headers: { 'x-service-token': wrongAudience } })).status, 403);
  assert.equal((await read('/api/health', 'staff', 'boundary-a', { 'x-tenant-id': 'boundary-b' })).status, 200);
  assert.equal((await fetch(base + '/api/orders/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' })).status, 400);
  assert.equal((await fetch(base + '/api/orders/checkout', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: 'x'.repeat(4 * 1024 * 1024) }) })).status, 413);

  const adjustment = { itemIdOrSku: 'isolated-product', titleFallback: 'Isolated item', unitPriceINRFallback: 120,
    deltaQuantity: 5, movementType: 'manual_in' as const, sourceRefId: 'audit', actorUid: 'audit' };
  persistence.adjustCatalogStock({ ...adjustment, tenantId: 'boundary-a' });
  assert.equal(persistence.resolveCatalogItem('isolated-product', 'boundary-b'), null);
  const before = persistence.resolveCatalogItem('isolated-product', 'boundary-a')!.stock;
  assert.throws(() => persistence.transaction(() => {
    persistence.adjustCatalogStock({ ...adjustment, tenantId: 'boundary-a', deltaQuantity: -2 });
    throw new Error('simulated financial failure');
  }));
  assert.equal(persistence.resolveCatalogItem('isolated-product', 'boundary-a')!.stock, before);
  assert.ok(fs.existsSync(process.env.SUCCEZO_WAL_PATH!));
  const saved = JSON.parse(fs.readFileSync(process.env.SUCCEZO_WAL_PATH!, 'utf8'));
  assert.equal(saved.tenantCatalogs['boundary-a']['isolated-product'].stock, 5);
  persistence.upsertInTenant('purchaseOrders', {
    id: 'partial-order', tenantId: 'boundary-a', poNumber: 'PO-PARTIAL', status: 'ordered',
    supplierName: 'Fixture vendor', items: [{ sku: 'receipt-item', title: 'Received item', quantity: 10, unitCostINR: 100 }],
  });
  const receipt = { tenantId: 'boundary-a', poId: 'partial-order', actorUid: 'audit', grnReference: 'GRN-ONE', receivedQuantities: { 'receipt-item': 4 } };
  assert.equal(receivePurchaseOrderGoods(receipt).purchaseOrder.status, 'partially_received');
  assert.throws(() => receivePurchaseOrderGoods(receipt));
  assert.throws(() => receivePurchaseOrderGoods({ ...receipt, grnReference: 'GRN-OVER', receivedQuantities: { 'receipt-item': 7 } }));
  assert.equal(persistence.resolveCatalogItem('receipt-item', 'boundary-a')!.stock, 4);
  assert.equal(receivePurchaseOrderGoods({ ...receipt, grnReference: 'GRN-TWO', receivedQuantities: { 'receipt-item': 6 } }).purchaseOrder.status, 'received');
  assert.equal(persistence.resolveCatalogItem('receipt-item', 'boundary-a')!.stock, 10);
  const wal = process.env.SUCCEZO_WAL_PATH!;
  fs.renameSync(wal, wal + '.previous');
  fs.mkdirSync(wal);
  try {
    assert.throws(() => persistence.adjustCatalogStock({ ...adjustment, tenantId: 'boundary-a', deltaQuantity: -1 }));
    assert.equal(persistence.resolveCatalogItem('isolated-product', 'boundary-a')!.stock, before);
  } finally {
    fs.rmdirSync(wal);
    fs.renameSync(wal + '.previous', wal);
  }

  let executions = 0;
  const invocation = { tenantId: 'default-workspace', actorUid: 'audit', actorRole: 'admin' as const,
    actorType: 'human' as const, idempotencyKey: 'concurrent-boundary', requestHash: 'payload-a' };
  const calls = await Promise.all(Array.from({ length: 12 }, () =>
    executeGovernedCapability('pos.sale.complete', invocation, async () => {
      executions++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { saleId: 'one-sale' };
    })));
  assert.equal(executions, 1);
  assert.ok(calls.every((result) => result.ok));
  const reused = await executeGovernedCapability('pos.sale.complete', { ...invocation, requestHash: 'different' }, () => ({}));
  assert.equal(reused.ok, false);
  if (!reused.ok) assert.equal(reused.httpStatus, 409);

  process.env.RAZORPAY_WEBHOOK_SECRET = 'fixture-signing-secret';
  const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'one-payment', amount: 12000 } } } });
  const signature = createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
  const notify = (event: string) => fetch(base + '/api/webhooks/razorpay', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': signature,
      'x-razorpay-event-id': event, 'x-tenant-id': 'boundary-a' }, body: raw,
  });
  assert.equal((await notify('arbitrary-first')).status, 200);
  assert.equal((await (await notify('arbitrary-second')).json()).duplicateReplay, true);
  assert.equal(persistence.listByTenant<any>('outbox', 'default-workspace')
    .filter((event) => event.eventType === 'payment.webhook.verified').length, 1);
  console.log('Production boundary checks passed for signed workspace claims, role policy, service audience, parser errors, catalog isolation, durable commits and rollback.');
} finally {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  globalThis.fetch = realFetch;
  await persistence.shutdown();
}
