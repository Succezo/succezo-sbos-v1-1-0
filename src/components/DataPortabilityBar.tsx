import React, { useRef } from 'react';
import { Upload, Download, FileJson, CheckSquare, X } from 'lucide-react';
import { readImportFile } from '../utils/dataPortability';

interface DataPortabilityBarProps {
  entityLabel?: string;
  label?: string;
  onExportCsv?: () => void | number;
  onExportJson?: () => void | number;
  onImportRecords?: (records: Record<string, any>[], format: 'csv' | 'json') => void;
  onImport?: (records: Record<string, any>[], format: 'csv' | 'json') => void;
  onImportRows?: (records: Record<string, any>[], format: 'csv' | 'json') => void;
  onImportError?: (message: string) => void;
  csvCount?: number;
  count?: number;
  compact?: boolean;
}

export const DataPortabilityBar: React.FC<DataPortabilityBarProps> = ({
  entityLabel,
  label,
  onExportCsv,
  onExportJson,
  onImportRecords,
  onImport,
  onImportRows,
  onImportError,
  csvCount,
  count,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedLabel = entityLabel ?? label ?? 'Records';
  const resolvedCount = csvCount ?? count;
  const resolvedImport = onImportRecords ?? onImport ?? onImportRows;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !resolvedImport) return;
    try {
      const parsed = await readImportFile(file);
      resolvedImport(parsed.records, parsed.format);
    } catch (err: any) {
      if (onImportError) {
        onImportError(err?.message || `Failed to import ${resolvedLabel}.`);
      }
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {resolvedImport && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            } font-semibold bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 hover:border-amber-500 rounded-lg cursor-pointer transition-colors shadow-xs`}
            title={`Import ${resolvedLabel} from CSV or JSON file`}
          >
            <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Import CSV/JSON</span>
          </button>
        </>
      )}

      {onExportCsv && (
        <button
          type="button"
          onClick={() => {
            onExportCsv();
          }}
          className={`inline-flex items-center gap-1.5 ${
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
          } font-semibold bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 hover:border-emerald-500 rounded-lg cursor-pointer transition-colors shadow-xs`}
          title={`Export ${resolvedLabel} as CSV spreadsheet`}
        >
          <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>CSV</span>
          {typeof resolvedCount === 'number' && (
            <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
              ({resolvedCount})
            </span>
          )}
        </button>
      )}

      {onExportJson && (
        <button
          type="button"
          onClick={() => {
            onExportJson();
          }}
          className={`inline-flex items-center gap-1.5 ${
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
          } font-semibold bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 hover:border-sky-500 rounded-lg cursor-pointer transition-colors shadow-xs`}
          title={`Export ${resolvedLabel} as structured JSON`}
        >
          <FileJson className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>JSON</span>
        </button>
      )}
    </div>
  );
};

export interface BulkActionItem {
  id?: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void | number | Promise<void>;
  variant?: 'default' | 'primary' | 'danger' | 'success';
  tone?: 'default' | 'primary' | 'danger' | 'success';
  disabled?: boolean;
}

interface BulkActionBarProps {
  selectedCount: number;
  totalCount?: number;
  entityName?: string;
  onSelectAll?: () => void;
  onClearSelection?: () => void;
  onClear?: () => void;
  actions: BulkActionItem[];
}

export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  selectedCount,
  totalCount,
  entityName = 'items',
  onSelectAll,
  onClearSelection,
  onClear,
  actions,
}) => {
  if (selectedCount <= 0) return null;
  const resolvedClear = onClearSelection ?? onClear ?? (() => {});

  return (
    <div className="p-3 bg-amber-50/90 dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/40 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm animate-in fade-in">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-800 dark:text-amber-300">
          <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span className="tabular-nums">{selectedCount}</span>
          <span>{entityName} selected</span>
        </span>
        {onSelectAll && typeof totalCount === 'number' && selectedCount < totalCount && (
          <button
            type="button"
            onClick={onSelectAll}
            className="text-[11px] font-mono text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
          >
            Select all ({totalCount})
          </button>
        )}
        <button
          type="button"
          onClick={resolvedClear}
          className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
        >
          <X className="w-3 h-3" />
          <span>Clear</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {actions.map((act, index) => {
          const styleVariant = act.variant ?? act.tone ?? 'default';
          const base =
            styleVariant === 'primary'
              ? 'bg-amber-400 hover:bg-amber-300 text-neutral-950 border-amber-400 font-bold'
              : styleVariant === 'danger'
              ? 'bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/80 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700 font-semibold'
              : styleVariant === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 font-semibold'
              : 'bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border-neutral-300 dark:border-neutral-700 font-medium';

          return (
            <button
              key={act.id || `${act.label}-${index}`}
              type="button"
              disabled={act.disabled}
              onClick={() => {
                act.onClick();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors disabled:opacity-50 ${base}`}
            >
              {act.icon}
              <span>{act.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
