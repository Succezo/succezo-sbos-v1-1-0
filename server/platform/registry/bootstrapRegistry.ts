import { corePlatformModule } from '../../microservices/core-platform';
import { aiIntelligenceModule } from '../../microservices/ai-intelligence';
import { commerceOrdersModule } from '../../microservices/commerce-orders';
import { accountingFinanceModule } from '../../microservices/accounting-finance';
import { crmEngagementModule } from '../../microservices/crm-engagement';
import { hrmsPayrollModule } from '../../microservices/hrms-payroll';
import { operationsProjectsModule } from '../../microservices/operations-projects';
import { inventoryProcurementModule } from '../../microservices/inventory-procurement';
import { growthReputationModule } from '../../microservices/growth-reputation';
import { verticalsEnterpriseModule } from '../../microservices/verticals-enterprise';
import { integrationsOauthModule } from '../../microservices/integrations-oauth';
import { blueprintServicesModule } from '../../microservices/blueprint-services';
import { landingExperienceModule } from '../../microservices/landing-experience';
import { ecommerceStorefrontModule } from '../../microservices/ecommerce-storefront';
import { bookingSchedulingModule } from '../../microservices/booking-scheduling';
import { CentralModuleRegistry, centralModuleRegistry } from './ModuleRegistry';
import type { MicroserviceModuleDefinition } from './types';

export { CentralModuleRegistry, centralModuleRegistry };

/**
 * Complete ordered catalog of all 15 independent domain microservices.
 * Core platform services register first; domain services declare explicit SemVer dependencies.
 */
export const PLATFORM_MICROSERVICE_MODULES: readonly MicroserviceModuleDefinition[] = [
  corePlatformModule,
  blueprintServicesModule,
  aiIntelligenceModule,
  landingExperienceModule,
  ecommerceStorefrontModule,
  bookingSchedulingModule,
  commerceOrdersModule,
  accountingFinanceModule,
  crmEngagementModule,
  hrmsPayrollModule,
  operationsProjectsModule,
  inventoryProcurementModule,
  growthReputationModule,
  verticalsEnterpriseModule,
  integrationsOauthModule,
];

let bootstrapped = false;

/**
 * Registers, installs, and activates all platform microservices in topological dependency order.
 * Safe to invoke idempotently on server startup or in isolated test harnesses with a custom registry.
 */
export async function bootstrapMicroservicesRegistry(
  registry: CentralModuleRegistry = centralModuleRegistry
): Promise<CentralModuleRegistry> {
  if (registry === centralModuleRegistry && bootstrapped) {
    return registry;
  }

  for (const modDef of PLATFORM_MICROSERVICE_MODULES) {
    if (!registry.get(modDef.manifest.id)) {
      registry.register(modDef, 'system-bootstrap');
    }
  }

  await registry.activateAllRegistered('system-bootstrap');

  if (registry === centralModuleRegistry) {
    bootstrapped = true;
  }

  return registry;
}
