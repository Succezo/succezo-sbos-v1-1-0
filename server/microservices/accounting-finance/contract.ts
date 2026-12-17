import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { accountingFinanceManifest } from './manifest';

export const ACCOUNTING_FINANCE_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: accountingFinanceManifest.id,
  apiVersion: accountingFinanceManifest.contract.apiVersion,
  contractVersion: accountingFinanceManifest.contract.contractVersion,
  mountPrefixes: accountingFinanceManifest.contract.mountPrefixes,
  rootMounts: accountingFinanceManifest.contract.rootMounts,
  ownedBuckets: accountingFinanceManifest.ownedBuckets,
  publishedEvents: accountingFinanceManifest.contract.publishedEvents,
  consumedEvents: accountingFinanceManifest.contract.consumedEvents,
};

export interface IAccountingFinanceService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
