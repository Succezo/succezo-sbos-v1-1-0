import { platformEventBus } from '../platform/EventBus';
import { AuthTenantService } from './AuthTenantService';
import { CommerceService } from './CommerceService';
import { CrmService } from './CrmService';
import { FinanceService } from './FinanceService';
import { LmsService } from './LmsService';
import { OperationsService } from './OperationsService';
import { PersistencePortService } from './PersistencePortService';
import { SiteCmsService } from './SiteCmsService';
import { StressTestService } from './StressTestService';
import type {
  DomainServiceId,
  IAuthTenantService,
  ICommerceService,
  ICrmService,
  IEventBridge,
  IFinanceService,
  ILmsService,
  IOperationsService,
  IPersistencePort,
  IServiceContainer,
  ISiteCmsService,
  IStressTestService,
} from './contracts';

export interface ServiceContainerOverrides {
  persistence?: IPersistencePort;
  eventBus?: IEventBridge;
  authTenant?: IAuthTenantService;
  finance?: IFinanceService;
  crm?: ICrmService;
  commerce?: ICommerceService;
  lms?: ILmsService;
  siteCms?: ISiteCmsService;
  operations?: IOperationsService;
  stressTest?: IStressTestService;
}

/**
 * Composition Root & Dependency Injection Container.
 *
 * Instantiates isolated domain service containers (finance, crm, commerce, lms,
 * auth-tenant, site-cms, operations, stress-test) and wires cross-domain collaborations
 * exclusively through TypeScript interfaces and the canonical EventBus.
 */
export class AppServiceContainer implements IServiceContainer {
  readonly persistence: IPersistencePort;
  readonly eventBus: IEventBridge;
  readonly authTenant: IAuthTenantService;
  readonly finance: IFinanceService;
  readonly crm: ICrmService;
  readonly commerce: ICommerceService;
  readonly lms: ILmsService;
  readonly siteCms: ISiteCmsService;
  readonly operations: IOperationsService;
  readonly stressTest: IStressTestService;

  private readonly registryMap: Record<DomainServiceId, unknown>;

  constructor(overrides: ServiceContainerOverrides = {}) {
    this.persistence = overrides.persistence ?? new PersistencePortService();
    this.eventBus = overrides.eventBus ?? platformEventBus;

    const authTenantImpl =
      overrides.authTenant ?? new AuthTenantService(this.persistence, this.eventBus);
    this.authTenant = authTenantImpl;

    this.finance = overrides.finance ?? new FinanceService(this.persistence, this.eventBus);
    this.crm = overrides.crm ?? new CrmService(this.persistence, this.eventBus);
    this.commerce =
      overrides.commerce ??
      new CommerceService(this.persistence, this.eventBus, () =>
        this.crm.getLastEventUpdatedCustomers ? this.crm.getLastEventUpdatedCustomers() : []
      );
    this.lms = overrides.lms ?? new LmsService(this.persistence);
    this.siteCms = overrides.siteCms ?? new SiteCmsService(this.persistence);
    this.operations =
      overrides.operations ?? new OperationsService(this.persistence, this.finance, this.eventBus);
    this.stressTest = overrides.stressTest ?? new StressTestService(this.persistence);

    if (authTenantImpl instanceof AuthTenantService) {
      authTenantImpl.bindDomainInterfaces({
        getCrm: () => this.crm,
        getCommerce: () => this.commerce,
      });
    }

    this.registryMap = {
      'auth-tenant': this.authTenant,
      finance: this.finance,
      crm: this.crm,
      commerce: this.commerce,
      lms: this.lms,
      'site-cms': this.siteCms,
      operations: this.operations,
      'stress-test': this.stressTest,
    };
  }

  getDomainService<K extends DomainServiceId>(id: K): unknown {
    return this.registryMap[id];
  }
}

export function createServiceContainer(
  overrides: ServiceContainerOverrides = {}
): IServiceContainer {
  return new AppServiceContainer(overrides);
}

/**
 * Default application-wide interface-backed service container.
 */
export const appServices: IServiceContainer = createServiceContainer();
