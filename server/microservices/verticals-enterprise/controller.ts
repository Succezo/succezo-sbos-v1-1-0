import crypto from "crypto";
import { Router } from "express";
import { persistence } from "../../persistence";
import { pickAllowedFields } from "../../security";
import { issuePersistentInvoice } from "../../erpOperations";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createVerticalsEnterpriseService } from "./service";

const ALLOWED_VERTICAL_DOMAINS = new Set([
  'hospitality',
  'pharma_health',
  'agro_dairy',
  'auto_electronics',
  'institution_logistics',
  'specialized_india',
  'manufacturing_bom',
  'real_estate_boq',
  'jewellery_bullion',
  'salon_studio',
]);

export function createVerticalsEnterpriseController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createVerticalsEnterpriseService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
router.get('/verticals/records', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const domainFilter = req.query.domain ? String(req.query.domain) : null;
  let records = persistence.listByTenant('verticalRecords', tenantId);
  if (domainFilter && ALLOWED_VERTICAL_DOMAINS.has(domainFilter)) {
    records = records.filter((r) => r.domain === domainFilter);
  }
  records.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  return res.json({ success: true, records });
});

router.post('/verticals/records', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  const domain = String(body.domain || '');
  if (!ALLOWED_VERTICAL_DOMAINS.has(domain)) {
    return res.status(400).json({ error: 'Invalid vertical domain identifier.' });
  }
  const title = String(body.title || '').trim();
  if (!title) {
    return res.status(400).json({ error: 'Record title is required.' });
  }
  const amountINR = Math.max(0, Number(body.amountINR ?? 0));
  const nowIso = new Date().toISOString();
  const id = String(body.id || `vrt-${crypto.randomBytes(4).toString('hex')}`);
  const referenceCode = String(
    body.referenceCode || `${domain.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-5)}`
  );
  const record = persistence.upsertInTenant('verticalRecords', {
    id,
    tenantId,
    domain,
    subType: String(body.subType || 'general'),
    referenceCode,
    title,
    partyName: String(body.partyName || 'Walk-in / Internal'),
    status: String(body.status || 'active'),
    amountINR: Number(amountINR.toFixed(2)),
    taxRatePercent: body.taxRatePercent !== undefined ? Number(body.taxRatePercent) : 18,
    metadata: typeof body.metadata === 'object' && body.metadata !== null ? body.metadata : {},
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  // Optional direct settlement bridge to Persistent GST Invoice & Balanced Ledger
  let postedInvoice: any = null;
  if (body.postInvoice === true && amountINR > 0) {
    try {
      const resInv = issuePersistentInvoice({
        tenantId,
        actorUid: req.auth?.uid || 'staff',
        clientName: String(body.partyName || 'Vertical Walk-in Client'),
        sellerStateCode: String(body.sellerStateCode || '29'),
        clientStateCode: String(body.clientStateCode || '29'),
        items: [
          {
            description: `${title} (${referenceCode})`,
            quantity: 1,
            unitPriceINR: amountINR,
            taxRatePercent: body.taxRatePercent !== undefined ? Number(body.taxRatePercent) : 18,
          },
        ],
      });
      postedInvoice = resInv.invoice;
    } catch {
      // Non-fatal: vertical record remains persisted cleanly
    }
  }

  return res.status(201).json({ success: true, record, postedInvoice });
});

router.patch('/verticals/records/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant('verticalRecords', tenantId, req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Vertical operational record not found.' });
  }
  const safePatch = pickAllowedFields(req.body, [
    'status',
    'title',
    'partyName',
    'amountINR',
    'taxRatePercent',
    'metadata',
  ]);
  const updated = persistence.upsertInTenant('verticalRecords', {
    ...existing,
    ...safePatch,
    id: existing.id,
    tenantId,
    updatedAt: new Date().toISOString(),
  });
  return res.json({ success: true, record: updated });
});

router.delete('/verticals/records/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const deleted = persistence.deleteInTenant('verticalRecords', tenantId, req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Vertical operational record not found.' });
  }
  return res.json({ success: true, id: req.params.id });
});

// 27. Asset & Inventory QR Engine + Field Expense Receipt Approval Workflow
  return router;
}
