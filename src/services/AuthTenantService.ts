import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  fetchUserRoleFromFirestore,
  saveTenantProfileToFirestore,
  subscribeTenantProfile as subscribeTenantProfileFirestore,
  upsertUserProfile,
} from '../firebase/firestoreService';
import { setAppLocale, type IndianLanguageCode } from '../i18n';
import type {
  CustomerProfile360,
  LeadSubmission,
  OrderItem,
  TenantBusinessProfile,
  UserRole,
  WorkspaceDataMode,
} from '../types';
import {
  clearTenantScopedClientCaches,
  getActiveTenantId,
  setActiveTenantId,
} from '../utils/apiClient';
import { setAppCurrency, type CurrencyCode } from '../utils/currencyFormatter';
import type {
  AuthSessionSnapshot,
  IAuthTenantService,
  ICommerceService,
  ICrmService,
  IEventBridge,
  IPersistencePort,
} from './contracts';

const STAFF_ROLES: UserRole[] = ['superadmin', 'admin', 'staff'];
const TENANT_STORAGE_KEY = 'succezo_tenant_profile_v1';

/**
 * Auth & Multi-Tenant Profile Service Container.
 * Interacts with persistence, CRM, and Commerce strictly through interfaces.
 */
export class AuthTenantService implements IAuthTenantService {
  readonly serviceId = 'auth-tenant' as const;
  private crmProvider?: () => ICrmService;
  private commerceProvider?: () => ICommerceService;

  constructor(
    private readonly persistence: IPersistencePort,
    private readonly eventBus: IEventBridge
  ) {}

  bindDomainInterfaces(deps: {
    getCrm: () => ICrmService;
    getCommerce: () => ICommerceService;
  }): void {
    this.crmProvider = deps.getCrm;
    this.commerceProvider = deps.getCommerce;
  }

  getSuperAdminEmail(): string {
    return '';
  }

  isStaffRole(role: UserRole | null | undefined): boolean {
    return Boolean(role && STAFF_ROLES.includes(role));
  }

  canSwitchRole(firestoreRole: UserRole | null, userEmail?: string | null): boolean {
    return firestoreRole === 'superadmin';
  }

  createDefaultTenantProfile(tenantId: string): TenantBusinessProfile {
    return {
      id: tenantId,
      tenantId,
      businessName: 'Succezo Business OS',
      legalName: 'Succezo Commerce & Advisory',
      entityType: 'sole_proprietorship',
      industry: 'Advisory & Luxury Commerce',
      baseCurrency: 'INR',
      operatingMode: 'solo',
      dataMode: 'demo_sandbox',
      pan: '',
      gstin: '',
      financialYearStartMonth: 4,
      invoicePrefix: 'INV-2026-',
      nextInvoiceNumber: 1,
      bankName: '',
      bankAccountMasked: '',
      ifscCode: '',
      upiVpa: '',
      supportEmail: 'concierge@succezo.internal',
      supportPhone: '',
      addressLine: '',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '',
      websiteUrl: typeof window !== 'undefined' ? window.location.origin : '',
      accentColor: '#d97706',
      updatedAt: new Date().toISOString(),
    };
  }

  loadInitialTenantProfile(): TenantBusinessProfile {
    const initialTenantId = getActiveTenantId();
    return this.persistence.readLocal<TenantBusinessProfile>(
      TENANT_STORAGE_KEY,
      this.createDefaultTenantProfile(initialTenantId)
    );
  }

  persistTenantLocal(profile: TenantBusinessProfile): void {
    this.persistence.writeLocal(TENANT_STORAGE_KEY, profile);
    setActiveTenantId(profile.tenantId);
    if (profile.locale) {
      setAppLocale(profile.locale as IndianLanguageCode);
    }
    if (profile.baseCurrency) {
      setAppCurrency(profile.baseCurrency as CurrencyCode);
    }
  }

  async saveTenantProfile(profile: TenantBusinessProfile): Promise<TenantBusinessProfile> {
    this.persistTenantLocal(profile);
    await this.persistence.persistWithOutbox({
      collectionPath: 'tenants',
      docId: profile.id,
      tenantId: profile.tenantId,
      payload: profile,
      remoteFn: () => saveTenantProfileToFirestore(profile),
    });
    return profile;
  }

  buildModeSwitchResult(
    profile: TenantBusinessProfile,
    mode: WorkspaceDataMode,
    current: { orders: OrderItem[]; leads: LeadSubmission[]; customers: CustomerProfile360[] }
  ): {
    profile: TenantBusinessProfile;
    orders: OrderItem[];
    leads: LeadSubmission[];
    customers: CustomerProfile360[];
  } {
    const updatedProfile: TenantBusinessProfile = {
      ...profile,
      dataMode: mode,
      updatedAt: new Date().toISOString(),
    };

    const sampleOrders = this.commerceProvider?.().getSampleOrders() || [];
    const sampleLeads = this.crmProvider?.().getSampleLeads() || [];
    const sampleCustomers = this.crmProvider?.().getSampleCustomers() || [];

    const nextOrders =
      mode === 'clean_production'
        ? current.orders.filter((o) => !o.id.startsWith('ord-sample-'))
        : current.orders.length === 0
          ? sampleOrders
          : current.orders;

    const nextLeads =
      mode === 'clean_production'
        ? current.leads.filter((l) => !l.id.startsWith('sample-'))
        : current.leads.length === 0
          ? sampleLeads
          : current.leads;

    const nextCustomers =
      mode === 'clean_production'
        ? current.customers.filter(
            (c) => !['cust-alexander', 'cust-clara', 'cust-rohit', 'cust-eleanor'].includes(c.id)
          )
        : current.customers.length === 0
          ? sampleCustomers
          : current.customers;

    void this.persistence.persistWithOutbox({
      collectionPath: 'tenants',
      docId: updatedProfile.id,
      tenantId: updatedProfile.tenantId,
      payload: updatedProfile,
      remoteFn: () => saveTenantProfileToFirestore(updatedProfile),
    });

    return {
      profile: updatedProfile,
      orders: nextOrders,
      leads: nextLeads,
      customers: nextCustomers,
    };
  }

  subscribeAuthState(onChange: (snapshot: AuthSessionSnapshot) => void): () => void {
    return onAuthStateChanged(auth, async (user) => {
      if (user) {
        const summary = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
        };
        let resolvedRole: UserRole = 'client';
        const claims = (await user.getIdTokenResult()).claims;
        const tenantId = typeof claims.tenant_id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(claims.tenant_id) ? claims.tenant_id : 'default-workspace';
        if (getActiveTenantId() !== tenantId) clearTenantScopedClientCaches();
        setActiveTenantId(tenantId);
        const role = claims.role as UserRole;
        resolvedRole = ['superadmin', 'admin', 'staff', 'agency', 'client'].includes(role)
          ? role : await fetchUserRoleFromFirestore(user.uid, user.email);

        const snapshot: AuthSessionSnapshot = {
          user: summary,
          tenantId,
          firestoreRole: resolvedRole,
          activeRole: resolvedRole,
          isAdminLoggedIn: this.isStaffRole(resolvedRole),
        };
        onChange(snapshot);
        this.eventBus.emit('auth:session_changed', snapshot);

        try {
          await upsertUserProfile({ ...summary, role: resolvedRole });
        } catch {
          // non-blocking profile upsert
        }
        this.persistence.flushOutbox().catch(() => {});
      } else {
        const snapshot: AuthSessionSnapshot = {
          user: null,
          firestoreRole: null,
          activeRole: 'client',
          isAdminLoggedIn: false,
        };
        onChange(snapshot);
        this.eventBus.emit('auth:session_changed', snapshot);
      }
    });
  }

  subscribeTenantProfile(
    tenantId: string,
    onUpdate: (profile: TenantBusinessProfile) => void,
    onError?: (err: Error) => void
  ): () => void {
    return subscribeTenantProfileFirestore(
      tenantId,
      (remote) => {
        if (!remote) return;
        this.persistence.listOutbox().then((outbox) => {
          const hasPendingTenant = outbox.some(
            (o) => o.collectionPath === 'tenants' && o.docId === tenantId
          );
          if (!hasPendingTenant) onUpdate(remote);
        });
      },
      onError
    );
  }

  async signInWithGoogle(): Promise<void> {
    await signInWithPopup(auth, googleProvider);
  }

  async signOut(): Promise<void> {
    try {
      await signOut(auth);
    } catch {
      // continue cleaning local tenant caches even if signOut fails offline
    }
    clearTenantScopedClientCaches();
  }
}
