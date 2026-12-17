import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { hrmsPayrollManifest } from './manifest';

export const HRMS_PAYROLL_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: hrmsPayrollManifest.id,
  apiVersion: hrmsPayrollManifest.contract.apiVersion,
  contractVersion: hrmsPayrollManifest.contract.contractVersion,
  mountPrefixes: hrmsPayrollManifest.contract.mountPrefixes,
  rootMounts: hrmsPayrollManifest.contract.rootMounts,
  ownedBuckets: hrmsPayrollManifest.ownedBuckets,
  publishedEvents: hrmsPayrollManifest.contract.publishedEvents,
  consumedEvents: hrmsPayrollManifest.contract.consumedEvents,
};

export interface IHrmsPayrollService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
