import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronUp, X, Zap } from 'lucide-react';
import type { BusinessOsTabId } from './BusinessOsWorkspace';
import type { IndustryPackId } from '../data/industryPacks';
import {
  buildWorkspaceQuickActions,
  dispatchWorkspaceQuickAction,
  QuickActionShortcut,
} from '../utils/sectorModuleCustomization';

interface WorkspaceQuickActionDockProps {
  activeTab: BusinessOsTabId;
  industryPackId: IndustryPackId;
  accentColor: string;
  contrastTextColor: string;
  onSelectTab: (tab: BusinessOsTabId) => void;
  onTriggerShortcut?: (shortcut: QuickActionShortcut) => void;
}

export const WorkspaceQuickActionDock: React.FC<WorkspaceQuickActionDockProps> = ({
  activeTab,
  industryPackId,
  accentColor,
  contrastTextColor,
  onSelectTab,
  onTriggerShortcut,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement | null>(null);

  const quickActions = useMemo(
    () => buildWorkspaceQuickActions({ activeTab, industryPackId }),
    [activeTab, industryPackId]
  );

  // Close menu cleanly on Escape key or click outside dock
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isOpen]);

  const handleActivateShortcut = (shortcut: QuickActionShortcut) => {
    onSelectTab(shortcut.targetTab);
    dispatchWorkspaceQuickAction(shortcut);
    onTriggerShortcut?.(shortcut);
    setIsOpen(false);
  };

  return (
    <div
      ref={dockRef}
      data-testid="workspace-quick-action-dock"
      data-active-tab={activeTab}
      data-industry-pack={quickActions.packId}
      className="fixed bottom-6 left-4 lg:left-72 z-[56] flex flex-col items-start"
    >
      {/* Contextual Shortcut Popover Menu */}
      {isOpen && (
        <div
          role="menu"
          data-testid="workspace-quick-action-menu"
          aria-label={`Quick Actions for ${quickActions.contextTitle}`}
          className="mb-3 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3 bg-neutral-50/80 dark:bg-neutral-900/60">
            <div className="min-w-0">
              <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                {quickActions.contextTitle}
              </div>
              <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                {quickActions.shortLabel} · {quickActions.contextSubtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close Quick Actions"
              className="p-1 rounded-md text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-2 space-y-1">
            {quickActions.shortcuts.map((shortcut, index) => {
              const isPrimary = index === 0;
              return (
                <button
                  key={shortcut.id}
                  type="button"
                  role="menuitem"
                  data-testid="quick-action-shortcut-item"
                  data-shortcut-id={shortcut.id}
                  onClick={() => handleActivateShortcut(shortcut)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    isPrimary
                      ? 'bg-neutral-50 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 hover:border-neutral-500 dark:hover:border-neutral-500'
                      : 'bg-transparent border-transparent hover:bg-neutral-50 dark:hover:bg-neutral-900/60 hover:border-neutral-200 dark:hover:border-neutral-800'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                        {shortcut.label}
                      </span>
                      <span aria-hidden="true" className="text-neutral-400 text-[10px]">
                        ·
                      </span>
                      <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                        {shortcut.targetModuleLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-snug line-clamp-2">
                      {shortcut.description}
                    </p>
                  </div>
                  <ArrowRight
                    className="w-3.5 h-3.5 mt-0.5 shrink-0"
                    style={isPrimary ? { color: accentColor } : undefined}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Persistent Floating Quick Action Trigger Button */}
      <button
        type="button"
        data-testid="workspace-quick-action-trigger"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 hover:border-neutral-500 dark:hover:border-neutral-500 shadow-lg transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-white"
        title={`Quick Action · ${quickActions.primaryShortcut.label} (${quickActions.shortLabel})`}
      >
        <span
          className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: accentColor, color: contrastTextColor }}
        >
          <Zap className="w-3.5 h-3.5" />
        </span>
        <span className="text-xs font-semibold tracking-wide">Quick Action</span>
        <span aria-hidden="true" className="hidden sm:inline text-neutral-400 text-xs">
          ·
        </span>
        <span className="hidden sm:inline text-xs font-mono text-neutral-600 dark:text-neutral-300 truncate max-w-[180px]">
          {quickActions.primaryShortcut.label}
        </span>
        <ChevronUp
          className={`w-3.5 h-3.5 text-neutral-500 transition-transform shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
    </div>
  );
};
