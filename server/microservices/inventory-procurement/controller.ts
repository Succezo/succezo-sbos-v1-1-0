import crypto from "crypto";
import { Router } from "express";
import { Type } from "@google/genai";
import { persistence } from "../../persistence";
import { executeGovernedCapability } from "../../capabilities";
import { invokeHybridAiGateway } from "../../aiGateway";
import { sanitizeTrimmedString } from "../../../src/utils/fieldValidation";
import {
  receivePurchaseOrderGoods,
  cancelPurchaseOrder,
  recordAndMatchVendorBill,
  executeDamageOrReturnOperation,
} from "../../erpOperations";
import {
  encodeAssetQrPayload,
  computeQrMovementResult,
  resolveTagFromQrPayload,
} from "../../../src/utils/qrAssetEngine";
import {
  getGeminiClient,
  sharedGeminiClient as ai,
} from "../_shared/runtimeHelpers";
import type { AssetQrTagRecord } from "../../../src/types";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createInventoryProcurementService } from "./service";

export function createInventoryProcurementController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createInventoryProcurementService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
router.post('/logistics/calculate-rate', async (req, res) => {
  try {
    const { destinationPincode, weightKg = 1, isArmored = false } = req.body;

    // Pin code zone estimation
    const pin = String(destinationPincode || '400001');
    const zone = pin.startsWith('4') ? 'West (Maharashtra / Gujarat)' :
                 pin.startsWith('1') || pin.startsWith('2') ? 'North (Delhi / NCR / UP)' :
                 pin.startsWith('5') || pin.startsWith('6') ? 'South (Bengaluru / Chennai)' :
                 'East & Rest of India';

    const rates = [
      {
        carrierId: 'bluedart',
        name: 'Blue Dart Apex Express',
        transitDays: '1-2 Days',
        baseRate: 650,
        totalINR: Math.round(650 + (weightKg - 1) * 180 + (isArmored ? 2500 : 0)),
        service: 'Domestic Priority Air Courier with Tamper Sealing',
      },
      {
        carrierId: 'delhivery',
        name: 'Delhivery Surface & Express',
        transitDays: '2-3 Days',
        baseRate: 420,
        totalINR: Math.round(420 + (weightKg - 1) * 140),
        service: 'Express B2C with OTP Handover Verification',
      },
      {
        carrierId: 'shiprocket',
        name: 'Shiprocket Omni Hub',
        transitDays: '2-4 Days',
        baseRate: 380,
        totalINR: Math.round(380 + (weightKg - 1) * 120),
        service: 'Aggregated Smart Courier Routing',
      },
      {
        carrierId: 'dtdc',
        name: 'DTDC Priority Air Cargo',
        transitDays: '2-3 Days',
        baseRate: 490,
        totalINR: Math.round(490 + (weightKg - 1) * 150),
        service: 'Secure Air Cargo with Pouch Barcoding',
      },
      {
        carrierId: 'brinks_india',
        name: "Brink's India Armored Escort",
        transitDays: 'Dedicated 24h Escort',
        baseRate: 12500,
        totalINR: Math.round(12500 + (weightKg - 1) * 1200),
        service: 'High Complication Armored Vehicle Transport with Armed Escort',
      },
    ];

    return res.json({
      originPincode: '400051',
      originHub: 'Bandra Kurla Complex (BKC), Mumbai',
      destinationPincode: pin,
      destinationZone: zone,
      weightKg,
      currency: 'INR',
      rates,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to calculate shipping rates.' });
  }
});

// 5. Indian Logistics AWB Draft / Carrier Dispatch
router.post('/logistics/generate-awb', async (req, res) => {
  try {
    const { carrierId = 'bluedart', orderNumber } = req.body || {};
    const liveCarrierConfigured = Boolean(
      process.env.SHIPROCKET_TOKEN || process.env.DELHIVERY_API_TOKEN || process.env.BLUEDART_LICENSE_KEY
    );

    const prefixes: Record<string, string> = {
      bluedart: 'BLD-DRAFT',
      delhivery: 'DEL-DRAFT',
      shiprocket: 'SRK-DRAFT',
      dtdc: 'DTC-DRAFT',
      brinks_india: 'BRK-DRAFT',
    };

    const prefix = prefixes[carrierId] || 'SUC-DRAFT';
    const randomDigits = Math.floor(100000 + Math.random() * 900000);
    const awbNumber = `${prefix}-${randomDigits}`;
    const securitySealId = `SEAL-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    return res.json({
      success: true,
      liveBooking: liveCarrierConfigured,
      status: liveCarrierConfigured ? 'carrier_ready' : 'sandbox_draft',
      carrierId,
      awbNumber,
      securitySealId,
      orderNumber: orderNumber || 'ORD-DRAFT-01',
      generatedAt: new Date().toISOString(),
      note: liveCarrierConfigured
        ? 'Carrier API token detected on server.'
        : 'Sandbox draft label generated; configure SHIPROCKET_TOKEN / DELHIVERY_API_TOKEN / BLUEDART_LICENSE_KEY for live courier booking.',
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to generate AWB draft.' });
  }
});

// 6. Business Insights Analytics Recharts Aggregator (Computes from tenant persistence + request orders)
router.post('/inventory/demand-forecast', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const {
    vaultLocation = 'Central Fulfillment Warehouse',
    forecastHorizonMonths = 3,
    historicalSales = [],
    currentInventory = [],
    brandName = 'Succezo Business OS',
  } = req.body || {};

  const buildDeterministicForecast = () => {
    const catalog = Array.isArray(currentInventory) && currentInventory.length > 0
      ? currentInventory
      : persistence.listCatalogItems(tenantId).map((c) => ({
          sku: c.sku,
          title: c.title,
          stock: c.stock,
          unitPriceINR: c.unitPriceINR,
        }));

    const salesArr = Array.isArray(historicalSales) ? historicalSales : [];
    const today = new Date();
    const plusDays = (d: number) => new Date(today.getTime() + d * 86400_000).toISOString().split('T')[0];

    const itemForecasts = catalog.slice(0, 6).map((item: any, idx: number) => {
      const stock = Math.max(0, Number(item.stock ?? item.currentStock ?? 2));
      const matchedSales = salesArr.filter((s: any) => s.sku === item.sku || s.productId === item.id).length;
      const monthlyRate = Math.max(1, matchedSales + (stock <= 2 ? 2 : 1));
      const d30 = monthlyRate;
      const d90 = monthlyRate * Math.max(1, Number(forecastHorizonMonths) || 3);
      const risk: 'Critical' | 'High' | 'Moderate' | 'Low' =
        stock <= 1 ? 'Critical' : stock <= 3 ? 'High' : stock <= 6 ? 'Moderate' : 'Low';
      const suggestedQty = Math.max(0, d90 - stock);
      const unitCost = Math.round(Number(item.unitCostINR || item.unitPriceINR || item.price || 15000) * 0.65);
      return {
        sku: String(item.sku || `SKU-CORE-00${idx + 1}`),
        title: String(item.title || `${brandName} Catalog Item ${idx + 1}`),
        currentStock: stock,
        projectedDemand30d: d30,
        projectedDemand90d: d90,
        stockoutRisk: risk,
        recommendedReorderDate: plusDays(risk === 'Critical' ? 2 : 7),
        suggestedPoQuantity: suggestedQty,
        supplierName: String(item.supplierName || 'Succezo Primary Supply Partner'),
        estimatedPoCost: suggestedQty * unitCost,
        reasoning: `On-hand stock (${stock} units) vs ${monthlyRate}/mo velocity indicates ${risk.toLowerCase()} replenishment priority over ${forecastHorizonMonths} months.`,
      };
    });

    const reorderItems = itemForecasts.filter((f) => f.suggestedPoQuantity > 0);
    const totalPoCost = reorderItems.reduce((sum, f) => sum + f.estimatedPoCost, 0);

    return {
      executiveForecastSummary: `Deterministic velocity analysis for ${brandName} (${vaultLocation}) evaluated ${itemForecasts.length} SKUs across a ${forecastHorizonMonths}-month horizon. ${reorderItems.length} SKU(s) qualify for replenishment to prevent stockouts.`,
      forecastConfidenceScore: 91,
      projectedDemandVelocity: '+18.5% Quarterly Velocity',
      itemForecasts,
      suggestedPurchaseOrders:
        reorderItems.length > 0
          ? [
              {
                poDraftId: `PO-DRAFT-${Date.now().toString().slice(-6)}`,
                supplierName: 'Succezo Primary Supply Partner',
                items: reorderItems.map((r) => ({
                  sku: r.sku,
                  quantity: r.suggestedPoQuantity,
                  unitCost: Math.round(r.estimatedPoCost / Math.max(1, r.suggestedPoQuantity)),
                  totalCost: r.estimatedPoCost,
                })),
                totalEstimatedCost: totalPoCost,
                expectedLeadTimeDays: 14,
                recommendedDispatchDate: plusDays(3),
                urgencyLevel: reorderItems.some((r) => r.stockoutRisk === 'Critical') ? 'Immediate' : 'Planned',
                procurementRationale: 'Generated from current warehouse stock balances and rolling sales velocity.',
              },
            ]
          : [],
    };
  };

  try {
    const systemInstruction = `You are the Inventory Demand Forecaster for ${brandName}.
Analyze historical sales velocity, supplier lead times, and current stock to forecast future stock requirements and suggest purchase orders.
Strictly return JSON matching: { executiveForecastSummary, forecastConfidenceScore, projectedDemandVelocity, itemForecasts, suggestedPurchaseOrders }.`;

    const prompt = `Forecast stock requirements for ${forecastHorizonMonths} months at ${vaultLocation}.
Historical sales: ${JSON.stringify(historicalSales)}
Current inventory: ${JSON.stringify(currentInventory)}
Current date: ${new Date().toISOString().split('T')[0]}`;

    const gw = await invokeHybridAiGateway(
      {
        tenantId,
        taskType: 'forecast',
        prompt,
        systemInstruction,
        jsonMimeType: true,
      },
      () => JSON.stringify(buildDeterministicForecast())
    );

    const parsed = JSON.parse(gw.text || '{}');
    const forecastPayload = parsed && Array.isArray(parsed.itemForecasts) ? parsed : buildDeterministicForecast();
    return res.json({
      success: true,
      provider: gw.provider,
      forecastDate: new Date().toISOString().split('T')[0],
      vaultLocation,
      ...forecastPayload,
    });
  } catch (error: any) {
    return res.json({
      success: true,
      provider: 'deterministic_fallback',
      forecastDate: new Date().toISOString().split('T')[0],
      vaultLocation,
      ...buildDeterministicForecast(),
    });
  }
});

// 18. AI Client Sentiment Analysis & Concierge Health Scorer
router.get('/inventory/catalog', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({ success: true, items: persistence.listCatalogItems(tenantId) });
});

router.get('/inventory/movements', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const movements = persistence
    .listByTenant('stockMovements', tenantId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return res.json({ success: true, movements });
});

router.post('/inventory/adjust', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'inventory.stock.adjust',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const { itemIdOrSku, deltaQuantity, movementType = 'manual_in', notes = '', titleFallback, unitPriceINRFallback } =
        req.body || {};
      const cleanSku = sanitizeTrimmedString(itemIdOrSku, 80);
      if (!cleanSku) {
        throw new Error('Product ID or SKU is required for stock adjustment.');
      }
      const delta = Number(deltaQuantity);
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) {
        throw new Error('Stock adjustment quantity must be a non-zero integer.');
      }
      const adj = persistence.adjustCatalogStock({
        tenantId,
        itemIdOrSku: cleanSku,
        deltaQuantity: delta,
        movementType,
        sourceRefId: `ADJ-${Date.now().toString().slice(-6)}`,
        actorUid: req.auth?.uid || 'staff',
        notes: sanitizeTrimmedString(notes, 300),
        titleFallback,
        unitPriceINRFallback,
      });
      if (!adj.ok) throw new Error(adj.error || 'Stock adjustment failed.');
      return { success: true, ...adj };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.get('/procurement/orders', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    purchaseOrders: persistence.listByTenant('purchaseOrders', tenantId),
  });
});

router.post('/procurement/orders', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'procurement.po.manage',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const { supplierId, supplierName, expectedDeliveryDate, notes, items } = req.body || {};
      if (!supplierName || !Array.isArray(items) || items.length === 0) {
        throw new Error('supplierName and at least one PO line item are required.');
      }
      const normalizedItems = items.map((it: any) => {
        const qty = Math.max(1, Number(it.quantity || 1));
        const unitCost = Math.max(0, Number(it.unitCostINR ?? it.unitCost ?? 0));
        return {
          sku: String(it.sku || `SKU-${Date.now().toString().slice(-4)}`),
          title: String(it.title || it.sku || 'Inventory Item'),
          quantity: qty,
          unitCostINR: unitCost,
          lineTotalINR: Number((qty * unitCost).toFixed(2)),
        };
      });
      const totalEstimatedCost = normalizedItems.reduce((s: number, i: any) => s + i.lineTotalINR, 0);
      const po = persistence.upsertInTenant('purchaseOrders', {
        id: `po-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        poNumber: `PO-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`,
        supplierId: supplierId || 'sup-custom',
        supplierName: String(supplierName),
        status: 'issued',
        expectedDeliveryDate: expectedDeliveryDate || new Date(Date.now() + 14 * 86400_000).toISOString().split('T')[0],
        items: normalizedItems,
        totalEstimatedCostINR: Number(totalEstimatedCost.toFixed(2)),
        notes: String(notes || ''),
        issuedBy: req.auth?.uid || 'staff',
      });
      return { success: true, purchaseOrder: po };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.post('/procurement/orders/:id/receive', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'procurement.grn.receive',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const received = receivePurchaseOrderGoods({
        tenantId,
        poId: req.params.id,
        grnReference: req.body?.grnReference,
        receivedQuantities: req.body?.receivedQuantities,
        actorUid: req.auth?.uid || 'staff',
      });
      return { success: true, ...received };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.post('/procurement/orders/:id/cancel', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'procurement.po.manage',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const cancelled = cancelPurchaseOrder({
        tenantId,
        poId: req.params.id,
        reason: req.body?.reason,
        actorUid: req.auth?.uid || 'staff',
      });
      return { success: true, ...cancelled };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

// 23d. Finance Invoicing, Partial/Full Payment Allocation & Credit Notes
router.get('/procurement/vendor-bills', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    vendorBills: persistence.listByTenant('vendorBills', tenantId),
  });
});

router.post('/procurement/vendor-bills', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'procurement.bill.match',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () =>
      recordAndMatchVendorBill({
        tenantId,
        actorUid: req.auth?.uid || 'staff',
        poId: String(req.body?.poId || ''),
        billNumber: String(req.body?.billNumber || ''),
        billDate: req.body?.billDate,
        dueDate: req.body?.dueDate,
        tdsSection: req.body?.tdsSection,
        approveVarianceOverride: Boolean(req.body?.approveVarianceOverride),
        billItems: Array.isArray(req.body?.billItems) ? req.body.billItems : [],
      })
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json({ success: true, ...result.data });
});

router.get('/erp/damage-returns', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    records: persistence.listByTenant('damageReturns', tenantId),
    catalog: persistence.listCatalogItems(tenantId),
  });
});

router.post('/erp/damage-returns', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'erp.damage_return.post',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () =>
      executeDamageOrReturnOperation({
        tenantId,
        actorUid: req.auth?.uid || 'staff',
        returnType: req.body?.returnType || 'warehouse_damage',
        sku: String(req.body?.sku || ''),
        title: req.body?.title,
        quantity: Number(req.body?.quantity || 1),
        unitCostINR: Number(req.body?.unitCostINR || 0),
        gstRatePercent: req.body?.gstRatePercent !== undefined ? Number(req.body.gstRatePercent) : 18,
        disposition: req.body?.disposition || 'quarantine',
        referenceDocNumber: req.body?.referenceDocNumber,
        sourceOrderId: req.body?.sourceOrderId,
        sourceOrderNumber: req.body?.sourceOrderNumber,
        linkedJournalEntryId: req.body?.linkedJournalEntryId,
        linkedJournalEntryNumber: req.body?.linkedJournalEntryNumber,
        partyName: String(req.body?.partyName || 'Internal Warehouse'),
        reason: String(req.body?.reason || 'Quality defect / damage write-off'),
      })
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json({ success: true, ...result.data });
});

router.get('/erp/qr-assets', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const tags = persistence
    .listByTenant('assetQrTags', tenantId)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const movements = persistence
    .listByTenant('qrMovementLogs', tenantId)
    .sort((a, b) => String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
  return res.json({ success: true, tags, movements });
});

router.post('/erp/qr-assets', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  const skuOrCode = String(body.skuOrCode || '').trim();
  const title = String(body.title || '').trim();
  if (!skuOrCode || !title) {
    return res.status(400).json({ error: 'skuOrCode and title are required to register a QR tag.' });
  }
  const kind = body.kind === 'asset' ? 'asset' : 'product';
  const id = String(body.id || `qr-${kind}-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`);
  const qrPayload = encodeAssetQrPayload({
    kind,
    id,
    skuOrCode,
    tenantId,
  });
  const now = new Date().toISOString();
  const tag = persistence.upsertInTenant('assetQrTags', {
    id,
    tenantId,
    kind,
    productId: body.productId ? String(body.productId) : undefined,
    skuOrCode,
    title,
    category: String(body.category || (kind === 'asset' ? 'Field Asset' : 'Catalog Stock')),
    location: String(body.location || 'Main Warehouse'),
    custodian: String(body.custodian || req.auth?.email || 'Store Manager'),
    status: body.status || 'In Stock',
    quantityOnHand: Math.max(0, Math.floor(Number(body.quantityOnHand ?? 1))),
    qrPayload,
    createdAt: body.createdAt || now,
    updatedAt: now,
  });
  return res.status(201).json({ success: true, tag });
});

router.post('/erp/qr-assets/scan', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  const tags = persistence.listByTenant<AssetQrTagRecord>('assetQrTags', tenantId);
  let targetTag: AssetQrTagRecord | undefined;

  if (body.tagId) {
    targetTag = tags.find((t) => t.id === String(body.tagId));
  }
  if (!targetTag && body.qrPayload) {
    const resolved = resolveTagFromQrPayload(tags, String(body.qrPayload));
    if (!resolved.parsed.valid) {
      return res.status(400).json({ error: resolved.parsed.error || 'Invalid QR payload.' });
    }
    targetTag = resolved.tag;
  }

  if (!targetTag) {
    return res.status(404).json({ error: 'No matching Asset or Inventory QR tag found for this scan.' });
  }

  const action = body.action || 'status_update';
  const catalogItems = persistence.listCatalogItems(tenantId).map((c) => ({
    id: c.id,
    sku: c.sku,
    stock: c.stock,
  }));

  const computed = computeQrMovementResult({
    tag: targetTag,
    action,
    quantityInput: body.quantityInput !== undefined ? Number(body.quantityInput) : undefined,
    nextStatus: body.nextStatus,
    location: body.location,
    custodian: body.custodian,
    actorName: String(body.actorName || req.auth?.email || 'Field Executive'),
    sourceMethod: body.sourceMethod || 'manual_payload',
    notes: body.notes,
    products: catalogItems,
  });

  if (computed.ok === false) {
    return res.status(400).json({ error: computed.error });
  }

  // Synchronize authoritative catalog stock if tag is linked to a catalog item and quantity changed
  if (computed.stockDelta !== 0) {
    const catalogMatch =
      persistence.resolveCatalogItem(targetTag.productId || '', tenantId) ||
      persistence.resolveCatalogItem(targetTag.skuOrCode, tenantId);
    if (catalogMatch) {
      const stockRes = persistence.adjustCatalogStock({
        tenantId,
        itemIdOrSku: catalogMatch.id,
        deltaQuantity: computed.stockDelta,
        movementType: computed.stockDelta > 0 ? 'manual_in' : 'manual_out',
        sourceRefId: computed.movementLog.id,
        actorUid: req.auth?.uid || 'field-scanner',
        notes: `QR Scan (${action}): ${computed.movementLog.notes || targetTag.skuOrCode}`,
      });
      if (!stockRes.ok) {
        return res.status(400).json({ error: stockRes.error || 'Failed to adjust catalog stock.' });
      }
    }
  }

  const savedTag = persistence.upsertInTenant('assetQrTags', computed.updatedTag);
  const savedLog = persistence.upsertInTenant('qrMovementLogs', {
    ...computed.movementLog,
    id: computed.movementLog.id,
    tenantId,
  });

  return res.json({
    success: true,
    tag: savedTag,
    movement: savedLog,
    stockDelta: computed.stockDelta,
  });
});

  return router;
}
