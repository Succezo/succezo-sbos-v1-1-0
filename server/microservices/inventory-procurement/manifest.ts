import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const inventoryProcurementManifest: MicroserviceModuleManifest = {
  id: 'inventory-procurement',
  name: 'Inventory, Procurement, QR Assets & Logistics Service',
  version: '2.0.0',
  description:
    'Manages real-time stock catalogs, inventory adjustments, AI demand forecasting, purchase orders, 3-way vendor bills, damage/RMA operations, QR asset tracking, and shipping logistics rates/AWBs.',
  domain: 'supply-chain',
  ownerTeam: 'supply-chain-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['inventory', 'iot'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: [
    'inventory.stock.adjust',
    'procurement.orders.manage',
    'erp.rma.manage',
    'logistics.shipments.write',
  ],
  ownedBuckets: [
    'stockMovements',
    'purchaseOrders',
    'vendorBills',
    'damageReturns',
    'assetQrTags',
    'qrMovementLogs',
    'iotData',
  ],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/inventory', '/procurement', '/erp', '/logistics'],
    publishedEvents: ['inventory.stock.reserved', 'inventory.stock.adjusted'],
    consumedEvents: ['commerce.order.paid'],
  },
  configSchema: [
    {
      key: 'preventNegativeStock',
      type: 'boolean',
      defaultValue: true,
      description: 'Block inventory adjustments that would drive active stock below zero.',
    },
    {
      key: 'defaultCarrierMode',
      type: 'string',
      defaultValue: 'surface_express',
      description: 'Default shipping carrier rate calculation mode.',
    },
  ],
};
