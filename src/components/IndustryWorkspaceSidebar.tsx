import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react';
import { INDUSTRY_PACKS, IndustryPackId } from '../data/industryPacks';
import { TranslationDictionary, useI18n } from '../i18n';
import { TenantBusinessProfile } from '../types';
import { useIndustryBranding } from '../utils/industryBrandingPresets';
import { filterWorkspaceNavByIndustry } from '../utils/sectorModuleCustomization';
import type { BusinessOsTabId } from './BusinessOsWorkspace';
import {
  MODULE_DOMAIN_META,
  MODULE_DOMAIN_ORDER,
  ModuleDomainCategory,
} from '../modules/moduleRegistry';

export interface WorkspaceNavItem {
  id: BusinessOsTabId;
  labelKey: keyof TranslationDictionary;
  fallbackLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'core' | 'verticals' | 'revenue' | 'ops' | 'optional_team';
  domain?: ModuleDomainCategory | 'core_system';
  blueprintNumber?: string;
}

interface IndustryWorkspaceSidebarProps {
  tenantProfile: TenantBusinessProfile;
  brandName: string;
  industryPackId: IndustryPackId;
  navItems: WorkspaceNavItem[];
  activeTab: BusinessOsTabId;
  showAllSectors: boolean;
  onToggleAllSectors: (next: boolean) => void;
  compliancePendingCount: number;
  onSelectTab: (tab: BusinessOsTabId) => void;
  onCloseWorkspace: () => void;
  accentColor: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const IndustryWorkspaceSidebar: React.FC<IndustryWorkspaceSidebarProps> = ({
  tenantProfile,
  brandName,
  industryPackId,
  navItems,
  activeTab,
  showAllSectors,
  onToggleAllSectors,
  compliancePendingCount,
  onSelectTab,
  onCloseWorkspace,
  accentColor,
  collapsed = false,
  onToggleCollapse,
}) => {
  const { locale, t } = useI18n();
  const [moduleQuery, setModuleQuery] = useState('');
  const [navLayoutMode, setNavLayoutMode] = useState<'domains' | 'industry'>('domains');
  const [expandedDomains, setExpandedDomains] = useState<Record<string, boolean>>({
    core_system: true,
    commercial_cx: true,
    enterprise_ops: true,
    content_growth: true,
    platform_data: true,
    industry_solutions: true,
    specialized_addons: true,
  });
  const [showSoloOptionalTeam, setShowSoloOptionalTeam] = useState(
    tenantProfile.operatingMode === 'team'
  );

  const brandingState = useIndustryBranding(tenantProfile, accentColor, locale);
  const sectorBranding = brandingState.preset;
  const SectorBrandIcon = brandingState.icon;
  const effectiveAccentColor = brandingState.accentColor;
  const activePack = INDUSTRY_PACKS[industryPackId] || INDUSTRY_PACKS.solo_consultant;
  const recommendedSet = useMemo(
    () => new Set<BusinessOsTabId>(activePack.recommendedTabs),
    [activePack.recommendedTabs]
  );

  const filteredNav = useMemo(
    () =>
      filterWorkspaceNavByIndustry(
        navItems,
        industryPackId,
        showAllSectors,
        moduleQuery
      ),
    [navItems, industryPackId, showAllSectors, moduleQuery]
  );

  const domainGroupedNav = useMemo(() => {
    const q = moduleQuery.trim().toLowerCase();
    const matching = navItems.filter((item) => {
      if (!q) return true;
      const label = (t(item.labelKey) || item.fallbackLabel).toLowerCase();
      return (
        label.includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.blueprintNumber || '').toLowerCase().includes(q)
      );
    });
    const coreItems = matching.filter((item) => !item.domain || item.domain === 'core_system');
    const byDomain = MODULE_DOMAIN_ORDER.map((domainKey) => ({
      domainKey,
      meta: MODULE_DOMAIN_META[domainKey],
      items: matching.filter((item) => item.domain === domainKey),
    })).filter((g) => g.items.length > 0);
    return {
      matchingCount: matching.length,
      coreItems,
      byDomain,
    };
  }, [navItems, moduleQuery, t]);

  const renderCollapsedRail = () => {
    const railItems =
      navLayoutMode === 'domains'
        ? navItems
        : [
            ...filteredNav.priorityItems,
            ...filteredNav.sectorToolItems,
            ...(showAllSectors ? filteredNav.otherVerticalItems : []),
            ...(tenantProfile.operatingMode === 'team' || showAllSectors ? filteredNav.teamItems : []),
          ];

    return (
      <motion.div
        key="sidebar-rail"
        data-testid="industry-workspace-sidebar"
        data-sidebar-collapsed="true"
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -6 }}
        transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col h-full items-center justify-between py-3 px-2 space-y-3 overflow-y-auto"
      >
        <div className="flex flex-col items-center gap-2 w-full">
          {onToggleCollapse && (
            <button
              type="button"
              data-testid="toggle-sidebar-collapse-btn"
              onClick={onToggleCollapse}
              title="Expand sidebar navigation"
              aria-label="Expand sidebar navigation"
              className="w-10 h-10 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center justify-center text-neutral-700 dark:text-neutral-300 cursor-pointer shrink-0 transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: effectiveAccentColor }}
            title={`${tenantProfile.businessName || brandName} · ${sectorBranding.shortLabel}`}
          >
            <SectorBrandIcon className="w-4 h-4" />
          </div>
          <div className="w-8 h-px bg-neutral-200 dark:bg-neutral-800 my-1" />
          {railItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const navLabel =
              item.id === 'crm'
                ? brandingState.terminology.crmLabel
                : t(item.labelKey) || item.fallbackLabel;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                title={navLabel}
                aria-label={navLabel}
                style={active ? { color: brandingState.contrastTextOnAccent } : undefined}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer relative shrink-0 ${
                  active
                    ? 'font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-rail-active-indicator"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    style={{ backgroundColor: effectiveAccentColor }}
                    className="absolute inset-0 rounded-lg"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCloseWorkspace}
          title={t('action.back_to_site')}
          aria-label={t('action.back_to_site')}
          className="w-10 h-10 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 flex items-center justify-center text-neutral-800 dark:text-neutral-200 cursor-pointer shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      </motion.div>
    );
  };

  const renderNavSection = (title: string, items: WorkspaceNavItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <div className="px-2.5 flex items-center justify-between gap-2 text-[10px] font-mono tracking-wider text-neutral-500 dark:text-neutral-400">
          <span className="truncate">{title}</span>
          <span className="tabular-nums shrink-0">{items.length}</span>
        </div>
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const isRecommended = recommendedSet.has(item.id);
          const navLabel =
            item.id === 'crm'
              ? brandingState.terminology.crmLabel
              : t(item.labelKey) || item.fallbackLabel;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              style={active ? { color: brandingState.contrastTextOnAccent } : undefined}
              className={`relative w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer text-left ${
                active
                  ? 'font-semibold'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-expanded-active-indicator"
                  transition={{ type: 'spring', stiffness: 440, damping: 35 }}
                  style={{ backgroundColor: effectiveAccentColor }}
                  className="absolute inset-0 rounded-lg"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{navLabel}</span>
              </span>
              {item.id === 'compliance' ? (
                <span
                  className={`relative z-10 text-[10px] font-mono tabular-nums shrink-0 ${
                    active ? '' : 'text-rose-700 dark:text-rose-400 font-semibold'
                  }`}
                  title="Pending compliance items"
                >
                  {compliancePendingCount}
                </span>
              ) : (
                isRecommended &&
                !active && (
                  <span
                    className="relative z-10 text-[10px] font-mono shrink-0"
                    style={{ color: effectiveAccentColor }}
                    title={`Recommended for ${activePack.name}`}
                  >
                    Core
                  </span>
                )
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {collapsed ? (
        renderCollapsedRail()
      ) : (
        <motion.div
          key="sidebar-expanded"
          data-testid="industry-workspace-sidebar"
          data-sidebar-collapsed="false"
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col h-full justify-between p-4 space-y-5 overflow-y-auto"
        >
      <div className="space-y-4">
        <div
          className={`p-3 rounded-xl border ${sectorBranding.borderAccentClass} ${sectorBranding.surfaceTintClass}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: effectiveAccentColor }}
              >
                <SectorBrandIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div
                  className={`text-[10px] font-mono tracking-wide truncate ${sectorBranding.accentTextClass}`}
                >
                  Industry Workspace
                </div>
                <div className="text-sm font-bold text-neutral-950 dark:text-white truncate">
                  {tenantProfile.businessName || brandName}
                </div>
              </div>
            </div>
            {onToggleCollapse && (
              <button
                type="button"
                data-testid="toggle-sidebar-collapse-btn"
                onClick={onToggleCollapse}
                title="Collapse sidebar to compact icon rail"
                aria-label="Collapse sidebar to compact icon rail"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-neutral-900 cursor-pointer shrink-0"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mt-2 truncate">
            <span className="truncate">{sectorBranding.shortLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums shrink-0">
              {filteredNav.visibleCount}/{filteredNav.totalAvailableCount}
            </span>
          </div>

          <div className="relative mt-2.5">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={moduleQuery}
              onChange={(e) => setModuleQuery(e.target.value)}
              placeholder="Filter modules..."
              aria-label="Filter Industry Workspace modules"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/90 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400"
            />
            {moduleQuery && (
              <button
                type="button"
                onClick={() => setModuleQuery('')}
                aria-label="Clear module filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="mt-2.5 flex items-center gap-1 p-0.5 rounded-lg bg-neutral-200/70 dark:bg-neutral-900">
            <button
              type="button"
              data-testid="sidebar-mode-domains"
              onClick={() => setNavLayoutMode('domains')}
              className={`flex-1 py-1 px-2 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                navLayoutMode === 'domains'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              5 Domains ({domainGroupedNav.matchingCount})
            </button>
            <button
              type="button"
              data-testid="sidebar-mode-industry"
              onClick={() => setNavLayoutMode('industry')}
              className={`flex-1 py-1 px-2 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                navLayoutMode === 'industry'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Industry Focus
            </button>
          </div>
        </div>

        {navLayoutMode === 'domains' ? (
          <div className="space-y-3" data-testid="sidebar-domains-list">
            {domainGroupedNav.matchingCount === 0 && (
              <div className="px-3 py-4 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-center text-xs text-neutral-500">
                No matching modular services for "{moduleQuery}".
              </div>
            )}

            {renderNavSection('Core Workspace', domainGroupedNav.coreItems)}

            {domainGroupedNav.byDomain.map(({ domainKey, meta, items }) => {
              const isOpen = expandedDomains[domainKey] ?? true;
              return (
                <div key={domainKey} className="space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDomains((prev) => ({ ...prev, [domainKey]: !isOpen }))
                    }
                    className="w-full px-2.5 py-1 flex items-center justify-between gap-1.5 text-[10px] font-mono tracking-wider text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-1 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-3 h-3 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3 h-3 shrink-0" />
                      )}
                      <span className="truncate">{meta.shortLabel}</span>
                    </span>
                    <span className="tabular-nums shrink-0">{items.length}</span>
                  </button>
                  {isOpen && (
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id;
                        const navLabel =
                          item.id === 'crm'
                            ? brandingState.terminology.crmLabel
                            : t(item.labelKey) || item.fallbackLabel;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectTab(item.id)}
                            style={active ? { color: brandingState.contrastTextOnAccent } : undefined}
                            className={`relative w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left ${
                              active
                                ? 'font-semibold'
                                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="sidebar-expanded-active-indicator"
                                transition={{ type: 'spring', stiffness: 440, damping: 35 }}
                                style={{ backgroundColor: effectiveAccentColor }}
                                className="absolute inset-0 rounded-lg"
                                aria-hidden="true"
                              />
                            )}
                            <span className="relative z-10 flex items-center gap-2 min-w-0">
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{navLabel}</span>
                            </span>
                            {item.id === 'compliance' ? (
                              <span
                                className={`relative z-10 text-[10px] font-mono tabular-nums shrink-0 ${
                                  active ? '' : 'text-rose-700 dark:text-rose-400 font-semibold'
                                }`}
                              >
                                {compliancePendingCount}
                              </span>
                            ) : (
                              item.blueprintNumber && (
                                <span className="relative z-10 text-[10px] font-mono tabular-nums opacity-65 shrink-0">
                                  #{item.blueprintNumber}
                                </span>
                              )
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <>
        {filteredNav.visibleCount === 0 && (
          <div className="px-3 py-4 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-center space-y-2">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              No matching modules in {showAllSectors ? 'All Sectors' : sectorBranding.shortLabel}.
            </p>
            {!showAllSectors && (
              <button
                type="button"
                onClick={() => onToggleAllSectors(true)}
                className="text-xs font-medium underline text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                Enable All Sectors
              </button>
            )}
          </div>
        )}

        {renderNavSection(
          `Priority · ${sectorBranding.shortLabel}`,
          filteredNav.priorityItems
        )}

        {renderNavSection(
          showAllSectors ? 'Platform Tools & Modules' : 'Sector Modules',
          filteredNav.sectorToolItems
        )}

        {showAllSectors &&
          renderNavSection('Other Industry Suites', filteredNav.otherVerticalItems)}

        {filteredNav.hiddenModulesCount > 0 && !showAllSectors && (
          <button
            type="button"
            onClick={() => onToggleAllSectors(true)}
            className="w-full px-2.5 py-2 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 hover:border-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer text-center whitespace-nowrap truncate"
          >
            + Show All {filteredNav.totalAvailableCount} Modules ({filteredNav.hiddenModulesCount} filtered)
          </button>
        )}

        {filteredNav.teamItems.length > 0 && (
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1">
            {tenantProfile.operatingMode === 'solo' && !showAllSectors ? (
              <button
                type="button"
                onClick={() => setShowSoloOptionalTeam((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 text-[10px] font-mono tracking-wider text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
              >
                <span>Team Scaling (Optional)</span>
                {showSoloOptionalTeam ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <div className="px-2.5 text-[10px] font-mono tracking-wider text-neutral-500">
                People &amp; Payroll
              </div>
            )}

            <AnimatePresence initial={false}>
              {(showSoloOptionalTeam || showAllSectors || tenantProfile.operatingMode === 'team') && (
                <motion.div
                  key="team-nav-items"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden space-y-1"
                >
                  {filteredNav.teamItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTab(item.id)}
                        style={active ? { color: brandingState.contrastTextOnAccent } : undefined}
                        className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer text-left ${
                          active
                            ? 'font-semibold'
                            : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="sidebar-expanded-active-indicator"
                            transition={{ type: 'spring', stiffness: 440, damping: 35 }}
                            style={{ backgroundColor: effectiveAccentColor }}
                            className="absolute inset-0 rounded-lg"
                            aria-hidden="true"
                          />
                        )}
                        <Icon className="w-4 h-4 shrink-0 relative z-10" />
                        <span className="truncate relative z-10">{t(item.labelKey) || item.fallbackLabel}</span>
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
          </>
        )}
      </div>

      <button
        type="button"
        onClick={onCloseWorkspace}
        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-mono text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
        <span>{t('action.back_to_site')}</span>
      </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
