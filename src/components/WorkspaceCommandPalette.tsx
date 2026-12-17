import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Package,
  Receipt,
  Search,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { BusinessOsTabId } from './BusinessOsWorkspace';
import {
  CommandPaletteItem,
  dispatchWorkspaceHandoff,
  WorkspaceHandoffPayload,
} from '../utils/workspaceFlowEngine';

interface WorkspaceCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  entries: CommandPaletteItem[];
  accentColor?: string;
  onNavigateTab: (tab: BusinessOsTabId, viaHandoff?: boolean) => void;
  onOpenClientScanner: () => void;
  onOpenEvolutionPlan: () => void;
  onRecordUsage: (type: 'command_palette' | 'handoff') => void;
}

export const WorkspaceCommandPalette: React.FC<WorkspaceCommandPaletteProps> = ({
  isOpen,
  onClose,
  entries,
  accentColor = '#d97706',
  onNavigateTab,
  onOpenClientScanner,
  onOpenEvolutionPlan,
  onRecordUsage,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setSelectedIndex(0);
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    const terms = q.split(/\s+/).filter(Boolean);
    return entries
      .filter((entry) => {
        const haystack = `${entry.title} ${entry.subtitle} ${entry.keywords}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      })
      .slice(0, 16);
  }, [entries, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredEntries.length, query]);

  const executeEntry = (entry: CommandPaletteItem) => {
    onRecordUsage('command_palette');
    if (entry.specialAction === 'open_client_scanner') {
      onClose();
      onOpenClientScanner();
      return;
    }
    if (entry.specialAction === 'open_evolution_plan') {
      onClose();
      onOpenEvolutionPlan();
      return;
    }
    if (entry.handoff) {
      onRecordUsage('handoff');
      dispatchWorkspaceHandoff(entry.handoff);
      onNavigateTab(entry.targetTab, true);
    } else {
      onNavigateTab(entry.targetTab, false);
    }
    onClose();
  };

  const executeSecondary = (
    e: React.MouseEvent,
    secondary: {
      targetTab: BusinessOsTabId;
      handoff: Omit<WorkspaceHandoffPayload, 'id' | 'createdAt'>;
    }
  ) => {
    e.stopPropagation();
    onRecordUsage('command_palette');
    onRecordUsage('handoff');
    dispatchWorkspaceHandoff(secondary.handoff);
    onNavigateTab(secondary.targetTab, true);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filteredEntries.length === 0 ? 0 : (prev + 1) % filteredEntries.length
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filteredEntries.length === 0
            ? 0
            : (prev - 1 + filteredEntries.length) % filteredEntries.length
        );
      } else if (e.key === 'Enter' && filteredEntries[selectedIndex]) {
        e.preventDefault();
        executeEntry(filteredEntries[selectedIndex]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filteredEntries, selectedIndex]);

  if (!isOpen) return null;

  const getCategoryIcon = (cat: CommandPaletteItem['category']) => {
    switch (cat) {
      case 'workflow':
        return Zap;
      case 'customer':
        return Users;
      case 'product':
        return Package;
      default:
        return Compass;
    }
  };

  return (
    <div
      data-testid="workspace-command-palette"
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] px-4 bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-3">
          <Search className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
          <input
            ref={inputRef}
            type="text"
            data-testid="command-palette-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, client, SKU, or connected workflow..."
            className="flex-1 bg-transparent text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none"
          />
          <span className="text-[10px] font-mono text-neutral-400 hidden sm:inline">
            ESC
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="p-1 rounded-md text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-900">
          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              No matching modules, customers, SKUs, or workflows for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredEntries.map((entry, idx) => {
              const Icon = getCategoryIcon(entry.category);
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={entry.id}
                  data-testid="command-palette-item"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeEntry(entry)}
                  className={`px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-neutral-100 dark:bg-neutral-900'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className="w-4 h-4 shrink-0"
                      style={
                        entry.category === 'workflow'
                          ? { color: accentColor }
                          : undefined
                      }
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                        {entry.title}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                        {entry.subtitle}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {entry.secondaryAction && (
                      <button
                        type="button"
                        onClick={(e) => executeSecondary(e, entry.secondaryAction!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-mono font-semibold text-neutral-800 dark:text-neutral-200 hover:border-neutral-500 cursor-pointer whitespace-nowrap"
                      >
                        <Receipt className="w-3 h-3" style={{ color: accentColor }} />
                        <span>{entry.secondaryAction.label}</span>
                      </button>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 flex items-center justify-between text-[11px] font-mono text-neutral-500">
          <span>Up/Down to select · Enter to open</span>
          <span className="tabular-nums">{entries.length} indexed targets</span>
        </div>
      </div>
    </div>
  );
};
