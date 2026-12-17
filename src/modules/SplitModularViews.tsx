import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, GitBranch, Layers, Lock, Send, Server } from 'lucide-react';
import { PosInventoryMaster } from '../components/PosInventoryMaster';
import { HrmsPayrollModule } from '../components/HrmsPayrollModule';
import { FinanceBookkeepingModule } from '../components/FinanceBookkeepingModule';
import { BlueprintModuleWorkspace } from './BlueprintModuleWorkspace';
import { CrmMicroserviceModule } from './crm/CrmMicroserviceModule';
import { SalesMicroserviceModule } from './sales/SalesMicroserviceModule';
import { EcommerceMicroserviceModule } from './ecommerce/EcommerceMicroserviceModule';
import { BookingMicroserviceModule } from './booking/BookingMicroserviceModule';
import { CmsMicroserviceModule } from './cms/CmsMicroserviceModule';
import { LandingCmsMicroserviceModule } from './landingCms/LandingCmsMicroserviceModule';
import { CustomizationMicroserviceModule } from './customization/CustomizationMicroserviceModule';
import { SurveysMicroserviceModule } from './surveys/SurveysMicroserviceModule';
import { IotMicroserviceModule } from './iot/IotMicroserviceModule';
import { EducationMicroserviceModule } from './education/EducationMicroserviceModule';
import { HealthcareMicroserviceModule } from './healthcare/HealthcareMicroserviceModule';
import { IntegrationHubMicroserviceModule } from './integrationHub/IntegrationHubMicroserviceModule';
import { AnalyticsMicroserviceModule } from './analytics/AnalyticsMicroserviceModule';
import { AiServiceMicroserviceModule } from './aiService/AiServiceMicroserviceModule';
import { MultiAgentMicroserviceModule } from './multiAgent/MultiAgentMicroserviceModule';
import { HrHcmMicroserviceModule } from './hrHcm/HrHcmMicroserviceModule';
import { OnboardingMicroserviceModule } from './onboarding/OnboardingMicroserviceModule';
import { CommunicationHubMicroserviceModule } from './communicationHub/CommunicationHubMicroserviceModule';
import { authorizedFetch } from '../utils/apiClient';
import { getBlueprintSpecForModule } from './blueprintFeatureCatalog';
import {
  CANONICAL_EVENT_CATALOG,
  EffectiveEntitlementsSnapshot,
  getEnabledSubmoduleIds,
  MODULE_DOMAIN_META,
  MODULE_MANIFEST_BY_ID,
  MODULE_OWNERSHIP_BOUNDARIES,
  ModuleServiceId,
} from './moduleRegistry';

interface ModuleBoundaryShellProps {
  moduleId: ModuleServiceId;
  effective: EffectiveEntitlementsSnapshot | null;
  hideBlueprintDrawer?: boolean;
  children: React.ReactNode;
}

/**
 * Wraps any standalone modular microservice view with:
 * - Clean unboxed service boundary metadata (blueprint number, domain, service path, active submodule ratio)
 * - Expandable Blueprint Core/Advanced Feature Matrix & Canonical Event Handoff bar for existing specialized modules
 * - Deterministic disabled-service fallback if the active agency/client lacks entitlement
 */
export const ModuleServiceBoundaryShell: React.FC<ModuleBoundaryShellProps> = ({
  moduleId,
  effective,
  hideBlueprintDrawer = false,
  children,
}) => {
  const manifest = MODULE_MANIFEST_BY_ID[moduleId];
  const domainMeta = MODULE_DOMAIN_META[manifest.category];
  const modState = effective?.modules?.[moduleId];
  const isEnabled = !effective || Boolean(modState?.effectiveEnabled);

  const blueprintSpec = useMemo(() => getBlueprintSpecForModule(moduleId), [moduleId]);
  const boundaries = useMemo(
    () =>
      MODULE_OWNERSHIP_BOUNDARIES.filter(
        (b) => b.leftModuleId === moduleId || b.rightModuleId === moduleId
      ),
    [moduleId]
  );
  const outboundEvents = useMemo(
    () => CANONICAL_EVENT_CATALOG.filter((e) => e.sourceModule === moduleId),
    [moduleId]
  );

  const [specOpen, setSpecOpen] = useState(false);
  const [featureMap, setFeatureMap] = useState<Record<string, boolean>>({});
  const [handoffStatus, setHandoffStatus] = useState<string | null>(null);

  useEffect(() => {
    setSpecOpen(false);
    setHandoffStatus(null);
  }, [moduleId]);

  useEffect(() => {
    if (!specOpen || !blueprintSpec) return;
    let cancelled = false;
    const load = async () => {
      try {
        const resp = await authorizedFetch('/api/services/platform/blueprint-architecture');
        if (!resp.ok) return;
        const data = await resp.json();
        const modMap = data?.state?.moduleFeatureAdoption?.[moduleId];
        if (!cancelled && modMap && typeof modMap === 'object') {
          setFeatureMap(modMap as Record<string, boolean>);
        }
      } catch {
        // Non-blocking hydration
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [specOpen, blueprintSpec, moduleId]);

  const handleToggleFeature = async (featureKey: string, current: boolean) => {
    const next = !current;
    setFeatureMap((prev) => ({ ...prev, [featureKey]: next }));
    try {
      await authorizedFetch('/api/services/platform/blueprint-architecture/module-feature', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId, featureKey, enabled: next }),
      });
    } catch {
      // Optimistic state retained
    }
  };

  const handleQuickDispatch = async (ev: (typeof outboundEvents)[number]) => {
    setHandoffStatus(null);
    try {
      const resp = await authorizedFetch(`${manifest.serviceBasePath}/handoff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetModule: ev.targetModule,
          eventType: ev.eventType,
          summary: `${ev.eventType} -> ${MODULE_MANIFEST_BY_ID[ev.targetModule]?.shortName || ev.targetModule}`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setHandoffStatus(`HTTP ${resp.status} (${data?.code || 'BLOCKED'}): ${data?.error || 'Target disabled.'}`);
        return;
      }
      setHandoffStatus(`Delivered ${ev.eventType} (${data?.event?.correlationId || 'ok'})`);
    } catch (err: any) {
      setHandoffStatus(err?.message || 'Handoff dispatch failed.');
    }
  };

  if (!isEnabled) {
    const blockedByCeiling = modState && !modState.agencyAllowed;
    return (
      <div
        data-testid={`module-disabled-state-${moduleId}`}
        className="max-w-xl mx-auto my-12 p-6 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/80 text-center space-y-2"
      >
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400">
          <Lock className="w-4 h-4" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          {manifest.name} is Disabled
        </h3>
        <p className="text-xs text-slate-600 dark:text-sky-100/75">
          {blockedByCeiling
            ? `This modular service is restricted by the Agency ceiling for "${effective?.agencyName}".`
            : `This modular service is disabled for client workspace "${effective?.clientName}".`}{' '}
          API endpoints under <span className="font-mono">{manifest.serviceBasePath}</span> enforce
          HTTP 403 until enabled in SuperAdmin Module Governance.
        </p>
      </div>
    );
  }

  const enabledSubs = getEnabledSubmoduleIds(moduleId, effective);
  const activeLabels = manifest.submodules
    .filter((s) => enabledSubs.includes(s.id))
    .map((s) => s.label);

  return (
    <div data-testid={`modular-service-${moduleId}`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-blue-200/70 dark:border-sky-300/15 text-xs text-slate-500 dark:text-sky-200/70">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-[11px] font-bold text-[#FF6B1A] dark:text-[#FF8542]">
            {manifest.blueprintNumber ? `#${manifest.blueprintNumber}` : 'ADD-ON'}
          </span>
          <span className="font-semibold text-slate-950 dark:text-white">
            {manifest.name}
          </span>
          <span aria-hidden="true">/</span>
          <span>{domainMeta.shortLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] flex items-center gap-1">
            <Server className="w-3 h-3" />
            {manifest.serviceBasePath}
          </span>
          {effective && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {effective.agencyName} / {effective.clientName}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 text-[11px] flex-wrap">
          <span className="font-mono tabular-nums text-slate-700 dark:text-sky-100">
            {enabledSubs.length}/{manifest.submodules.length} submodules active
          </span>
          {activeLabels.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-xs hidden xl:inline">{activeLabels.join(' · ')}</span>
            </>
          )}
          {!hideBlueprintDrawer && blueprintSpec && (
            <button
              type="button"
              onClick={() => setSpecOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-blue-200/80 dark:border-sky-300/25 bg-white/85 dark:bg-[#0d275c]/80 text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] font-semibold cursor-pointer"
            >
              <Layers className="w-3 h-3 text-[#FF6B1A] dark:text-[#FF8542]" />
              <span>
                Blueprint ({blueprintSpec.coreFeatures.length} Core · {blueprintSpec.advancedFeatures.length} Adv)
              </span>
              {specOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Blueprint Capabilities & Canonical Event Handoff Drawer for Existing Specialized Modules */}
      {!hideBlueprintDrawer && blueprintSpec && specOpen && (
        <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/80 backdrop-blur-md space-y-3 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 max-w-3xl">
              <div className="sz-kicker">
                Blueprint #{blueprintSpec.blueprintNumber} · {blueprintSpec.title}
              </div>
              <div className="font-semibold text-slate-950 dark:text-white">
                {blueprintSpec.functionalOutcome}
              </div>
              <p className="text-slate-600 dark:text-sky-100/75">{blueprintSpec.businessPurpose}</p>
            </div>
            {outboundEvents.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {outboundEvents.map((ev) => (
                  <button
                    key={ev.eventType}
                    type="button"
                    onClick={() => void handleQuickDispatch(ev)}
                    className="sz-btn-corenge inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    Emit {ev.eventType}
                  </button>
                ))}
              </div>
            )}
          </div>

          {handoffStatus && (
            <div className="px-3 py-1.5 rounded-lg border border-teal-300/50 dark:border-teal-400/30 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 font-mono text-[11px]">
              {handoffStatus}
            </div>
          )}

          {boundaries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1 border-t border-blue-100/80 dark:border-sky-300/15">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-white">
                <GitBranch className="w-3 h-3 text-[#FF6B1A]" />
                Section 7 Ownership:
              </span>
              {boundaries.map((b) => (
                <span key={b.id} className="text-slate-600 dark:text-sky-100/80">
                  <strong>{b.pairLabel}</strong> ({b.handoffEvent})
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1.5 max-h-56 overflow-y-auto">
              <div className="font-bold text-[#FF6B1A] dark:text-[#FF8542] uppercase tracking-wider text-[11px]">
                Core Features ({blueprintSpec.coreFeatures.length})
              </div>
              {blueprintSpec.coreFeatures.map((feat, idx) => {
                const key = `core:${idx}`;
                const enabled = featureMap[key] !== false;
                return (
                  <label key={key} className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-sky-100">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => void handleToggleFeature(key, enabled)}
                      className="mt-0.5 accent-[#FF6B1A]"
                    />
                    <span>
                      <strong className="font-mono text-[#FF6B1A] dark:text-[#FF8542] mr-1">
                        {String(idx + 1).padStart(2, '0')}.
                      </strong>
                      {feat}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1.5 max-h-56 overflow-y-auto">
              <div className="font-bold text-teal-600 dark:text-teal-300 uppercase tracking-wider text-[11px]">
                Advanced Features ({blueprintSpec.advancedFeatures.length})
              </div>
              {blueprintSpec.advancedFeatures.map((feat, idx) => {
                const key = `adv:${idx}`;
                const enabled = featureMap[key] !== false;
                return (
                  <label key={key} className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-sky-100">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => void handleToggleFeature(key, enabled)}
                      className="mt-0.5 accent-teal-500"
                    />
                    <span>{feat}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {children}
    </div>
  );
};

// ============================================================================
// EXISTING SPECIALIZED SPLIT MODULAR SERVICES (Refactored & Aligned to 39-Service Registry)
// ============================================================================

export const PosTerminalServiceView: React.FC<
  Omit<React.ComponentProps<typeof PosInventoryMaster>, 'serviceMode' | 'enabledSubmodules'> & {
    effective: EffectiveEntitlementsSnapshot | null;
  }
> = ({ effective, ...props }) => {
  const enabledSubmodules = getEnabledSubmoduleIds('pos', effective);
  return (
    <ModuleServiceBoundaryShell moduleId="pos" effective={effective}>
      <PosInventoryMaster
        {...props}
        serviceMode="pos"
        enabledSubmodules={enabledSubmodules}
      />
    </ModuleServiceBoundaryShell>
  );
};

export const InventoryWarehouseServiceView: React.FC<
  Omit<React.ComponentProps<typeof PosInventoryMaster>, 'serviceMode' | 'enabledSubmodules'> & {
    effective: EffectiveEntitlementsSnapshot | null;
  }
> = ({ effective, ...props }) => {
  const enabledSubmodules = getEnabledSubmoduleIds('inventory', effective);
  return (
    <ModuleServiceBoundaryShell moduleId="inventory" effective={effective}>
      <PosInventoryMaster
        {...props}
        serviceMode="inventory"
        enabledSubmodules={enabledSubmodules}
      />
    </ModuleServiceBoundaryShell>
  );
};

export const HrmsCoreServiceView: React.FC<
  Omit<React.ComponentProps<typeof HrmsPayrollModule>, 'serviceMode' | 'enabledSubmodules'> & {
    effective: EffectiveEntitlementsSnapshot | null;
  }
> = ({ effective, ...props }) => {
  const enabledSubmodules = getEnabledSubmoduleIds('hr-hcm', effective);
  return (
    <ModuleServiceBoundaryShell moduleId="hr-hcm" effective={effective}>
      <HrHcmMicroserviceModule
        tenantId={props.tenantId}
        accentColor={props.accentColor}
        industryPackId={props.industryPackId}
        enabledSubmodules={enabledSubmodules}
        onOpenStaffVCards={props.onOpenStaffVCards}
      />
    </ModuleServiceBoundaryShell>
  );
};

export const PayrollEngineServiceView: React.FC<
  Omit<React.ComponentProps<typeof HrmsPayrollModule>, 'serviceMode' | 'enabledSubmodules'> & {
    effective: EffectiveEntitlementsSnapshot | null;
  }
> = ({ effective, ...props }) => {
  const enabledSubmodules = getEnabledSubmoduleIds('payroll', effective);
  return (
    <ModuleServiceBoundaryShell moduleId="payroll" effective={effective}>
      <HrmsPayrollModule
        {...props}
        serviceMode="payroll"
        enabledSubmodules={enabledSubmodules}
      />
    </ModuleServiceBoundaryShell>
  );
};

export const AccountingLedgerServiceView: React.FC<
  Omit<React.ComponentProps<typeof FinanceBookkeepingModule>, 'enabledSubmodules'> & {
    effective: EffectiveEntitlementsSnapshot | null;
  }
> = ({ effective, ...props }) => {
  const enabledSubmodules = getEnabledSubmoduleIds('accounting', effective);
  return (
    <ModuleServiceBoundaryShell moduleId="accounting" effective={effective}>
      <FinanceBookkeepingModule {...props} enabledSubmodules={enabledSubmodules} />
    </ModuleServiceBoundaryShell>
  );
};

export const CrmMicroserviceServiceView: React.FC<
  Omit<React.ComponentProps<typeof CrmMicroserviceModule>, 'enabledSubmodules'> & {
    effective: EffectiveEntitlementsSnapshot | null;
  }
> = ({ effective, ...props }) => {
  const enabledSubmodules = getEnabledSubmoduleIds('crm', effective);
  return (
    <ModuleServiceBoundaryShell moduleId="crm" effective={effective}>
      <CrmMicroserviceModule {...props} enabledSubmodules={enabledSubmodules} />
    </ModuleServiceBoundaryShell>
  );
};

// ============================================================================
// STANDALONE BLUEPRINT MODULE SERVICES (32-Module Enterprise Blueprint)
// ============================================================================

interface StandaloneBlueprintViewProps {
  effective: EffectiveEntitlementsSnapshot | null;
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

function createStandaloneBlueprintServiceView(moduleId: ModuleServiceId): React.FC<StandaloneBlueprintViewProps> {
  const Component: React.FC<StandaloneBlueprintViewProps> = ({ effective, onNavigateModule }) => (
    <ModuleServiceBoundaryShell moduleId={moduleId} effective={effective} hideBlueprintDrawer>
      <BlueprintModuleWorkspace
        moduleId={moduleId}
        effective={effective}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
  Component.displayName = `StandaloneServiceView(${moduleId})`;
  return Component;
}

// Domain 1: Commercial, Revenue & Customer Experience
export const CommerceServiceView = createStandaloneBlueprintServiceView('commerce');
export const SalesServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('sales', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="sales" effective={effective}>
      <SalesMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const EcommerceServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('ecommerce', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="ecommerce" effective={effective}>
      <EcommerceMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const BookingServiceView: React.FC<
  StandaloneBlueprintViewProps & { accentColor?: string; tenantId?: string }
> = ({ effective, onNavigateModule, accentColor, tenantId: explicitTenantId }) => {
  const enabledSubmodules = getEnabledSubmoduleIds('booking', effective);
  const tenantId = explicitTenantId || effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="booking" effective={effective}>
      <BookingMicroserviceModule
        tenantId={tenantId}
        accentColor={accentColor}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const DineServiceView = createStandaloneBlueprintServiceView('dine');
export const FoodRestaurantServiceView = createStandaloneBlueprintServiceView('food-restaurant');
export const ReviewsServiceView = createStandaloneBlueprintServiceView('reviews');

// Domain 2: Enterprise Operations & Back Office
export const FinanceFpaServiceView = createStandaloneBlueprintServiceView('finance');
export const OnboardingServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('onboarding', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="onboarding" effective={effective}>
      <OnboardingMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};

// Domain 3: Content, Engagement & Growth
export const NotificationsServiceView = createStandaloneBlueprintServiceView('notifications');
export const CommunicationHubServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('communication-hub', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="communication-hub" effective={effective}>
      <CommunicationHubMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const CmsServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('cms', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="cms" effective={effective}>
      <CmsMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const LandingCmsServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('landing-cms', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="landing-cms" effective={effective}>
      <LandingCmsMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const CustomizationServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('customization', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="customization" effective={effective}>
      <CustomizationMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const SurveysServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('surveys', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="surveys" effective={effective}>
      <SurveysMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};

// Domain 4: Platform, Intelligence & Data Foundation
export const AiServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('ai-service', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="ai-service" effective={effective}>
      <AiServiceMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const MultiAgentServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('multi-agent', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="multi-agent" effective={effective}>
      <MultiAgentMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const AnalyticsServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('analytics', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="analytics" effective={effective}>
      <AnalyticsMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const IntegrationHubServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('integration-hub', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="integration-hub" effective={effective}>
      <IntegrationHubMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
export const DatabaseServiceView = createStandaloneBlueprintServiceView('database');
export const StorageServiceView = createStandaloneBlueprintServiceView('storage');
export const SeedDataServiceView = createStandaloneBlueprintServiceView('seed-data');
export const IotServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('iot', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="iot" effective={effective}>
      <IotMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};

// Domain 5: Industry Solutions
export const EducationServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('education', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="education" effective={effective}>
      <EducationMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};

export const HealthcareServiceView: React.FC<StandaloneBlueprintViewProps> = ({
  effective,
  onNavigateModule,
}) => {
  const enabledSubmodules = getEnabledSubmoduleIds('healthcare', effective);
  const tenantId = effective?.clientId || 'default-workspace';
  return (
    <ModuleServiceBoundaryShell moduleId="healthcare" effective={effective}>
      <HealthcareMicroserviceModule
        tenantId={tenantId}
        enabledSubmodules={enabledSubmodules}
        onNavigateModule={onNavigateModule}
      />
    </ModuleServiceBoundaryShell>
  );
};
