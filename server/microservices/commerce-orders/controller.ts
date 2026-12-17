import crypto from "crypto";
import { Router } from "express";
import { persistence } from "../../persistence";
import { executeGovernedCapability } from "../../capabilities";
import { verifyHmacSha256Signature } from "../../security";
import { initializeIndianGatewayOrder } from "../../integrations";
import {
  recomputeAuthoritativeCatalogCheckout,
  recomputeMixedCartCheckout,
} from "../../accounting";
import { executePosSaleSettlement, issuePersistentInvoice } from "../../erpOperations";
import {
  clampFiniteNumber,
  isValidEmail,
  isValidPincodeOrZip,
  sanitizeTrimmedString,
} from "../../../src/utils/fieldValidation";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createCommerceOrdersService } from "./service";

export function createCommerceOrdersController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createCommerceOrdersService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
router.post('/webhooks/razorpay', (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret) {
    return res.status(503).json({
      verified: false,
      status: 'BLOCKED_MISSING_WEBHOOK_SECRET',
      error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
    });
  }
  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawBody = (req as any).rawBody || JSON.stringify(req.body || {});
  if (!verifyHmacSha256Signature(rawBody, signature, secret, 'hex')) {
    return res.status(401).json({ verified: false, error: 'Invalid webhook HMAC signature.' });
  }
  const eventId = crypto.createHash('sha256').update(rawBody).digest('hex');
  const tenantId = 'default-workspace';
  if (eventId) {
    const cached = persistence.checkIdempotency(tenantId, 'razorpay_webhook', eventId);
    if (cached) {
      return res.status(200).json({ verified: true, duplicateReplay: true, ...((cached.body as object) || {}) });
    }
  }
  const paymentEntity = req.body?.payload?.payment?.entity || {};
  const responseBody = {
    verified: true,
    event: req.body?.event || 'payment.captured',
    paymentId: paymentEntity.id || null,
    orderId: paymentEntity.order_id || null,
    amountINR: paymentEntity.amount ? Number(paymentEntity.amount) / 100 : 0,
    processedAt: new Date().toISOString(),
  };
  persistence.transaction(() => {
    if (eventId) {
      persistence.saveIdempotency(tenantId, 'razorpay_webhook', eventId, 200, responseBody);
    }
    persistence.enqueueOutboxEvent(tenantId, 'payment.webhook.verified', 'payment', String(paymentEntity.id || eventId || 'unknown'), responseBody);
  });
  return res.json(responseBody);
});

// Generic Signed Webhook Listener (for IntegrationHub & Third-Party Gateways)
router.post('/webhooks/listener', (req, res) => {
  const secret = process.env.WEBHOOK_SIGNING_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret) {
    return res.status(503).json({
      verified: false,
      status: 'BLOCKED_MISSING_WEBHOOK_SECRET',
      error: 'WEBHOOK_SIGNING_SECRET is not configured on the server.',
    });
  }
  const signature = String(req.headers['x-webhook-signature'] || req.headers['x-razorpay-signature'] || '');
  const rawBody = (req as any).rawBody || JSON.stringify(req.body || {});
  if (!verifyHmacSha256Signature(rawBody, signature, secret, 'hex')) {
    return res.status(401).json({ verified: false, error: 'Invalid webhook HMAC signature.' });
  }
  const tenantId = 'default-workspace';
  const eventType = String(req.body?.event || req.headers['x-webhook-event'] || 'webhook.received');
  const key = crypto.createHash('sha256').update(rawBody).digest('hex');
  const cached = persistence.checkIdempotency(tenantId, 'generic.webhook', key);
  if (cached) return res.json({ ...(cached.body as object), duplicateReplay: true });
  const response = persistence.transaction(() => {
    const evt = persistence.enqueueOutboxEvent(tenantId, eventType, 'webhook', key, req.body || {});
    const body = { verified: true, event: eventType, id: evt.id, receivedAt: new Date().toISOString() };
    persistence.saveIdempotency(tenantId, 'generic.webhook', key, 200, body);
    return body;
  });
  return res.json(response);
});

router.post('/orders/checkout', (req, res) => {
  try {
    const {
      items,
      clientName,
      clientEmail,
      paymentMethod,
      shippingAddress,
      shippingPincode,
      discountCode,
      discountPercent,
    } = req.body || {};
    const tenantId = 'default-workspace';
    const cleanClientName = sanitizeTrimmedString(clientName, 120);
    const cleanClientEmail = sanitizeTrimmedString(clientEmail, 150);
    const cleanShippingAddress = sanitizeTrimmedString(shippingAddress, 300);
    const cleanPincode = sanitizeTrimmedString(shippingPincode, 12);

    if (!cleanClientName || !cleanClientEmail) {
      return res.status(400).json({ error: 'Client name and email are required.' });
    }
    if (!isValidEmail(cleanClientEmail)) {
      return res.status(400).json({ error: 'Valid client email address is required.' });
    }
    if (cleanPincode && !isValidPincodeOrZip(cleanPincode)) {
      return res.status(400).json({ error: 'Invalid shipping postal / PIN code format.' });
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({ error: 'Order must contain at least one line item.' });
    }
    if (
      discountPercent !== undefined &&
      discountPercent !== null &&
      discountPercent !== '' &&
      !Number.isFinite(Number(discountPercent))
    ) {
      return res.status(400).json({ error: 'Discount percentage must be a valid finite number.' });
    }

    // Recompute prices server-side per line item: catalog SKUs always enforce authoritative server price even in mixed carts
    const checkoutResult = recomputeMixedCartCheckout(items, (pid) => persistence.resolveCatalogItem(pid, tenantId));
    if (!checkoutResult.allCatalogVerified) return res.status(400).json({ error: 'Every checkout line must reference an available catalog item.' });
    const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const subtotalINR = checkoutResult.subtotalINR;
    const gstINR = checkoutResult.gstINR;
    const totalINR = checkoutResult.totalINR;

    // Server-side loyalty voucher discount cap (max 25% unless superadmin)
    const requestedPct = 0;
    const cleanDiscountCode = sanitizeTrimmedString(discountCode, 40);
    const appliedPct = cleanDiscountCode && requestedPct > 0 ? requestedPct : 0;
    const discountINR = appliedPct > 0 ? Number(((totalINR * appliedPct) / 100).toFixed(2)) : 0;
    const finalTotalINR = Number(Math.max(0, totalINR - discountINR).toFixed(2));

    const persistedOrder = persistence.upsertInTenant('orders', {
      id: `ord-${crypto.randomBytes(5).toString('hex')}`,
      tenantId,
      orderNumber,
      clientName: cleanClientName,
      clientEmail: cleanClientEmail,
      subtotalINR,
      gstINR,
      discountCode: cleanDiscountCode || undefined,
      discountINR,
      recomputedTotal: finalTotalINR,
      currency: 'INR',
      status: 'pending',
      paymentMethod: sanitizeTrimmedString(paymentMethod, 32, 'upi_qr'),
      shippingAddress: cleanShippingAddress,
      shippingPincode: cleanPincode || undefined,
      itemsSnapshot: checkoutResult.verifiedItems,
    });

    persistence.enqueueOutboxEvent(tenantId, 'order.draft.created', 'order', persistedOrder.id, {
      orderNumber,
      totalINR: finalTotalINR,
      discountCode: cleanDiscountCode || null,
    });

    return res.json({
      success: true,
      orderId: persistedOrder.id,
      orderNumber,
      subtotalINR,
      gstINR,
      discountINR,
      total: finalTotalINR,
      recomputedTotal: finalTotalINR,
      authoritativeCatalogPricing: checkoutResult.allCatalogVerified,
      authoritativeCatalogItemCount: checkoutResult.authoritativeCatalogItemCount,
      currency: 'INR',
      paymentMethod: sanitizeTrimmedString(paymentMethod, 32, 'upi_qr'),
      shippingAddress: cleanShippingAddress,
      validatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Invalid checkout payload.' });
  }
});

router.post('/payments/indian-gateway/init', async (req, res) => {
  try {
    const result = await initializeIndianGatewayOrder(req.body || {});
    return res.status(result.httpStatus).json(result.body);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to initialize Indian payment gateway.' });
  }
});

// 8. Google & Microsoft Workspace Calendar Synchronization (Honest OAuth Token Check)
router.get('/pos/shifts', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    shifts: persistence.listByTenant('posShifts', tenantId),
  });
});

router.post('/pos/shifts', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'pos.shift.manage',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const { action = 'open', shiftId, openingCashINR = 0, countedCashINR = 0, notes = '' } = req.body || {};
      if (action === 'close') {
        if (!shiftId) throw new Error('shiftId is required to close a shift.');
        const existing = persistence.getInTenant('posShifts', tenantId, shiftId);
        if (!existing) throw new Error('Shift not found.');
        const expectedCash = Number((Number(existing.openingCashINR || 0) + Number(existing.cashSalesINR || 0)).toFixed(2));
        const counted = Number(countedCashINR);
        if (!Number.isFinite(counted) || counted < 0) {
          throw new Error('Counted cash amount must be a valid non-negative number.');
        }
        const varianceINR = Number((counted - expectedCash).toFixed(2));
        const closed = persistence.upsertInTenant('posShifts', {
          ...existing,
          status: 'closed',
          expectedCashINR: expectedCash,
          countedCashINR: Number(counted.toFixed(2)),
          varianceINR,
          closedAt: new Date().toISOString(),
          closedBy: req.auth?.uid || 'staff',
          notes: sanitizeTrimmedString(notes || existing.notes, 400),
        });
        return { success: true, shift: closed };
      }

      const openExisting = persistence.listByTenant('posShifts', tenantId).find((s) => s.status === 'open');
      if (openExisting) {
        return { success: true, shift: openExisting, alreadyOpen: true };
      }
      const parsedOpeningCash = Number(openingCashINR);
      if (!Number.isFinite(parsedOpeningCash) || parsedOpeningCash < 0) {
        throw new Error('Opening cash drawer balance must be a valid non-negative number.');
      }
      const created = persistence.upsertInTenant('posShifts', {
        id: `shift-${Date.now().toString(36)}`,
        tenantId,
        status: 'open',
        openedBy: req.auth?.email || req.auth?.uid || 'Cashier',
        openedAt: new Date().toISOString(),
        openingCashINR: Number(parsedOpeningCash.toFixed(2)),
        salesCount: 0,
        totalSalesINR: 0,
        cashSalesINR: 0,
        digitalSalesINR: 0,
        notes: sanitizeTrimmedString(notes, 400),
      });
      return { success: true, shift: created };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.post('/pos/sales', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const idempotencyKey =
    typeof req.headers['idempotency-key'] === 'string'
      ? req.headers['idempotency-key']
      : req.body?.idempotencyKey;

  const result = await executeGovernedCapability(
    'pos.sale.complete',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
      idempotencyKey,
      requestHash: crypto.createHash('sha256').update(JSON.stringify([req.auth?.uid, req.body])).digest('hex'),
    },
    () => {
      const { shiftId, customerName = 'Walk-in Client', customerPhone, customerEmail, paymentMethod = 'upi', interState, discountPercent, notes, items } =
        req.body || {};
      const settled = executePosSaleSettlement({
        tenantId,
        actorUid: req.auth?.uid || 'staff',
        shiftId,
        customerName: String(customerName),
        customerPhone,
        customerEmail,
        paymentMethod,
        interState: Boolean(interState),
        discountPercent: Number(discountPercent || 0),
        notes,
        items: Array.isArray(items) ? items : [],
      });
      persistence.enqueueOutboxEvent(tenantId, 'pos.sale.completed', 'invoice', settled.invoice.id, {
        posOrderNumber: settled.posOrderNumber,
        totalINR: settled.totalINR,
      });
      return { success: true, ...settled };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

// 23c. Procurement P2P (Purchase Orders -> Goods Receipt Note GRN -> Payable Journal)
router.get('/sales/pipeline', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    quotes: persistence.listByTenant('salesQuotes', tenantId),
    orders: persistence.listByTenant('salesOrders', tenantId),
    challans: persistence.listByTenant('deliveryChallans', tenantId),
  });
});

router.post('/sales/quotes', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  if (!body.clientName || !Array.isArray(body.items) || body.items.length === 0) {
    return res.status(400).json({ error: 'clientName and at least one line item are required.' });
  }
  let subtotalINR = 0;
  let gstAmountINR = 0;
  const items = body.items.map((it: any) => {
    const qty = Math.max(1, Number(it.quantity || 1));
    const price = Math.max(0, Number(it.unitPriceINR || 0));
    const gstPct = Math.max(0, Number(it.gstRatePercent ?? 18));
    const lineTotal = qty * price;
    subtotalINR += lineTotal;
    gstAmountINR += (lineTotal * gstPct) / 100;
    return {
      sku: String(it.sku || 'SKU-SVC'),
      title: String(it.title || 'Line Item'),
      quantity: qty,
      unitPriceINR: price,
      gstRatePercent: gstPct,
      lineTotalINR: Number(lineTotal.toFixed(2)),
    };
  });
  const quote = persistence.upsertInTenant('salesQuotes', {
    id: `sq-${crypto.randomBytes(4).toString('hex')}`,
    tenantId,
    quoteNumber: `SQ-${Date.now().toString().slice(-5)}`,
    clientName: String(body.clientName),
    clientEmail: String(body.clientEmail || ''),
    validUntil: body.validUntil || new Date(Date.now() + 14 * 86400_000).toISOString().split('T')[0],
    status: 'sent',
    items,
    subtotalINR: Number(subtotalINR.toFixed(2)),
    gstAmountINR: Number(gstAmountINR.toFixed(2)),
    totalINR: Number((subtotalINR + gstAmountINR).toFixed(2)),
  });
  return res.json({ success: true, quote });
});

router.post('/sales/quotes/:id/convert-order', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const quote = persistence.getInTenant<any>('salesQuotes', tenantId, req.params.id);
  if (!quote) return res.status(404).json({ error: 'Sales quote not found.' });
  const order = persistence.upsertInTenant('salesOrders', {
    id: `so-${crypto.randomBytes(4).toString('hex')}`,
    tenantId,
    orderNumber: `SO-${Date.now().toString().slice(-5)}`,
    sourceQuoteId: quote.id,
    clientName: quote.clientName,
    clientEmail: quote.clientEmail || '',
    deliveryDate: req.body?.deliveryDate || new Date(Date.now() + 7 * 86400_000).toISOString().split('T')[0],
    status: 'confirmed',
    items: quote.items || [],
    subtotalINR: quote.subtotalINR,
    gstAmountINR: quote.gstAmountINR,
    totalINR: quote.totalINR,
  });
  persistence.upsertInTenant('salesQuotes', {
    ...quote,
    status: 'converted',
    convertedSalesOrderId: order.id,
  });
  return res.json({ success: true, salesOrder: order });
});

router.post('/sales/orders/:id/dispatch-challan', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const order = persistence.getInTenant<any>('salesOrders', tenantId, req.params.id);
  if (!order) return res.status(404).json({ error: 'Sales order not found.' });
  const challan = persistence.upsertInTenant('deliveryChallans', {
    id: `dc-${crypto.randomBytes(4).toString('hex')}`,
    tenantId,
    challanNumber: `DC-${Date.now().toString().slice(-5)}`,
    sourceOrderId: order.id,
    orderNumber: order.orderNumber,
    clientName: order.clientName,
    vehicleNumber: String(req.body?.vehicleNumber || 'MH-01-SZ-4092'),
    transporterName: String(req.body?.transporterName || 'Succezo Express Fleet'),
    dispatchedAt: new Date().toISOString(),
    status: 'dispatched',
    items: order.items || [],
    totalINR: order.totalINR,
  });
  persistence.upsertInTenant('salesOrders', {
    ...order,
    status: 'dispatched',
    convertedChallanId: challan.id,
  });
  return res.json({ success: true, challan });
});

router.post('/sales/orders/:id/convert-invoice', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const order = persistence.getInTenant<any>('salesOrders', tenantId, req.params.id);
  if (!order) return res.status(404).json({ error: 'Sales order not found.' });
  const issued = issuePersistentInvoice({
    tenantId,
    actorUid: req.auth?.uid || 'staff',
    clientName: order.clientName,
    clientEmail: order.clientEmail,
    notes: `Converted from Sales Order ${order.orderNumber}`,
    items: (order.items || []).map((it: any) => ({
      description: `${it.sku} · ${it.title}`,
      quantity: it.quantity,
      unitPriceINR: it.unitPriceINR,
      taxRatePercent: it.gstRatePercent,
    })),
  });
  persistence.upsertInTenant('salesOrders', {
    ...order,
    status: 'invoiced',
    convertedInvoiceNumber: issued.invoice.invoiceNumber,
  });
  return res.json({ success: true, ...issued });
});

  return router;
}
